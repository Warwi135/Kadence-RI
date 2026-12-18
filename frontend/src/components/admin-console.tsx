'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/api';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/page-heading';
import { useWorkspace } from '@/components/app-shell';

interface ProviderPolicy {
  generation: { provider: string; model: string };
  embedding: { provider: string; model: string };
  externalProvider: { name: string; configured: boolean; allowedClassifications: string[]; blockedClassifications: string[] };
  localProvider: { name: string; baseUrl: string };
}

interface AuditRecord {
  _id: string;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadataRedacted: Record<string, string | number | boolean | null>;
  createdAt: string;
}

interface HealthResult {
  status: string;
  timestamp: string;
  checks: Array<{ name: string; ok: boolean }>;
}

interface WorkspaceMember {
  userId: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'RESEARCHER' | 'VIEWER';
  status: 'ACTIVE' | 'DISABLED';
  joinedAt: string;
}

export function AdminConsole() {
  const { workspace, auth } = useWorkspace();
  const [policy, setPolicy] = useState<ProviderPolicy | null>(null);
  const [audit, setAudit] = useState<AuditRecord[]>([]);
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<WorkspaceMember['role']>('RESEARCHER');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const isAdmin = auth?.user.role === 'ADMIN' || workspace?.role === 'ADMIN';

  const load = useCallback(async () => {
    if (!workspace || !isAdmin) return;
    setLoading(true);
    try {
      const [policyResult, auditResult, healthResult, memberResult] = await Promise.all([
        apiRequest<{ policy: ProviderPolicy }>(`/admin/provider-policy?workspaceId=${workspace.id}`),
        apiRequest<{ items: AuditRecord[] }>(`/admin/audit-logs?workspaceId=${workspace.id}&limit=50`),
        apiRequest<HealthResult>('/health'),
        apiRequest<{ items: WorkspaceMember[] }>(`/workspaces/${workspace.id}/members`),
      ]);
      setPolicy(policyResult.policy);
      setAudit(auditResult.items);
      setHealth(healthResult);
      setMembers(memberResult.items);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Admin Console belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [workspace, isAdmin]);

  const addMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspace || !memberEmail.trim()) return;
    setMemberBusy(true);
    setMemberError('');
    try {
      await apiRequest(`/workspaces/${workspace.id}/members`, { method: 'POST', body: JSON.stringify({ email: memberEmail.trim(), role: memberRole }) });
      setMemberEmail('');
      await load();
    } catch (reason) {
      setMemberError(reason instanceof Error ? reason.message : 'Anggota belum dapat ditambahkan.');
    } finally {
      setMemberBusy(false);
    }
  };

  const updateMember = async (member: WorkspaceMember, update: { role?: WorkspaceMember['role']; status?: WorkspaceMember['status'] }) => {
    if (!workspace) return;
    setMemberBusy(true);
    setMemberError('');
    try {
      await apiRequest(`/workspaces/${workspace.id}/members/${member.userId}`, { method: 'PATCH', body: JSON.stringify(update) });
      await load();
    } catch (reason) {
      setMemberError(reason instanceof Error ? reason.message : 'Anggota belum dapat diperbarui.');
    } finally {
      setMemberBusy(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  if (!isAdmin) return <main className="admin-denied"><span className="feature-card-icon"><Icon name="shield" size={20} /></span><h2>Akses admin diperlukan</h2><p>Gunakan akun admin workspace untuk melihat kebijakan provider dan audit aktivitas.</p></main>;

  return (
    <>
      <PageHeading eyebrow="ACCESS, PROVIDERS &amp; ACTIVITY" title="Admin Console" description="Pantau layanan lokal, lihat batas pemrosesan provider, dan telusuri audit aktivitas workspace." action={<button className="button button-secondary" onClick={() => void load()}><Icon name="clock" size={14} /> Segarkan</button>} />
      {error && <div className="form-error page-error" role="alert">{error}</div>}
      <div className="admin-overview-grid">
        <section className="surface admin-policy-card">
          <div className="surface-header"><div><h2>Kebijakan provider</h2><p>Secret tidak ditampilkan di halaman ini.</p></div><span className="feature-card-icon"><Icon name="shield" size={16} /></span></div>
          {loading && !policy ? <div className="loading-state"><span className="spinner" />Memeriksa konfigurasi…</div> : policy ? <div className="admin-policy-body">
            <div className="admin-policy-provider"><span className="policy-provider-icon"><Icon name="analyst" size={16} /></span><div><small>Generation</small><strong>{policy.generation.provider} · {policy.generation.model}</strong></div><span className="system-state">aktif</span></div>
            <div className="admin-policy-provider"><span className="policy-provider-icon"><Icon name="explorer" size={16} /></span><div><small>Embedding</small><strong>{policy.embedding.provider} · {policy.embedding.model}</strong></div><span className="system-state">aktif</span></div>
            <div className="admin-policy-block"><div><strong>Provider lokal</strong><small>{policy.localProvider.name} · {policy.localProvider.baseUrl}</small></div><span className="classification-tag classification-internal">Lokal</span></div>
            <div className="admin-policy-block"><div><strong>Gemini eksternal</strong><small>{policy.externalProvider.configured ? 'Kunci tersedia di environment server.' : 'Isi GEMINI_API_KEY di .env dan set LLM_PROVIDER=gemini, lalu mulai ulang backend dan worker.'}</small></div><span className={`classification-tag${policy.externalProvider.configured ? ' classification-public' : ' classification-blocked'}`}>{policy.externalProvider.configured ? 'Terkonfigurasi' : 'Butuh API key'}</span></div>
        <div className="classification-policy"><span>Klasifikasi yang dapat dikirim</span><div>{policy.externalProvider.allowedClassifications.length ? policy.externalProvider.allowedClassifications.map((item) => <span className="classification-tag classification-public" key={item}>{item}</span>) : <strong>Tidak ada</strong>}</div><small>CONFIDENTIAL dan HIGHLY_CONFIDENTIAL diblokir secara permanen dari provider eksternal.</small></div>
          </div> : <div className="empty-mini">Ringkasan provider belum tersedia.</div>}
        </section>
        <section className="surface admin-health-card">
          <div className="surface-header"><div><h2>Kesehatan layanan</h2><p>Status dependency pada saat halaman dimuat.</p></div><span className={`health-overall${health?.status === 'ok' ? ' healthy' : ''}`}>{health?.status ?? '—'}</span></div>
          <div className="surface-body">{health?.checks.map((check) => <div className="system-check" key={check.name}><span>{healthName(check.name)}</span><span className={`system-state${check.ok ? '' : ' off'}`}>{check.ok ? 'tersedia' : 'perlu perhatian'}</span></div>)}{health && <div className="health-updated">Diperiksa {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(health.timestamp))}</div>}{!health && loading && <div className="loading-state"><span className="spinner" />Memeriksa layanan…</div>}</div>
        </section>
      </div>
      <section className="surface admin-members-card">
        <div className="surface-header"><div><h2>Anggota workspace</h2><p>Tambahkan akun aktif dan atur role atau status akses.</p></div><span className="priority-tag">{members.length} ANGGOTA</span></div>
        <form className="admin-member-form" onSubmit={addMember}><input className="text-input" type="email" required maxLength={254} aria-label="Email anggota" placeholder="nama@perusahaan.com" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} /><select className="select-input" aria-label="Role anggota baru" value={memberRole} onChange={(event) => setMemberRole(event.target.value as WorkspaceMember['role'])}><option value="ADMIN">Admin</option><option value="RESEARCHER">Researcher</option><option value="VIEWER">Viewer</option></select><button className="button button-primary" type="submit" disabled={memberBusy || !memberEmail.trim()}>{memberBusy ? 'Menyimpan…' : 'Tambah anggota'} <Icon name="arrow" size={14} /></button></form>
        {memberError && <div className="form-error" role="alert">{memberError}</div>}
        <div className="admin-members-list">{members.map((member) => <div className="admin-member-row" key={member.userId}><span className="admin-member-copy"><strong>{member.name}</strong><small>{member.email} · Bergabung {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(member.joinedAt))}</small></span><select className="select-input" aria-label={`Role ${member.name}`} value={member.role} disabled={memberBusy || member.status === 'DISABLED'} onChange={(event) => void updateMember(member, { role: event.target.value as WorkspaceMember['role'] })}><option value="ADMIN">Admin</option><option value="RESEARCHER">Researcher</option><option value="VIEWER">Viewer</option></select><span className={`classification-tag${member.status === 'ACTIVE' ? ' classification-public' : ' classification-blocked'}`}>{member.status === 'ACTIVE' ? 'Aktif' : 'Dinonaktifkan'}</span><button className="button button-secondary" type="button" disabled={memberBusy} onClick={() => void updateMember(member, { status: member.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}>{member.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}</button></div>)}</div>
        <p className="admin-members-note">Penambahan hanya mengaktifkan akun yang sudah terdaftar. Workspace harus selalu memiliki setidaknya satu admin aktif.</p>
      </section>
      <section className="surface admin-audit-card">
        <div className="surface-header"><div><h2>Audit aktivitas</h2><p>{audit.length} peristiwa terbaru · metadata sensitif telah dibatasi.</p></div><span className="priority-tag">WORKSPACE</span></div>
        <div className="admin-audit-table"><div className="admin-audit-head"><span>Waktu</span><span>Aktivitas</span><span>Resource</span><span>Metadata aman</span></div>{audit.length === 0 ? <div className="empty-mini">Belum ada aktivitas tercatat pada workspace ini.</div> : audit.map((item) => <div className="admin-audit-row" key={item._id}><span>{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.createdAt))}</span><strong>{item.action}</strong><span>{item.resourceType}{item.resourceId ? ` · ${item.resourceId.slice(-8)}` : ''}</span><small>{safeMetadata(item.metadataRedacted)}</small></div>)}</div>
      </section>
      <div className="notice-banner admin-notice"><Icon name="shield" size={14} /><span>Kebijakan saat ini membaca klasifikasi dokumen sebelum pemanggilan provider. Penggunaan laporan nyata tetap mengikuti persetujuan retensi dan data residency organisasi.</span></div>
    </>
  );
}

const healthName = (name: string): string => ({ mongodb: 'MongoDB', redis: 'Redis', qdrant: 'Qdrant', documentProcessor: 'Document Processor' }[name] ?? name);
const safeMetadata = (metadata: AuditRecord['metadataRedacted']): string => Object.entries(metadata).map(([key, value]) => `${key}: ${String(value)}`).join(' · ') || '—';
