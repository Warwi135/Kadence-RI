'use client';

import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { apiBase, apiRequest, formatDate } from '@/lib/api';
import type { ResearchDocument } from '@/lib/types';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/page-heading';
import { StatusPill } from '@/components/overview';
import { useWorkspace } from '@/components/app-shell';

interface DocumentListResponse {
  items: ResearchDocument[];
  pagination: { page: number; limit: number; total: number };
}

interface RelatedDocument extends ResearchDocument {
  relatedScore: number;
  relatedBy: string[];
}

export function DocumentsLibrary({ explorer = false }: { explorer?: boolean }) {
  const { workspace, auth } = useWorkspace();
  const [items, setItems] = useState<ResearchDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [industry, setIndustry] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [relatedOpenId, setRelatedOpenId] = useState<string | null>(null);
  const [relatedByDocument, setRelatedByDocument] = useState<Record<string, RelatedDocument[]>>({});
  const [relatedLoadingId, setRelatedLoadingId] = useState<string | null>(null);
  const [relatedError, setRelatedError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const canUpload = auth?.user.role !== 'VIEWER' && workspace?.role !== 'VIEWER';
  const pageCount = useMemo(() => Math.max(1, Math.ceil(total / 20)), [total]);

  const loadDocuments = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ workspaceId: workspace.id, page: String(page), limit: '20', sort: 'updatedAt', order: 'desc' });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (industry) params.set('industry', industry);
      const result = await apiRequest<DocumentListResponse>(`/documents?${params.toString()}`);
      setItems(result.items);
      setTotal(result.pagination.total);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Dokumen belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [workspace, page, search, status, industry]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadDocuments(), search ? 230 : 0);
    return () => window.clearTimeout(timer);
  }, [loadDocuments, search]);

  useEffect(() => {
    if (!items.some((item) => item.status === 'UPLOADED' || item.status === 'PROCESSING')) return;
    const timer = window.setInterval(() => void loadDocuments(), 5000);
    return () => window.clearInterval(timer);
  }, [items, loadDocuments]);

  const handleDelete = async (document: ResearchDocument) => {
    if (!window.confirm(`Hapus “${document.title}” dari workspace? Dokumen akan dikeluarkan dari pencarian.`)) return;
    try {
      await apiRequest(`/documents/${document._id}`, { method: 'DELETE', body: '{}' });
      await loadDocuments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Dokumen belum dapat dihapus.');
    }
  };

  const toggleRelated = async (documentId: string) => {
    if (relatedOpenId === documentId) {
      setRelatedOpenId(null);
      return;
    }
    setRelatedOpenId(documentId);
    setRelatedError('');
    if (relatedByDocument[documentId]) return;
    setRelatedLoadingId(documentId);
    try {
      const result = await apiRequest<{ items: RelatedDocument[] }>(`/documents/${documentId}/related`);
      setRelatedByDocument((current) => ({ ...current, [documentId]: result.items }));
    } catch (reason) {
      setRelatedError(reason instanceof Error ? reason.message : 'Dokumen terkait belum dapat dimuat.');
    } finally {
      setRelatedLoadingId(null);
    }
  };

  return (
    <>
      <PageHeading
        eyebrow={explorer ? 'RESEARCH EXPLORER' : 'KNOWLEDGE BASE'}
        title={explorer ? 'Research Explorer' : 'Research Library'}
        description={explorer ? 'Jelajahi laporan berdasarkan metadata dan status ingestion yang tercatat.' : 'Kelola laporan, pantau proses indexing, dan buka sumber PDF dengan aman.'}
        action={canUpload && <button className="button button-primary" onClick={() => setUploadOpen(true)}><Icon name="upload" size={16} /> Unggah laporan</button>}
      />
      {error && <div className="form-error page-error" role="alert">{error}</div>}
      <section className="surface library-surface">
        <div className="toolbar">
          <label className="toolbar-search"><Icon name="search" size={14} /><input aria-label="Cari dokumen" placeholder="Cari judul, nama file, atau tag" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
          <select className="select-input" aria-label="Filter status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">Semua status</option><option value="READY">Ready</option><option value="PROCESSING">Processing</option><option value="UPLOADED">Queued</option><option value="FAILED">Failed</option></select>
          <select className="select-input" aria-label="Filter industri" value={industry} onChange={(event) => { setIndustry(event.target.value); setPage(1); }}><option value="">Semua industri</option>{Array.from(new Set(items.map((item) => item.industry).filter(Boolean))).sort().map((value) => <option key={value} value={value}>{value}</option>)}</select>
          <span className="quiet-link"><Icon name="shield" size={13} /> {total} dokumen berizin</span>
        </div>
        <div className="table-wrap">
          <table className="document-table">
            <thead><tr><th>Dokumen</th><th>Industri / tahun</th><th>Metodologi</th><th>Status indexing</th><th>Klasifikasi</th><th>Terakhir diperbarui</th><th><span className="sr-only">Aksi</span></th></tr></thead>
            <tbody>
              {loading && items.length === 0 ? <tr><td colSpan={7}><div className="loading-state"><span className="spinner" />Memuat research library…</div></td></tr> : null}
              {!loading && items.length === 0 ? <tr><td colSpan={7}><div className="empty-state"><div><span className="empty-state-icon"><Icon name="documents" size={19} /></span><h3>{search || status || industry ? 'Tidak ada dokumen yang cocok' : 'Research library masih kosong'}</h3><p>{search || status || industry ? 'Ubah filter atau kata kunci pencarian.' : 'Unggah laporan PDF untuk mulai membangun knowledge base.'}</p>{canUpload && !search && !status && !industry && <button className="button button-secondary" style={{ marginTop: 13 }} onClick={() => setUploadOpen(true)}><Icon name="upload" size={14} /> Unggah laporan pertama</button>}</div></div></td></tr> : null}
              {items.map((document) => (
                <Fragment key={document._id}>
                  <tr>
                    <td><div className="document-name-cell"><span className="pdf-icon">PDF</span><span className="document-title-copy"><strong title={document.title}>{document.title}</strong><small title={document.fileName}>{document.fileName}</small></span></div></td>
                    <td>{document.industry || '—'}{document.year ? <small className="table-subtext">{document.year}</small> : null}</td>
                    <td>{document.methodology || '—'}<span className="tag-list">{document.tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</span></td>
                    <td className="processing-cell"><StatusPill status={document.status} />{document.status === 'PROCESSING' || document.status === 'UPLOADED' ? <div className="progress-line"><span style={{ width: `${document.processingProgress}%` }} /></div> : null}{document.status === 'FAILED' && document.errorMessage ? <div className="table-error" title={document.errorMessage}>{document.errorMessage}</div> : null}</td>
                    <td><span className={`classification-tag classification-${document.classification.toLowerCase()}`}>{classificationLabel(document.classification)}</span></td>
                    <td>{formatDate(document.updatedAt)}</td>
                    <td><div className="row-actions"><button className="table-action" onClick={() => void toggleRelated(document._id)} aria-expanded={relatedOpenId === document._id}><Icon name="search" size={13} /> Terkait</button><a className="table-action" href={`${apiBase}/documents/${document._id}/file#page=1`} target="_blank" rel="noreferrer" aria-label={`Buka PDF ${document.title}`}><Icon name="explorer" size={13} /> Lihat</a>{canUpload && <button className="table-icon-action" onClick={() => void handleDelete(document)} aria-label={`Hapus ${document.title}`}><Icon name="close" size={14} /></button>}</div></td>
                  </tr>
                  {relatedOpenId === document._id && <tr><td colSpan={7}><div className="related-documents-panel"><strong>Dokumen terkait</strong><small>Dicocokkan dari metadata industri, metodologi, tags, dan tahun yang berdekatan.</small>{relatedLoadingId === document._id ? <div className="loading-state"><span className="spinner" />Mencari dokumen…</div> : relatedError ? <div className="form-error" role="alert">{relatedError}</div> : (relatedByDocument[document._id] ?? []).length ? <div className="related-documents-list">{relatedByDocument[document._id].map((related) => <div className="related-document-item" key={related._id}><span><strong>{related.title}</strong><small>{related.industry || 'Industri belum diisi'}{related.year ? ` · ${related.year}` : ''} · {related.relatedBy.join(' · ')}</small></span><a className="card-link" href={`${apiBase}/documents/${related._id}/file#page=1`} target="_blank" rel="noreferrer">Buka PDF <Icon name="arrow" size={13} /></a></div>)}</div> : <div className="empty-mini">Belum ada dokumen siap dengan metadata yang cukup mirip.</div>}</div></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer"><span>Menampilkan {items.length ? (page - 1) * 20 + 1 : 0}–{Math.min(page * 20, total)} dari {total} dokumen</span><div className="pager"><button aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}><Icon name="chevron" size={13} style={{ transform: 'rotate(180deg)' }} /></button><span>{page} / {pageCount}</span><button aria-label="Halaman selanjutnya" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}><Icon name="chevron" size={13} /></button></div></div>
      </section>
      {uploadOpen && <UploadDialog workspaceId={workspace?.id ?? ''} canRestrictAccess={auth?.user.role === 'ADMIN' || workspace?.role === 'ADMIN'} onClose={() => setUploadOpen(false)} onUploaded={() => { setPage(1); setSearch(''); void loadDocuments(); }} />}
    </>
  );
}

function UploadDialog({ workspaceId, canRestrictAccess, onClose, onUploaded }: { workspaceId: string; canRestrictAccess: boolean; onClose: () => void; onUploaded: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [industry, setIndustry] = useState('');
  const [year, setYear] = useState('');
  const [methodology, setMethodology] = useState('');
  const [tags, setTags] = useState('');
  const [classification, setClassification] = useState('INTERNAL');
  const [workspaceMembers, setWorkspaceMembers] = useState<Array<{ userId: string; name: string; email: string; status: string; accountStatus: string }>>([]);
  const [accessUserIds, setAccessUserIds] = useState<string[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canRestrictAccess) return;
    const timer = window.setTimeout(() => {
      setMembersLoading(true);
      void apiRequest<{ items: Array<{ userId: string; name: string; email: string; status: string; accountStatus: string }> }>(`/workspaces/${workspaceId}/members`)
        .then((result) => {
          const activeMembers = result.items.filter((member) => member.status === 'ACTIVE' && member.accountStatus === 'ACTIVE');
          setWorkspaceMembers(activeMembers);
          if (!activeMembers.length) setMembersError('Daftar anggota aktif kosong; verifikasi akses workspace sebelum mengunggah.');
        })
        .catch((reason: unknown) => setMembersError(reason instanceof Error ? reason.message : 'Daftar anggota belum dapat dimuat.'))
        .finally(() => setMembersLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [workspaceId, canRestrictAccess]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) { setError('Pilih satu berkas PDF terlebih dahulu.'); return; }
    if (canRestrictAccess && (membersLoading || membersError)) { setError(membersError || 'Tunggu sampai daftar anggota selesai dimuat.'); return; }
    if (file.size > 50 * 1024 * 1024) { setError('Ukuran berkas melebihi batas 50 MB.'); return; }
    if (!accepted) { setError('Konfirmasi klasifikasi dan kebijakan data sebelum mengunggah.'); return; }
    setBusy(true);
    setError('');
    const form = new FormData();
    form.set('file', file);
    form.set('title', title.trim() || file.name.replace(/\.pdf$/i, ''));
    form.set('industry', industry.trim());
    if (year) form.set('year', year);
    form.set('methodology', methodology.trim());
    form.set('tags', JSON.stringify(tags.split(',').map((tag) => tag.trim()).filter(Boolean)));
    form.set('workspaceId', workspaceId);
    form.set('classification', classification);
    if (accessUserIds.length) form.set('accessUserIds', JSON.stringify(accessUserIds));
    try {
      await apiRequest('/documents/upload', { method: 'POST', body: form });
      onUploaded();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unggahan belum dapat diproses.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="upload-title">
        <div className="modal-header"><div><span className="eyebrow"><i className="eyebrow-dot" />RESEARCH LIBRARY</span><h2 id="upload-title">Unggah laporan riset</h2><p>Metadata membantu tim menemukan studi dan memahami konteksnya.</p></div><button className="modal-close" aria-label="Tutup dialog" onClick={onClose}><Icon name="close" size={15} /></button></div>
        <form onSubmit={submit}>
          <label className="upload-dropzone"><input type="file" accept="application/pdf,.pdf" onChange={(event) => { const nextFile = event.target.files?.[0] ?? null; setFile(nextFile); if (nextFile && !title) setTitle(nextFile.name.replace(/\.pdf$/i, '')); }} /><span><Icon name="upload" size={22} /><strong>{file?.name ?? 'Klik untuk memilih PDF'}</strong><small>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · PDF` : 'PDF saja · maksimal 50 MB dan 500 halaman'}</small></span></label>
          <div className="form-grid" style={{ marginTop: 15 }}>
            <label className="form-field full"><span className="field-label">Judul laporan</span><input className="text-input" required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Indonesia Consumer Outlook" /></label>
            <label className="form-field"><span className="field-label">Industri</span><input className="text-input" maxLength={120} value={industry} onChange={(event) => setIndustry(event.target.value)} placeholder="Contoh: Retail" /></label>
            <label className="form-field"><span className="field-label">Tahun penelitian</span><input className="text-input" type="number" min="1900" max={new Date().getFullYear() + 2} value={year} onChange={(event) => setYear(event.target.value)} placeholder="2026" /></label>
            <label className="form-field"><span className="field-label">Metodologi</span><input className="text-input" maxLength={160} value={methodology} onChange={(event) => setMethodology(event.target.value)} placeholder="Contoh: Survei kuantitatif" /></label>
            <label className="form-field"><span className="field-label">Klasifikasi</span><select className="text-input" value={classification} onChange={(event) => setClassification(event.target.value)}><option value="PUBLIC">Public</option><option value="INTERNAL">Internal</option><option value="CONFIDENTIAL">Confidential</option><option value="HIGHLY_CONFIDENTIAL">Highly confidential</option></select></label>
            <label className="form-field full"><span className="field-label">Tags <span className="field-note">pisahkan dengan koma</span></span><input className="text-input" maxLength={800} value={tags} onChange={(event) => setTags(event.target.value)} placeholder="consumer, 2026, brand" /></label>
            {canRestrictAccess && <div className="form-field full"><span className="field-label">Akses dokumen <span className="field-note">tanpa pilihan, semua anggota workspace dapat membuka</span></span><div className="member-access-options">{membersLoading ? <div className="loading-state"><span className="spinner" />Memuat anggota…</div> : membersError ? <div className="form-error" role="alert">{membersError}</div> : workspaceMembers.map((member) => <label className="check-row" key={member.userId}><input type="checkbox" checked={accessUserIds.includes(member.userId)} onChange={() => setAccessUserIds((current) => current.includes(member.userId) ? current.filter((id) => id !== member.userId) : [...current, member.userId])} /><span>{member.name} <small>{member.email}</small></span></label>)}</div><small className="field-note">Pengunggah akan tetap mendapat akses. Daftar akses dapat membatasi visibilitas di library dan hasil retrieval.</small></div>}
            <label className="check-row form-field full"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /><span>Saya berwenang menyimpan berkas ini di workspace dan telah memeriksa klasifikasi serta izin pemrosesannya.</span></label>
          </div>
          {error && <div className="form-error" style={{ marginTop: 12 }} role="alert">{error}</div>}
          <div className="modal-actions"><button className="button button-secondary" type="button" disabled={busy} onClick={onClose}>Batal</button><button className="button button-primary" type="submit" disabled={busy || (canRestrictAccess && (membersLoading || Boolean(membersError)))}>{busy ? 'Mengirim ke antrean…' : 'Unggah dan proses'} {!busy && <Icon name="arrow" size={15} />}</button></div>
        </form>
      </section>
    </div>
  );
}

const classificationLabel = (value: string): string => ({ PUBLIC: 'Public', INTERNAL: 'Internal', CONFIDENTIAL: 'Confidential', HIGHLY_CONFIDENTIAL: 'Highly confidential' }[value] ?? value);
