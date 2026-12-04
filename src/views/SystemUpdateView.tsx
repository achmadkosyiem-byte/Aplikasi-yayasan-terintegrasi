import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  GitBranch,
  GitCommit,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { ConfirmModal } from '../components/Modals';
import { api } from '../lib/api';
import type { AppUpdateStatus } from '../types/foundation';

function formatTimestampID(iso: string | null): string {
  if (!iso) return 'Belum pernah';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

export function SystemUpdateView() {
  const [status, setStatus] = useState<AppUpdateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [autoBuildAfterUpdate, setAutoBuildAfterUpdate] = useState(true);

  const [savingConfig, setSavingConfig] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const syncFormFromStatus = (data: AppUpdateStatus) => {
    setStatus(data);
    setRepoUrl(data.repoUrl || '');
    setBranch(data.branch || 'main');
    setAutoBuildAfterUpdate(data.autoBuildAfterUpdate);
  };

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAppUpdateStatus();
      syncFormFromStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat informasi pembaruan aplikasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSavingConfig(true);
    try {
      const updated = await api.saveAppUpdateConfig({
        repoUrl: repoUrl.trim(),
        branch: branch.trim() || 'main',
        autoBuildAfterUpdate,
      });
      syncFormFromStatus(updated);
      setNotice('Konfigurasi repositori GitHub berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi repositori.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCheckUpdate = async () => {
    setError('');
    setNotice('');
    setChecking(true);
    try {
      const targetRepo = repoUrl.trim();
      const targetBranch = branch.trim() || 'main';
      if (targetRepo) {
        await api.saveAppUpdateConfig({
          repoUrl: targetRepo,
          branch: targetBranch,
          autoBuildAfterUpdate,
        });
      }
      const checked = await api.checkAppUpdate({
        repoUrl: targetRepo || undefined,
        branch: targetBranch,
      });
      syncFormFromStatus(checked);
      if (checked.updateAvailable) {
        setNotice(
          `Pembaruan ditemukan pada branch ${checked.branch} (commit ${checked.lastRemoteCommit?.shortSha}).`
        );
      } else {
        setNotice('Aplikasi sudah sesuai dengan commit terbaru pada repositori GitHub.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memeriksa pembaruan dari GitHub.');
    } finally {
      setChecking(false);
    }
  };

  const handleConfirmApplyUpdate = async () => {
    setError('');
    setNotice('');
    setApplying(true);
    try {
      const res = await api.applyAppUpdate({
        repoUrl: repoUrl.trim() || undefined,
        branch: branch.trim() || 'main',
        autoBuildAfterUpdate,
      });
      syncFormFromStatus(res.status);
      setConfirmOpen(false);
      setNotice(
        `Pembaruan berhasil diterapkan (${res.result.filesUpdated} berkas disinkronkan ke commit ${res.result.shortSha}). ${res.result.notes}`
      );
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Gagal menerapkan pembaruan dari GitHub.');
    } finally {
      setApplying(false);
    }
  };

  if (loading && !status) {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-500">Memuat pengaturan pembaruan aplikasi...</p>
      </div>
    );
  }

  const safeRepoHref =
    status?.repoUrl && status.repoUrl.startsWith('https://github.com/') ? status.repoUrl : '';
  const safeCommitHref =
    status?.lastRemoteCommit?.htmlUrl &&
    status.lastRemoteCommit.htmlUrl.startsWith('https://github.com/')
      ? status.lastRemoteCommit.htmlUrl
      : '';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
            Pemeliharaan Sistem · Khusus Pengurus Yayasan
          </p>
          <h1
            className="text-2xl font-semibold text-slate-900 tracking-tight mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Update Aplikasi dari GitHub
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Hubungkan repositori GitHub resmi yayasan untuk memeriksa rilis terbaru dan memperbarui
            kode aplikasi secara aman tanpa menimpa data operasional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checking || applying || !repoUrl.trim()}
            onClick={() => void handleCheckUpdate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Memeriksa...' : 'Cek Pembaruan'}</span>
          </button>

          <button
            type="button"
            disabled={applying || checking || !repoUrl.trim()}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            <span>{applying ? 'Memperbarui...' : 'Terapkan Pembaruan'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Version & Commit Summary Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Versi Aplikasi Terpasang</span>
            <ShieldCheck className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            v{status?.localVersion || '0.0.0'}
            {status?.localShortSha ? ` · ${status.localShortSha}` : ''}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {status?.hasGitRepo
              ? 'Direktori terhubung dengan Git lokal'
              : status?.localShortSha
                ? 'Sinkronisasi langsung dari arsip GitHub'
                : 'Belum ada sinkronisasi commit GitHub'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Commit Terbaru GitHub</span>
            <GitCommit className="w-4 h-4 text-emerald-800" />
          </div>
          {status?.lastRemoteCommit ? (
            <>
              <div className="flex items-center gap-2 mt-1.5">
                <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
                  {status.lastRemoteCommit.shortSha}
                </p>
                {safeCommitHref && (
                  <a
                    href={safeCommitHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline"
                  >
                    <span>Lihat</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <p className="text-xs text-slate-700 mt-1 truncate" title={status.lastRemoteCommit.message}>
                {status.lastRemoteCommit.message}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {status.lastRemoteCommit.authorName} ·{' '}
                {formatTimestampID(status.lastRemoteCommit.committedAt)}
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold text-slate-900 mt-1.5">Belum Diperiksa</p>
              <p className="text-xs text-slate-500 mt-1">
                Klik &ldquo;Cek Pembaruan&rdquo; setelah mengisi alamat repositori GitHub.
              </p>
            </>
          )}
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Ketersediaan Pembaruan</span>
            <GitBranch className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5">
            {!status?.lastRemoteCommit
              ? 'Menunggu Pemeriksaan'
              : status.updateAvailable
                ? 'Pembaruan Tersedia'
                : 'Sudah Mutakhir'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Terakhir diperiksa: {formatTimestampID(status?.lastCheckedAt || null)}
          </p>
        </div>
      </section>

      {/* Repository Configuration Form */}
      <section className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Konfigurasi Repositori GitHub
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hanya repositori GitHub (HTTPS) yang diizinkan sebagai sumber pembaruan aplikasi.
            </p>
          </div>
          {safeRepoHref && (
            <a
              href={safeRepoHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-stone-50 border border-stone-200 rounded-lg hover:bg-stone-100 transition-colors"
            >
              <span>Buka Repositori</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="github-repo-url" className="block text-xs font-medium text-slate-700 mb-1.5">
                URL Repositori GitHub
              </label>
              <input
                id="github-repo-url"
                type="text"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/organisasi/aplikasi-yayasan atau pemilik/repositori"
                className="w-full px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
                required
              />
            </div>
            <div>
              <label htmlFor="github-branch" className="block text-xs font-medium text-slate-700 mb-1.5">
                Branch Target
              </label>
              <input
                id="github-branch"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
                required
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoBuildAfterUpdate}
              onChange={(e) => setAutoBuildAfterUpdate(e.target.checked)}
              className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
            />
            <span>Jalankan build aplikasi otomatis (npm run build) setelah pembaruan diunduh</span>
          </label>

          <div className="bg-[#fbf9f4] border border-stone-200 rounded-lg p-3.5 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Perlindungan Data &amp; Akses Repositori</p>
            <p>
              Proses pembaruan hanya menyinkronkan berkas kode aplikasi dan secara otomatis
              melindungi folder data yayasan, akun pengurus, serta konfigurasi environment server.
            </p>
            <p className="text-[11px] text-slate-500">
              {status?.hasServerGitHubToken
                ? 'Akses repositori privat aktif melalui variabel server GITHUB_TOKEN.'
                : 'Untuk repositori privat, administrator server dapat menambahkan variabel GITHUB_TOKEN pada pengaturan Secrets / environment server.'}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-200">
            <button
              type="submit"
              disabled={savingConfig || applying}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors"
            >
              {savingConfig ? 'Menyimpan...' : 'Simpan Konfigurasi'}
            </button>
          </div>
        </form>
      </section>

      {/* Update History Table */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Riwayat Pembaruan Aplikasi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan pembaruan yang telah diterapkan dari repositori GitHub.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {status?.history.length || 0} riwayat
          </span>
        </div>

        {!status || status.history.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada riwayat pembaruan aplikasi yang dijalankan dari menu ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Commit &amp; Branch</th>
                  <th className="py-3 px-4">Ringkasan Commit</th>
                  <th className="py-3 px-4">Berkas</th>
                  <th className="py-3 px-4">Pelaksana</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {status.history.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {formatTimestampID(item.appliedAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-block px-2 py-0.5 font-mono font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded">
                        {item.shortSha}
                      </span>
                      <span className="ml-1.5 font-mono text-slate-500">{item.branch}</span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 max-w-xs">
                      {item.commitMessage}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {item.filesUpdated} berkas
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {item.appliedBy}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-sm">{item.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirmOpen && (
        <ConfirmModal
          title="Terapkan Pembaruan dari GitHub?"
          message={`Kode aplikasi akan disinkronkan dari ${repoUrl.trim()} (branch ${
            branch.trim() || 'main'
          }). Data yayasan, akun pengurus, dan konfigurasi server tetap aman dan tidak akan ditimpa.`}
          confirmLabel="Ya, Terapkan Pembaruan"
          onClose={() => setConfirmOpen(false)}
          onConfirm={handleConfirmApplyUpdate}
          saving={applying}
        />
      )}
    </div>
  );
}
