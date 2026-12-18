'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiBase, apiRequest } from '@/lib/api';
import type { Citation, ResearchDocument } from '@/lib/types';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/page-heading';
import { useWorkspace } from '@/components/app-shell';

interface ComparisonResult {
  insightId: string;
  summary: string;
  findings: Array<{ type: string; text: string; citations: Citation[] }>;
  conflicts: Array<{ type: string; text: string; citations: Citation[] }>;
  limitations: string[];
  citations: Citation[];
}

interface SavedInsight {
  _id: string;
  title: string;
  description: string;
  insightType: string;
  sourceDocuments: string[];
  createdAt: string;
}

export function InsightDiscovery({ mode }: { mode: 'compare' | 'insights' }) {
  const { workspace } = useWorkspace();
  const [documents, setDocuments] = useState<ResearchDocument[]>([]);
  const [saved, setSaved] = useState<SavedInsight[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [analysisType, setAnalysisType] = useState<'trend' | 'contradiction' | 'gap'>('trend');
  const [question, setQuestion] = useState(mode === 'compare' ? 'Bandingkan temuan utama dan keterbatasan penelitian.' : 'Pola, konflik temuan, dan area riset apa yang muncul di laporan terpilih?');
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    try {
      const [documentResult, insightResult] = await Promise.all([
        apiRequest<{ items: ResearchDocument[] }>(`/documents?workspaceId=${workspace.id}&status=READY&limit=100`),
        apiRequest<{ items: SavedInsight[] }>(`/insights?workspaceId=${workspace.id}&limit=20`),
      ]);
      setDocuments(documentResult.items);
      setSaved(insightResult.items);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Research Explorer belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [workspace]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const run = async () => {
    if (!workspace || selected.length < 2 || !question.trim()) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await apiRequest<ComparisonResult>('/insights/compare', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: workspace.id, documentIds: selected, question: question.trim(), analysisType: isCompare ? 'comparison' : analysisType, comparisonDimensions: ['populasi', 'lokasi', 'sampel', 'metodologi', 'definisi indikator', 'periode'] }),
      });
      setResult(response);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Analisis belum dapat dibuat.');
    } finally {
      setBusy(false);
    }
  };

  const isCompare = mode === 'compare';
  return (
    <>
      <PageHeading eyebrow={isCompare ? 'CROSS-RESEARCH INTELLIGENCE' : 'EVIDENCE-LED SYNTHESIS'} title={isCompare ? 'Compare Studies' : 'Insight Discovery'} description={isCompare ? 'Bandingkan penelitian dengan mempertahankan konteks populasi, metode, lokasi, dan periode.' : 'Telusuri tren, konflik temuan, atau kandidat research gap dengan batasan metodologi yang terlihat.'} />
      {error && <div className="form-error page-error" role="alert">{error}</div>}
      <div className="compare-layout">
        <section className="surface compare-builder">
          <div className="surface-header"><div><h2>Pilih studi dan fokus</h2><p>Analisis hanya berjalan pada dokumen yang sudah diindeks.</p></div><span className="priority-tag">{selected.length} dipilih</span></div>
          <div className="surface-body">
            <label className="form-field"><span className="field-label">Pertanyaan analisis</span><textarea className="textarea-input" maxLength={1500} value={question} onChange={(event) => setQuestion(event.target.value)} /></label>
            {!isCompare && <label className="form-field"><span className="field-label">Lensa analisis</span><select className="select-input" value={analysisType} onChange={(event) => setAnalysisType(event.target.value as 'trend' | 'contradiction' | 'gap')}><option value="trend">Tren lintas waktu</option><option value="contradiction">Konflik temuan</option><option value="gap">Kandidat research gap</option></select></label>}
            <div className="filter-field"><label>Pilih minimal dua dokumen</label><div className="compare-document-list">{loading ? <div className="loading-state"><span className="spinner" />Membaca dokumen…</div> : documents.length === 0 ? <div className="empty-mini">Belum ada dokumen siap untuk dibandingkan.</div> : documents.map((document) => <label className="document-choice compare-source" key={document._id}><input type="checkbox" checked={selected.includes(document._id)} onChange={() => setSelected((current) => current.includes(document._id) ? current.filter((id) => id !== document._id) : current.length < 20 ? [...current, document._id] : current)} /><span>{document.title}<small>{document.industry || '—'}{document.year ? ` · ${document.year}` : ''} · {document.methodology || 'Metode tidak tercatat'}</small></span></label>)}</div></div>
            <div className="methodology-callout"><Icon name="shield" size={14} /><span>Hasil selalu ditautkan ke evidence. Tren hanya dinyatakan bila studi sebanding; kandidat research gap tetap memerlukan verifikasi manusia.</span></div>
            <button className="button button-primary compare-run-button" disabled={busy || selected.length < 2 || !question.trim()} onClick={() => void run()}>{busy ? 'Membandingkan evidence…' : isCompare ? 'Bandingkan studi' : 'Temukan insight'} <Icon name="arrow" size={15} /></button>
          </div>
        </section>
        <section className="surface compare-result">
          {!result && !busy ? <div className="compare-result-empty"><span className="report-editor-empty-icon"><Icon name={isCompare ? 'compare' : 'insights'} size={22} /></span><h3>Hasil akan ditautkan ke sumber</h3><p>Pilih studi di sisi kiri. Setiap sintesis akan menyertakan referensi dokumen dan halaman yang mendukungnya.</p></div> : busy ? <div className="loading-state"><span className="spinner" />Mengumpulkan bukti dari studi terpilih…</div> : result ? <>
            <div className="result-heading"><span className="eyebrow"><i className="eyebrow-dot" />SAVED INSIGHT · {result.citations.length} EVIDENCE</span><h2>{isCompare ? 'Perbandingan studi' : 'Insight lintas laporan'}</h2><p>{result.summary}</p></div>
            {result.findings.length > 0 && <div className="finding-block"><h3><span className="finding-marker" />Sintesis temuan</h3><p>{result.findings.map((finding) => finding.text).join('\n\n')}</p></div>}
            {result.conflicts.length > 0 ? <div className="conflict-block"><h3><span className="conflict-marker" />Temuan yang berpotensi bertentangan</h3>{result.conflicts.map((conflict, index) => <p key={index}>{conflict.text}</p>)}</div> : <div className="conflict-quiet">Tidak ada konflik temuan yang ditandai oleh model pada bukti terpilih.</div>}
            {result.limitations.length > 0 && <div className="limitation-block"><h3>Batas interpretasi</h3><ul>{result.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul></div>}
            <div className="comparison-citations"><h3>Evidence</h3>{result.citations.map((citation, index) => <a className="report-evidence-item" key={`${citation.chunkId}-${index}`} href={`${apiBase}/documents/${citation.documentId}/file#page=${citation.page}`} target="_blank" rel="noreferrer"><span className="citation-id">{index + 1}</span><span><strong>{citation.title}</strong><small>{citation.snippet}</small></span><small>Hlm. {citation.page} ↗</small></a>)}</div>
          </> : null}
        </section>
      </div>
      <section className="surface saved-insights-card"><div className="surface-header"><div><h2>Insight tersimpan</h2><p>Insight hanya tampil jika semua sumber masih dapat Anda akses.</p></div><a href="/insights" className="card-link">Semua insight <Icon name="arrow" size={13} /></a></div><div className="saved-insights-grid">{saved.length === 0 ? <div className="saved-insights-empty">Belum ada insight tersimpan untuk workspace ini.</div> : saved.slice(0, 3).map((item) => <button className="saved-insight-tile" key={item._id} onClick={() => setQuestion(item.title)}><span className="priority-tag">{item.insightType}</span><strong>{item.title}</strong><small>{item.sourceDocuments.length} sumber · {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(item.createdAt))}</small></button>)}</div></section>
    </>
  );
}
