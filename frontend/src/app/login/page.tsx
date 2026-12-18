'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiRequest } from '@/lib/api';
import { Icon } from '@/components/icon';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@kadence.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      router.replace('/');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'API belum dapat dijangkau. Pastikan layanan sudah berjalan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-screen">
      <div className="login-orbit login-orbit-one" />
      <div className="login-orbit login-orbit-two" />
      <section className="login-brand-panel">
        <div className="login-brand-top"><span className="brand-mark brand-mark-light">K</span><span className="brand-wordmark brand-wordmark-light"><strong>kadence</strong><small>RESEARCH INTELLIGENCE</small></span></div>
        <div className="login-brand-copy">
          <span className="eyebrow eyebrow-light">KNOWLEDGE, WITH PROVENANCE</span>
          <h1>Temukan pola.<br /><em>Pahami konteks.</em></h1>
          <p>Jadikan laporan riset sebagai pengetahuan yang mudah dicari, dibandingkan, dan diverifikasi.</p>
          <div className="login-proof"><span className="proof-icon"><Icon name="shield" size={17} /></span><span>Setiap insight berawal dari sumber yang dapat ditelusuri.</span></div>
        </div>
        <div className="login-brand-footer"><span>Market research, made findable.</span><span className="login-decoration">01 — 03</span></div>
      </section>
      <section className="login-form-panel">
        <div className="login-mobile-brand"><span className="brand-mark">K</span><span className="brand-wordmark"><strong>kadence</strong><small>RESEARCH INTELLIGENCE</small></span></div>
        <div className="login-form-wrap">
          <span className="eyebrow">WORKSPACE ACCESS</span>
          <h2>Selamat datang kembali</h2>
          <p className="login-intro">Masuk untuk melanjutkan pekerjaan riset Anda.</p>
          <form onSubmit={submit} className="login-form">
            <label className="field-label" htmlFor="email">Email kerja</label>
            <input id="email" className="text-input" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <div className="password-label-row"><label className="field-label" htmlFor="password">Kata sandi</label><span className="field-note">Minimal 12 karakter</span></div>
            <input id="password" className="text-input" type="password" autoComplete="current-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} />
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button-primary login-submit" disabled={busy}>{busy ? 'Memeriksa akses…' : 'Masuk ke workspace'} {!busy && <Icon name="arrow" size={17} />}</button>
          </form>
          <div className="login-security"><Icon name="shield" size={15} /><span>Sesi aman · Akses mengikuti hak workspace Anda</span></div>
          {/* <p className="login-setup-note">Akun awal dibuat dari nilai <code>BOOTSTRAP_ADMIN_*</code> pada file lokal <code>.env</code>.</p> */}
        </div>
        <div className="login-help">Perlu akses? <span>Hubungi administrator workspace Anda.</span></div>
      </section>
    </main>
  );
}
