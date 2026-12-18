'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiBase, apiRequest } from '@/lib/api';
import type { Citation, ResearchDocument } from '@/lib/types';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/page-heading';
import { StatusPill } from '@/components/overview';
import { useWorkspace } from '@/components/app-shell';

interface ReportSummary {
  _id: string;
  title: string;
  type: string;
  status: string;
  format: string;
  sourceDocuments: string[];
  updatedAt: string;
  errorMessage?: string | null;
}

interface ReportDetail extends ReportSummary {
  content: string;
  evidence: Citation[];
  instructions: string;
}

export function ReportStudio() {
  const { workspace, auth } = useWorkspace();
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [documents, setDocuments] = useState<ResearchDocument[]>([]);
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [title, setTitle] = useState('Research brief');
  const [reportType, setReportType] = useState('research_brief');
  const [instructions, setInstructions] = useState('');
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [outputFormat, setOutputFormat] = useState('draft');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!workspace) return;
    try {
      const [reportResult, documentResult] = await Promise.all([
        apiRequest<{ items: ReportSummary[] }>(`/reports?workspaceId=${workspace.id}&limit=50`),
        apiRequest<{ items: ResearchDocument[] }>(`/documents?workspaceId=${workspace.id}&status=READY&limit=100`),
      ]);
      setReports(reportResult.items);
      setDocuments(documentResult.items);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Report Studio belum dapat dimuat.');
    }
  }, [workspace]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!reports.some((report) => report.status === 'QUEUED' || report.status === 'PROCESSING')) return;
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [reports, load]);

  const openReport = async (reportId: string) => {
    try {
      const result = await apiRequest<{ report: ReportDetail }>(`/reports/${reportId}`);
      setDetail(result.report);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Draft belum dapat dibuka.');
    }
  };

  const generate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspace || selectedDocs.length === 0) { setError('Pilih minimal satu dokumen yang sudah diindeks.'); return; }
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ reportId: string }>('/reports/generate', { method: 'POST', body: JSON.stringify({ workspaceId: workspace.id, title, reportType, documentIds: selectedDocs, instructions, outputFormat }) });
      await load();
      setDetail(null);
      setError('');
      window.setTimeout(() => void openReport(result.reportId), 800);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Draft belum dapat dibuat.');
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      const result = await apiRequest<{ report: ReportDetail }>(`/reports/${detail._id}`, { method: 'PATCH', body: JSON.stringify({ content: detail.content }) });
      setDetail(result.report);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Perubahan draft belum dapat disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const exportReport = async (format: 'pdf' | 'docx' | 'pptx') => {
    if (!detail) return;
    try {
      const response = await fetch(`${apiBase}/reports/${detail._id}/export?format=${format}`, { credentials: 'include', cache: 'no-store' });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { message?: string };
        throw new Error(body.message ?? 'File belum dapat diekspor.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = `${detail.title.replace(/[^a-zA-Z0-9-_ ]/g, '').trim().replace(/\s+/g, '-') || 'research-report'}.${format}`;
      anchor.click();
      URL.revokeObjectURL(url);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'File belum dapat diekspor.');
    }
  };

  const canEdit = detail && (detail.status === 'DRAFT') && (detail.sourceDocuments?.length ?? 0) > 0;
  const canCreate = auth?.user.role !== 'VIEWER' && workspace?.role !== 'VIEWER';

  return (
    <>
      <PageHeading eyebrow="SOURCE-BACKED DELIVERABLES" title="Report Studio" description="Buat draft analisis dari sumber berizin, tinjau isinya, lalu ekspor beserta referensi evidence." />
      {error && <div className="form-error page-error" role="alert">{error}</div>}
      <div className="report-studio-grid">
        <div className="report-left-column">
          {canCreate && <section className="surface report-create-card"><div className="surface-header"><div><h2>Mulai draft baru</h2><p>Model hanya menerima evidence terpilih, bukan seluruh PDF.</p></div><span className="feature-card-icon"><Icon name="reports" size={16} /></span></div>
            <form className="report-form" onSubmit={generate}>
              <label className="form-field"><span className="field-label">Judul report</span><input className="text-input" required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
              <div className="form-grid report-form-pair">
                <label className="form-field"><span className="field-label">Jenis report</span><select className="text-input" value={reportType} onChange={(event) => setReportType(event.target.value)}><option value="executive_summary">Executive summary</option><option value="research_brief">Research brief</option><option value="comparative_report">Comparative report</option><option value="findings">Key findings</option><option value="opportunity_risk">Opportunity &amp; risk</option></select></label>
                <label className="form-field"><span className="field-label">Output awal</span><select className="text-input" value={outputFormat} onChange={(event) => setOutputFormat(event.target.value)}><option value="draft">Editable draft</option><option value="pdf">PDF</option><option value="docx">DOCX</option><option value="pptx">PPTX</option></select></label>
              </div>
              <label className="form-field"><span className="field-label">Instruksi analisis <span className="field-note">opsional</span></span><textarea className="textarea-input report-instructions" maxLength={4000} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Fokus pada temuan utama, implikasi pasar, dan batasan penelitian…" /></label>
              <div className="form-field"><span className="field-label">Sumber dokumen <span className="field-note">{selectedDocs.length} dipilih</span></span><div className="report-source-list">{documents.length === 0 ? <div className="empty-mini">Tidak ada PDF siap dianalisis.</div> : documents.map((document) => <label className="document-choice report-source-choice" key={document._id}><input type="checkbox" checked={selectedDocs.includes(document._id)} onChange={() => setSelectedDocs((current) => current.includes(document._id) ? current.filter((id) => id !== document._id) : [...current, document._id])} /><span>{document.title}<small>{document.industry || '—'}{document.year ? ` · ${document.year}` : ''} · {document.pageCount} halaman</small></span></label>)}</div></div>
              <button className="button button-primary report-generate-button" type="submit" disabled={busy || !documents.length}>{busy ? 'Memasukkan ke antrean…' : 'Buat draft berbasis evidence'} {!busy && <Icon name="arrow" size={15} />}</button>
            </form>
          </section>}
          <section className="surface report-list-card"><div className="surface-header"><div><h2>Draft tersimpan</h2><p>{reports.length} report di {workspace?.name}</p></div><button className="icon-button" aria-label="Muat ulang daftar report" onClick={() => void load()}><Icon name="clock" size={15} /></button></div>
            <div className="report-list">{reports.length === 0 ? <div className="empty-state"><div><span className="empty-state-icon"><Icon name="reports" size={18} /></span><h3>Belum ada draft</h3><p>Pilih sumber dan buat report pertama Anda.</p></div></div> : reports.map((report) => <button className={`report-list-item${detail?._id === report._id ? ' selected' : ''}`} key={report._id} onClick={() => void openReport(report._id)}><span className="report-item-icon"><Icon name="reports" size={15} /></span><span className="report-item-copy"><strong>{report.title}</strong><small>{reportTypeLabel(report.type)} · {report.sourceDocuments.length} sumber</small></span><StatusPill status={report.status} /></button>)}</div>
          </section>
        </div>
        <section className="surface report-editor-card">
          {!detail ? <div className="report-editor-empty"><span className="report-editor-empty-icon"><Icon name="reports" size={23} /></span><h2>Draft yang dapat ditinjau</h2><p>Pilih report tersimpan untuk memeriksa evidence, mengedit naskah, dan mengunduh versi PDF, DOCX, atau PPTX.</p><div className="editor-step-list"><span><i>01</i> Pilih sumber yang diizinkan</span><span><i>02</i> Tinjau temuan dan keterbatasan</span><span><i>03</i> Ekspor setelah siap</span></div></div> : <>
            <div className="report-editor-head"><div><span className="eyebrow"><i className="eyebrow-dot" />{reportTypeLabel(detail.type).toUpperCase()}</span><h2>{detail.title}</h2><div className="report-editor-meta"><StatusPill status={detail.status} /><span>{detail.sourceDocuments.length} dokumen sumber</span><span>·</span><span>{detail.evidence?.length ?? 0} evidence</span></div></div><button className="icon-button" aria-label="Tutup draft" onClick={() => setDetail(null)}><Icon name="close" size={14} /></button></div>
            {detail.status === 'QUEUED' || detail.status === 'PROCESSING' ? <div className="loading-state report-loading"><span className="spinner" />Menyusun draft dari dokumen terpilih…</div> : detail.status === 'FAILED' ? <div className="form-error" role="alert">{detail.errorMessage ?? 'Pembuatan report gagal.'}</div> : <>
              <div className="report-source-summary"><span><Icon name="shield" size={14} /> Sitasi berasal dari evidence terotorisasi.</span><span>Konten dapat diedit</span></div>
              <textarea className="report-editor-textarea" aria-label="Konten report yang dapat diedit" value={detail.content} onChange={(event) => setDetail((current) => current ? { ...current, content: event.target.value } : current)} maxLength={50000} readOnly={!canEdit} />
              {detail.evidence?.length > 0 && <div className="report-evidence-section"><h3>Sumber dan halaman</h3><div className="report-evidence-list">{detail.evidence.map((citation, index) => <a href={`${apiBase}/documents/${citation.documentId}/file#page=${citation.page}`} target="_blank" rel="noreferrer" className="report-evidence-item" key={`${citation.chunkId}-${index}`}><span className="citation-id">{index + 1}</span><span><strong>{citation.title}</strong><small>{citation.snippet}</small></span><small>Hlm. {citation.page} ↗</small></a>)}</div></div>}
              <div className="report-editor-actions"><button className="button button-secondary" disabled={!canEdit || saving} onClick={() => void saveDraft()}>{saving ? 'Menyimpan…' : 'Simpan draft'}</button><div className="export-actions"><button className="button button-secondary" onClick={() => void exportReport('pdf')}>PDF</button><button className="button button-secondary" onClick={() => void exportReport('docx')}>DOCX</button><button className="button button-primary" onClick={() => void exportReport('pptx')}>PPTX <Icon name="arrow" size={13} /></button></div></div>
            </>}
          </>}
        </section>
      </div>
      <div className="notice-banner report-notice"><Icon name="shield" size={14} /><span>Draft adalah materi untuk ditinjau manusia. Rekomendasi yang evidence-nya terbatas harus diperlakukan sebagai indikasi, bukan kepastian.</span></div>
    </>
  );
}

const reportTypeLabel = (type: string): string => ({ executive_summary: 'Executive summary', research_brief: 'Research brief', comparative_report: 'Comparative report', findings: 'Key findings', opportunity_risk: 'Opportunity & risk' }[type] ?? type.replaceAll('_', ' '));
