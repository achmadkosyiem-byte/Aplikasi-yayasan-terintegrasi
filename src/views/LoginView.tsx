import { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, KeyRound, Lock, Mail } from 'lucide-react';
import { FoundationLogo } from '../components/FoundationLogo';
import { api, setAuthToken } from '../lib/api';
import type { AuthStatus, AuthUser } from '../types/foundation';

interface LoginViewProps {
  foundationName: string;
  logoUrl?: string;
  onBackToWebsite: () => void;
  onLoginSuccess: (user: AuthUser) => void;
}

type LoginTabMode = 'login' | 'activate-teacher';

export function LoginView({
  foundationName,
  logoUrl,
  onBackToWebsite,
  onLoginSuccess,
}: LoginViewProps) {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [tabMode, setTabMode] = useState<LoginTabMode>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Teacher Self-Service Activation State (Email + NIP)
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherNip, setTeacherNip] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherConfirmPassword, setTeacherConfirmPassword] = useState('');

  // First-Run Bootstrap Claim State
  const [claimName, setClaimName] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoNote, setInfoNote] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getAuthStatus()
      .then((status) => {
        if (active) setAuthStatus(status);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memeriksa status autentikasi.');
        }
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const needsInitialClaim =
    authStatus !== null && !authStatus.adminClaimed && !authStatus.hasEnvAdminPasscode;

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNote('');
    if (!claimName.trim() || !claimEmail.trim() || claimPassword.length < 6) {
      setError('Nama lengkap, email valid, dan kata sandi minimal 6 karakter wajib diisi.');
      return;
    }
    if (claimPassword !== claimConfirm) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.bootstrapAdmin({
        fullName: claimName.trim(),
        email: claimEmail.trim(),
        password: claimPassword,
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktivasi akun admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNote('');
    if (!password) {
      setError('Kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login({
        email: email.trim(),
        password,
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      const apiErr = err as Error & { needsTeacherActivation?: boolean };
      if (apiErr.needsTeacherActivation) {
        setTeacherEmail(email.trim());
        setTabMode('activate-teacher');
        setInfoNote(apiErr.message);
      } else {
        setError(err instanceof Error ? err.message : 'Email atau kata sandi tidak sesuai.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTeacherActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNote('');
    if (!teacherEmail.trim() || !teacherNip.trim() || teacherPassword.length < 6) {
      setError('Email guru terdaftar, NIP/Kode Guru, dan kata sandi minimal 6 karakter wajib diisi.');
      return;
    }
    if (teacherPassword !== teacherConfirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.activateTeacher({
        email: teacherEmail.trim(),
        nip: teacherNip.trim(),
        password: teacherPassword,
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktivasi login guru.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf9f4] text-slate-900 flex flex-col">
      <div className="h-1.5 w-full islamic-lattice-strip" aria-hidden="true" />
      <header className="bg-white border-b border-stone-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToWebsite}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Website</span>
        </button>

        <div className="inline-flex items-center gap-2.5 min-w-0">
          <FoundationLogo src={logoUrl} alt={`Logo ${foundationName}`} size="xs" />
          <span
            className="text-base font-semibold text-slate-900 truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {foundationName}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl overflow-hidden shadow-sm">
          <div className="p-6 sm:p-8">
            <div className="mb-6 flex items-start gap-3.5">
              <FoundationLogo src={logoUrl} alt={`Logo ${foundationName}`} size="md" />
              <div>
                <p className="text-xs uppercase tracking-widest text-emerald-900 font-medium">
                  Portal Pengurus &amp; Guru Yayasan
                </p>
                <h1
                  className="text-2xl font-semibold text-slate-900 mt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {needsInitialClaim
                    ? 'Aktivasi Akun Utama'
                    : tabMode === 'activate-teacher'
                      ? 'Aktivasi Login Guru'
                      : 'Masuk ke Sistem'}
                </h1>
              </div>
            </div>

            {!needsInitialClaim && !loadingStatus && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setTabMode('login');
                    setError('');
                    setInfoNote('');
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors ${
                    tabMode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Masuk Akun
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTabMode('activate-teacher');
                    if (email.trim() && !teacherEmail.trim()) {
                      setTeacherEmail(email.trim());
                    }
                    setError('');
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors ${
                    tabMode === 'activate-teacher'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Aktivasi Login Guru
                </button>
              </div>
            )}

            <p className="text-xs text-slate-500 -mt-2 mb-5 leading-relaxed">
              {needsInitialClaim
                ? 'Buat akun Pengurus Yayasan pertama untuk mengelola seluruh yayasan dan unit.'
                : tabMode === 'activate-teacher'
                  ? 'Semua pendidik & tenaga kependidikan yang terdaftar di Data Pendidik & Tendik dapat mengaktifkan akun login pertama kali menggunakan Email & NIP.'
                  : 'Masukkan email dan kata sandi Anda (Pengurus Yayasan, Pengurus Unit / TU, atau Pendidik).'}
            </p>

            {infoNote && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                {infoNote}
              </div>
            )}

            {error && (
              <div className="mb-5 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                {error}
              </div>
            )}

            {loadingStatus ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Memeriksa status sistem...
              </div>
            ) : needsInitialClaim ? (
              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    value={claimName}
                    onChange={(e) => setClaimName(e.target.value)}
                    placeholder="Contoh: Dr. H. Ahmad Fauzan"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Login
                  </label>
                  <input
                    type="email"
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    placeholder="nama@cendekianusantara.or.id"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Buat Kata Sandi (minimal 6 karakter)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={claimPassword}
                    onChange={(e) => setClaimPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Ulangi Kata Sandi
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={claimConfirm}
                    onChange={(e) => setClaimConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Mengaktifkan...' : 'Aktifkan Akun & Lanjutkan'}
                </button>
              </form>
            ) : tabMode === 'activate-teacher' ? (
              <form onSubmit={handleTeacherActivateSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Guru Terdaftar
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={teacherEmail}
                      onChange={(e) => setTeacherEmail(e.target.value)}
                      placeholder="guru@cendekianusantara.or.id"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    NIP / Kode PTK (sesuai Data Pendidik &amp; Tendik)
                  </label>
                  <div className="relative">
                    <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={teacherNip}
                      onChange={(e) => setTeacherNip(e.target.value)}
                      placeholder="Contoh: GR-MI-001"
                      className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Buat Kata Sandi Login (min. 6 karakter)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      minLength={6}
                      value={teacherPassword}
                      onChange={(e) => setTeacherPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Ulangi Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      minLength={6}
                      value={teacherConfirmPassword}
                      onChange={(e) => setTeacherConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Memverifikasi NIP & Mengaktifkan...' : 'Aktifkan Login Guru & Masuk'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Akun{' '}
                    {authStatus?.hasEnvAdminPasscode
                      ? '(Opsional jika memakai passcode server)'
                      : ''}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="email@cendekianusantara.or.id"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      required={!authStatus?.hasEnvAdminPasscode}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Memverifikasi...' : 'Masuk'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
