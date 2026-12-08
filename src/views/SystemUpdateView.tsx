import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  DownloadCloud,
  ExternalLink,
  FileCheck2,
  GitBranch,
  GitCommit,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/Modals';
import { api } from '../lib/api';
import type {
  AppUpdateStatus,
  SystemBackupPreview,
  SystemBackupSnapshotItem,
} from '../types/foundation';

interface SystemUpdateViewProps {
  onDataRestored?: () => void | Promise<void>;
}

type SystemMaintenanceTab = 'update' | 'backup';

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

function formatBytesID(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSnapshotKindLabel(kind: SystemBackupSnapshotItem['kind']): string {
  switch (kind) {
    case 'pre-update':
      return 'Otomatis Pra-Update';
    case 'pre-restore':
      return 'Otomatis Pra-Restore';
    default:
      return 'Snapshot Manual';
  }
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function SystemUpdateView({ onDataRestored }: SystemUpdateViewProps) {
  const [activeTab, setActiveTab] = useState<SystemMaintenanceTab>('update');

  // GitHub update state
  const [status, setStatus] = useState<AppUpdateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [autoBuildAfterUpdate, setAutoBuildAfterUpdate] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);

  // Backup & Restore state
  const [backups, setBackups] = useState<SystemBackupSnapshotItem[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(true);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [downloadingFullBackup, setDownloadingFullBackup] = useState(false);
  const [downloadingFileName, setDownloadingFileName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewingFile, setPreviewingFile] = useState(false);
  const [filePreview, setFilePreview] = useState<SystemBackupPreview | null>(null);
  const [restoreAuthAccounts, setRestoreAuthAccounts] = useState(true);
  const [restoreInquiries, setRestoreInquiries] = useState(true);
  const [restoreUpdateConfig, setRestoreUpdateConfig] = useState(false);
  const [confirmFileRestoreOpen, setConfirmFileRestoreOpen] = useState(false);
  const [restoringFile, setRestoringFile] = useState(false);

  const [snapshotToRestore, setSnapshotToRestore] = useState<SystemBackupSnapshotItem | null>(null);
  const [snapshotRestoreAuth, setSnapshotRestoreAuth] = useState(true);
  const [snapshotRestoreInquiries, setSnapshotRestoreInquiries] = useState(true);
  const [snapshotRestoreUpdateConfig, setSnapshotRestoreUpdateConfig] = useState(false);
  const [restoringSnapshot, setRestoringSnapshot] = useState(false);

  const [snapshotToDelete, setSnapshotToDelete] = useState<SystemBackupSnapshotItem | null>(null);
  const [deletingSnapshot, setDeletingSnapshot] = useState(false);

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
    try {
      const data = await api.getAppUpdateStatus();
      syncFormFromStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat informasi pembaruan aplikasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBackups = useCallback(async () => {
    setLoadingBackups(true);
    try {
      const items = await api.getSystemBackups();
      setBackups(items);
    } catch (err) {
      setError((prev) => prev || (err instanceof Error ? err.message : 'Gagal memuat daftar backup server.'));
    } finally {
      setLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    void loadBackups();
  }, [loadStatus, loadBackups]);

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
      setConfirmUpdateOpen(false);
      setNotice(
        `Pembaruan berhasil diterapkan (${res.result.filesUpdated} berkas disinkronkan ke commit ${res.result.shortSha}). Snapshot cadangan pra-update juga telah disimpan di server. ${res.result.notes}`
      );
      void loadBackups();
    } catch (err) {
      setConfirmUpdateOpen(false);
      setError(err instanceof Error ? err.message : 'Gagal menerapkan pembaruan dari GitHub.');
    } finally {
      setApplying(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setError('');
    setNotice('');
    setDownloadingFullBackup(true);
    try {
      const { blob, fileName } = await api.downloadSystemBackupBlob();
      triggerBlobDownload(blob, fileName);
      setNotice(`File backup lengkap "${fileName}" berhasil diunduh.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh file backup aplikasi.');
    } finally {
      setDownloadingFullBackup(false);
    }
  };

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreatingSnapshot(true);
    try {
      const created = await api.createSystemBackup(snapshotLabel.trim() || undefined);
      setSnapshotLabel('');
      await loadBackups();
      setNotice(`Snapshot "${created.label}" berhasil disimpan di server (${formatBytesID(created.sizeBytes)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat snapshot backup di server.');
    } finally {
      setCreatingSnapshot(false);
    }
  };

  const handleDownloadSnapshot = async (item: SystemBackupSnapshotItem) => {
    setError('');
    setNotice('');
    setDownloadingFileName(item.fileName);
    try {
      const { blob, fileName } = await api.downloadSystemBackupBlob(item.fileName);
      triggerBlobDownload(blob, fileName);
      setNotice(`Snapshot "${item.label}" berhasil diunduh.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh snapshot backup.');
    } finally {
      setDownloadingFileName(null);
    }
  };

  const clearSelectedRestoreFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError('');
    setNotice('');
    if (!file) {
      clearSelectedRestoreFile();
      return;
    }

    setSelectedFile(file);
    setFilePreview(null);
    setPreviewingFile(true);
    try {
      const preview = await api.previewRestoreFile(file);
      setFilePreview(preview);
    } catch (err) {
      setSelectedFile(null);
      setFilePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError(err instanceof Error ? err.message : 'File backup tidak dapat dibaca atau rusak.');
    } finally {
      setPreviewingFile(false);
    }
  };

  const handleConfirmFileRestore = async () => {
    if (!selectedFile) return;
    setError('');
    setNotice('');
    setRestoringFile(true);
    try {
      const result = await api.restoreFromFile(selectedFile, {
        restoreAuthAccounts,
        restoreInquiries,
        restoreUpdateConfig,
      });
      setConfirmFileRestoreOpen(false);
      clearSelectedRestoreFile();
      await Promise.all([loadBackups(), loadStatus()]);
      await onDataRestored?.();
      setNotice(
        `Pemulihan data "${result.summary.foundationName}" selesai (${result.summary.unitsCount} unit, ${result.summary.teachersCount} pendidik & tendik, ${result.summary.studentsCount} siswa, ${result.summary.ppdbCount} pendaftar PPDB). Snapshot pengaman "${result.safetySnapshotFileName}" otomatis disimpan sebelum pemulihan.`
      );
    } catch (err) {
      setConfirmFileRestoreOpen(false);
      setError(err instanceof Error ? err.message : 'Gagal memulihkan data dari file backup.');
    } finally {
      setRestoringFile(false);
    }
  };

  const handleOpenSnapshotRestore = (item: SystemBackupSnapshotItem) => {
    setSnapshotRestoreAuth(true);
    setSnapshotRestoreInquiries(true);
    setSnapshotRestoreUpdateConfig(false);
    setSnapshotToRestore(item);
  };

  const handleConfirmSnapshotRestore = async () => {
    if (!snapshotToRestore) return;
    setError('');
    setNotice('');
    setRestoringSnapshot(true);
    try {
      const result = await api.restoreFromSnapshot(snapshotToRestore.fileName, {
        restoreAuthAccounts: snapshotRestoreAuth,
        restoreInquiries: snapshotRestoreInquiries,
        restoreUpdateConfig: snapshotRestoreUpdateConfig,
      });
      setSnapshotToRestore(null);
      await Promise.all([loadBackups(), loadStatus()]);
      await onDataRestored?.();
      setNotice(
        `Data berhasil dipulihkan dari snapshot "${snapshotToRestore.label}" (${result.summary.unitsCount} unit, ${result.summary.teachersCount} pendidik & tendik, ${result.summary.studentsCount} siswa). Snapshot pengaman "${result.safetySnapshotFileName}" otomatis dibuat.`
      );
    } catch (err) {
      setSnapshotToRestore(null);
      setError(err instanceof Error ? err.message : 'Gagal memulihkan data dari snapshot server.');
    } finally {
      setRestoringSnapshot(false);
    }
  };

  const handleConfirmDeleteSnapshot = async () => {
    if (!snapshotToDelete) return;
    setError('');
    setNotice('');
    setDeletingSnapshot(true);
    try {
      await api.deleteSystemBackup(snapshotToDelete.fileName);
      const deletedLabel = snapshotToDelete.label;
      setSnapshotToDelete(null);
      await loadBackups();
      setNotice(`Snapshot "${deletedLabel}" berhasil dihapus dari server.`);
    } catch (err) {
      setSnapshotToDelete(null);
      setError(err instanceof Error ? err.message : 'Gagal menghapus snapshot backup.');
    } finally {
      setDeletingSnapshot(false);
    }
  };

  if (loading && !status && activeTab === 'update') {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-500">Memuat pengaturan pembaruan &amp; backup aplikasi...</p>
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
            Update Aplikasi &amp; Backup Data
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Perbarui kode aplikasi dari GitHub resmi yayasan serta kelola pencadangan dan pemulihan
            data operasional secara menyeluruh.
          </p>
        </div>

        {activeTab === 'update' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checking || applying || !repoUrl.trim()}
              onClick={() => void handleCheckUpdate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Memeriksa...' : 'Cek Pembaruan'}</span>
            </button>

            <button
              type="button"
              disabled={applying || checking || !repoUrl.trim()}
              onClick={() => setConfirmUpdateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <DownloadCloud className="w-3.5 h-3.5" />
              <span>{applying ? 'Memperbarui...' : 'Terapkan Pembaruan'}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadBackups()}
              disabled={loadingBackups}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingBackups ? 'animate-spin' : ''}`} />
              <span>Muat Ulang Daftar</span>
            </button>

            <button
              type="button"
              disabled={downloadingFullBackup}
              onClick={() => void handleDownloadFullBackup()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {downloadingFullBackup ? 'Menyiapkan Backup...' : 'Unduh Backup (.ycnbackup.gz)'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="border-b border-stone-200 flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('update')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'update'
              ? 'border-emerald-800 text-emerald-900 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <GitBranch className="w-4 h-4" />
          <span>Update Aplikasi (GitHub)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('backup')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'backup'
              ? 'border-emerald-800 text-emerald-900 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Archive className="w-4 h-4" />
          <span>Backup &amp; Restore Data</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">({backups.length})</span>
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {activeTab === 'update' ? (
        <>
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
                  <p
                    className="text-xs text-slate-700 mt-1 truncate"
                    title={status.lastRemoteCommit.message}
                  >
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
                  <label
                    htmlFor="github-repo-url"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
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
                  <label
                    htmlFor="github-branch"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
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
                <span>
                  Jalankan build aplikasi otomatis (npm run build) setelah pembaruan diunduh
                </span>
              </label>

              <div className="bg-[#fbf9f4] border border-stone-200 rounded-lg p-3.5 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">
                  Perlindungan Data &amp; Snapshot Otomatis Pra-Update
                </p>
                <p>
                  Setiap pembaruan dari GitHub akan otomatis membuat snapshot cadangan data di tab{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('backup')}
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    Backup &amp; Restore Data
                  </button>{' '}
                  dan melindungi seluruh folder data yayasan serta akun pengguna.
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
                <h2 className="text-sm font-semibold text-slate-900">
                  Riwayat Pembaruan Aplikasi
                </h2>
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
                        <td className="py-3 px-4 whitespace-nowrap font-mono">
                          <span className="font-semibold text-emerald-900">{item.shortSha}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-600">{item.branch}</span>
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
        </>
      ) : (
        <>
          {/* Backup Actions Grid */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Download Full Backup */}
            <div className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Unduh Arsip Backup Lengkap
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Simpan salinan utuh seluruh database yayasan ke perangkat Anda sebagai arsip
                      terkompresi terverifikasi SHA-256.
                    </p>
                  </div>
                  <Archive className="w-5 h-5 text-emerald-800 shrink-0" />
                </div>

                <div className="mt-4 bg-[#fbf9f4] border border-stone-200 rounded-lg p-3.5 text-xs text-slate-600 space-y-1.5">
                  <p className="font-semibold text-slate-800">Isi Paket Backup (.ycnbackup.gz):</p>
                  <p>
                    Profil yayasan, unit pendidikan, struktur pengurus, data pendidik &amp; tendik,
                    kurikulum, data siswa, log absensi, pengaturan WhatsApp unit, PPDB beserta berkas
                    unggahan pendaftar, akun login, dan pesan masuk website.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-stone-200">
                <span className="text-[11px] text-slate-500">
                  Format terkompresi · Maks. 50 MB saat restore
                </span>
                <button
                  type="button"
                  disabled={downloadingFullBackup}
                  onClick={() => void handleDownloadFullBackup()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingFullBackup ? 'Mengunduh...' : 'Unduh Backup Sekarang'}</span>
                </button>
              </div>
            </div>

            {/* Create Server Snapshot */}
            <form
              onSubmit={handleCreateSnapshot}
              className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Simpan Snapshot di Server
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Buat titik pemulihan cepat langsung di penyimpanan server sebelum perubahan
                      data besar atau pemeliharaan sistem.
                    </p>
                  </div>
                  <HardDrive className="w-5 h-5 text-emerald-800 shrink-0" />
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="snapshot-label"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Label / Catatan Snapshot (Opsional)
                  </label>
                  <input
                    id="snapshot-label"
                    type="text"
                    value={snapshotLabel}
                    onChange={(e) => setSnapshotLabel(e.target.value)}
                    maxLength={80}
                    placeholder="Contoh: Sebelum kenaikan kelas TA 2026/2027"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-stone-200">
                <span className="text-[11px] text-slate-500">
                  Server menyimpan hingga 12 snapshot terbaru
                </span>
                <button
                  type="submit"
                  disabled={creatingSnapshot}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{creatingSnapshot ? 'Menyimpan...' : 'Buat Snapshot Server'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Restore from Uploaded Backup File */}
          <section className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Pulihkan Data (Restore) dari File Backup
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unggah file <span className="font-mono">.ycnbackup.gz</span> atau{' '}
                  <span className="font-mono">.json</span> hasil unduhan backup untuk memeriksa
                  integritas isi sebelum memulihkan data.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".gz,.ycnbackup.gz,.json,application/gzip,application/x-gzip,application/json"
                  onChange={(e) => void handleRestoreFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={previewingFile || restoringFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-[#fbf9f4] border border-stone-300 rounded-lg hover:bg-stone-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {previewingFile
                      ? 'Memeriksa File...'
                      : selectedFile
                        ? 'Ganti File Backup'
                        : 'Pilih File Backup'}
                  </span>
                </button>
                {selectedFile && (
                  <button
                    type="button"
                    disabled={restoringFile}
                    onClick={clearSelectedRestoreFile}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-600 bg-white border border-stone-200 rounded-lg hover:bg-stone-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Batal</span>
                  </button>
                )}
              </div>
            </div>

            {!selectedFile && !previewingFile && (
              <div className="border border-dashed border-stone-300 rounded-xl bg-[#fbf9f4] p-6 text-center">
                <p className="text-xs font-medium text-slate-700">
                  Belum ada file backup yang dipilih
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Pilih file arsip <span className="font-mono">.ycnbackup.gz</span> untuk melihat
                  pratinjau jumlah unit, siswa, PTK, berkas PPDB, dan verifikasi checksum SHA-256.
                </p>
              </div>
            )}

            {previewingFile && (
              <div className="border border-stone-200 rounded-xl bg-[#fbf9f4] p-6 text-center text-xs text-slate-600">
                Memvalidasi arsip dan menghitung integritas checksum SHA-256...
              </div>
            )}

            {selectedFile && filePreview && (
              <div className="border border-stone-200 rounded-xl bg-[#fbf9f4] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-stone-200">
                  <div className="flex items-start gap-2.5">
                    <FileCheck2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {filePreview.foundationName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        File: <span className="font-mono">{selectedFile.name}</span> (
                        {formatBytesID(selectedFile.size)}) · Diekspor{' '}
                        {formatTimestampID(filePreview.exportedAt)} oleh {filePreview.exportedBy}
                      </p>
                    </div>
                  </div>
                  <div className="text-xs font-medium">
                    {filePreview.checksumValid ? (
                      <span className="text-emerald-800">Checksum SHA-256 Terverifikasi</span>
                    ) : (
                      <span className="text-amber-700">Format Arsip Tanpa Checksum</span>
                    )}
                  </div>
                </div>

                {/* Preview Counts Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {[
                    { label: 'Unit Lembaga', value: filePreview.unitsCount },
                    { label: 'Pendidik & Tendik', value: filePreview.teachersCount },
                    { label: 'Siswa Terdaftar', value: filePreview.studentsCount },
                    { label: 'Pendaftar PPDB', value: filePreview.ppdbCount },
                    { label: 'Berkas Dokumen PPDB', value: filePreview.ppdbFilesCount },
                    { label: 'Program Unit', value: filePreview.programsCount },
                    { label: 'Transaksi Keuangan', value: filePreview.transactionsCount },
                    { label: 'Log Absensi', value: filePreview.attendanceCount },
                    { label: 'Akun Login', value: filePreview.accountsCount },
                    { label: 'Pesan Website', value: filePreview.inquiriesCount },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="bg-white border border-stone-200 rounded-lg px-3 py-2.5"
                    >
                      <p className="text-[11px] text-slate-500">{stat.label}</p>
                      <p className="text-base font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Scope Checkboxes */}
                <div className="bg-white border border-stone-200 rounded-lg p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-800">
                    Cakupan Data Tambahan yang Ikut Dipulihkan
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={restoreAuthAccounts}
                        onChange={(e) => setRestoreAuthAccounts(e.target.checked)}
                        className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                      />
                      <span>Pulihkan akun login pengurus &amp; PTK</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={restoreInquiries}
                        onChange={(e) => setRestoreInquiries(e.target.checked)}
                        className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                      />
                      <span>Pulihkan pesan masuk website</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={restoreUpdateConfig}
                        onChange={(e) => setRestoreUpdateConfig(e.target.checked)}
                        className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                      />
                      <span>Pulihkan pengaturan repo GitHub</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-amber-800">
                    Sebelum pemulihan dijalankan, server otomatis membuat snapshot pengaman
                    pra-restore dari kondisi data saat ini.
                  </p>
                  <button
                    type="button"
                    disabled={restoringFile}
                    onClick={() => setConfirmFileRestoreOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{restoringFile ? 'Memulihkan...' : 'Pulihkan Data dari File Ini'}</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Server Snapshots Table */}
          <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Daftar Snapshot Backup di Server
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Snapshot tersimpan aman di server (otomatis sebelum update/restore maupun manual).
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {backups.length} snapshot
              </span>
            </div>

            {loadingBackups && backups.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Memuat daftar snapshot backup server...
              </div>
            ) : backups.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada snapshot tersimpan di server. Klik &ldquo;Buat Snapshot Server&rdquo; di
                atas untuk membuat cadangan pertama.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">Waktu Dibuat</th>
                      <th className="py-3 px-4">Label &amp; Jenis</th>
                      <th className="py-3 px-4">Ringkasan Data</th>
                      <th className="py-3 px-4">Ukuran</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-xs">
                    {backups.map((item) => (
                      <tr key={item.fileName} className="hover:bg-stone-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {formatTimestampID(item.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{item.label}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {formatSnapshotKindLabel(item.kind)} · oleh {item.createdBy}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-700 tabular-nums">
                          <span>{item.unitsCount} unit</span>
                          <span className="text-slate-300 mx-1.5">·</span>
                          <span>{item.teachersCount} PTK</span>
                          <span className="text-slate-300 mx-1.5">·</span>
                          <span>{item.studentsCount} siswa</span>
                          <span className="text-slate-300 mx-1.5">·</span>
                          <span>{item.ppdbCount} PPDB</span>
                          {item.ppdbFilesCount > 0 && (
                            <>
                              <span className="text-slate-300 mx-1.5">·</span>
                              <span>{item.ppdbFilesCount} berkas</span>
                            </>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {formatBytesID(item.sizeBytes)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={downloadingFileName === item.fileName}
                              onClick={() => void handleDownloadSnapshot(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 disabled:opacity-50 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {downloadingFileName === item.fileName ? 'Mengunduh...' : 'Unduh'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenSnapshotRestore(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Pulihkan</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSnapshotToDelete(item)}
                              aria-label={`Hapus snapshot ${item.label}`}
                              className="inline-flex items-center justify-center p-1.5 text-rose-700 bg-white border border-stone-200 rounded-lg hover:bg-rose-50 hover:border-rose-200 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Confirm GitHub Update */}
      {confirmUpdateOpen && (
        <ConfirmModal
          title="Terapkan Pembaruan dari GitHub?"
          message={`Kode aplikasi akan disinkronkan dari ${repoUrl.trim()} (branch ${
            branch.trim() || 'main'
          }). Sebelum sinkronisasi berjalan, server otomatis menyimpan snapshot backup data dan tidak menimpa data yayasan.`}
          confirmLabel="Ya, Terapkan Pembaruan"
          onClose={() => setConfirmUpdateOpen(false)}
          onConfirm={handleConfirmApplyUpdate}
          saving={applying}
        />
      )}

      {/* Confirm File Restore */}
      {confirmFileRestoreOpen && filePreview && (
        <ConfirmModal
          title="Pulihkan Data dari File Backup?"
          message={`Data operasional yayasan saat ini akan digantikan oleh arsip "${filePreview.foundationName}" (${filePreview.unitsCount} unit, ${filePreview.teachersCount} PTK, ${filePreview.studentsCount} siswa, ${filePreview.ppdbCount} pendaftar PPDB). Snapshot pengaman kondisi saat ini otomatis disimpan di server terlebih dahulu.`}
          confirmLabel="Ya, Pulihkan Sekarang"
          onClose={() => setConfirmFileRestoreOpen(false)}
          onConfirm={handleConfirmFileRestore}
          saving={restoringFile}
        />
      )}

      {/* Confirm Snapshot Restore with Options */}
      {snapshotToRestore && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-snapshot-modal-title"
        >
          <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3
                id="restore-snapshot-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                Pulihkan Snapshot Server?
              </h3>
              <button
                type="button"
                disabled={restoringSnapshot}
                onClick={() => setSnapshotToRestore(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Data aplikasi akan dikembalikan ke snapshot{' '}
                <span className="font-semibold text-slate-900">
                  &ldquo;{snapshotToRestore.label}&rdquo;
                </span>{' '}
                ({formatTimestampID(snapshotToRestore.createdAt)} · {snapshotToRestore.unitsCount}{' '}
                unit · {snapshotToRestore.teachersCount} PTK · {snapshotToRestore.studentsCount}{' '}
                siswa). Snapshot pengaman kondisi terbaru akan disimpan otomatis sebelum pemulihan.
              </p>

              <div className="bg-[#fbf9f4] border border-stone-200 rounded-xl p-3.5 space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  Opsi Cakupan Pemulihan
                </p>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={snapshotRestoreAuth}
                    onChange={(e) => setSnapshotRestoreAuth(e.target.checked)}
                    className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  <span>Pulihkan akun login pengurus &amp; PTK</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={snapshotRestoreInquiries}
                    onChange={(e) => setSnapshotRestoreInquiries(e.target.checked)}
                    className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  <span>Pulihkan pesan masuk website</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={snapshotRestoreUpdateConfig}
                    onChange={(e) => setSnapshotRestoreUpdateConfig(e.target.checked)}
                    className="w-4 h-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  <span>Pulihkan konfigurasi repositori GitHub</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  disabled={restoringSnapshot}
                  onClick={() => setSnapshotToRestore(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={restoringSnapshot}
                  onClick={() => void handleConfirmSnapshotRestore()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{restoringSnapshot ? 'Memulihkan...' : 'Ya, Pulihkan Snapshot'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Snapshot */}
      {snapshotToDelete && (
        <ConfirmModal
          title="Hapus Snapshot Backup?"
          message={`Snapshot "${snapshotToDelete.label}" (${formatTimestampID(
            snapshotToDelete.createdAt
          )}) akan dihapus permanen dari penyimpanan server.`}
          confirmLabel="Ya, Hapus Snapshot"
          onClose={() => setSnapshotToDelete(null)}
          onConfirm={handleConfirmDeleteSnapshot}
          saving={deletingSnapshot}
        />
      )}
    </div>
  );
}
