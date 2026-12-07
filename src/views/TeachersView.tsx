import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Edit3,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateID } from '../lib/format';
import type {
  AuthUser,
  FoundationUnit,
  PersonnelCategory,
  TeacherLoginSummary,
  TeacherRecord,
  UnitMember,
  UserAccountSummary,
  UserRole,
} from '../types/foundation';

interface TeachersViewProps {
  units: FoundationUnit[];
  teachers: TeacherRecord[];
  members: UnitMember[];
  teacherLogins?: TeacherLoginSummary[];
  currentUser?: AuthUser | null;
  isYayasanAdmin: boolean;
  onAddTeacher: (defaultUnitId?: string) => void;
  onEditTeacher: (teacher: TeacherRecord) => void;
  onDeleteTeacher: (id: string) => void;
  onAssignPosition: (teacher: TeacherRecord) => void;
  onEditMember: (member: UnitMember) => void;
  onManageTeacherLogin?: (teacher: TeacherRecord, summary?: TeacherLoginSummary) => void;
  onSelectUnit: (unitId: string) => void;
  onAccountChanged?: () => void;
}

type DirectoryTab = 'ptk' | 'accounts';

export function TeachersView({
  units,
  teachers,
  members,
  teacherLogins = [],
  currentUser,
  isYayasanAdmin,
  onAddTeacher,
  onEditTeacher,
  onDeleteTeacher,
  onAssignPosition,
  onEditMember,
  onManageTeacherLogin,
  onSelectUnit,
  onAccountChanged,
}: TeachersViewProps) {
  const [activeTab, setActiveTab] = useState<DirectoryTab>('ptk');
  const [unitFilter, setUnitFilter] = useState<string>(
    !isYayasanAdmin && units.length === 1 ? units[0].id : 'ALL'
  );
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | PersonnelCategory>('ALL');
  const [query, setQuery] = useState('');

  // Account management state (consolidated here for Yayasan Admin)
  const [accounts, setAccounts] = useState<UserAccountSummary[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedTeacherIdForForm, setSelectedTeacherIdForForm] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('PENGURUS_UNIT');
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(
    units[0]?.id ? [units[0].id] : []
  );
  const [savingAccount, setSavingAccount] = useState(false);

  useEffect(() => {
    if (!isYayasanAdmin && units.length === 1) {
      setUnitFilter(units[0].id);
      return;
    }
    if (unitFilter !== 'ALL' && !units.some((u) => u.id === unitFilter)) {
      setUnitFilter('ALL');
    }
  }, [isYayasanAdmin, units, unitFilter]);

  useEffect(() => {
    if (!isYayasanAdmin && activeTab !== 'ptk') {
      setActiveTab('ptk');
    }
  }, [isYayasanAdmin, activeTab]);

  const loadAccounts = useCallback(async () => {
    if (!isYayasanAdmin) {
      setAccounts([]);
      return;
    }
    setLoadingAccounts(true);
    setAccountError('');
    try {
      const list = await api.getUsers();
      setAccounts(list);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Gagal memuat daftar akun pengguna.');
    } finally {
      setLoadingAccounts(false);
    }
  }, [isYayasanAdmin]);

  useEffect(() => {
    if (isYayasanAdmin) {
      void loadAccounts();
    }
  }, [isYayasanAdmin, teacherLogins, loadAccounts]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const loginMap = useMemo(
    () => new Map(teacherLogins.map((item) => [item.teacherId, item])),
    [teacherLogins]
  );

  // Map each teacher/PTK to their structural positions in the unit
  const teacherPositionsMap = useMemo(() => {
    const map = new Map<string, UnitMember[]>();
    for (const teacher of teachers) {
      const assigned = members.filter(
        (m) =>
          m.unitId === teacher.unitId &&
          (m.teacherId === teacher.id ||
            m.fullName.trim().toLowerCase() === teacher.fullName.trim().toLowerCase())
      );
      map.set(teacher.id, assigned);
    }
    return map;
  }, [teachers, members]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teachers.filter((t) => {
      const effectiveCategory: PersonnelCategory =
        t.personnelCategory || 'Pendidik (Guru)';
      if (unitFilter !== 'ALL' && t.unitId !== unitFilter) return false;
      if (categoryFilter !== 'ALL' && effectiveCategory !== categoryFilter) return false;
      if (q) {
        const unitName = unitMap.get(t.unitId)?.name.toLowerCase() || '';
        const positions = (teacherPositionsMap.get(t.id) || [])
          .map((p) => p.role.toLowerCase())
          .join(' ');
        const matches =
          t.fullName.toLowerCase().includes(q) ||
          t.nip.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          effectiveCategory.toLowerCase().includes(q) ||
          unitName.includes(q) ||
          positions.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [teachers, unitFilter, categoryFilter, query, unitMap, teacherPositionsMap]);

  const teachersCount = useMemo(
    () =>
      teachers.filter(
        (t) => (t.personnelCategory || 'Pendidik (Guru)') === 'Pendidik (Guru)'
      ).length,
    [teachers]
  );

  const tendikCount = useMemo(
    () =>
      teachers.filter(
        (t) => t.personnelCategory === 'Tenaga Kependidikan (TU / Staf)'
      ).length,
    [teachers]
  );

  const teachersWithRolesCount = useMemo(
    () => teachers.filter((t) => (teacherPositionsMap.get(t.id)?.length || 0) > 0).length,
    [teachers, teacherPositionsMap]
  );

  const activeLoginCount = useMemo(
    () => teacherLogins.filter((l) => l.hasAccount).length,
    [teacherLogins]
  );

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
    setAccountError('');
    if ((role === 'PENGURUS_UNIT' || role === 'GURU') && selectedUnitIds.length === 0) {
      setAccountError('Pilih minimal 1 unit penempatan untuk akun Pengurus Unit / TU atau PTK.');
      return;
    }
    setSavingAccount(true);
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
      setSelectedTeacherIdForForm('');
      setFullName('');
      setEmail('');
      setPassword('');
      setShowCreateForm(false);
      onAccountChanged?.();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Gagal membuat akun pengguna.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    setAccountError('');
    try {
      await api.deleteUser(id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      onAccountChanged?.();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.');
    }
  };

  const roleLabel = (r: UserRole) => {
    if (r === 'PENGURUS_YAYASAN') return 'Pengurus Yayasan';
    if (r === 'GURU') return 'Pendidik / Staf';
    return 'Pengurus Unit / TU';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Pendidik &amp; Tenaga Kependidikan
          </p>
          <h1
            className="text-2xl font-semibold text-slate-900 mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Data Pendidik &amp; Tenaga Kependidikan
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-3xl">
            Kelola seluruh Guru/Ustadz dan Tenaga Kependidikan (Tata Usaha, Operator, Bendahara, Staf),
            beserta jabatan struktural, pengaturan akun login, dan penempatan unitnya dalam satu menu.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddTeacher(unitFilter !== 'ALL' ? unitFilter : units[0]?.id)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pendidik / Tendik</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total PTK Terdaftar</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teachers.length} Orang
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {teachersCount} Pendidik · {tendikCount} Tendik / TU
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Menjabat di Struktur Unit</span>
            <Briefcase className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teachersWithRolesCount} Orang
          </p>
          <p className="text-xs text-slate-500 mt-1">Struktural &amp; koordinator unit</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">PTK Berstatus Aktif</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teachers.filter((t) => t.status === 'Aktif').length} Aktif
          </p>
          <p className="text-xs text-slate-500 mt-1">Siap ditugaskan &amp; aktivasi login</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Akun Login Aktif</span>
            <ShieldCheck className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {activeLoginCount} Akun
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isYayasanAdmin ? `${accounts.length} total akun sistem` : 'Akses portal & unit'}
          </p>
        </div>
      </div>

      {/* Mode Tabs for Yayasan Admin */}
      {isYayasanAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('ptk')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'ptk'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Direktori Pendidik &amp; Tendik ({teachers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('accounts')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'accounts'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Akun Login &amp; Penempatan ({accounts.length})
            </button>
          </div>
        </div>
      )}

      {activeTab === 'ptk' && (
        <>
          {/* Filter Bar */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama PTK, NIP, email, bidang tugas, atau jabatan..."
                className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 w-72 sm:w-80"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'ALL' | PersonnelCategory)
                }
                aria-label="Filter kategori PTK"
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="ALL">Semua Kategori ({teachers.length})</option>
                <option value="Pendidik (Guru)">Pendidik / Guru ({teachersCount})</option>
                <option value="Tenaga Kependidikan (TU / Staf)">
                  Tenaga Kependidikan / TU ({tendikCount})
                </option>
              </select>

              <select
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                aria-label="Filter unit PTK"
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="ALL">Semua Unit ({teachers.length} PTK)</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* PTK Table */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  Belum ada data pendidik &amp; tenaga kependidikan yang sesuai
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Tambahkan guru atau staf TU di unit ini terlebih dahulu untuk mengatur penempatan,
                  jabatan struktural, dan akses loginnya.
                </p>
                <button
                  type="button"
                  onClick={() => onAddTeacher(unitFilter !== 'ALL' ? unitFilter : units[0]?.id)}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
                >
                  Tambah Pendidik / Tendik
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                      <th className="py-3 px-4">Nama, Kategori &amp; NIP</th>
                      <th className="py-3 px-4">Unit Induk</th>
                      <th className="py-3 px-4">Bidang Ajar / Tugas</th>
                      <th className="py-3 px-4">Jabatan di Struktur Unit</th>
                      <th className="py-3 px-4">Status, Peran &amp; Penempatan</th>
                      <th className="py-3 px-4 text-right">Penugasan &amp; Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filtered.map((teacher) => {
                      const unit = unitMap.get(teacher.unitId);
                      const positions = teacherPositionsMap.get(teacher.id) || [];
                      const loginInfo = loginMap.get(teacher.id);
                      const hasValidEmail = Boolean(teacher.email && teacher.email.includes('@'));
                      const isTendik =
                        teacher.personnelCategory === 'Tenaga Kependidikan (TU / Staf)';
                      const placedUnitLabels = (loginInfo?.accountUnitIds || [])
                        .map((uid) => unitMap.get(uid)?.code || uid)
                        .filter(Boolean);

                      return (
                        <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors align-top">
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-900">{teacher.fullName}</p>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">
                              {teacher.nip} ·{' '}
                              <span className={isTendik ? 'text-sky-800 font-sans font-medium' : 'text-emerald-800 font-sans font-medium'}>
                                {isTendik ? 'Tendik / TU' : 'Pendidik'}
                              </span>
                              {teacher.education ? ` · ${teacher.education}` : ''}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {teacher.email || <span className="text-amber-700">Email belum diisi</span>}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            {unit ? (
                              <button
                                type="button"
                                onClick={() => onSelectUnit(unit.id)}
                                className="font-medium text-emerald-800 hover:underline text-left"
                              >
                                {unit.name}
                              </button>
                            ) : (
                              <span className="text-slate-500">-</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 max-w-xs">
                            <p className="font-medium text-slate-800">{teacher.subject}</p>
                            <p className="text-slate-500 font-mono mt-0.5">{teacher.phone || '-'}</p>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            {positions.length === 0 ? (
                              <span className="text-slate-400 italic">Belum ada jabatan struktural</span>
                            ) : (
                              <div className="space-y-1">
                                {positions.map((pos) => {
                                  const isYayasanLevel =
                                    pos.structureLevel === 'Kepala Unit' ||
                                    pos.structureLevel === 'Pengurus Unit' ||
                                    pos.structureLevel === 'Wakil / Sekretaris';
                                  return (
                                    <div key={pos.id} className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isYayasanLevel && !isYayasanAdmin}
                                        onClick={() => onEditMember(pos)}
                                        className={`text-left text-xs ${
                                          isYayasanLevel && !isYayasanAdmin
                                            ? 'text-slate-700 cursor-default'
                                            : 'text-emerald-900 hover:underline font-medium'
                                        }`}
                                        title={
                                          isYayasanLevel && !isYayasanAdmin
                                            ? 'Ditetapkan oleh Pengurus Yayasan'
                                            : 'Klik untuk ubah jabatan'
                                        }
                                      >
                                        • {pos.role}
                                      </button>
                                      <span className="text-[11px] text-slate-400">
                                        ({pos.structureLevel || 'Koordinator / Bidang'})
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs space-y-1">
                            <div>
                              <span
                                className={`font-medium ${
                                  teacher.status === 'Aktif'
                                    ? 'text-emerald-800'
                                    : teacher.status === 'Cuti'
                                      ? 'text-amber-700'
                                      : 'text-slate-500'
                                }`}
                              >
                                {teacher.status}
                              </span>
                            </div>
                            <div className="text-[11px] leading-snug">
                              {loginInfo?.hasAccount ? (
                                <span className="text-emerald-800 font-medium">
                                  Akun Aktif ·{' '}
                                  {loginInfo.accountRole === 'PENGURUS_UNIT'
                                    ? `Pengurus Unit / TU${
                                        placedUnitLabels.length > 0
                                          ? ` (${placedUnitLabels.join(', ')})`
                                          : ''
                                      }`
                                    : loginInfo.accountRole === 'PENGURUS_YAYASAN'
                                      ? 'Pengurus Yayasan'
                                      : 'Pendidik / Staf'}
                                </span>
                              ) : teacher.status === 'Nonaktif' ? (
                                <span className="text-slate-500">Login Nonaktif</span>
                              ) : hasValidEmail ? (
                                <span className="text-amber-700 font-medium">
                                  Siap Aktivasi Mandiri (NIP)
                                </span>
                              ) : (
                                <span className="text-rose-700 font-medium">Butuh Email Login</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onAssignPosition(teacher)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                                title="Tambah jabatan struktural untuk PTK ini"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Jabatan</span>
                              </button>
                              {onManageTeacherLogin && (
                                <button
                                  type="button"
                                  onClick={() => onManageTeacherLogin(teacher, loginInfo)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
                                  title="Atur kata sandi, peran akses, dan penempatan unit"
                                >
                                  <KeyRound className="w-3 h-3 text-slate-500" />
                                  <span>{isYayasanAdmin ? 'Login & Penempatan' : 'Atur Sandi'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditTeacher(teacher)}
                                className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors"
                                aria-label={`Ubah data ${teacher.fullName}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTeacher(teacher.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                                aria-label={`Hapus data ${teacher.fullName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {isYayasanAdmin && activeTab === 'accounts' && (
        <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-800" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Daftar Akun Login &amp; Penempatan Khusus
                </h2>
                <p className="text-xs text-slate-500">
                  Kelola akun Pengurus Yayasan, Pengurus Unit / TU (bisa ditempatkan ke 1 atau lebih
                  unit), serta tautan ke data Pendidik &amp; Tenaga Kependidikan.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCreateForm ? 'Tutup Form' : 'Buat Akun Login Baru'}</span>
            </button>
          </div>

          {accountError && (
            <div className="mx-5 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
              {accountError}
            </div>
          )}

          {showCreateForm && (
            <form
              onSubmit={handleCreateAccount}
              className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Peran Akses Login
                  </label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setRole(nextRole);
                      if (nextRole === 'GURU' && selectedUnitIds.length > 1) {
                        setSelectedUnitIds([selectedUnitIds[0]]);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="PENGURUS_UNIT">
                      Pengurus Unit / TU / Operator (Pilih 1 atau lebih unit)
                    </option>
                    <option value="GURU">Pendidik / Staf (Akses Portal PTK pada 1 unit)</option>
                    <option value="PENGURUS_YAYASAN">
                      Pengurus Yayasan (Akses Pusat &amp; Semua Unit)
                    </option>
                  </select>
                </div>

                {teachers.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tautkan ke Data PTK ({role === 'GURU' ? 'Disarankan' : 'Opsional'})
                    </label>
                    <select
                      value={selectedTeacherIdForForm}
                      onChange={(e) => handleSelectTeacherInForm(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">— Akun Khusus / Non-PTK —</option>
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
                    placeholder="nama@cendekianusantara.or.id"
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
                            name="ptk-account-unit-selection"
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
                  disabled={savingAccount}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{savingAccount ? 'Menyimpan...' : 'Simpan Akun'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Nama &amp; Email Login</th>
                  <th className="py-3 px-4">Peran Akses</th>
                  <th className="py-3 px-4">Penempatan Unit</th>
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
                  const linkedPtk = acc.teacherId ? teacherMap.get(acc.teacherId) : undefined;
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{acc.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {acc.email}
                          {linkedPtk ? ` · PTK: ${linkedPtk.nip}` : ''}
                        </p>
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
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {linkedPtk && onManageTeacherLogin && (
                            <button
                              type="button"
                              onClick={() =>
                                onManageTeacherLogin(linkedPtk, loginMap.get(linkedPtk.id))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
                            >
                              <KeyRound className="w-3 h-3 text-slate-500" />
                              <span>Ubah Peran / Unit</span>
                            </button>
                          )}
                          {acc.id !== currentUser?.id ? (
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
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loadingAccounts && accounts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      Belum ada akun tersimpan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
