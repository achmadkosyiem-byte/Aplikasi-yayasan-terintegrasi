import { useEffect, useMemo, useState } from 'react';
import { Briefcase, Edit3, KeyRound, Plus, Search, Trash2, Users } from 'lucide-react';
import type {
  FoundationUnit,
  TeacherLoginSummary,
  TeacherRecord,
  UnitMember,
} from '../types/foundation';

interface TeachersViewProps {
  units: FoundationUnit[];
  teachers: TeacherRecord[];
  members: UnitMember[];
  teacherLogins?: TeacherLoginSummary[];
  isYayasanAdmin: boolean;
  onAddTeacher: (defaultUnitId?: string) => void;
  onEditTeacher: (teacher: TeacherRecord) => void;
  onDeleteTeacher: (id: string) => void;
  onAssignPosition: (teacher: TeacherRecord) => void;
  onEditMember: (member: UnitMember) => void;
  onManageTeacherLogin?: (teacher: TeacherRecord, summary?: TeacherLoginSummary) => void;
  onSelectUnit: (unitId: string) => void;
}

export function TeachersView({
  units,
  teachers,
  members,
  teacherLogins = [],
  isYayasanAdmin,
  onAddTeacher,
  onEditTeacher,
  onDeleteTeacher,
  onAssignPosition,
  onEditMember,
  onManageTeacherLogin,
  onSelectUnit,
}: TeachersViewProps) {
  const [unitFilter, setUnitFilter] = useState<string>(
    !isYayasanAdmin && units.length === 1 ? units[0].id : 'ALL'
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isYayasanAdmin && units.length === 1) {
      setUnitFilter(units[0].id);
      return;
    }
    if (unitFilter !== 'ALL' && !units.some((u) => u.id === unitFilter)) {
      setUnitFilter('ALL');
    }
  }, [isYayasanAdmin, units, unitFilter]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const loginMap = useMemo(
    () => new Map(teacherLogins.map((item) => [item.teacherId, item])),
    [teacherLogins]
  );

  // Map each teacher to their structural positions in the unit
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
      if (unitFilter !== 'ALL' && t.unitId !== unitFilter) return false;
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
          unitName.includes(q) ||
          positions.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [teachers, unitFilter, query, unitMap, teacherPositionsMap]);

  const teachersWithRolesCount = useMemo(
    () => teachers.filter((t) => (teacherPositionsMap.get(t.id)?.length || 0) > 0).length,
    [teachers, teacherPositionsMap]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Sumber Daya Pendidik Unit
          </p>
          <h1
            className="text-2xl font-semibold text-slate-900 mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Data Guru &amp; Akses Login Pendidik
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Daftar guru yayasan beserta status akun loginnya. Seluruh guru dapat masuk ke Portal Guru
            melalui sandi yang ditetapkan admin atau aktivasi mandiri memakai Email &amp; NIP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddTeacher(unitFilter !== 'ALL' ? unitFilter : units[0]?.id)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Data Guru</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Guru Terdaftar</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teachers.length} Guru
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Menjabat di Struktur Unit</span>
            <Briefcase className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teachersWithRolesCount} Guru
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Guru Aktif Mengajar</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teachers.filter((t) => t.status === 'Aktif').length} Aktif
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama guru, NIP, email, mapel, atau jabatan..."
            className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 w-72 sm:w-80"
          />
        </div>

        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          aria-label="Filter unit guru"
          className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
        >
          <option value="ALL">Semua Unit ({teachers.length} Guru)</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code} — {u.name}
            </option>
          ))}
        </select>
      </div>

      {/* Teachers Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">Belum ada data guru yang sesuai</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Tambahkan guru di unit ini terlebih dahulu untuk menyusun struktur dan jabatan unit.
            </p>
            <button
              type="button"
              onClick={() => onAddTeacher(unitFilter !== 'ALL' ? unitFilter : units[0]?.id)}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
            >
              Tambah Data Guru
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Nama Guru, NIP &amp; Email</th>
                  <th className="py-3 px-4">Unit / Lembaga</th>
                  <th className="py-3 px-4">Bidang Ajar / Mapel</th>
                  <th className="py-3 px-4">Jabatan di Struktur Unit</th>
                  <th className="py-3 px-4">Status &amp; Login</th>
                  <th className="py-3 px-4 text-right">Penugasan &amp; Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((teacher) => {
                  const unit = unitMap.get(teacher.unitId);
                  const positions = teacherPositionsMap.get(teacher.id) || [];
                  const loginInfo = loginMap.get(teacher.id);
                  const hasValidEmail = Boolean(teacher.email && teacher.email.includes('@'));
                  return (
                    <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{teacher.fullName}</p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          {teacher.nip}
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
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap space-y-1">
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
                        <div>
                          {loginInfo?.hasAccount ? (
                            <span className="inline-block text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              Akun Aktif
                              {loginInfo.accountRole === 'PENGURUS_UNIT'
                                ? ' · Pengurus Unit'
                                : loginInfo.accountRole === 'PENGURUS_YAYASAN'
                                  ? ' · Pengurus Yayasan'
                                  : ''}
                            </span>
                          ) : teacher.status === 'Nonaktif' ? (
                            <span className="inline-block text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                              Login Nonaktif
                            </span>
                          ) : hasValidEmail ? (
                            <span className="inline-block text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                              Siap Aktivasi (NIP)
                            </span>
                          ) : (
                            <span className="inline-block text-[11px] text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                              Butuh Email
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAssignPosition(teacher)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                            title="Tambah jabatan struktural untuk guru ini"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah Jabatan</span>
                          </button>
                          {onManageTeacherLogin && (
                            <button
                              type="button"
                              onClick={() => onManageTeacherLogin(teacher, loginInfo)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
                              title="Atur atau reset kata sandi login guru ini"
                            >
                              <KeyRound className="w-3 h-3 text-slate-500" />
                              <span>Atur Sandi</span>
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
    </div>
  );
}
