import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  LayoutGrid,
  List,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AcademicCalendarEvent,
  AcademicEventType,
  AcademicYearRecord,
  ClassGroupRecord,
  CurriculumStandardRecord,
  DayOfWeek,
  FoundationUnit,
  ScheduleEntry,
  SubjectGroup,
  SubjectRecord,
  TeacherRecord,
} from '../types/foundation';

export type CurriculumSubTab =
  | 'academic-years'
  | 'class-groups'
  | 'subjects'
  | 'schedules'
  | 'standards'
  | 'calendar';

interface SchedulePrefill {
  day?: DayOfWeek;
  startTime?: string;
  endTime?: string;
  className?: string;
}

interface CurriculumViewProps {
  unit: FoundationUnit | null;
  academicYears: AcademicYearRecord[];
  classGroups: ClassGroupRecord[];
  subjects: SubjectRecord[];
  schedules: ScheduleEntry[];
  standards: CurriculumStandardRecord[];
  calendarEvents: AcademicCalendarEvent[];
  teachers: TeacherRecord[];
  activeTab: CurriculumSubTab;
  readOnly?: boolean;
  onChangeTab: (tab: CurriculumSubTab) => void;
  onAddAcademicYear: () => void;
  onEditAcademicYear: (ay: AcademicYearRecord) => void;
  onActivateAcademicYear: (ay: AcademicYearRecord) => Promise<void>;
  onDeleteAcademicYear: (ay: AcademicYearRecord) => void;
  onAddClassGroup: (defaultAcademicYearId?: string) => void;
  onEditClassGroup: (cg: ClassGroupRecord) => void;
  onDeleteClassGroup: (cg: ClassGroupRecord) => void;
  onAddSubject: (defaultAcademicYearId?: string) => void;
  onEditSubject: (subject: SubjectRecord) => void;
  onDeleteSubject: (subject: SubjectRecord) => void;
  onAddSchedule: (defaultAcademicYearId?: string, prefill?: SchedulePrefill) => void;
  onEditSchedule: (schedule: ScheduleEntry) => void;
  onDeleteSchedule: (schedule: ScheduleEntry) => void;
  onUpdateActiveDays: (unitId: string, activeDays: DayOfWeek[]) => Promise<void>;
  onAddStandard: (defaultAcademicYearId?: string) => void;
  onEditStandard: (standard: CurriculumStandardRecord) => void;
  onDeleteStandard: (standard: CurriculumStandardRecord) => void;
  onAddCalendarEvent: (defaultAcademicYearId?: string) => void;
  onEditCalendarEvent: (event: AcademicCalendarEvent) => void;
  onDeleteCalendarEvent: (event: AcademicCalendarEvent) => void;
  onOpenPrintCalendar: (academicYear: AcademicYearRecord | null, events: AcademicCalendarEvent[]) => void;
}

