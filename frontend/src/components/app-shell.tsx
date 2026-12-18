'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiRequest, ApiError } from '@/lib/api';
import type { AuthContext, WorkspaceSummary } from '@/lib/types';
import { Icon } from '@/components/icon';

interface WorkspaceState {
  auth: AuthContext | null;
  workspace: WorkspaceSummary | null;
  setWorkspaceId: (id: string) => void;
  refreshAuth: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);

const primaryNavigation = [
  { label: 'Overview', href: '/', icon: 'overview' },
  { label: 'Research Library', href: '/documents', icon: 'documents' },
  { label: 'AI Analyst', href: '/chat', icon: 'analyst' },
  { label: 'Research Explorer', href: '/explorer', icon: 'explorer' },
];

const intelligenceNavigation = [
  { label: 'Compare Studies', href: '/compare', icon: 'compare' },
  { label: 'Insight Discovery', href: '/insights', icon: 'insights' },
  { label: 'Report Studio', href: '/reports', icon: 'reports' },
  { label: 'Evaluation Lab', href: '/evaluation', icon: 'evaluation' },
];

export function useWorkspace(): WorkspaceState {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used inside AppShell');
  return context;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [auth, setAuth] = useState<AuthContext | null>(null);
  const [workspaceId, setWorkspaceIdState] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const refreshAuth = async () => {
    const result = await apiRequest<AuthContext>('/auth/me');
    setAuth(result);
    setWorkspaceIdState((current) => result.workspaces.some((workspace) => workspace.id === current) ? current : result.workspaces[0]?.id ?? '');
  };

  useEffect(() => {
    if (pathname === '/login') return;
    let active = true;
    apiRequest<AuthContext>('/auth/me')
      .then((result) => {
        if (!active) return;
        setAuth(result);
        setWorkspaceIdState((current) => result.workspaces.some((workspace) => workspace.id === current) ? current : result.workspaces[0]?.id ?? '');
        setLoadError(result.workspaces.length === 0 ? 'Akun ini belum memiliki workspace aktif.' : '');
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          router.replace('/login');
          return;
        }
        setLoadError(error instanceof Error ? error.message : 'Layanan belum dapat dijangkau.');
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [pathname, router]);

  const workspace = useMemo(() => auth?.workspaces.find((item) => item.id === workspaceId) ?? null, [auth, workspaceId]);
  const value = useMemo<WorkspaceState>(() => ({ auth, workspace, setWorkspaceId: setWorkspaceIdState, refreshAuth }), [auth, workspace]);

  if (pathname === '/login') return <>{children}</>;
  if (loading) return <div className="boot-screen"><div className="brand-mark brand-mark-large">K</div><div className="boot-copy"><strong>Kadence Intelligence</strong><span>Menyiapkan workspace riset…</span></div><div className="boot-loader" /></div>;
  if (!auth || !workspace) {
    return (
      <main className="connection-screen">
        <div className="brand-mark brand-mark-large">K</div>
        <span className="eyebrow">KADENCE RESEARCH INTELLIGENCE HUB</span>
        <h1>Workspace belum siap</h1>
        <p>{loadError || 'Pastikan API dan akun bootstrap sudah tersedia, lalu coba kembali.'}</p>
        <button className="button button-primary" onClick={() => window.location.reload()}>Coba lagi <Icon name="arrow" size={16} /></button>
        <button className="quiet-link" onClick={() => router.replace('/login')}>Kembali ke halaman masuk</button>
      </main>
    );
  }

  const navigation = (items: typeof primaryNavigation) => items.map((item) => {
    const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
    return (
      <Link className={`nav-link${active ? ' active' : ''}`} href={item.href} key={item.href} onClick={() => setMobileOpen(false)}>
        <Icon name={item.icon} size={18} />
        <span>{item.label}</span>
        {active && <span className="nav-active-dot" />}
      </Link>
    );
  });

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: '{}' });
    } finally {
      setAuth(null);
      router.replace('/login');
    }
  };

  return (
    <WorkspaceContext.Provider value={value}>
      <div className="app-frame">
        <aside className={`sidebar${mobileOpen ? ' sidebar-open' : ''}`}>
          <Link className="brand-lockup" href="/" aria-label="Kadence Intelligence home">
            <span className="brand-mark">K</span>
            <span className="brand-wordmark"><strong>kadence</strong><small>RESEARCH INTELLIGENCE</small></span>
          </Link>
          <div className="sidebar-workspace-label">WORKSPACE</div>
          <label className="workspace-switcher">
            <span className="workspace-avatar">{workspace.name.slice(0, 1).toUpperCase()}</span>
            <span className="workspace-copy"><strong>{workspace.name}</strong><small>{workspace.role.toLowerCase()}</small></span>
            <span className="switch-caret">⌄</span>
            <select aria-label="Pilih workspace" value={workspace.id} onChange={(event) => setWorkspaceIdState(event.target.value)}>
              {auth.workspaces.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
          </label>
          <nav className="sidebar-nav" aria-label="Navigasi utama">
            <div className="nav-section-title">WORKSPACE</div>
            {navigation(primaryNavigation)}
            <div className="nav-section-title nav-section-spaced">INTELLIGENCE</div>
            {navigation(intelligenceNavigation)}
            {(auth.user.role === 'ADMIN' || workspace.role === 'ADMIN') && <>
              <div className="nav-section-title nav-section-spaced">GOVERNANCE</div>
              <Link className={`nav-link${pathname.startsWith('/admin') ? ' active' : ''}`} href="/admin" onClick={() => setMobileOpen(false)}><Icon name="admin" size={18} /><span>Admin Console</span></Link>
            </>}
          </nav>
          <div className="sidebar-bottom">
            <div className="privacy-card"><span className="privacy-icon"><Icon name="shield" size={15} /></span><div><strong>Riset tetap terkendali</strong><p>Dokumen hanya diproses di workspace berizin.</p></div><span className="privacy-status" /></div>
            <button className="profile-row" onClick={logout} aria-label="Keluar dari akun">
              <span className="profile-avatar">{auth.user.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
              <span className="profile-copy"><strong>{auth.user.name}</strong><small>{auth.user.email}</small></span>
              <span className="profile-menu">···</span>
            </button>
          </div>
        </aside>
        {mobileOpen && <button className="mobile-scrim" aria-label="Tutup navigasi" onClick={() => setMobileOpen(false)} />}
        <section className="main-column">
          <header className="topbar">
            <button className="icon-button mobile-menu-button" aria-label="Buka navigasi" onClick={() => setMobileOpen(true)}><Icon name="menu" size={19} /></button>
            <div className="breadcrumb"><span>Research Hub</span><Icon name="chevron" size={13} /><strong>{pageTitle(pathname)}</strong></div>
            <label className="global-search"><Icon name="search" size={16} /><input aria-label="Cari riset" placeholder="Cari laporan, topik, atau insight" onKeyDown={(event) => { if (event.key === 'Enter') router.push(`/documents?search=${encodeURIComponent(event.currentTarget.value)}`); }} /><kbd>⌘ K</kbd></label>
            <span className="topbar-date">{new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date())}</span>
            <button className="icon-button notification-button" aria-label="Notifikasi"><span className="notification-dot" /><span className="notification-bell">♧</span></button>
          </header>
          <div className="page-scroll">
            <div className="page-content">{children}</div>
            <footer className="app-footer"><span>© {new Date().getFullYear()} Kadence Research Intelligence Hub</span><span>Evidence first <i /> Built for thoughtful research</span></footer>
          </div>
        </section>
      </div>
    </WorkspaceContext.Provider>
  );
}

const pageTitle = (pathname: string): string => {
  const title = [...primaryNavigation, ...intelligenceNavigation, { label: 'Admin Console', href: '/admin', icon: 'admin' }].find((item) => item.href === pathname || (item.href !== '/' && pathname.startsWith(item.href)));
  return title?.label ?? 'Overview';
};
