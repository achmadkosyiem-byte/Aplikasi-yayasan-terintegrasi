import { useMemo } from 'react';
import {
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  KeyRound,
  Network,
  ScanBarcode,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  ClassGroupRecord,
  DayOfWeek,
  FoundationUnit,
  PpdbUnitConfig,
  ScheduleEntry,
  SubjectRecord,
  TeacherRecord,
  UnitMember,
} from '../types/foundation';

interface TeacherPortalViewProps {
  currentUser: AuthUser;
  teacher: TeacherRecord | null;
  unit: FoundationUnit | null;
  members: UnitMember[];
  subjects: SubjectRecord[];
  classGroups: ClassGroupRecord[];
  schedules: ScheduleEntry[];
  ppdbConfigs: PpdbUnitConfig[];
  studentsCount: number;
  onChangePassword: () => void;
  onOpenRoute: (route: 'unit' | 'curriculum' | 'students' | 'ppdb' | 'attendance') => void;
}

const DAY_ORDER: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export function TeacherPortalView({
  currentUser,
  teacher,
  unit,
  members,
  subjects,
  classGroups,
  schedules,
  ppdbConfigs,
  studentsCount,
  onChangePassword,
  onOpenRoute,
}: TeacherPortalViewProps) {
  const teacherStructuralRoles = useMemo(() => {
    if (!teacher) return [];
    return members.filter(
      (m) =>
        m.teacherId === teacher.id ||
        m.fullName.trim().toLowerCase() === teacher.fullName.trim().toLowerCase()
    );
  }, [members, teacher]);

  const teacherSubjects = useMemo(() => {
    if (!teacher) return [];
    return subjects.filter((s) => s.teacherId === teacher.id);
  }, [subjects, teacher]);

  const homeroomClasses = useMemo(() => {
    if (!teacher) return [];
    return classGroups.filter((cg) => cg.homeroomTeacherId === teacher.id);
  }, [classGroups, teacher]);

  const mySchedules = useMemo(() => {
    if (!teacher) return [];
    return schedules
      .filter((sch) => sch.teacherId === teacher.id)
      .sort((a, b) => {
        const d = DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day);
        if (d !== 0) return d;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [schedules, teacher]);

  const myPpdbAssignments = useMemo(() => {
    if (!teacher) return [];
    const results: Array<{ unitId: string; role: string; isOpen: boolean; academicYearLabel: string }> =
      [];
    for (const cfg of ppdbConfigs) {
      const matched = (cfg.committeeAssignments || []).filter((a) => a.memberId === teacher.id);
      if (matched.length > 0) {
        for (const a of matched) {
          results.push({
            unitId: cfg.unitId,
            role: a.role,
            isOpen: cfg.isOpen,
            academicYearLabel: cfg.academicYearLabel,
          });
        }
      } else {
        const fallbackIds = new Set([
          ...(cfg.committeeIds || []),
          ...(cfg.treasurerIds || []),
          ...(cfg.verifierIds || []),
        ]);
        if (fallbackIds.has(teacher.id)) {
          const role = cfg.treasurerIds?.includes(teacher.id)
            ? 'Bendahara'
            : cfg.verifierIds?.includes(teacher.id)
              ? 'Verifikator'
              : 'Anggota';
          results.push({
            unitId: cfg.unitId,
            role,
            isOpen: cfg.isOpen,
            academicYearLabel: cfg.academicYearLabel,
          });
        }
      }
    }
    return results;
  }, [ppdbConfigs, teacher]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-emerald-900 font-medium">
            Portal Guru Yayasan
          </p>
          <h1
            className="text-2xl font-semibold text-slate-900 mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Assalamu&apos;alaikum, {teacher?.fullName || currentUser.fullName}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-2">
            {teacher?.nip && <span className="font-mono text-slate-700">NIP: {teacher.nip}</span>}
            {teacher?.subject && (
              <>
                <span className="text-slate-300">·</span>
                <span>Bidang Ajar: {teacher.subject}</span>
              </>
            )}
            {unit && (
              <>
                <span className="text-slate-300">·</span>
                <span className="font-medium text-emerald-800">{unit.name}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-center">
          <button
            type="button"
            onClick={() => onOpenRoute('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>Scan Barcode Absensi</span>
          </button>
          <button
            type="button"
            onClick={onChangePassword}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-500" />
            <span>Ubah Kata Sandi</span>
          </button>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Unit Penempatan</span>
            <Building2 className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-base font-semibold text-slate-900 mt-2 truncate">
            {unit?.name || 'Unit Belum Ditentukan'}
          </p>
          <p className="text-xs text-slate-500 mt-1">{unit?.category || '-'}</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Mapel Diampu</span>
            <BookOpen className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {teacherSubjects.length} Mapel
          </p>
          <p className="text-xs text-slate-500 mt-1">Terdaftar pada kurikulum unit</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Jadwal Mengajar</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {mySchedules.length} Sesi / Pekan
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {homeroomClasses.length > 0
              ? `Wali Kelas: ${homeroomClasses.map((c) => c.name).join(', ')}`
              : 'Pengajar kelas / bidang'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Peserta Didik Unit</span>
            <GraduationCap className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {studentsCount} Siswa
          </p>
          <p className="text-xs text-slate-500 mt-1">Terdaftar pada unit penempatan</p>
        </div>
      </section>

      {/* Structural & PPDB Committee Roles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-emerald-800" />
              <h2 className="text-base font-semibold text-slate-900">
                Jabatan Struktural di Unit
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenRoute('unit')}
              className="text-xs font-medium text-emerald-800 hover:underline"
            >
              Lihat Profil &amp; Struktur Unit
            </button>
          </div>

          {teacherStructuralRoles.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Saat ini Anda tercatat sebagai tenaga pendidik aktif tanpa jabatan struktural tambahan.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {teacherStructuralRoles.map((roleItem) => (
                <div key={roleItem.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{roleItem.role}</p>
                    <p className="text-xs text-slate-500">
                      {roleItem.structureLevel || 'Pelaksana'} · {roleItem.division}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500">{roleItem.termPeriod || '-'}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-800" />
              <h2 className="text-base font-semibold text-slate-900">Penugasan Panitia PPDB</h2>
            </div>
            {myPpdbAssignments.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenRoute('ppdb')}
                className="text-xs font-medium text-emerald-800 hover:underline"
              >
                Buka Layanan PPDB
              </button>
            )}
          </div>

          {myPpdbAssignments.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Anda belum ditugaskan sebagai Panitia PPDB pada periode berjalan. Penugasan dapat
              diatur oleh Pengurus Unit.
            </p>
          ) : (
            <div className="space-y-2.5">
              {myPpdbAssignments.map((item, index) => (
                <div
                  key={`${item.unitId}-${item.role}-${index}`}
                  className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      Panitia PPDB · {item.role}
                    </p>
                    <p className="text-xs text-slate-600">
                      Tahun Ajaran {item.academicYearLabel} · Status:{' '}
                      {item.isOpen ? 'Pendaftaran Dibuka' : 'Ditutup'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenRoute('ppdb')}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors shrink-0"
                  >
                    Kelola PPDB
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Teaching Schedule Table */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Jadwal Mengajar Saya</h2>
            <p className="text-xs text-slate-500">
              Jadwal pelajaran yang ditugaskan kepada Anda pada unit {unit?.name || ''}.
            </p>
          </div>
          {unit?.category === 'Formal' && (
            <button
              type="button"
              onClick={() => onOpenRoute('curriculum')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Lihat Kurikulum &amp; Kaldik Lengkap
            </button>
          )}
        </div>

        {mySchedules.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada jadwal mengajar khusus yang tertaut ke akun Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Hari</th>
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Kelas / Rombel</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Ruang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {mySchedules.map((sch) => {
                  const subj = subjectMap.get(sch.subjectId);
                  return (
                    <tr key={sch.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">{sch.day}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                        {sch.startTime} – {sch.endTime}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-emerald-900">
                        {sch.className}
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-900">
                        {subj?.name || sch.subjectId}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{sch.room || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quick Access Navigation */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onOpenRoute('attendance')}
          className="p-4 bg-white border border-emerald-200 rounded-xl text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <ScanBarcode className="w-4 h-4" />
            <span>Scan Barcode Absensi</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Catat kehadiran siswa pada jam pelajaran Anda &amp; kirim WA ke orang tua.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenRoute('unit')}
          className="p-4 bg-white border border-stone-200 rounded-xl text-left hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
        >
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <Users className="w-4 h-4" />
            <span>Profil Unit &amp; Daftar Guru</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Lihat program unit, susunan struktur organisasi, dan daftar rekan pendidik.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenRoute('students')}
          className="p-4 bg-white border border-stone-200 rounded-xl text-left hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
        >
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <GraduationCap className="w-4 h-4" />
            <span>Daftar Siswa / Santri Unit</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Akses buku induk peserta didik &amp; cetak kartu barcode siswa unit Anda.
          </p>
        </button>

        {unit?.category === 'Formal' ? (
          <button
            type="button"
            onClick={() => onOpenRoute('curriculum')}
            className="p-4 bg-white border border-stone-200 rounded-xl text-left hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
          >
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
              <CalendarDays className="w-4 h-4" />
              <span>Kurikulum, Jadwal &amp; Kaldik</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Pantau jadwal pelajaran mingguan, silabus KKM, serta cetak kalender akademik.
            </p>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenRoute('ppdb')}
            className="p-4 bg-white border border-stone-200 rounded-xl text-left hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
          >
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
              <ClipboardCheck className="w-4 h-4" />
              <span>Layanan PPDB Unit</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Pantau informasi penerimaan peserta didik baru &amp; penugasan panitia unit.
            </p>
          </button>
        )}
      </section>
    </div>
  );
}