const ALL_DAYS_ORDER: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const DEFAULT_ACTIVE_DAYS: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function CurriculumView({
  unit,
  academicYears,
  classGroups,
  subjects,
  schedules,
  standards,
  calendarEvents,
  teachers,
  activeTab,
  readOnly = false,
  onChangeTab,
  onAddAcademicYear,
  onEditAcademicYear,
  onActivateAcademicYear,
  onDeleteAcademicYear,
  onAddClassGroup,
  onEditClassGroup,
  onDeleteClassGroup,
  onAddSubject,
  onEditSubject,
  onDeleteSubject,
  onAddSchedule,
  onEditSchedule,
  onDeleteSchedule,
  onUpdateActiveDays,
  onAddStandard,
  onEditStandard,
  onDeleteStandard,
  onAddCalendarEvent,
  onEditCalendarEvent,
  onDeleteCalendarEvent,
  onOpenPrintCalendar,
}: CurriculumViewProps) {
  const unitAcademicYears = useMemo(
    () => (unit ? academicYears.filter((ay) => ay.unitId === unit.id) : []),
    [academicYears, unit]
  );

  const activeAcademicYear = useMemo(
    () => unitAcademicYears.find((ay) => ay.status === 'Aktif') || unitAcademicYears[0] || null,
    [unitAcademicYears]
  );

  const [selectedYearId, setSelectedYearId] = useState<string>('ACTIVE');
  const [subjectGroupFilter, setSubjectGroupFilter] = useState<'ALL' | SubjectGroup>('ALL');
  const [subjectQuery, setSubjectQuery] = useState('');
  const [dayFilter, setDayFilter] = useState<'ALL' | DayOfWeek>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [scheduleDisplayMode, setScheduleDisplayMode] = useState<'weekly-grid' | 'list'>('weekly-grid');
  const [savingActiveDays, setSavingActiveDays] = useState(false);
  const [eventTypeFilter, setEventTypeFilter] = useState<'ALL' | AcademicEventType>('ALL');

  useEffect(() => {
    setClassFilter('ALL');
  }, [unit?.id]);

  const resolvedYearId = useMemo(() => {
    if (selectedYearId === 'ALL') return 'ALL';
    if (selectedYearId === 'ACTIVE') return activeAcademicYear?.id || 'ALL';
    const stillExists = unitAcademicYears.some((ay) => ay.id === selectedYearId);
    return stillExists ? selectedYearId : activeAcademicYear?.id || 'ALL';
  }, [selectedYearId, activeAcademicYear, unitAcademicYears]);

  const currentDefaultAyId = resolvedYearId !== 'ALL' ? resolvedYearId : activeAcademicYear?.id;
  const resolvedAcademicYearObj = useMemo(() => {
    if (resolvedYearId === 'ALL') return activeAcademicYear;
    return unitAcademicYears.find((ay) => ay.id === resolvedYearId) || activeAcademicYear;
  }, [resolvedYearId, unitAcademicYears, activeAcademicYear]);

  const activeScheduleDays = useMemo(() => {
    if (!unit?.activeScheduleDays || unit.activeScheduleDays.length === 0) {
      return DEFAULT_ACTIVE_DAYS;
    }
    const filtered = ALL_DAYS_ORDER.filter((d) => unit.activeScheduleDays?.includes(d));
    return filtered.length > 0 ? filtered : DEFAULT_ACTIVE_DAYS;
  }, [unit]);

  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const academicYearMap = useMemo(
    () => new Map(unitAcademicYears.map((ay) => [ay.id, ay])),
    [unitAcademicYears]
  );
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const unitClassGroups = useMemo(() => {
    if (!unit) return [];
    return classGroups.filter(
      (cg) =>
        cg.unitId === unit.id &&
        (resolvedYearId === 'ALL' || cg.academicYearId === resolvedYearId)
    );
  }, [unit, classGroups, resolvedYearId]);

  const unitSubjects = useMemo(() => {
    if (!unit) return [];
    const q = subjectQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (s.unitId !== unit.id) return false;
      if (resolvedYearId !== 'ALL' && s.academicYearId !== resolvedYearId) return false;
      if (subjectGroupFilter !== 'ALL' && s.subjectGroup !== subjectGroupFilter) return false;
      if (q) {
        const teacherName = (s.teacherId ? teacherMap.get(s.teacherId)?.fullName : s.teacherName) || '';
        const matched =
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.gradeScope.toLowerCase().includes(q) ||
          teacherName.toLowerCase().includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [unit, subjects, resolvedYearId, subjectGroupFilter, subjectQuery, teacherMap]);

  const unitSchedulesAllForYear = useMemo(() => {
    if (!unit) return [];
    return schedules.filter(
      (sch) =>
        sch.unitId === unit.id &&
        (resolvedYearId === 'ALL' || sch.academicYearId === resolvedYearId)
    );
  }, [unit, schedules, resolvedYearId]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>([
      ...unitSchedulesAllForYear.map((s) => s.className),
      ...unitClassGroups.map((cg) => cg.name),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [unitSchedulesAllForYear, unitClassGroups]);

  const filteredSchedules = useMemo(() => {
    return unitSchedulesAllForYear
      .filter((sch) => {
        if (dayFilter !== 'ALL' && sch.day !== dayFilter) return false;
        if (classFilter !== 'ALL' && sch.className !== classFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const dayDiff = ALL_DAYS_ORDER.indexOf(a.day) - ALL_DAYS_ORDER.indexOf(b.day);
        if (dayDiff !== 0) return dayDiff;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [unitSchedulesAllForYear, dayFilter, classFilter]);

  const weeklySchedulesForClass = useMemo(() => {
    return unitSchedulesAllForYear
      .filter((sch) => classFilter === 'ALL' || sch.className === classFilter)
      .sort((a, b) => {
        const timeDiff = a.startTime.localeCompare(b.startTime);
        if (timeDiff !== 0) return timeDiff;
        return a.className.localeCompare(b.className);
      });
  }, [unitSchedulesAllForYear, classFilter]);

  const weeklyActiveSchedules = useMemo(
    () => weeklySchedulesForClass.filter((sch) => activeScheduleDays.includes(sch.day)),
    [weeklySchedulesForClass, activeScheduleDays]
  );

  const weeklyInactiveDaySchedules = useMemo(
    () => weeklySchedulesForClass.filter((sch) => !activeScheduleDays.includes(sch.day)),
    [weeklySchedulesForClass, activeScheduleDays]
  );

  const weeklyTimeSlots = useMemo(() => {
    const slotMap = new Map<string, { key: string; startTime: string; endTime: string }>();
    for (const sch of weeklyActiveSchedules) {
      const key = `${sch.startTime}-${sch.endTime}`;
      if (!slotMap.has(key)) {
        slotMap.set(key, { key, startTime: sch.startTime, endTime: sch.endTime });
      }
    }
    return Array.from(slotMap.values()).sort((a, b) => {
      const startDiff = a.startTime.localeCompare(b.startTime);
      if (startDiff !== 0) return startDiff;
      return a.endTime.localeCompare(b.endTime);
    });
  }, [weeklyActiveSchedules]);

  const handleToggleDay = async (day: DayOfWeek) => {
    if (!unit || savingActiveDays) return;
    const exists = activeScheduleDays.includes(day);
    if (exists && activeScheduleDays.length <= 1) return;
    const nextDays = exists
      ? activeScheduleDays.filter((d) => d !== day)
      : ALL_DAYS_ORDER.filter((d) => d === day || activeScheduleDays.includes(d));
    setSavingActiveDays(true);
    try {
      await onUpdateActiveDays(unit.id, nextDays);
    } finally {
      setSavingActiveDays(false);
    }
  };

  const handleApplyDayPreset = async (days: DayOfWeek[]) => {
    if (!unit || savingActiveDays) return;
    setSavingActiveDays(true);
    try {
      await onUpdateActiveDays(unit.id, days);
    } finally {
      setSavingActiveDays(false);
    }
  };

  const unitStandards = useMemo(() => {
    if (!unit) return [];
    return standards.filter(
      (std) =>
        std.unitId === unit.id &&
        (resolvedYearId === 'ALL' || std.academicYearId === resolvedYearId)
    );
  }, [unit, standards, resolvedYearId]);

  const unitCalendarEvents = useMemo(() => {
    if (!unit) return [];
    return calendarEvents
      .filter((ev) => {
        if (ev.unitId !== unit.id) return false;
        if (resolvedYearId !== 'ALL' && ev.academicYearId !== resolvedYearId) return false;
        if (eventTypeFilter !== 'ALL' && ev.eventType !== eventTypeFilter) return false;
        return true;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [unit, calendarEvents, resolvedYearId, eventTypeFilter]);

  const totalWeeklyHours = useMemo(
    () =>
      subjects
        .filter(
          (s) =>
            unit &&
            s.unitId === unit.id &&
            (resolvedYearId === 'ALL' || s.academicYearId === resolvedYearId)
        )
        .reduce((sum, s) => sum + s.weeklyHours, 0),
    [subjects, unit, resolvedYearId]
  );

  if (!unit || unit.category !== 'Formal') {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
        <p className="text-base font-semibold text-slate-900">
          Menu Kurikulum Khusus Unit Pendidikan Formal
        </p>
        <p className="text-sm text-slate-500 mt-1.5 max-w-lg mx-auto">
          Pengelolaan Tahun Ajaran, Rombel &amp; Wali Kelas, Matapelajaran, Jadwal Pelajaran, KKM
          &amp; Silabus, serta Kalender Akademik hanya tersedia untuk satuan pendidikan formal
          (SD/MI, SMP/MTs, SMA/MA).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
            Kurikulum Pendidikan Formal · {unit.unitType || unit.code}
          </p>
          <h1
            className="text-2xl font-semibold text-slate-900 tracking-tight mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Kurikulum {unit.name}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola tahun ajaran, rombongan belajar &amp; wali kelas, matapelajaran, jadwal
            pelajaran, KKM &amp; silabus, serta kalender akademik sekolah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!readOnly && activeTab === 'academic-years' && (
            <button
              type="button"
              onClick={onAddAcademicYear}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Tahun Ajaran</span>
            </button>
          )}
          {!readOnly && activeTab === 'class-groups' && (
            <button
              type="button"
              onClick={() => onAddClassGroup(currentDefaultAyId)}
              disabled={unitAcademicYears.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Rombel</span>
            </button>
          )}
          {!readOnly && activeTab === 'subjects' && (
            <button
              type="button"
              onClick={() => onAddSubject(currentDefaultAyId)}
              disabled={unitAcademicYears.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Matapelajaran</span>
            </button>
          )}
          {!readOnly && activeTab === 'schedules' && (
            <button
              type="button"
              onClick={() => onAddSchedule(currentDefaultAyId)}
              disabled={unitAcademicYears.length === 0 || unitSubjects.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Jadwal Pelajaran</span>
            </button>
          )}
          {!readOnly && activeTab === 'standards' && (
            <button
              type="button"
              onClick={() => onAddStandard(currentDefaultAyId)}
              disabled={unitAcademicYears.length === 0 || unitSubjects.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah KKM &amp; Silabus</span>
            </button>
          )}
          {activeTab === 'calendar' && (
            <>
              <button
                type="button"
                onClick={() => onOpenPrintCalendar(resolvedAcademicYearObj, unitCalendarEvents)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Kalender Pendidikan</span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onAddCalendarEvent(currentDefaultAyId)}
                  disabled={unitAcademicYears.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Agenda Akademik</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Tahun Ajaran Aktif</span>
            <CalendarDays className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {activeAcademicYear
              ? `${activeAcademicYear.yearLabel} · ${activeAcademicYear.semester}`
              : 'Belum Ditetapkan'}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {activeAcademicYear?.curriculumFramework || `${unitAcademicYears.length} periode tercatat`}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Rombel &amp; Wali Kelas</span>
            <Users className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {unitClassGroups.length} Rombel Aktif
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {unitClassGroups.reduce((sum, cg) => sum + cg.studentCount, 0)} siswa terdata di kelas
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Matapelajaran &amp; KKM</span>
            <BookOpen className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {unitSubjects.length} Mapel · {totalWeeklyHours} JP/Minggu
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {unitStandards.filter((s) => s.syllabusStatus === 'Tersusun').length} silabus tersusun
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Jadwal &amp; Agenda Akademik</span>
            <Clock className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {unitSchedulesAllForYear.length} Sesi · {unitCalendarEvents.length} Agenda
          </p>
          <p className="text-xs text-slate-500 mt-1">
            PTS, PAS, Rapor &amp; KBM efektif
          </p>
        </div>
      </section>

      {/* Sub-navigation Tabs + Year Context Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg"
          role="tablist"
          aria-label="Bagian Kurikulum"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'academic-years'}
            onClick={() => onChangeTab('academic-years')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'academic-years'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tahun Ajaran ({unitAcademicYears.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'class-groups'}
            onClick={() => onChangeTab('class-groups')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'class-groups'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rombel &amp; Wali Kelas ({classGroups.filter((c) => c.unitId === unit.id).length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'subjects'}
            onClick={() => onChangeTab('subjects')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'subjects'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Matapelajaran ({subjects.filter((s) => s.unitId === unit.id).length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedules'}
            onClick={() => onChangeTab('schedules')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'schedules'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Jadwal Pelajaran ({schedules.filter((s) => s.unitId === unit.id).length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'standards'}
            onClick={() => onChangeTab('standards')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'standards'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            KKM &amp; Silabus ({standards.filter((st) => st.unitId === unit.id).length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calendar'}
            onClick={() => onChangeTab('calendar')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'calendar'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kalender Akademik ({calendarEvents.filter((ev) => ev.unitId === unit.id).length})
          </button>
        </div>

        {activeTab !== 'academic-years' && (
          <div className="flex items-center gap-2">
            <label htmlFor="curriculum-year-filter" className="text-xs text-slate-500">
              Tahun Ajaran:
            </label>
            <select
              id="curriculum-year-filter"
              value={resolvedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
            >
              <option value="ALL">Semua Tahun Ajaran</option>
              {unitAcademicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.yearLabel} · Semester {ay.semester}
                  {ay.status === 'Aktif' ? ' (Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: TAHUN AJARAN */}
      {activeTab === 'academic-years' && (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          {unitAcademicYears.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">Belum ada data tahun ajaran</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Tambahkan tahun ajaran dan semester agar seluruh perangkat kurikulum dapat disusun.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={onAddAcademicYear}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                >
                  + Tambah Tahun Ajaran
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Tahun Ajaran &amp; Semester</th>
                    <th className="py-3 px-4">Kurikulum Acuan</th>
                    <th className="py-3 px-4">Rentang Tanggal</th>
                    <th className="py-3 px-4">Perangkat Kurikulum</th>
                    <th className="py-3 px-4">Status</th>
                    {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {unitAcademicYears.map((ay) => {
                    const cgCount = classGroups.filter((c) => c.academicYearId === ay.id).length;
                    const subjCount = subjects.filter((s) => s.academicYearId === ay.id).length;
                    const schCount = schedules.filter((s) => s.academicYearId === ay.id).length;
                    return (
                      <tr key={ay.id} className="hover:bg-stone-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900 font-mono tabular-nums">
                            {ay.yearLabel}
                          </p>
                          <p className="text-xs text-slate-500">Semester {ay.semester}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          {ay.curriculumFramework}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {ay.startDate} s.d. {ay.endDate}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums">
                          {cgCount} Rombel · {subjCount} Mapel · {schCount} Sesi
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${
                              ay.status === 'Aktif'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : ay.status === 'Direncanakan'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {ay.status}
                          </span>
                        </td>
                        {!readOnly && (
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {ay.status !== 'Aktif' && (
                                <button
                                  type="button"
                                  onClick={() => void onActivateAcademicYear(ay)}
                                  className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors"
                                >
                                  Jadikan Aktif
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditAcademicYear(ay)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                aria-label={`Ubah ${ay.yearLabel}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteAcademicYear(ay)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                aria-label={`Hapus ${ay.yearLabel}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROMBEL & WALI KELAS */}
      {activeTab === 'class-groups' && (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          {unitClassGroups.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                Belum ada rombongan belajar terdaftar
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Tetapkan kelas/rombel beserta wali kelas dari data guru unit pada tahun ajaran ini.
              </p>
              {!readOnly && unitAcademicYears.length > 0 && (
                <button
                  type="button"
                  onClick={() => onAddClassGroup(currentDefaultAyId)}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                >
                  + Tambah Rombel
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Nama Rombel / Kelas</th>
                    <th className="py-3 px-4">Tingkat &amp; Program</th>
                    <th className="py-3 px-4">Wali Kelas</th>
                    <th className="py-3 px-4">Ruang</th>
                    <th className="py-3 px-4">Siswa / Kuota</th>
                    {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {unitClassGroups.map((cg) => {
                    const teacher = cg.homeroomTeacherId
                      ? teacherMap.get(cg.homeroomTeacherId)
                      : null;
                    const ay = academicYearMap.get(cg.academicYearId);
                    return (
                      <tr key={cg.id} className="hover:bg-stone-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900">{cg.name}</p>
                          {ay && (
                            <p className="text-[11px] text-slate-500">
                              TA {ay.yearLabel} · {ay.semester}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-xs font-medium text-slate-800">{cg.gradeLevel}</p>
                          <p className="text-[11px] text-slate-500">{cg.programTrack}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          {teacher?.fullName || cg.homeroomTeacherName || 'Belum ditentukan'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {cg.room}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-800 tabular-nums whitespace-nowrap">
                          {cg.studentCount} / {cg.capacity} siswa
                        </td>
                        {!readOnly && (
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditClassGroup(cg)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                aria-label={`Ubah ${cg.name}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteClassGroup(cg)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                aria-label={`Hapus ${cg.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MATAPELAJARAN */}
      {activeTab === 'subjects' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={subjectQuery}
                onChange={(e) => setSubjectQuery(e.target.value)}
                placeholder="Cari kode, matapelajaran, atau guru..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
              />
            </div>
            <select
              value={subjectGroupFilter}
              onChange={(e) => setSubjectGroupFilter(e.target.value as 'ALL' | SubjectGroup)}
              className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
            >
              <option value="ALL">Semua Kelompok Mapel</option>
              <option value="Pendidikan Agama & Diniyah">Pendidikan Agama &amp; Diniyah</option>
              <option value="Umum Nasional">Umum Nasional</option>
              <option value="Muatan Lokal & Bahasa">Muatan Lokal &amp; Bahasa</option>
            </select>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            {unitSubjects.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  Belum ada matapelajaran untuk filter ini
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Tambahkan matapelajaran beserta beban jam per minggu dan guru pengampunya.
                </p>
                {!readOnly && unitAcademicYears.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onAddSubject(currentDefaultAyId)}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                  >
                    + Tambah Matapelajaran
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">Kode</th>
                      <th className="py-3 px-4">Matapelajaran</th>
                      <th className="py-3 px-4">Kelompok</th>
                      <th className="py-3 px-4">Cakupan Kelas</th>
                      <th className="py-3 px-4">Beban</th>
                      <th className="py-3 px-4">Guru Pengampu</th>
                      {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {unitSubjects.map((subj) => {
                      const ay = academicYearMap.get(subj.academicYearId);
                      const teacher = subj.teacherId ? teacherMap.get(subj.teacherId) : null;
                      return (
                        <tr key={subj.id} className="hover:bg-stone-50/70 transition-colors">
                          <td className="py-3 px-4 text-xs font-mono font-medium text-slate-700 whitespace-nowrap">
                            {subj.code}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900 text-sm">{subj.name}</p>
                            {ay && (
                              <p className="text-[11px] text-slate-500">
                                TA {ay.yearLabel} · {ay.semester}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">{subj.subjectGroup}</td>
                          <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {subj.gradeScope}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono font-medium text-slate-800 tabular-nums whitespace-nowrap">
                            {subj.weeklyHours} JP/mgg
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {teacher?.fullName || subj.teacherName || 'Belum ditentukan'}
                          </td>
                          {!readOnly && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditSubject(subj)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                  aria-label={`Ubah ${subj.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteSubject(subj)}
                                  className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                  aria-label={`Hapus ${subj.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: JADWAL PELAJARAN (TABEL 1 MINGGU + PENGATURAN HARI AKTIF) */}
      {activeTab === 'schedules' && (
        <div className="space-y-4">
          {/* Pengaturan Hari Aktif 1 Minggu */}
          {!readOnly && (
          <div className="bg-white border border-stone-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Pengaturan Hari Aktif KBM (1 Minggu)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Pilih hari apa saja yang diaktifkan untuk jadwal sekolah unit ini ({activeScheduleDays.length} hari aktif).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingActiveDays}
                  onClick={() =>
                    void handleApplyDayPreset(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'])
                  }
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-md transition-colors disabled:opacity-50"
                >
                  5 Hari (Sen–Jum)
                </button>
                <button
                  type="button"
                  disabled={savingActiveDays}
                  onClick={() =>
                    void handleApplyDayPreset([
                      'Senin',
                      'Selasa',
                      'Rabu',
                      'Kamis',
                      'Jumat',
                      'Sabtu',
                    ])
                  }
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-md transition-colors disabled:opacity-50"
                >
                  6 Hari (Sen–Sab)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ALL_DAYS_ORDER.map((day) => {
                const isActive = activeScheduleDays.includes(day);
                const isLastActive = isActive && activeScheduleDays.length <= 1;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={savingActiveDays || isLastActive}
                    onClick={() => void handleToggleDay(day)}
                    aria-pressed={isActive}
                    title={
                      isLastActive
                        ? 'Minimal 1 hari sekolah harus tetap aktif'
                        : isActive
                          ? `Nonaktifkan hari ${day}`
                          : `Aktifkan hari ${day}`
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      isActive
                        ? 'bg-emerald-800 text-white border-emerald-800 hover:bg-emerald-900'
                        : 'bg-stone-50 text-slate-500 border-stone-200 hover:bg-stone-100 hover:text-slate-800'
                    } ${isLastActive ? 'cursor-not-allowed opacity-90' : ''}`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                        isActive
                          ? 'border-emerald-300/60 bg-emerald-700 text-white'
                          : 'border-stone-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span>{day}</span>
                  </button>
                );
              })}
              {savingActiveDays && (
                <span className="text-[11px] text-emerald-700 ml-1">Menyimpan pengaturan...</span>
              )}
            </div>
          </div>
          )}

          {/* Filter Bar + Mode Tampilan */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
              >
                <option value="ALL">Semua Kelas / Rombel</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>

              {scheduleDisplayMode === 'list' && (
                <select
                  value={dayFilter}
                  onChange={(e) => setDayFilter(e.target.value as 'ALL' | DayOfWeek)}
                  className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
                >
                  <option value="ALL">Semua Hari</option>
                  {ALL_DAYS_ORDER.map((d) => (
                    <option key={d} value={d}>
                      {d}
                      {!activeScheduleDays.includes(d) ? ' (Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setScheduleDisplayMode('weekly-grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  scheduleDisplayMode === 'weekly-grid'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Tabel 1 Minggu</span>
              </button>
              <button
                type="button"
                onClick={() => setScheduleDisplayMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  scheduleDisplayMode === 'list'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Daftar Sesi</span>
              </button>
            </div>
          </div>

          {/* TAMPILAN UTAMA: TABEL JADWAL 1 MINGGU */}
          {scheduleDisplayMode === 'weekly-grid' ? (
            <div className="space-y-3">
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                {weeklyTimeSlots.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      Belum ada jadwal pelajaran pada hari aktif untuk filter ini
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      Susun jam pelajaran mingguan berdasarkan matapelajaran dan guru unit ini.
                    </p>
                    {!readOnly && unitAcademicYears.length > 0 && subjects.some((s) => s.unitId === unit.id) && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddSchedule(currentDefaultAyId, {
                            day: activeScheduleDays[0],
                            className: classFilter !== 'ALL' ? classFilter : undefined,
                          })
                        }
                        className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                      >
                        + Tambah Jadwal Pelajaran
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[780px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                          <th className="py-3 px-3.5 w-32 border-r border-stone-200 bg-[#fbf9f4] sticky left-0 z-10">
                            Jam Pelajaran
                          </th>
                          {activeScheduleDays.map((day) => {
                            const daySessionCount = weeklyActiveSchedules.filter(
                              (s) => s.day === day
                            ).length;
                            return (
                              <th
                                key={day}
                                className="py-3 px-3 border-r last:border-r-0 border-stone-200 min-w-[165px]"
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-emerald-950">{day}</span>
                                  <span className="text-[10px] font-mono font-normal text-slate-400">
                                    {daySessionCount} sesi
                                  </span>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-xs">
                        {weeklyTimeSlots.map((slot) => (
                          <tr key={slot.key} className="align-top">
                            <td className="py-3 px-3.5 border-r border-stone-200 bg-[#fdfcf9] sticky left-0 z-10 font-mono text-slate-800 tabular-nums whitespace-nowrap">
                              <p className="font-semibold">{slot.startTime}</p>
                              <p className="text-[11px] text-slate-400">s.d. {slot.endTime}</p>
                            </td>
                            {activeScheduleDays.map((day) => {
                              const cellSchedules = weeklyActiveSchedules.filter(
                                (sch) =>
                                  sch.day === day &&
                                  sch.startTime === slot.startTime &&
                                  sch.endTime === slot.endTime
                              );
                              return (
                                <td
                                  key={day}
                                  className="p-2 border-r last:border-r-0 border-stone-200 bg-white align-top"
                                >
                                  <div className="space-y-2">
                                    {cellSchedules.map((sch) => {
                                      const subj = subjectMap.get(sch.subjectId);
                                      const teacher = sch.teacherId
                                        ? teacherMap.get(sch.teacherId)
                                        : subj?.teacherId
                                          ? teacherMap.get(subj.teacherId)
                                          : null;
                                      return (
                                        <div
                                          key={sch.id}
                                          className="group rounded-lg border border-stone-200 bg-[#fbf9f4] hover:border-emerald-300 hover:bg-emerald-50/40 p-2.5 transition-colors"
                                        >
                                          <div className="flex items-start justify-between gap-1.5">
                                            <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded">
                                              {sch.className}
                                            </span>
                                            {!readOnly && (
                                              <div className="inline-flex items-center gap-0.5 shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() => onEditSchedule(sch)}
                                                  className="p-1 text-slate-400 hover:text-slate-900 hover:bg-white rounded transition-colors"
                                                  aria-label={`Ubah jadwal ${subj?.name || sch.className}`}
                                                >
                                                  <Edit3 className="w-3 h-3" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => onDeleteSchedule(sch)}
                                                  className="p-1 text-slate-400 hover:text-rose-700 hover:bg-white rounded transition-colors"
                                                  aria-label={`Hapus jadwal ${subj?.name || sch.className}`}
                                                >
                                                  <Trash2 className="w-3 h-3" />
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                          <p className="font-semibold text-slate-900 text-xs leading-snug mt-1.5">
                                            {subj?.name || 'Matapelajaran'}
                                          </p>
                                          <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                                            {teacher?.fullName || subj?.teacherName || 'Guru Unit'}
                                          </p>
                                          <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                            {sch.room}
                                          </p>
                                        </div>
                                      );
                                    })}

                                    {!readOnly &&
                                      unitAcademicYears.length > 0 &&
                                      subjects.some((s) => s.unitId === unit.id) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onAddSchedule(currentDefaultAyId, {
                                              day,
                                              startTime: slot.startTime,
                                              endTime: slot.endTime,
                                              className:
                                                classFilter !== 'ALL' ? classFilter : undefined,
                                            })
                                          }
                                          className={`w-full py-1.5 px-2 text-[11px] rounded-md border border-dashed transition-colors ${
                                            cellSchedules.length === 0
                                              ? 'border-stone-200 text-slate-400 hover:border-emerald-400 hover:text-emerald-800 hover:bg-emerald-50/40'
                                              : 'border-transparent text-slate-400 hover:border-stone-300 hover:text-slate-700 hover:bg-stone-50'
                                          }`}
                                        >
                                          + Isi Jam
                                        </button>
                                      )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {weeklyInactiveDaySchedules.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <span>
                    Terdapat <strong>{weeklyInactiveDaySchedules.length} sesi jadwal</strong> pada
                    hari yang sedang dinonaktifkan (
                    {Array.from(new Set(weeklyInactiveDaySchedules.map((s) => s.day))).join(', ')}
                    ).
                  </span>
                  <button
                    type="button"
                    onClick={() => setScheduleDisplayMode('list')}
                    className="font-semibold underline underline-offset-2 hover:text-amber-950"
                  >
                    Lihat di Daftar Sesi
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* MODE DAFTAR SESI */
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              {filteredSchedules.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    Belum ada jadwal pelajaran untuk filter ini
                  </p>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Susun jam pelajaran mingguan berdasarkan matapelajaran dan guru unit ini.
                  </p>
                  {!readOnly && unitAcademicYears.length > 0 && subjects.some((s) => s.unitId === unit.id) && (
                    <button
                      type="button"
                      onClick={() => onAddSchedule(currentDefaultAyId)}
                      className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                    >
                      + Tambah Jadwal Pelajaran
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Hari</th>
                        <th className="py-3 px-4">Jam Pelajaran</th>
                        <th className="py-3 px-4">Kelas</th>
                        <th className="py-3 px-4">Matapelajaran</th>
                        <th className="py-3 px-4">Guru Pengampu</th>
                        <th className="py-3 px-4">Ruang</th>
                        {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-sm">
                      {filteredSchedules.map((sch) => {
                        const subj = subjectMap.get(sch.subjectId);
                        const teacher = sch.teacherId
                          ? teacherMap.get(sch.teacherId)
                          : subj?.teacherId
                            ? teacherMap.get(subj.teacherId)
                            : null;
                        const dayDisabled = !activeScheduleDays.includes(sch.day);
                        return (
                          <tr key={sch.id} className="hover:bg-stone-50/70 transition-colors">
                            <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                              <span className={dayDisabled ? 'text-amber-700' : 'text-emerald-900'}>
                                {sch.day}
                              </span>
                              {dayDisabled && (
                                <span className="ml-1.5 text-[10px] font-normal text-amber-700">
                                  (Nonaktif)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              {sch.startTime} – {sch.endTime}
                            </td>
                            <td className="py-3 px-4 text-xs font-medium text-slate-900 whitespace-nowrap">
                              {sch.className}
                            </td>
                            <td className="py-3 px-4">
                              <p className="text-sm font-medium text-slate-900">
                                {subj?.name || 'Matapelajaran'}
                              </p>
                              {subj && (
                                <p className="text-[11px] font-mono text-slate-500">{subj.code}</p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700">
                              {teacher?.fullName || subj?.teacherName || 'Belum ditentukan'}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                              {sch.room}
                            </td>
                            {!readOnly && (
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onEditSchedule(sch)}
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                    aria-label={`Ubah jadwal ${subj?.name || sch.className}`}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteSchedule(sch)}
                                    className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                    aria-label={`Hapus jadwal ${subj?.name || sch.className}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: KKM / KKTP & SILABUS */}
      {activeTab === 'standards' && (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          {unitStandards.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                Belum ada standar KKM &amp; silabus tercatat
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Tetapkan nilai ketuntasan minimal (KKM/KKTP), bobot penilaian (Formatif, PTS, PAS),
                serta ringkasan capaian pembelajaran per matapelajaran.
              </p>
              {!readOnly && unitAcademicYears.length > 0 && unitSubjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => onAddStandard(currentDefaultAyId)}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                >
                  + Tambah KKM &amp; Silabus
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Matapelajaran</th>
                    <th className="py-3 px-4">KKM / KKTP</th>
                    <th className="py-3 px-4">Bobot (Frm / PTS / PAS)</th>
                    <th className="py-3 px-4">Fokus Capaian &amp; Silabus (ATP/CP)</th>
                    <th className="py-3 px-4">Status Modul Ajar</th>
                    {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {unitStandards.map((std) => {
                    const subj = subjectMap.get(std.subjectId);
                    const ay = academicYearMap.get(std.academicYearId);
                    return (
                      <tr key={std.id} className="hover:bg-stone-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900 text-sm">
                            {subj?.name || 'Matapelajaran'}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {subj?.code}
                            {ay ? ` · TA ${ay.yearLabel} (${ay.semester})` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-emerald-900 tabular-nums whitespace-nowrap">
                          {std.kkmScore}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {std.formativeWeight}% / {std.midtermWeight}% / {std.finalWeight}%
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-md">
                          {std.competencyFocus || 'Capaian pembelajaran mengikuti standar kurikulum.'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border ${
                              std.syllabusStatus === 'Tersusun'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : std.syllabusStatus === 'Revisi'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {std.syllabusStatus === 'Tersusun' && (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            {std.syllabusStatus}
                          </span>
                        </td>
                        {!readOnly && (
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditStandard(std)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                aria-label={`Ubah KKM ${subj?.name || ''}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteStandard(std)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                aria-label={`Hapus KKM ${subj?.name || ''}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: KALENDER AKADEMIK */}
      {activeTab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value as 'ALL' | AcademicEventType)}
              className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20"
            >
              <option value="ALL">Semua Kategori Agenda</option>
              <option value="KBM Efektif">KBM Efektif</option>
              <option value="Ujian & Asesmen">Ujian &amp; Asesmen (PTS/PAS)</option>
              <option value="Pembagian Rapor">Pembagian Rapor</option>
              <option value="Kegiatan Diniyah">Kegiatan Diniyah / Madrasah</option>
              <option value="Hari Libur">Hari Libur</option>
            </select>

            <button
              type="button"
              onClick={() => onOpenPrintCalendar(resolvedAcademicYearObj, unitCalendarEvents)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Pratinjau &amp; Print Kalender Pendidikan</span>
            </button>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            {unitCalendarEvents.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  Belum ada agenda kalender akademik
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Catat jadwal awal KBM, PTS, PAS, pembagian rapor, dan hari libur sekolah.
                </p>
                {!readOnly && unitAcademicYears.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onAddCalendarEvent(currentDefaultAyId)}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                  >
                    + Tambah Agenda Akademik
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#fbf9f4] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">Tanggal Pelaksanaan</th>
                      <th className="py-3 px-4">Agenda Akademik</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Keterangan</th>
                      {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {unitCalendarEvents.map((ev) => {
                      const ay = academicYearMap.get(ev.academicYearId);
                      return (
                        <tr key={ev.id} className="hover:bg-stone-50/70 transition-colors">
                          <td className="py-3.5 px-4 text-xs font-mono text-slate-700 tabular-nums whitespace-nowrap">
                            {ev.startDate === ev.endDate
                              ? ev.startDate
                              : `${ev.startDate} s.d. ${ev.endDate}`}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900 text-sm">{ev.title}</p>
                            {ay && (
                              <p className="text-[11px] text-slate-500">
                                TA {ay.yearLabel} · Semester {ay.semester}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${
                                ev.eventType === 'Ujian & Asesmen'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : ev.eventType === 'Pembagian Rapor'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : ev.eventType === 'Hari Libur'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {ev.eventType}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 max-w-md">
                            {ev.notes || '—'}
                          </td>
                          {!readOnly && (
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditCalendarEvent(ev)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                  aria-label={`Ubah ${ev.title}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteCalendarEvent(ev)}
                                  className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                  aria-label={`Hapus ${ev.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
