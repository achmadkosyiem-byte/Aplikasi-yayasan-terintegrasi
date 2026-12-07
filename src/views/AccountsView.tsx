import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { TeacherPasswordModal } from '../components/Modals';
import { api } from '../lib/api';
import { formatDateID } from '../lib/format';
import type {
  AuthUser,
  FoundationUnit,
  PublicInquiry,
  TeacherLoginSummary,
  TeacherRecord,
  UserAccountSummary,
  UserRole,
} from '../types/foundation';

interface AccountsViewProps {
  currentUser: AuthUser;
  units: FoundationUnit[];
  teachers?: TeacherRecord[];
}

export function AccountsView({ currentUser, units, teachers = [] }: AccountsViewProps) {
  const isYayasanAdmin = currentUser.role === 'PENGURUS_YAYASAN';
  const [accounts, setAccounts] = useState<UserAccountSummary[]>([]);
  const [teacherLogins, setTeacherLogins] = useState<TeacherLoginSummary[]>([]);
  const [inquiries, setInquiries] = useState<PublicInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedTeacherIdForForm, setSelectedTeacherIdForForm] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('PENGURUS_UNIT');
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(
    units[0]?.id ? [units[0].id] : []
  );
  const [saving, setSaving] = useState(false);

  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherUnitFilter, setTeacherUnitFilter] = useState('ALL');
  const [passwordModalTarget, setPasswordModalTarget] = useState<{
    teacher: TeacherRecord;
    summary: TeacherLoginSummary;
  } | null>(null);
  const [savingTeacherPwd, setSavingTeacherPwd] = useState(false);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [inqData, accData, tchrData] = await Promise.all([
        api.getInquiries(),
        isYayasanAdmin ? api.getUsers() : Promise.resolve([]),
        isYayasanAdmin ? api.getTeacherAccounts() : Promise.resolve([]),
      ]);
      setInquiries(inqData);
      setAccounts(accData);
      setTeacherLogins(tchrData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data akses dan pesan.');
    } finally {
      setLoading(false);
    }
  }, [isYayasanAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleUnitSelection = (id: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectTeacherInForm = (teacherId: string) => {
    setSelectedTeacherIdForForm(teacherId);
    const t = teacherMap.get(teacherId);
    if (t) {
      setFullName(t.fullName);
      setEmail(t.email || '');
      if (t.unitId) {
        setSelectedUnitIds([t.unitId]);
      }
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if ((role === 'PENGURUS_UNIT' || role === 'GURU') && selectedUnitIds.length === 0) {
      setError('Pilih minimal 1 unit penempatan untuk akun Pengurus Unit atau Guru.');
      return;
    }
    setSaving(true);
    try {
      const created = await api.createUser({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        unitId: role === 'PENGURUS_YAYASAN' ? undefined : selectedUnitIds[0],
        unitIds: role === 'PENGURUS_YAYASAN' ? undefined : selectedUnitIds,
        teacherId: selectedTeacherIdForForm || undefined,
      });
      setAccounts((prev) => [...prev, created]);
      if (isYayasanAdmin) {
        const refreshed = await api.getTeacherAccounts();
        setTeacherLogins(refreshed);
      }
      setSelectedTeacherIdForForm('');
      setFullName('');
      setEmail('');
      setPassword('');
      setShowCreateForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    try {
      await api.deleteUser(id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      if (isYayasanAdmin) {
        const refreshed = await api.getTeacherAccounts();
        setTeacherLogins(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    }
  };

  const handleSaveTeacherPassword = async (payload: {
    teacherId: string;
    password: string;
    role?: UserRole;
  }) => {
    setSavingTeacherPwd(true);
    setError('');
    try {
      await api.setTeacherPassword(payload);
      const [accData, tchrData] = await Promise.all([api.getUsers(), api.getTeacherAccounts()]);
      setAccounts(accData);
      setTeacherLogins(tchrData);
      setPasswordModalTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur kata sandi guru.');
    } finally {
      setSavingTeacherPwd(false);
    }
  };

  const handleToggleInquiry = async (item: PublicInquiry) => {
    const nextStatus = item.status === 'Baru' ? 'Ditindaklanjuti' : 'Baru';
    try {
      const updated = await api.updateInquiryStatus(item.id, nextStatus);
      setInquiries((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pesan.');
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    try {
      await api.deleteInquiry(id);
      setInquiries((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pesan.');
    }
  };

  const filteredTeacherLogins = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    return teacherLogins.filter((t) => {
      if (teacherUnitFilter !== 'ALL' && t.unitId !== teacherUnitFilter) return false;
      if (q) {
        const unitName = unitMap.get(t.unitId)?.name.toLowerCase() || '';
        const matched =
          t.fullName.toLowerCase().includes(q) ||
          t.nip.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          unitName.includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [teacherLogins, teacherUnitFilter, teacherSearch, unitMap]);

  const roleLabel = (r: UserRole) => {
    if (r === 'PENGURUS_YAYASAN') return 'Pengurus Yayasan';
    if (r === 'GURU') return 'Guru Yayasan';
    return 'Pengurus Unit';
  };

  return (
    <div className="space-y-8">
      <div>
        <h1
          className="text-2xl font-semibold text-slate-900"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {isYayasanAdmin
            ? 'Manajemen Akun Pengurus, Guru & Pesan Website'
            : 'Pesan Masuk Website untuk Unit'}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {isYayasanAdmin
            ? 'Kelola akun login Pengurus Yayasan, Pengurus Unit, dan seluruh Guru Yayasan serta tindak lanjuti pesan website.'
            : 'Pantau dan tindak lanjuti pesan masyarakat yang ditujukan ke unit Anda melalui website resmi.'}
        </p>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          {error}
        </div>
      )}

      {isYayasanAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-800" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Akun Login Pengurus Yayasan, Unit &amp; Guru
                </h2>
                <p className="text-xs text-slate-500">
                  Setiap pengguna masuk memakai email &amp; kata sandi sesuai peran masing-masing.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCreateForm ? 'Tutup Form' : 'Buat Akun Pengguna'}</span>
            </button>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateAccount}
              className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Peran Akses
                  </label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setRole(nextRole);
                      if (nextRole !== 'GURU') {
                        setSelectedTeacherIdForForm('');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="PENGURUS_UNIT">Pengurus Unit (Pilih 1 atau lebih unit)</option>
                    <option value="GURU">Guru Yayasan (Akses Portal Guru pada 1 unit)</option>
                    <option value="PENGURUS_YAYASAN">
                      Pengurus Yayasan (Akses Pusat &amp; Semua Unit)
                    </option>
                  </select>
                </div>

                {teachers.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tautkan dari Data Guru Yayasan ({role === 'GURU' ? 'Disarankan' : 'Opsional'})
                    </label>
                    <select
                      value={selectedTeacherIdForForm}
                      onChange={(e) => handleSelectTeacherInForm(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">— Isi Manual / Non-Guru —</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName} ({t.nip}) — {unitMap.get(t.unitId)?.name || t.unitId}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Dra. Siti Aminah"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Login
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="unit@cendekianusantara.or.id"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kata Sandi Awal (min. 6 karakter)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              {(role === 'PENGURUS_UNIT' || role === 'GURU') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-2">
                    Unit Penempatan yang Diizinkan
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {units.map((u) => {
                      const checked = selectedUnitIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-emerald-50/70 border-emerald-300 text-slate-900'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type={role === 'GURU' ? 'radio' : 'checkbox'}
                            name="account-unit-selection"
                            checked={checked}
                            onChange={() =>
                              role === 'GURU'
                                ? setSelectedUnitIds([u.id])
                                : toggleUnitSelection(u.id)
                            }
                            className="accent-emerald-800"
                          />
                          <span className="font-medium">
                            {u.code} — {u.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Akun'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Nama &amp; Email</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">Cakupan Akses</th>
                  <th className="py-3 px-4 text-right">Dibuat</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {accounts.map((acc) => {
                  const unitIds =
                    Array.isArray(acc.unitIds) && acc.unitIds.length > 0
                      ? acc.unitIds
                      : acc.unitId
                      ? [acc.unitId]
                      : [];
                  const unitNames = unitIds
                    .map((id) => unitMap.get(id)?.name || id)
                    .join(', ');
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{acc.fullName}</p>
                        <p className="text-xs text-slate-500">{acc.email}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-800">
                        {roleLabel(acc.role)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                        {acc.role === 'PENGURUS_YAYASAN'
                          ? 'Seluruh Yayasan & Semua Unit'
                          : unitNames || 'Belum ada unit'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                        {formatDateID(acc.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {acc.id !== currentUser.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteAccount(acc.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                            aria-label={`Hapus akun ${acc.fullName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Aktif saat ini</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!loading && accounts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      Belum ada akun tersimpan di penyimpanan lokal.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {isYayasanAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-4 h-4 text-emerald-800" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Direktori Akses Login Seluruh Guru Yayasan ({teacherLogins.length} Guru)
                </h2>
                <p className="text-xs text-slate-500">
                  Seluruh guru aktif dapat mengaktifkan loginnya sendiri menggunakan Email + NIP atau
                  melalui penetapan kata sandi langsung oleh admin.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  placeholder="Cari nama, NIP, email..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg w-48 sm:w-56"
                />
              </div>
              <select
                value={teacherUnitFilter}
                onChange={(e) => setTeacherUnitFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="ALL">Semua Unit</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Guru &amp; NIP</th>
                  <th className="py-3 px-4">Unit Penempatan</th>
                  <th className="py-3 px-4">Email Login</th>
                  <th className="py-3 px-4">Status Akses</th>
                  <th className="py-3 px-4 text-right">Pengaturan Sandi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredTeacherLogins.map((item) => {
                  const unit = unitMap.get(item.unitId);
                  const teacherObj = teacherMap.get(item.teacherId);
                  return (
                    <tr key={item.teacherId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{item.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">{item.nip}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {unit ? unit.name : item.unitId}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{item.email || '-'}</td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {item.hasAccount ? (
                          <span className="inline-block text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            Akun Aktif ({roleLabel(item.accountRole || 'GURU')})
                          </span>
                        ) : item.teacherStatus === 'Nonaktif' ? (
                          <span className="inline-block text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            Guru Nonaktif
                          </span>
                        ) : (
                          <span className="inline-block text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            Siap Aktivasi (Email + NIP)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {teacherObj && (
                          <button
                            type="button"
                            onClick={() =>
                              setPasswordModalTarget({ teacher: teacherObj, summary: item })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                          >
                            <KeyRound className="w-3 h-3 text-slate-500" />
                            <span>{item.hasAccount ? 'Reset Sandi / Peran' : 'Buat Sandi'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!loading && filteredTeacherLogins.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      Tidak ada data guru yang sesuai dengan filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Incoming Public Website Inquiries */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
          <Mail className="w-4 h-4 text-emerald-800" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pesan Masuk dari Website</h2>
            <p className="text-xs text-slate-500">
              Pertanyaan masyarakat dan permohonan kerja sama dari formulir kontak publik.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Memuat pesan masuk...</div>
        ) : inquiries.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">Belum ada pesan masuk</p>
            <p className="text-xs text-slate-500 mt-1">
              Pesan yang dikirim pengunjung melalui halaman kontak website akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {inquiries.map((item) => {
              const targetUnit =
                item.targetUnitId === 'YAYASAN' ? null : unitMap.get(item.targetUnitId);
              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span
                        className={`font-medium ${
                          item.status === 'Ditindaklanjuti' ? 'text-emerald-800' : 'text-amber-700'
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 font-medium">
                        Tujuan: {targetUnit ? targetUnit.name : 'Sekretariat Pusat Yayasan'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {formatDateID(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.senderName}{' '}
                      <span className="font-normal text-slate-500">({item.senderContact})</span>
                    </p>
                    <p className="text-sm text-slate-700 leading-relaxed">{item.message}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleInquiry(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" />
                      <span>
                        {item.status === 'Baru' ? 'Tandai Ditindaklanjuti' : 'Buka Kembali'}
                      </span>
                    </button>
                    {isYayasanAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteInquiry(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                        aria-label="Hapus pesan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {passwordModalTarget && (
        <TeacherPasswordModal
          teacher={passwordModalTarget.teacher}
          loginSummary={passwordModalTarget.summary}
          canChangeRole={isYayasanAdmin}
          onClose={() => setPasswordModalTarget(null)}
          onSubmit={handleSaveTeacherPassword}
          saving={savingTeacherPwd}
        />
      )}
    </div>
  );
}
