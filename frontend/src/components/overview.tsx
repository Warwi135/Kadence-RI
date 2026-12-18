'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatDate } from '@/lib/api';
import type { DashboardOverview, ResearchDocument } from '@/lib/types';
import { Icon } from '@/components/icon';
import { useWorkspace } from '@/components/app-shell';
import { PageHeading } from '@/components/page-heading';

interface RecentInsight {
  _id: string;
  title: string;
  insightType: string;
  sourceDocuments: string[];
  createdAt: string;
}

export function Overview() {
  const { auth, workspace } = useWorkspace();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [recentInsights, setRecentInsights] = useState<RecentInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dashboardQuestion, setDashboardQuestion] = useState('Industri apa yang paling banyak tercatat?');
  const [dashboardAnswer, setDashboardAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');

  const load = useCallback(async () => {
    if (!workspace) return;
    try {
      setError('');
      const [dashboardResult, insightsResult] = await Promise.allSettled([
        apiRequest<DashboardOverview>(`/dashboard/overview?workspaceId=${workspace.id}`),
        apiRequest<{ items: RecentInsight[] }>(`/insights?workspaceId=${workspace.id}&limit=3`),
      ]);
      if (dashboardResult.status === 'rejected') throw dashboardResult.reason;
      setOverview(dashboardResult.value);
      setRecentInsights(insightsResult.status === 'fulfilled' ? insightsResult.value.items : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Ringkasan belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [workspace]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const metrics = overview?.metrics;
  const industry = overview?.charts.find((chart) => chart.id === 'industry')?.data ?? [];
  const timeline = overview?.charts.find((chart) => chart.id === 'timeline')?.data ?? [];
  const topics = overview?.charts.find((chart) => chart.id === 'topics')?.data ?? [];
  const firstName = auth?.user.name.split(' ')[0] ?? 'Peneliti';

  const askDashboard = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspace || !dashboardQuestion.trim()) return;
    setAsking(true);
    setAskError('');
    try {
      const response = await apiRequest<{ answer: string }>('/dashboard/ask', { method: 'POST', body: JSON.stringify({ workspaceId: workspace.id, question: dashboardQuestion.trim() }) });
      setDashboardAnswer(response.answer);
    } catch (reason) {
      setAskError(reason instanceof Error ? reason.message : 'Ringkasan belum dapat dibuat.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <>
      <PageHeading eyebrow="RESEARCH OVERVIEW" title="Overview" description="Pantau koleksi riset dan temukan langkah berikutnya dari knowledge base Anda." action={<button className="button button-secondary" onClick={() => void load()}><Icon name="clock" size={15} /> Perbarui data</button>} />
      <section className="overview-welcome">
        <div className="welcome-content">
          <span className="eyebrow"><i className="eyebrow-dot" />YOUR RESEARCH, IN CONTEXT</span>
          <h2>Selamat datang, {firstName}.</h2>
          <p>Semua laporan dalam {workspace?.name} berada dalam satu ruang kerja yang dapat dicari dan ditelusuri sumbernya.</p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <span className="art-node"><Icon name="documents" size={21} /></span><i className="art-connector" />
          <span className="art-node art-node-large"><Icon name="analyst" size={27} /><i className="welcome-pulse" /></span><i className="art-connector" />
          <span className="art-node"><Icon name="insights" size={21} /></span>
        </div>
      </section>
      {error && <div className="form-error" role="alert">{error}</div>}
      <section className="stats-grid" aria-label="Metrik workspace">
        <StatCard label="Total dokumen" value={metrics?.totalDocuments} helper="PDF dalam workspace" icon="documents" iconTone="" loading={loading} foot="Perpustakaan riset" />
        <StatCard label="Siap dianalisis" value={metrics?.readyDocuments} helper="Diproses dan terindeks" icon="check" iconTone="" loading={loading} foot="Evidence dapat dicari" />
        <StatCard label="Sedang diproses" value={metrics?.processingDocuments} helper="Tahap ingestion aktif" icon="clock" iconTone="orange" loading={loading} foot="Status diperbarui worker" />
        <StatCard label="Perlu ditinjau" value={metrics?.failedDocuments} helper="Pemrosesan gagal" icon="shield" iconTone="purple" loading={loading} foot="Lihat pesan pada library" />
      </section>
      <section className="dashboard-grid">
        <article className="surface chart-card">
          <div className="surface-header"><div><h2>Research timeline</h2><p>Jumlah laporan berdasarkan tahun yang tercatat.</p></div><span className="chart-legend"><i className="legend-key"><i className="legend-swatch" />Laporan</i></span></div>
          <div className="chart-area">{loading ? <div className="loading-state"><span className="spinner" />Memuat agregasi…</div> : <TimelineChart data={timeline} />}</div>
        </article>
        <div className="dashboard-side">
          <article className="surface coverage-card">
            <div className="surface-header"><div><h2>Cakupan industri</h2><p>Dari metadata dokumen tersedia.</p></div><a className="card-link" href="/explorer">Jelajahi <Icon name="arrow" size={13} /></a></div>
            <div className="surface-body"><Coverage data={industry} loading={loading} /></div>
          </article>
          <article className="surface topic-card">
            <div className="surface-header"><div><h2>Topik riset</h2><p>Frekuensi tags dari metadata unggahan.</p></div><span className="priority-tag">TOP 10</span></div>
            <div className="surface-body"><Topics data={topics} loading={loading} /></div>
          </article>
          <article className="surface activity-card">
            <div className="surface-header"><div><h2>Dokumen terbaru</h2><p>Aktivitas koleksi di workspace ini.</p></div><a className="card-link" href="/documents">Semua <Icon name="arrow" size={13} /></a></div>
            <div className="surface-body"><RecentDocuments data={overview?.recentDocuments ?? []} loading={loading} /></div>
          </article>
        </div>
      </section>
      <section className="surface dashboard-ask-card">
        <div className="surface-header"><div><h2>Ask Your Dashboard</h2><p>Ringkasan deterministik dari metadata yang tersedia.</p></div><span className="feature-card-icon"><Icon name="search" size={16} /></span></div>
        <form className="dashboard-ask-form" onSubmit={askDashboard}><input className="text-input" aria-label="Tanyakan dashboard" value={dashboardQuestion} onChange={(event) => setDashboardQuestion(event.target.value)} placeholder="Tanyakan jumlah, industri, metodologi, tahun, atau topik…" /><button className="button button-primary" type="submit" disabled={asking || !dashboardQuestion.trim()}>{asking ? 'Membaca metadata…' : 'Tanyakan'} <Icon name="arrow" size={14} /></button></form>
        {askError && <div className="form-error" role="alert">{askError}</div>}
        {dashboardAnswer && <div className="dashboard-ask-answer"><span><Icon name="shield" size={13} /> METADATA WORKSPACE</span><p>{dashboardAnswer}</p></div>}
        <p className="dashboard-ask-note">Pertanyaan tentang isi laporan sebaiknya diajukan lewat AI Analyst untuk mendapatkan evidence dan halaman sumber.</p>
      </section>
      <section className="surface saved-insights-card">
        <div className="surface-header"><div><h2>Insight terbaru</h2><p>Sintesis tersimpan dari laporan yang dapat Anda akses.</p></div><a href="/insights" className="card-link">Semua insight <Icon name="arrow" size={13} /></a></div>
        <div className="saved-insights-grid">{recentInsights.length === 0 ? <div className="saved-insights-empty">Belum ada insight tersimpan untuk workspace ini.</div> : recentInsights.map((item) => <a className="saved-insight-tile" href="/insights" key={item._id}><span className="priority-tag">{item.insightType}</span><strong>{item.title}</strong><small>{item.sourceDocuments.length} sumber · {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(item.createdAt))}</small></a>)}</div>
      </section>
      <section className="feature-grid">
        <FeatureLink title="Ajukan pertanyaan" description="Temukan jawaban yang dilengkapi bukti dan halaman sumber." href="/chat" icon="analyst" priority="P0" />
        <FeatureLink title="Bandingkan studi" description="Sintesis lintas laporan dengan konteks metode dan sampel." href="/compare" icon="compare" priority="P1" />
        <FeatureLink title="Siapkan research brief" description="Susun draft berbasis bukti untuk ditinjau tim riset." href="/reports" icon="reports" priority="P1" />
      </section>
    </>
  );
}

function StatCard({ label, value, helper, icon, iconTone, loading, foot }: { label: string; value?: number; helper: string; icon: string; iconTone: string; loading: boolean; foot: string }) {
  return (
    <article className="stat-card">
      <div className="stat-topline"><span>{label}</span><span className={`stat-icon ${iconTone}`}><Icon name={icon} size={15} /></span></div>
      <div className="stat-value-row"><strong className="stat-value">{loading ? '—' : value ?? 0}</strong><span className="stat-helper">{helper}</span></div>
      <div className="stat-foot"><span className="stat-trend">•</span>{foot}</div>
    </article>
  );
}

function TimelineChart({ data }: { data: Array<{ label: string; value: number }> }) {
  if (data.length === 0) return <div className="chart-empty">Belum ada metadata tahun untuk ditampilkan.</div>;
  const width = 640;
  const height = 210;
  const left = 35;
  const right = 20;
  const top = 13;
  const bottom = 28;
  const max = Math.max(1, ...data.map((item) => item.value));
  const barWidth = Math.min(42, Math.max(15, (width - left - right) / data.length * .52));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Jumlah riset per tahun">
      {[0, 1, 2, 3].map((line) => {
        const y = top + (height - top - bottom) * line / 3;
        return <g key={line}><line className="chart-gridline" x1={left} x2={width - right} y1={y} y2={y} /><text className="chart-label" x={left - 9} y={y + 3} textAnchor="end">{Math.round(max * (1 - line / 3))}</text></g>;
      })}
      <defs><linearGradient id="chartBar" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2d9b8c" /><stop offset="100%" stopColor="#7cc6b3" /></linearGradient></defs>
      {data.map((item, index) => {
        const step = (width - left - right) / data.length;
        const x = left + step * index + (step - barWidth) / 2;
        const barHeight = Math.max(4, (height - top - bottom) * item.value / max);
        return <g key={item.label}><rect className={index % 3 === 2 ? 'chart-bar-soft' : 'chart-bar'} x={x} y={height - bottom - barHeight} width={barWidth} height={barHeight} rx="5" /><text className="chart-label" x={x + barWidth / 2} y={height - 8} textAnchor="middle">{item.label}</text></g>;
      })}
    </svg>
  );
}

function Coverage({ data, loading }: { data: Array<{ label: string; value: number }>; loading: boolean }) {
  if (loading) return <div className="loading-state"><span className="spinner" />Menyiapkan ringkasan…</div>;
  if (data.length === 0) return <div className="empty-state"><div><span className="empty-state-icon"><Icon name="explorer" size={19} /></span><h3>Belum ada data industri</h3><p>Tambahkan metadata industri saat mengunggah laporan.</p></div></div>;
  const max = Math.max(...data.map((item) => item.value));
  return <div className="coverage-list">{data.slice(0, 5).map((item) => <div className="coverage-row" key={item.label}><strong>{item.label}</strong><span className="coverage-track"><span className="coverage-fill" style={{ width: `${Math.max(8, item.value / max * 100)}%` }} /></span><span className="coverage-count">{item.value}</span></div>)}</div>;
}

function RecentDocuments({ data, loading }: { data: ResearchDocument[]; loading: boolean }) {
  if (loading) return <div className="loading-state"><span className="spinner" />Memuat dokumen…</div>;
  if (data.length === 0) return <div className="empty-state"><div><span className="empty-state-icon"><Icon name="documents" size={18} /></span><h3>Mulai dengan laporan pertama</h3><p>Unggah PDF riset untuk membuat knowledge base dapat dicari.</p><a className="card-link" href="/documents">Buka research library <Icon name="arrow" size={13} /></a></div></div>;
  return <div className="activity-list">{data.map((document) => <div className="activity-item" key={document._id}><span className="activity-icon"><Icon name="documents" size={14} /></span><div className="activity-copy"><strong>{document.title}</strong><small>{document.industry || 'Industri belum diisi'}{document.year ? ` · ${document.year}` : ''} · {formatDate(document.updatedAt)}</small></div><StatusPill status={document.status} /></div>)}</div>;
}

function Topics({ data, loading }: { data: Array<{ label: string; value: number }>; loading: boolean }) {
  if (loading) return <div className="loading-state"><span className="spinner" />Menghitung topik…</div>;
  if (!data.length) return <div className="empty-mini">Tambahkan tags pada metadata dokumen untuk melihat topik teratas.</div>;
  return <div className="topic-list">{data.slice(0, 7).map((item, index) => <div className="topic-row" key={item.label}><span className="topic-rank">{String(index + 1).padStart(2, '0')}</span><strong>{item.label}</strong><span>{item.value}</span></div>)}</div>;
}

export function StatusPill({ status }: { status: string }) {
  const label: Record<string, string> = { READY: 'Ready', PROCESSING: 'Processing', UPLOADED: 'Queued', FAILED: 'Failed', DELETED: 'Deleted' };
  return <span className={`status-pill status-${status.toLowerCase()}`}>{label[status] ?? status}</span>;
}

function FeatureLink({ title, description, href, icon, priority }: { title: string; description: string; href: string; icon: string; priority: string }) {
  return <article className="surface feature-card"><div className="feature-card-top"><span className="feature-card-icon"><Icon name={icon} size={16} /></span><span className="priority-tag">{priority}</span></div><h3>{title}</h3><p>{description}</p><a className="quiet-link" href={href}>Buka modul <Icon name="arrow" size={13} /></a></article>;
}
