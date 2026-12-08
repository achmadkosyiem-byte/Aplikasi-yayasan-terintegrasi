import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FolderKanban,
  Globe,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Network,
  RefreshCw,
  ScanBarcode,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AcademicCalendarPrintModal,
  AcademicCalendarPrintSheet,
} from './components/AcademicCalendarPrint';
import {
  PpdbPaymentReceiptModal,
  PpdbPaymentReceiptSheet,
  PpdbRegistrationSlipModal,
  PpdbRegistrationSlipSheet,
} from './components/PpdbPrintComponents';
import {
  StudentIdCardModal,
  StudentIdCardSheet,
} from './components/StudentIdCardModal';
import {
  AcademicYearModal,
  CalendarEventModal,
  ChangePasswordModal,
  ClassGroupModal,
  ConfirmModal,
  CurriculumStandardModal,
  FoundationProfileModal,
  MemberModal,
  ProgramModal,
  ScheduleModal,
  StudentModal,
  SubjectModal,
  TeacherModal,
  TeacherPasswordModal,
  TransactionModal,
  UnitModal,
} from './components/Modals';
import { FoundationLogo } from './components/FoundationLogo';
import { api, setAuthToken } from './lib/api';
import type {
  AcademicCalendarEvent,
  AcademicYearRecord,
  AuthUser,
  ClassGroupRecord,
  CurriculumStandardRecord,
  DayOfWeek,
  FoundationDatabase,
  FoundationInfo,
  FoundationUnit,
  PpdbCommitteeAssignment,
  PpdbRegistration,
  PpdbRegistrationStatus,
  PublicSiteData,
  ScheduleEntry,
  StructureLevel,
  StudentRecord,
  SubjectRecord,
  TeacherLoginSummary,
  TeacherRecord,
  UnitMember,
  UnitProgram,
  UnitTransaction,
  UserRole,
} from './types/foundation';
import { AccountsView } from './views/AccountsView';
import { AttendanceView } from './views/AttendanceView';
import { CurriculumView, type CurriculumSubTab } from './views/CurriculumView';
import { FinanceView } from './views/FinanceView';
import { LoginView } from './views/LoginView';
import { MembersView } from './views/MembersView';
import { OverviewView } from './views/OverviewView';
import { PpdbView } from './views/PpdbView';
import { ProgramsView } from './views/ProgramsView';
import { PublicPortalView } from './views/PublicPortalView';
import { StructureView } from './views/StructureView';
import { StudentsView } from './views/StudentsView';
import { SystemUpdateView } from './views/SystemUpdateView';
import { TeacherPortalView } from './views/TeacherPortalView';
import { TeachersView } from './views/TeachersView';
import { UnitsView } from './views/UnitsView';
import { UnitWorkspaceView } from './views/UnitWorkspaceView';
import { WebsiteLandingView } from './views/WebsiteLandingView';

type AppSurface = 'website' | 'login' | 'dashboard';

type ActiveRoute =
  | { kind: 'overview' }
  | { kind: 'teacher-home' }
  | { kind: 'units' }
  | { kind: 'structure' }
  | { kind: 'teachers' }
  | { kind: 'curriculum' }
  | { kind: 'ppdb' }
  | { kind: 'students' }
  | { kind: 'attendance' }
  | { kind: 'programs' }
  | { kind: 'finance' }
  | { kind: 'members' }
  | { kind: 'accounts' }
  | { kind: 'public' }
  | { kind: 'update' }
  | { kind: 'unit'; unitId: string };

type ActiveModal =
  | { type: 'unit'; unit?: FoundationUnit | null }
  | { type: 'program'; defaultUnitId?: string }
  | { type: 'transaction'; defaultUnitId?: string }
  | {
      type: 'member';
      member?: UnitMember | null;
      defaultUnitId?: string;
      defaultTeacherId?: string;
      defaultStructureLevel?: StructureLevel;
    }
  | { type: 'teacher'; teacher?: TeacherRecord | null; defaultUnitId?: string }
  | {
      type: 'teacherPassword';
      teacher: TeacherRecord;
      summary?: TeacherLoginSummary | null;
    }
  | { type: 'changePassword' }
  | { type: 'student'; student?: StudentRecord | null; defaultUnitId?: string }
  | {
      type: 'academicYear';
      unit: FoundationUnit;
      academicYear?: AcademicYearRecord | null;
    }
  | {
      type: 'subject';
      unit: FoundationUnit;
      subject?: SubjectRecord | null;
      defaultAcademicYearId?: string;
    }
  | {
      type: 'schedule';
      unit: FoundationUnit;
      schedule?: ScheduleEntry | null;
      defaultAcademicYearId?: string;
      prefill?: {
        day?: DayOfWeek;
        startTime?: string;
        endTime?: string;
        className?: string;
      };
    }
  | {
      type: 'classGroup';
      unit: FoundationUnit;
      classGroup?: ClassGroupRecord | null;
      defaultAcademicYearId?: string;
    }
  | {
      type: 'curriculumStandard';
      unit: FoundationUnit;
      standard?: CurriculumStandardRecord | null;
      defaultAcademicYearId?: string;
    }
  | {
      type: 'calendarEvent';
      unit: FoundationUnit;
      event?: AcademicCalendarEvent | null;
      defaultAcademicYearId?: string;
    }
  | { type: 'foundation' }
  | {
      type: 'confirm';
      title: string;
      message: string;
      confirmLabel: string;
      onConfirm: () => Promise<void>;
    }
  | null;

export default function App() {
  const [surface, setSurface] = useState<AppSurface>('website');
  const [publicSite, setPublicSite] = useState<PublicSiteData | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(true);

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activeWorkspaceMode, setActiveWorkspaceMode] = useState<'yayasan' | 'unit'>('yayasan');
  const [activeUnitId, setActiveUnitId] = useState<string>('');
  const [curriculumTab, setCurriculumTab] = useState<CurriculumSubTab>('academic-years');
  const [db, setDb] = useState<FoundationDatabase | null>(null);
  const [teacherLogins, setTeacherLogins] = useState<TeacherLoginSummary[]>([]);
  const [loadingDb, setLoadingDb] = useState(false);
  const [printKaldikContext, setPrintKaldikContext] = useState<{
    unit: FoundationUnit;
    academicYear: AcademicYearRecord | null;
    events: AcademicCalendarEvent[];
  } | null>(null);
  const [printPpdbSlip, setPrintPpdbSlip] = useState<PpdbRegistration | null>(null);
  const [printPpdbReceipt, setPrintPpdbReceipt] = useState<PpdbRegistration | null>(null);
  const [printCardsContext, setPrintCardsContext] = useState<{
    students: StudentRecord[];
    units: FoundationUnit[];
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [route, setRoute] = useState<ActiveRoute>({ kind: 'overview' });
  const [modal, setModal] = useState<ActiveModal>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement>(null);

  const loadPublicSite = useCallback(async () => {
    try {
      const data = await api.getPublicSite();
      setPublicSite(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat halaman website.');
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  const refreshTeacherLogins = useCallback(async (roleOverride?: UserRole) => {
    const targetRole = roleOverride ?? currentUser?.role;
    if (!targetRole || targetRole === 'GURU') {
      setTeacherLogins([]);
      return;
    }
    try {
      const summaries = await api.getTeacherAccounts();
      setTeacherLogins(summaries);
    } catch {
      setTeacherLogins([]);
    }
  }, [currentUser?.role]);

  const loadWorkspaceData = useCallback(
    async (roleOverride?: UserRole) => {
      setLoadingDb(true);
      try {
        setError(null);
        const data = await api.getFoundation();
        setDb(data);
        const targetRole = roleOverride ?? currentUser?.role;
        if (targetRole && targetRole !== 'GURU') {
          api
            .getTeacherAccounts()
            .then(setTeacherLogins)
            .catch(() => setTeacherLogins([]));
        } else {
          setTeacherLogins([]);
        }
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat data dasbor.');
        return null;
      } finally {
        setLoadingDb(false);
      }
    },
    [currentUser?.role]
  );

  useEffect(() => {
    void loadPublicSite();
  }, [loadPublicSite]);

  useEffect(() => {
    if (!roleMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(event.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRoleMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [roleMenuOpen]);

  // Enter dashboard directly after login; role switching lives in top-right header
  const handleLoginSuccess = async (user: AuthUser) => {
    setCurrentUser(user);
    setRoleMenuOpen(false);
    setSurface('dashboard');
    const data = await loadWorkspaceData(user.role);
    if (user.role === 'PENGURUS_YAYASAN') {
      setActiveWorkspaceMode('yayasan');
      setActiveUnitId(data?.units?.[0]?.id || '');
      setRoute({ kind: 'overview' });
    } else if (user.role === 'GURU') {
      setActiveWorkspaceMode('unit');
      const matchedTeacher =
        (user.teacherId ? data?.teachers?.find((t) => t.id === user.teacherId) : undefined) ||
        data?.teachers?.find(
          (t) => t.email.trim().toLowerCase() === user.email.trim().toLowerCase()
        );
      const firstUnitId =
        matchedTeacher?.unitId || user.unitIds?.[0] || user.unitId || data?.units?.[0]?.id || '';
      setActiveUnitId(firstUnitId);
      setRoute({ kind: 'teacher-home' });
    } else {
      setActiveWorkspaceMode('unit');
      const firstUnitId = user.unitIds?.[0] || user.unitId || data?.units?.[0]?.id || '';
      setActiveUnitId(firstUnitId);
      setRoute(firstUnitId ? { kind: 'unit', unitId: firstUnitId } : { kind: 'structure' });
    }
  };

  const handleEnterAsYayasan = () => {
    setError(null);
    setActiveWorkspaceMode('yayasan');
    setRoute({ kind: 'overview' });
    setRoleMenuOpen(false);
  };

  const handleEnterAsUnit = (unitId: string) => {
    setError(null);
    setActiveWorkspaceMode('unit');
    setActiveUnitId(unitId);
    setRoute({ kind: 'unit', unitId });
    setRoleMenuOpen(false);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setDb(null);
    setError(null);
    setTeacherLogins([]);
    setModal(null);
    setMobileMenuOpen(false);
    setRoleMenuOpen(false);
    setSurface('website');
    void loadPublicSite();
  };

  const handleSelectUnit = (unitId: string) => {
    setError(null);
    setActiveUnitId(unitId);
    setRoute({ kind: 'unit', unitId });
    setMobileMenuOpen(false);
  };

  const handleNavigate = (next: ActiveRoute) => {
    setError(null);
    setRoute(next);
    setMobileMenuOpen(false);
  };

  const activeUnit =
    route.kind === 'unit' && db
      ? db.units.find((u) => u.id === route.unitId) || null
      : null;

  const isYayasanAdmin = currentUser?.role === 'PENGURUS_YAYASAN';
  const isTeacherUser = currentUser?.role === 'GURU';
  const showFullYayasanNav = isYayasanAdmin && activeWorkspaceMode === 'yayasan';
  const currentTeacher =
    isTeacherUser && db && currentUser
      ? (currentUser.teacherId
          ? db.teachers.find((t) => t.id === currentUser.teacherId)
          : undefined) ||
        db.teachers.find(
          (t) => t.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase()
        ) ||
        null
      : null;

  // Mutation Handlers
  const handleSaveUnit = async (payload: Omit<FoundationUnit, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'unit' && modal.unit) {
        const res = await api.updateUnit(modal.unit.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createUnit(payload);
        setDb(res.db);
        setRoute({ kind: 'unit', unitId: res.unit.id });
      }
      setModal(null);
      void loadPublicSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data unit.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProgram = async (payload: Omit<UnitProgram, 'id'>) => {
    setSaving(true);
    try {
      const res = await api.createProgram(payload);
      setDb(res.db);
      setModal(null);
      void loadPublicSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan program.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateProgram = async (id: string, patch: Partial<UnitProgram>) => {
    try {
      const res = await api.updateProgram(id, patch);
      setDb(res.db);
      void loadPublicSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui program.');
    }
  };

  const handleSaveTransaction = async (payload: Omit<UnitTransaction, 'id'>) => {
    setSaving(true);
    try {
      const res = await api.createTransaction(payload);
      setDb(res.db);
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat transaksi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMember = async (payload: Omit<UnitMember, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'member' && modal.member) {
        const res = await api.updateMember(modal.member.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createMember(payload);
        setDb(res.db);
      }
      setModal(null);
      void loadPublicSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data pejabat/pengurus.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStudent = async (payload: Omit<StudentRecord, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'student' && modal.student) {
        const res = await api.updateStudent(modal.student.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createStudent(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTeacher = async (
    payload: Omit<TeacherRecord, 'id'> & {
      loginPassword?: string;
      loginRole?: UserRole;
      loginUnitIds?: string[];
    }
  ) => {
    setSaving(true);
    try {
      if (modal?.type === 'teacher' && modal.teacher) {
        const res = await api.updateTeacher(modal.teacher.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createTeacher(payload);
        setDb(res.db);
      }
      setModal(null);
      void refreshTeacherLogins();
      void loadPublicSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data pendidik & tendik.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTeacherPassword = async (payload: {
    teacherId: string;
    password?: string;
    role?: UserRole;
    unitIds?: string[];
  }) => {
    setSaving(true);
    try {
      await api.setTeacherPassword(payload);
      await refreshTeacherLogins();
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan login PTK.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeOwnPassword = async (payload: {
    currentPassword: string;
    newPassword: string;
  }) => {
    setSaving(true);
    try {
      await api.changePassword(payload);
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah kata sandi akun.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFoundation = async (payload: Partial<FoundationInfo>): Promise<boolean> => {
    setSaving(true);
    try {
      const updated = await api.updateFoundation(payload);
      setDb(updated);
      setModal(null);
      void loadPublicSite();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil yayasan.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteUnit = (unit: FoundationUnit) => {
    setModal({
      type: 'confirm',
      title: `Hapus ${unit.name}?`,
      message:
        'Menghapus unit ini akan menghapus seluruh data program, riwayat transaksi, data siswa, dan data pengurus yang terhubung dengan unit ini.',
      confirmLabel: 'Ya, Hapus Unit',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteUnit(unit.id);
          setDb(updated);
          setRoute({ kind: 'overview' });
          setModal(null);
          void loadPublicSite();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus unit.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const confirmDeleteProgram = (programId: string) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Program Kerja?',
      message: 'Data program beserta progres realisasinya akan dihapus dari daftar unit.',
      confirmLabel: 'Hapus Program',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteProgram(programId);
          setDb(updated);
          setModal(null);
          void loadPublicSite();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus program kerja.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const confirmDeleteTransaction = (txId: string) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Catatan Transaksi?',
      message: 'Menghapus transaksi akan mengubah saldo kas unit dan laporan konsolidasi.',
      confirmLabel: 'Hapus Transaksi',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteTransaction(txId);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const confirmDeleteMember = (memberId: string) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Data Pejabat / Pengurus?',
      message: 'Personel akan dihapus dari struktur direktori pejabat & pengurus.',
      confirmLabel: 'Hapus Data',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteMember(memberId);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus data pejabat/pengurus.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const confirmDeleteStudent = (studentId: string) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Data Siswa?',
      message: 'Data siswa yang dipilih akan dihapus dari buku induk siswa.',
      confirmLabel: 'Hapus Siswa',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteStudent(studentId);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus data siswa.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const confirmDeleteAttendanceLog = (logId: string) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Catatan Absensi?',
      message: 'Catatan scan kehadiran dan log pengiriman WhatsApp ini akan dihapus.',
      confirmLabel: 'Hapus Catatan',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteAttendanceLog(logId);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus catatan absensi.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const confirmDeleteTeacher = (teacherId: string) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Data Pendidik / Tendik?',
      message:
        'Personel ini akan dihapus dari daftar Pendidik & Tenaga Kependidikan unit. Jabatan struktural terkait juga dapat terpengaruh.',
      confirmLabel: 'Hapus Data',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteTeacher(teacherId);
          setDb(updated);
          setModal(null);
          void refreshTeacherLogins();
          void loadPublicSite();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus data pendidik & tendik.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  // Kurikulum Mutation Handlers (Unit Formal)
  const handleSaveAcademicYear = async (payload: Omit<AcademicYearRecord, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'academicYear' && modal.academicYear) {
        const res = await api.updateAcademicYear(modal.academicYear.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createAcademicYear(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan tahun ajaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleActivateAcademicYear = async (ay: AcademicYearRecord) => {
    try {
      const res = await api.updateAcademicYear(ay.id, { status: 'Aktif' });
      setDb(res.db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan tahun ajaran.');
    }
  };

  const confirmDeleteAcademicYear = (ay: AcademicYearRecord) => {
    setModal({
      type: 'confirm',
      title: `Hapus Tahun Ajaran ${ay.yearLabel} (${ay.semester})?`,
      message:
        'Menghapus tahun ajaran ini juga akan menghapus matapelajaran dan jadwal pelajaran yang terhubung pada periode ini.',
      confirmLabel: 'Hapus Tahun Ajaran',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteAcademicYear(ay.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus tahun ajaran.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSaveSubject = async (payload: Omit<SubjectRecord, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'subject' && modal.subject) {
        const res = await api.updateSubject(modal.subject.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createSubject(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan matapelajaran.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteSubject = (subject: SubjectRecord) => {
    setModal({
      type: 'confirm',
      title: `Hapus Matapelajaran ${subject.name}?`,
      message: 'Jadwal pelajaran yang menggunakan matapelajaran ini juga akan dihapus.',
      confirmLabel: 'Hapus Mapel',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteSubject(subject.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus matapelajaran.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSaveSchedule = async (payload: Omit<ScheduleEntry, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'schedule' && modal.schedule) {
        const res = await api.updateSchedule(modal.schedule.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createSchedule(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal pelajaran.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteSchedule = (schedule: ScheduleEntry) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Jadwal Pelajaran?',
      message: `Sesi pelajaran untuk ${schedule.className} pada hari ${schedule.day} (${schedule.startTime}–${schedule.endTime}) akan dihapus.`,
      confirmLabel: 'Hapus Jadwal',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteSchedule(schedule.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus jadwal pelajaran.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSaveClassGroup = async (payload: Omit<ClassGroupRecord, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'classGroup' && modal.classGroup) {
        const res = await api.updateClassGroup(modal.classGroup.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createClassGroup(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan rombongan belajar.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteClassGroup = (cg: ClassGroupRecord) => {
    setModal({
      type: 'confirm',
      title: `Hapus Rombel ${cg.name}?`,
      message: `Data rombongan belajar ${cg.name} (${cg.gradeLevel}) dan penugasan wali kelasnya akan dihapus.`,
      confirmLabel: 'Hapus Rombel',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteClassGroup(cg.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus rombongan belajar.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSaveCurriculumStandard = async (payload: Omit<CurriculumStandardRecord, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'curriculumStandard' && modal.standard) {
        const res = await api.updateCurriculumStandard(modal.standard.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createCurriculumStandard(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan KKM dan silabus.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteCurriculumStandard = (standard: CurriculumStandardRecord) => {
    setModal({
      type: 'confirm',
      title: 'Hapus Standar KKM & Silabus?',
      message: `Standar ketuntasan belajar (KKM ${standard.kkmScore}) beserta rincian bobot penilaian akan dihapus.`,
      confirmLabel: 'Hapus Standar',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteCurriculumStandard(standard.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus standar KKM & silabus.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSaveCalendarEvent = async (payload: Omit<AcademicCalendarEvent, 'id'>) => {
    setSaving(true);
    try {
      if (modal?.type === 'calendarEvent' && modal.event) {
        const res = await api.updateCalendarEvent(modal.event.id, payload);
        setDb(res.db);
      } else {
        const res = await api.createCalendarEvent(payload);
        setDb(res.db);
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan agenda kalender akademik.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteCalendarEvent = (event: AcademicCalendarEvent) => {
    setModal({
      type: 'confirm',
      title: `Hapus Agenda "${event.title}"?`,
      message: `Agenda kalender akademik pada tanggal ${event.startDate} akan dihapus.`,
      confirmLabel: 'Hapus Agenda',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deleteCalendarEvent(event.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus agenda kalender akademik.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleUpdateActiveScheduleDays = async (unitId: string, activeDays: DayOfWeek[]) => {
    try {
      const res = await api.updateActiveScheduleDays(unitId, activeDays);
      setDb(res.db);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan hari aktif sekolah.'
      );
    }
  };

  // PPDB Management Handlers
  const handleSavePpdbConfig = async (
    unitId: string,
    payload: {
      isOpen: boolean;
      academicYearLabel: string;
      periodLabel: string;
      quota: number;
      registrationFee: number;
      requirementsNote: string;
      committeeIds: string[];
      treasurerIds: string[];
      verifierIds: string[];
      committeeAssignments: PpdbCommitteeAssignment[];
    }
  ) => {
    try {
      const res = await api.updatePpdbConfig(unitId, payload);
      setDb(res.db);
      void loadPublicSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan PPDB unit.');
      throw err;
    }
  };

  const handleUpdatePpdbStatus = async (id: string, status: PpdbRegistrationStatus) => {
    try {
      const res = await api.updatePpdbRegistrationStatus(id, status);
      setDb(res.db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pendaftar PPDB.');
    }
  };

  const handleVerifyPpdbPayment = async (
    id: string,
    payload: {
      unitId?: string;
      paymentAmount: number;
      paymentMethod: 'Tunai' | 'Transfer Bank' | 'Bebas Biaya / Beasiswa';
      paymentDescription: string;
      verifierMemberId?: string;
      notes?: string;
    }
  ): Promise<PpdbRegistration | null> => {
    try {
      const res = await api.verifyPpdbPayment(id, payload);
      setDb(res.db);
      return res.registration;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran oleh Bendahara PPDB.'
      );
      return null;
    }
  };

  const handlePrintPpdbReceipt = async (id: string): Promise<PpdbRegistration | null> => {
    try {
      const res = await api.printPpdbReceipt(id);
      setDb(res.db);
      return res.registration;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mencatat cetak kwitansi pembayaran PPDB.'
      );
      return null;
    }
  };

  const handleVerifyPpdbTeam = async (
    id: string,
    payload: {
      unitId?: string;
      verifierMemberId?: string;
      notes?: string;
    }
  ): Promise<PpdbRegistration | null> => {
    try {
      const res = await api.verifyPpdbTeam(id, payload);
      setDb(res.db);
      return res.registration;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyelesaikan verifikasi Tim Verifikasi PPDB.'
      );
      return null;
    }
  };

  const handleEnrollPpdbStudent = async (id: string, unitId?: string) => {
    try {
      const res = await api.enrollPpdbRegistration(id, unitId);
      setDb(res.db);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memasukkan pendaftar ke Data Siswa.'
      );
    }
  };

  const confirmDeletePpdbRegistration = (reg: PpdbRegistration) => {
    setModal({
      type: 'confirm',
      title: `Hapus Pendaftar ${reg.fullName}?`,
      message: `Data pendaftaran ${reg.registrationNumber} akan dihapus permanen dari daftar PPDB unit.`,
      confirmLabel: 'Hapus Pendaftar',
      onConfirm: async () => {
        setSaving(true);
        try {
          const updated = await api.deletePpdbRegistration(reg.id);
          setDb(updated);
          setModal(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal menghapus data pendaftar PPDB.');
          setModal(null);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  // Surface 1: Public Website Landing Page
  if (surface === 'website') {
    if (loadingPublic || !publicSite) {
      return (
        <div className="min-h-screen bg-[#f7f8fa] flex items-center justify-center p-6">
          <p className="text-sm text-slate-500">Memuat situs resmi yayasan...</p>
        </div>
      );
    }
    return (
      <WebsiteLandingView
        site={publicSite}
        currentUser={currentUser}
        onOpenLogin={() => setSurface('login')}
        onOpenDashboard={() => {
          if (currentUser) {
            setSurface('dashboard');
            if (!db) void loadWorkspaceData();
          } else {
            setSurface('login');
          }
        }}
      />
    );
  }

  // Surface 2: Unified Email + Password Login Page (no role picker here)
  if (surface === 'login' || !currentUser) {
    return (
      <LoginView
        foundationName={publicSite?.foundation.name || 'Yayasan Cendekia Nusantara'}
        logoUrl={publicSite?.foundation.logoUrl}
        onBackToWebsite={() => setSurface('website')}
        onLoginSuccess={(user) => {
          void handleLoginSuccess(user);
        }}
      />
    );
  }

  // Surface 4: Authenticated Dashboard
  const currentRoleUnitId =
    route.kind === 'unit' ? route.unitId : activeUnitId || db?.units[0]?.id || '';
  const currentRoleUnit = db?.units.find((u) => u.id === currentRoleUnitId) || db?.units[0] || null;
  const scopedUnitsForRole =
    showFullYayasanNav || !db
      ? db?.units || []
      : currentRoleUnit
        ? [currentRoleUnit]
        : db.units;
  const scopedTeachersForRole =
    showFullYayasanNav || !db
      ? db?.teachers || []
      : (db.teachers || []).filter((t) => !currentRoleUnitId || t.unitId === currentRoleUnitId);
  const scopedMembersForRole =
    showFullYayasanNav || !db
      ? db?.members || []
      : db.members.filter((m) => !currentRoleUnitId || m.unitId === currentRoleUnitId);
  const scopedStudentsForRole =
    showFullYayasanNav || !db
      ? db?.students || []
      : (db.students || []).filter((s) => {
          if (!currentRoleUnitId) return false;
          const stuUnits =
            Array.isArray(s.unitIds) && s.unitIds.length > 0 ? s.unitIds : [s.unitId];
          return stuUnits.includes(currentRoleUnitId);
        });
  const scopedPpdbRegistrationsForRole =
    showFullYayasanNav || !db
      ? db?.ppdbRegistrations || []
      : (db.ppdbRegistrations || []).filter((reg) => {
          if (!currentRoleUnitId) return false;
          const regUnits =
            Array.isArray(reg.unitIds) && reg.unitIds.length > 0 ? reg.unitIds : [reg.unitId];
          return regUnits.includes(currentRoleUnitId);
        });

  const getHeaderAction = () => {
    if (isTeacherUser || route.kind === 'teacher-home') {
      return null;
    }
    if (route.kind === 'students') {
      return {
        label: '+ Tambah Siswa',
        onClick: () =>
          setModal({
            type: 'student',
            student: null,
            defaultUnitId: activeUnit?.id || currentRoleUnitId || db?.units[0]?.id,
          }),
      };
    }
    if (route.kind === 'teachers') {
      return {
        label: '+ Tambah Pendidik / Tendik',
        onClick: () =>
          setModal({
            type: 'teacher',
            teacher: null,
            defaultUnitId: activeUnit?.id || currentRoleUnitId || db?.units[0]?.id,
          }),
      };
    }
    if (route.kind === 'curriculum') {
      if (!currentRoleUnit || currentRoleUnit.category !== 'Formal') {
        return null;
      }
      const unitAys = (db?.academicYears || []).filter((ay) => ay.unitId === currentRoleUnit.id);
      const defaultAcademicYearId = (unitAys.find((a) => a.status === 'Aktif') || unitAys[0])?.id;

      if (curriculumTab === 'academic-years') {
        return {
          label: '+ Tahun Ajaran',
          onClick: () => setModal({ type: 'academicYear', unit: currentRoleUnit, academicYear: null }),
        };
      }
      if (unitAys.length === 0) return null;

      if (curriculumTab === 'class-groups') {
        return {
          label: '+ Tambah Rombel',
          onClick: () =>
            setModal({
              type: 'classGroup',
              unit: currentRoleUnit,
              classGroup: null,
              defaultAcademicYearId,
            }),
        };
      }
      if (curriculumTab === 'subjects') {
        return {
          label: '+ Matapelajaran',
          onClick: () =>
            setModal({
              type: 'subject',
              unit: currentRoleUnit,
              subject: null,
              defaultAcademicYearId,
            }),
        };
      }
      if (curriculumTab === 'standards') {
        const unitSubjs = (db?.subjects || []).filter((s) => s.unitId === currentRoleUnit.id);
        if (unitSubjs.length === 0) return null;
        return {
          label: '+ KKM & Silabus',
          onClick: () =>
            setModal({
              type: 'curriculumStandard',
              unit: currentRoleUnit,
              standard: null,
              defaultAcademicYearId,
            }),
        };
      }
      if (curriculumTab === 'calendar') {
        return {
          label: '+ Agenda Akademik',
          onClick: () =>
            setModal({
              type: 'calendarEvent',
              unit: currentRoleUnit,
              event: null,
              defaultAcademicYearId,
            }),
        };
      }
      const unitSubjs = (db?.subjects || []).filter((s) => s.unitId === currentRoleUnit.id);
      if (unitSubjs.length === 0) return null;
      return {
        label: '+ Jadwal Pelajaran',
        onClick: () =>
          setModal({
            type: 'schedule',
            unit: currentRoleUnit,
            schedule: null,
            defaultAcademicYearId,
          }),
      };
    }
    if (route.kind === 'programs') {
      return {
        label: '+ Tambah Program',
        onClick: () => setModal({ type: 'program' }),
      };
    }
    if (route.kind === 'finance') {
      return {
        label: '+ Catat Transaksi',
        onClick: () => setModal({ type: 'transaction' }),
      };
    }
    if (route.kind === 'structure') {
      return {
        label: showFullYayasanNav ? '+ Tambah Posisi Struktur' : '+ Tambah Jabatan Guru',
        onClick: () =>
          setModal({
            type: 'member',
            member: null,
            defaultUnitId: showFullYayasanNav ? 'YAYASAN' : currentRoleUnitId || db?.units[0]?.id,
            defaultStructureLevel: showFullYayasanNav ? undefined : 'Koordinator / Bidang',
          }),
      };
    }
    if (route.kind === 'members') {
      return {
        label: showFullYayasanNav ? '+ Tambah Pejabat' : '+ Tambah Jabatan Guru',
        onClick: () =>
          setModal({
            type: 'member',
            member: null,
            defaultUnitId: showFullYayasanNav ? 'YAYASAN' : currentRoleUnitId || db?.units[0]?.id,
            defaultStructureLevel: showFullYayasanNav ? undefined : 'Koordinator / Bidang',
          }),
      };
    }
    if (route.kind === 'unit' && activeUnit) {
      return {
        label: '+ Program Unit',
        onClick: () => setModal({ type: 'program', defaultUnitId: activeUnit.id }),
      };
    }
    if (route.kind === 'units') {
      return showFullYayasanNav
        ? {
            label: '+ Tambah Unit',
            onClick: () => setModal({ type: 'unit', unit: null }),
          }
        : null;
    }
    if (route.kind === 'overview' && showFullYayasanNav) {
      return {
        label: '+ Tambah Unit',
        onClick: () => setModal({ type: 'unit', unit: null }),
      };
    }
    return null;
  };

  const getBreadcrumbLabel = () => {
    switch (route.kind) {
      case 'overview':
        return 'Ikhtisar Yayasan';
      case 'teacher-home':
        return 'Portal Guru';
      case 'units':
        return 'Unit/Lembaga';
      case 'structure':
        return showFullYayasanNav ? 'Struktur Yayasan & Unit' : 'Struktur Unit Kerja';
      case 'teachers':
        return 'Data Pendidik & Tenaga Kependidikan';
      case 'curriculum':
        return 'Kurikulum';
      case 'ppdb':
        return 'PPDB & Pendaftaran';
      case 'students':
        return 'Data Siswa';
      case 'attendance':
        return isTeacherUser ? 'Absensi Barcode Siswa' : 'Absensi & Bot WhatsApp';
      case 'programs':
        return 'Program Lintas Unit';
      case 'finance':
        return 'Keuangan Konsolidasi';
      case 'members':
        return 'Data Pejabat & Pengurus';
      case 'accounts':
        return 'Pesan Masuk Website';
      case 'public':
        return 'Pengaturan Website & Profil Yayasan';
      case 'update':
        return 'Update & Backup Aplikasi';
      case 'unit':
        return activeUnit ? `Unit/Lembaga / ${activeUnit.name}` : 'Unit/Lembaga';
    }
  };

  const headerAction = getHeaderAction();
  const currentRoleShortLabel = showFullYayasanNav
    ? 'Pengurus Yayasan'
    : isTeacherUser
      ? currentRoleUnit
        ? `Guru · ${currentRoleUnit.unitType ? currentRoleUnit.unitType.split(' (')[0] : currentRoleUnit.code}`
        : 'Guru Yayasan'
      : currentRoleUnit
        ? `Pengurus Unit · ${currentRoleUnit.unitType ? currentRoleUnit.unitType.split(' (')[0] : currentRoleUnit.code}`
        : 'Pengurus Unit';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-stone-200">
      <div className="h-1 w-full islamic-lattice-strip shrink-0" aria-hidden="true" />
      <div className="px-4 py-4 border-b border-stone-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            handleNavigate(
              showFullYayasanNav
                ? { kind: 'overview' }
                : isTeacherUser
                  ? { kind: 'teacher-home' }
                  : { kind: 'unit', unitId: currentRoleUnitId }
            )
          }
          className="inline-flex items-center gap-2.5 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 rounded"
        >
          <FoundationLogo
            src={db?.foundation.logoUrl || publicSite?.foundation.logoUrl}
            alt="Logo Yayasan"
            size="xs"
          />
          <span
            className="block text-sm font-semibold text-slate-900 leading-snug truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {db?.foundation.name || publicSite?.foundation.name || 'Yayasan Cendekia'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          aria-label="Tutup navigasi"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Navigasi dasbor">
        {showFullYayasanNav ? (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-2">
              Manajemen Yayasan
            </p>
            {[
              { id: 'overview' as const, label: 'Ikhtisar Yayasan', icon: LayoutDashboard },
              { id: 'units' as const, label: 'Unit/Lembaga', icon: Building2 },
              { id: 'structure' as const, label: 'Struktur Yayasan & Unit', icon: Network },
              { id: 'teachers' as const, label: 'Data Pendidik & Tendik', icon: UserCheck },
              { id: 'ppdb' as const, label: 'PPDB & Pendaftaran', icon: ClipboardCheck },
              { id: 'students' as const, label: 'Data Siswa', icon: GraduationCap },
              { id: 'attendance' as const, label: 'Absensi & Bot WA', icon: ScanBarcode },
              { id: 'members' as const, label: 'Data Pejabat & Pengurus', icon: Users },
              { id: 'programs' as const, label: 'Program Lintas Unit', icon: FolderKanban },
              { id: 'finance' as const, label: 'Keuangan Konsolidasi', icon: Wallet },
              { id: 'public' as const, label: 'Pengaturan Website', icon: Globe },
              { id: 'update' as const, label: 'Update & Backup', icon: RefreshCw },
            ].map((item) => {
              const Icon = item.icon;
              const isActive =
                route.kind === item.id || (item.id === 'units' && route.kind === 'unit');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate({ kind: item.id })}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-800' : 'text-slate-400'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'units' && db && (
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                      {db.units.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : isTeacherUser ? (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-2">
              Menu Guru Yayasan
            </p>
            <button
              type="button"
              onClick={() => handleNavigate({ kind: 'teacher-home' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                route.kind === 'teacher-home'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
              }`}
            >
              <LayoutDashboard
                className={`w-4 h-4 shrink-0 ${
                  route.kind === 'teacher-home' ? 'text-emerald-800' : 'text-slate-400'
                }`}
              />
              <span className="truncate">Portal Guru</span>
            </button>
            {currentRoleUnitId && (
              <button
                type="button"
                onClick={() => handleSelectUnit(currentRoleUnitId)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                  route.kind === 'unit'
                    ? 'bg-emerald-50 text-emerald-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                }`}
              >
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    route.kind === 'unit' ? 'text-emerald-800' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">Profil Unit &amp; Struktur</span>
              </button>
            )}
            {currentRoleUnit?.category === 'Formal' && (
              <button
                type="button"
                onClick={() => handleNavigate({ kind: 'curriculum' })}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                  route.kind === 'curriculum'
                    ? 'bg-emerald-50 text-emerald-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                }`}
              >
                <CalendarDays
                  className={`w-4 h-4 shrink-0 ${
                    route.kind === 'curriculum' ? 'text-emerald-800' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">Kurikulum &amp; Jadwal</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavigate({ kind: 'students' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                route.kind === 'students'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
              }`}
            >
              <GraduationCap
                className={`w-4 h-4 shrink-0 ${
                  route.kind === 'students' ? 'text-emerald-800' : 'text-slate-400'
                }`}
              />
              <span className="truncate">Data Siswa Unit</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate({ kind: 'attendance' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                route.kind === 'attendance'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
              }`}
            >
              <ScanBarcode
                className={`w-4 h-4 shrink-0 ${
                  route.kind === 'attendance' ? 'text-emerald-800' : 'text-slate-400'
                }`}
              />
              <span className="truncate">Absensi Barcode</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate({ kind: 'ppdb' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                route.kind === 'ppdb'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
              }`}
            >
              <ClipboardCheck
                className={`w-4 h-4 shrink-0 ${
                  route.kind === 'ppdb' ? 'text-emerald-800' : 'text-slate-400'
                }`}
              />
              <span className="truncate">PPDB Unit</span>
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-2">
              Menu Pengurus Unit
            </p>
            <button
              type="button"
              onClick={() => {
                if (currentRoleUnitId) {
                  handleSelectUnit(currentRoleUnitId);
                } else {
                  handleNavigate({ kind: 'units' });
                }
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                route.kind === 'units' || route.kind === 'unit'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    route.kind === 'units' || route.kind === 'unit'
                      ? 'text-emerald-800'
                      : 'text-slate-400'
                  }`}
                />
                <span className="truncate">Unit/Lembaga</span>
              </span>
              <ChevronRight
                className={`w-3.5 h-3.5 shrink-0 ${
                  route.kind === 'units' || route.kind === 'unit'
                    ? 'text-emerald-700'
                    : 'text-slate-300'
                }`}
              />
            </button>
            {[
              { id: 'structure' as const, label: 'Struktur Unit Kerja', icon: Network },
              { id: 'teachers' as const, label: 'Data Pendidik & Tendik', icon: UserCheck },
              ...(currentRoleUnit?.category === 'Formal'
                ? [{ id: 'curriculum' as const, label: 'Kurikulum', icon: CalendarDays }]
                : []),
              { id: 'ppdb' as const, label: 'PPDB & Pendaftaran', icon: ClipboardCheck },
              { id: 'students' as const, label: 'Data Siswa', icon: GraduationCap },
              { id: 'attendance' as const, label: 'Absensi & Bot WA', icon: ScanBarcode },
              { id: 'members' as const, label: 'Data Pejabat & Pengurus', icon: Users },
              { id: 'accounts' as const, label: 'Pesan Masuk Website', icon: Mail },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = route.kind === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate({ kind: item.id })}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-800' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-1 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => {
              void loadPublicSite();
              setSurface('website');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 rounded-lg transition-colors text-left"
          >
            <Globe className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Halaman Website Publik</span>
          </button>
        </div>
      </nav>

      {/* Logged-in User Footer */}
      <div className="px-4 py-3.5 border-t border-slate-200 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 truncate">{currentUser.fullName}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {showFullYayasanNav
              ? 'Mode: Pengurus Yayasan'
              : isTeacherUser
                ? 'Mode: Guru Yayasan'
                : 'Mode: Pengurus Unit'}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {currentUser.id !== 'env-admin' && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setModal({ type: 'changePassword' });
              }}
              className="p-2 text-slate-500 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors"
              aria-label="Ubah kata sandi akun"
              title="Ubah Kata Sandi"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
            aria-label="Keluar dari akun"
            title="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div
        className={`min-h-screen flex bg-[#fbf9f4] text-slate-900 ${
          printKaldikContext || printPpdbSlip || printPpdbReceipt || printCardsContext
            ? 'print:hidden'
            : ''
        }`}
      >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[268px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-50">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() =>
                  handleNavigate(
                    showFullYayasanNav
                      ? { kind: 'overview' }
                      : isTeacherUser
                        ? { kind: 'teacher-home' }
                        : { kind: 'unit', unitId: currentRoleUnitId }
                  )
                }
                className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 hidden sm:inline"
              >
                {db?.foundation.name || 'Yayasan'}
              </button>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">{getBreadcrumbLabel()}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Role Selection Dropdown (Top-Right alongside Lihat Website) */}
            <div className="relative" ref={roleMenuRef}>
              <button
                type="button"
                onClick={() => setRoleMenuOpen((open) => !open)}
                aria-expanded={roleMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
              >
                {showFullYayasanNav ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                ) : (
                  <Building2 className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                )}
                <span className="hidden md:inline text-slate-500">Peran:</span>
                <span className="max-w-[140px] sm:max-w-[190px] truncate font-semibold text-slate-900">
                  {currentRoleShortLabel}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                    roleMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {roleMenuOpen && (
                <div
                  role="menu"
                  aria-label="Pemilihan Role Pengurus"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-stone-200 rounded-xl shadow-lg z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#fbf9f4] border-b border-stone-200">
                    <p className="text-[11px] uppercase tracking-wider font-medium text-slate-500">
                      Pilih Peran &amp; Ruang Kerja
                    </p>
                    <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                      {currentUser.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                  </div>

                  {isYayasanAdmin && (
                    <div className="p-2 border-b border-stone-200">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleEnterAsYayasan}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                          activeWorkspaceMode === 'yayasan'
                            ? 'bg-emerald-50 text-emerald-950'
                            : 'hover:bg-stone-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <ShieldCheck
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              activeWorkspaceMode === 'yayasan'
                                ? 'text-emerald-800'
                                : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold">Pengurus Yayasan</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              Dasbor pusat, semua unit &amp; konsolidasi
                            </p>
                          </div>
                        </div>
                        {activeWorkspaceMode === 'yayasan' && (
                          <Check className="w-4 h-4 text-emerald-800 shrink-0" />
                        )}
                      </button>
                    </div>
                  )}

                  <div className="p-2">
                    <p className="px-3 py-1 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                      {isYayasanAdmin
                        ? 'Masuk sebagai Pengurus Unit'
                        : isTeacherUser
                          ? 'Unit Penempatan Guru'
                          : 'Unit Penempatan Anda'}
                    </p>
                    <div className="max-h-64 overflow-y-auto space-y-0.5 mt-1">
                      {(db?.units || []).map((unit) => {
                        const isSelected =
                          activeWorkspaceMode === 'unit' && currentRoleUnitId === unit.id;
                        return (
                          <button
                            key={unit.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleEnterAsUnit(unit.id)}
                            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                              isSelected
                                ? 'bg-emerald-50 text-emerald-950'
                                : 'hover:bg-stone-50 text-slate-800'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Building2
                                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                  isSelected ? 'text-emerald-800' : 'text-slate-400'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{unit.name}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {unit.category}
                                  {unit.unitType ? ` · ${unit.unitType}` : ''}
                                </p>
                              </div>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-emerald-800 shrink-0" />}
                          </button>
                        );
                      })}
                      {(db?.units || []).length === 0 && (
                        <p className="px-3 py-2 text-xs text-slate-500">
                          Memuat daftar unit...
                        </p>
                      )}
                    </div>
                  </div>
                  {currentUser.id !== 'env-admin' && (
                    <div className="p-2 border-t border-stone-200 bg-slate-50/70">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setRoleMenuOpen(false);
                          setModal({ type: 'changePassword' });
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-white rounded-lg transition-colors text-left"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                        <span>Ubah Kata Sandi Akun</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                void loadPublicSite();
                setSurface('website');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Lihat Website</span>
            </button>

            {headerAction && (
              <button
                type="button"
                onClick={headerAction.onClick}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
              >
                {headerAction.label}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {error && (
            <div className="mb-6 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl flex items-center justify-between gap-4 text-sm">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-xs font-medium underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {loadingDb || !db ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-56 bg-white border border-slate-200 rounded-xl" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="h-24 bg-white border border-slate-200 rounded-xl" />
                <div className="h-24 bg-white border border-slate-200 rounded-xl" />
                <div className="h-24 bg-white border border-slate-200 rounded-xl" />
                <div className="h-24 bg-white border border-slate-200 rounded-xl" />
              </div>
            </div>
          ) : (
            <>
              {route.kind === 'overview' && showFullYayasanNav && (
                <OverviewView
                  db={db}
                  onSelectUnit={handleSelectUnit}
                  onAddUnit={() => setModal({ type: 'unit', unit: null })}
                  onAddProgram={() => setModal({ type: 'program' })}
                  onAddTransaction={() => setModal({ type: 'transaction' })}
                  onNavigateTab={(tab) => handleNavigate({ kind: tab })}
                />
              )}

              {route.kind === 'teacher-home' && isTeacherUser && (
                <TeacherPortalView
                  currentUser={currentUser}
                  teacher={currentTeacher}
                  unit={currentRoleUnit}
                  members={scopedMembersForRole}
                  subjects={(db.subjects || []).filter((s) => s.unitId === currentRoleUnitId)}
                  classGroups={(db.classGroups || []).filter(
                    (cg) => cg.unitId === currentRoleUnitId
                  )}
                  schedules={(db.schedules || []).filter((sch) => sch.unitId === currentRoleUnitId)}
                  ppdbConfigs={(db.ppdbConfigs || []).filter(
                    (cfg) => cfg.unitId === currentRoleUnitId
                  )}
                  studentsCount={
                    (db.students || []).filter(
                      (s) =>
                        s.unitId === currentRoleUnitId ||
                        (Array.isArray(s.unitIds) && s.unitIds.includes(currentRoleUnitId))
                    ).length
                  }
                  onChangePassword={() => setModal({ type: 'changePassword' })}
                  onOpenRoute={(target) => {
                    if (target === 'unit') {
                      if (currentRoleUnitId) {
                        handleSelectUnit(currentRoleUnitId);
                      }
                    } else {
                      handleNavigate({ kind: target });
                    }
                  }}
                />
              )}

              {route.kind === 'units' && (
                <UnitsView
                  units={scopedUnitsForRole}
                  programs={
                    showFullYayasanNav
                      ? db.programs
                      : db.programs.filter((p) => p.unitId === currentRoleUnitId)
                  }
                  transactions={
                    showFullYayasanNav
                      ? db.transactions
                      : db.transactions.filter((t) => t.unitId === currentRoleUnitId)
                  }
                  students={scopedStudentsForRole}
                  canManageUnits={Boolean(showFullYayasanNav)}
                  onSelectUnit={handleSelectUnit}
                  onAddUnit={() => setModal({ type: 'unit', unit: null })}
                  onEditUnit={(unit) => setModal({ type: 'unit', unit })}
                />
              )}

              {route.kind === 'structure' && (
                <StructureView
                  foundation={db.foundation}
                  units={scopedUnitsForRole}
                  members={scopedMembersForRole}
                  isYayasanAdmin={Boolean(showFullYayasanNav)}
                  defaultUnitId={currentRoleUnitId}
                  onAddPosition={(unitId, level) =>
                    setModal({
                      type: 'member',
                      member: null,
                      defaultUnitId: unitId,
                      defaultStructureLevel: showFullYayasanNav
                        ? level
                        : level === 'Kepala Unit' ||
                            level === 'Pengurus Unit' ||
                            level === 'Wakil / Sekretaris'
                          ? 'Koordinator / Bidang'
                          : level || 'Koordinator / Bidang',
                    })
                  }
                  onEditMember={(member) => setModal({ type: 'member', member })}
                  onDeleteMember={confirmDeleteMember}
                  onOpenUnitWorkspace={handleSelectUnit}
                />
              )}

              {route.kind === 'teachers' && (
                <TeachersView
                  units={scopedUnitsForRole}
                  teachers={scopedTeachersForRole}
                  members={scopedMembersForRole}
                  teacherLogins={teacherLogins}
                  currentUser={currentUser}
                  isYayasanAdmin={Boolean(showFullYayasanNav)}
                  onAddTeacher={(defaultUnitId) =>
                    setModal({
                      type: 'teacher',
                      teacher: null,
                      defaultUnitId:
                        defaultUnitId ||
                        (!showFullYayasanNav ? currentRoleUnitId : db.units[0]?.id),
                    })
                  }
                  onEditTeacher={(teacher) => setModal({ type: 'teacher', teacher })}
                  onDeleteTeacher={confirmDeleteTeacher}
                  onAssignPosition={(teacher) =>
                    setModal({
                      type: 'member',
                      member: null,
                      defaultUnitId: teacher.unitId,
                      defaultTeacherId: teacher.id,
                      defaultStructureLevel: 'Koordinator / Bidang',
                    })
                  }
                  onEditMember={(member) => setModal({ type: 'member', member })}
                  onManageTeacherLogin={
                    !isTeacherUser
                      ? (teacher, summary) =>
                          setModal({ type: 'teacherPassword', teacher, summary })
                      : undefined
                  }
                  onSelectUnit={handleSelectUnit}
                  onAccountChanged={() => void refreshTeacherLogins()}
                />
              )}

              {route.kind === 'curriculum' && (
                <CurriculumView
                  unit={currentRoleUnit}
                  academicYears={db.academicYears || []}
                  classGroups={db.classGroups || []}
                  subjects={db.subjects || []}
                  schedules={db.schedules || []}
                  standards={db.curriculumStandards || []}
                  calendarEvents={db.calendarEvents || []}
                  teachers={scopedTeachersForRole}
                  readOnly={isTeacherUser}
                  activeTab={curriculumTab}
                  onChangeTab={setCurriculumTab}
                  onAddAcademicYear={() => {
                    if (currentRoleUnit) {
                      setModal({ type: 'academicYear', unit: currentRoleUnit, academicYear: null });
                    }
                  }}
                  onEditAcademicYear={(ay) => {
                    if (currentRoleUnit) {
                      setModal({ type: 'academicYear', unit: currentRoleUnit, academicYear: ay });
                    }
                  }}
                  onActivateAcademicYear={handleActivateAcademicYear}
                  onDeleteAcademicYear={confirmDeleteAcademicYear}
                  onAddClassGroup={(defaultAcademicYearId) => {
                    if (currentRoleUnit) {
                      setModal({
                        type: 'classGroup',
                        unit: currentRoleUnit,
                        classGroup: null,
                        defaultAcademicYearId,
                      });
                    }
                  }}
                  onEditClassGroup={(classGroup) => {
                    if (currentRoleUnit) {
                      setModal({ type: 'classGroup', unit: currentRoleUnit, classGroup });
                    }
                  }}
                  onDeleteClassGroup={confirmDeleteClassGroup}
                  onAddSubject={(defaultAcademicYearId) => {
                    if (currentRoleUnit) {
                      setModal({
                        type: 'subject',
                        unit: currentRoleUnit,
                        subject: null,
                        defaultAcademicYearId,
                      });
                    }
                  }}
                  onEditSubject={(subject) => {
                    if (currentRoleUnit) {
                      setModal({ type: 'subject', unit: currentRoleUnit, subject });
                    }
                  }}
                  onDeleteSubject={confirmDeleteSubject}
                  onAddSchedule={(defaultAcademicYearId, prefill) => {
                    if (currentRoleUnit) {
                      setModal({
                        type: 'schedule',
                        unit: currentRoleUnit,
                        schedule: null,
                        defaultAcademicYearId,
                        prefill,
                      });
                    }
                  }}
                  onEditSchedule={(schedule) => {
                    if (currentRoleUnit) {
                      setModal({ type: 'schedule', unit: currentRoleUnit, schedule });
                    }
                  }}
                  onDeleteSchedule={confirmDeleteSchedule}
                  onUpdateActiveDays={handleUpdateActiveScheduleDays}
                  onAddStandard={(defaultAcademicYearId) => {
                    if (currentRoleUnit) {
                      setModal({
                        type: 'curriculumStandard',
                        unit: currentRoleUnit,
                        standard: null,
                        defaultAcademicYearId,
                      });
                    }
                  }}
                  onEditStandard={(standard) => {
                    if (currentRoleUnit) {
                      setModal({ type: 'curriculumStandard', unit: currentRoleUnit, standard });
                    }
                  }}
                  onDeleteStandard={confirmDeleteCurriculumStandard}
                  onAddCalendarEvent={(defaultAcademicYearId) => {
                    if (currentRoleUnit) {
                      setModal({
                        type: 'calendarEvent',
                        unit: currentRoleUnit,
                        event: null,
                        defaultAcademicYearId,
                      });
                    }
                  }}
                  onEditCalendarEvent={(event) => {
                    if (currentRoleUnit) {
                      setModal({ type: 'calendarEvent', unit: currentRoleUnit, event });
                    }
                  }}
                  onDeleteCalendarEvent={confirmDeleteCalendarEvent}
                  onOpenPrintCalendar={(academicYear, events) => {
                    if (currentRoleUnit) {
                      setPrintKaldikContext({
                        unit: currentRoleUnit,
                        academicYear,
                        events,
                      });
                    }
                  }}
                />
              )}

              {route.kind === 'ppdb' && (
                <PpdbView
                  units={scopedUnitsForRole}
                  allUnitLabels={publicSite?.units || db.units}
                  ppdbConfigs={
                    showFullYayasanNav
                      ? db.ppdbConfigs || []
                      : (db.ppdbConfigs || []).filter((cfg) => cfg.unitId === currentRoleUnitId)
                  }
                  ppdbRegistrations={scopedPpdbRegistrationsForRole}
                  teachers={scopedTeachersForRole}
                  members={scopedMembersForRole}
                  isYayasanAdmin={Boolean(showFullYayasanNav)}
                  isTeacherMode={isTeacherUser}
                  currentTeacherId={currentTeacher?.id}
                  defaultUnitId={currentRoleUnitId || scopedUnitsForRole[0]?.id}
                  onSaveConfig={handleSavePpdbConfig}
                  onUpdateStatus={handleUpdatePpdbStatus}
                  onVerifyPayment={handleVerifyPpdbPayment}
                  onPrintReceipt={handlePrintPpdbReceipt}
                  onVerifyTeam={handleVerifyPpdbTeam}
                  onOpenPrintSlip={(reg) => {
                    setPrintPpdbReceipt(null);
                    setPrintPpdbSlip(reg);
                  }}
                  onOpenPrintReceipt={(reg) => {
                    setPrintPpdbSlip(null);
                    setPrintPpdbReceipt(reg);
                  }}
                  onEnrollStudent={handleEnrollPpdbStudent}
                  onDeleteRegistration={confirmDeletePpdbRegistration}
                />
              )}

              {route.kind === 'students' && (
                <StudentsView
                  units={scopedUnitsForRole}
                  allUnitLabels={publicSite?.units || db.units}
                  students={scopedStudentsForRole}
                  readOnly={isTeacherUser}
                  onAddStudent={() =>
                    setModal({
                      type: 'student',
                      student: null,
                      defaultUnitId: !showFullYayasanNav ? currentRoleUnitId : db.units[0]?.id,
                    })
                  }
                  onEditStudent={(stu) => setModal({ type: 'student', student: stu })}
                  onDeleteStudent={confirmDeleteStudent}
                  onSelectUnit={handleSelectUnit}
                  onPrintCards={(studentsToPrint) =>
                    setPrintCardsContext({
                      students: studentsToPrint,
                      units: publicSite?.units || db.units,
                    })
                  }
                />
              )}

              {route.kind === 'attendance' && (
                <AttendanceView
                  units={scopedUnitsForRole}
                  allUnitLabels={publicSite?.units || db.units}
                  teachers={scopedTeachersForRole}
                  students={scopedStudentsForRole}
                  subjects={
                    showFullYayasanNav
                      ? db.subjects || []
                      : (db.subjects || []).filter((s) => s.unitId === currentRoleUnitId)
                  }
                  schedules={
                    showFullYayasanNav
                      ? db.schedules || []
                      : (db.schedules || []).filter((sch) => sch.unitId === currentRoleUnitId)
                  }
                  attendanceLogs={
                    showFullYayasanNav
                      ? db.attendanceLogs || []
                      : (db.attendanceLogs || []).filter((l) => l.unitId === currentRoleUnitId)
                  }
                  whatsappUnitConfigs={
                    showFullYayasanNav
                      ? db.whatsappUnitConfigs || []
                      : (db.whatsappUnitConfigs || []).filter(
                          (cfg) => cfg.unitId === currentRoleUnitId
                        )
                  }
                  defaultUnitId={!showFullYayasanNav ? currentRoleUnitId : db.units[0]?.id}
                  isTeacherMode={isTeacherUser}
                  currentTeacher={currentTeacher}
                  canManageWhatsAppBot={!isTeacherUser}
                  onDbUpdated={(nextDb) => setDb(nextDb)}
                  onDeleteLog={!isTeacherUser ? confirmDeleteAttendanceLog : undefined}
                  onPrintUnitCards={(_, unitStudents) =>
                    setPrintCardsContext({
                      students: unitStudents,
                      units: publicSite?.units || db.units,
                    })
                  }
                />
              )}

              {route.kind === 'unit' && activeUnit && (
                <UnitWorkspaceView
                  unit={activeUnit}
                  programs={db.programs.filter((p) => p.unitId === activeUnit.id)}
                  transactions={db.transactions.filter((t) => t.unitId === activeUnit.id)}
                  members={db.members.filter((m) => m.unitId === activeUnit.id)}
                  teachers={(db.teachers || []).filter((t) => t.unitId === activeUnit.id)}
                  isYayasanAdmin={Boolean(showFullYayasanNav)}
                  readOnly={isTeacherUser}
                  backLabel={
                    activeWorkspaceMode === 'yayasan'
                      ? 'Kembali ke Daftar Unit/Lembaga'
                      : 'Kembali ke Pengurus Yayasan'
                  }
                  showBackButton={Boolean(isYayasanAdmin)}
                  canDeleteUnit={Boolean(showFullYayasanNav)}
                  onBack={() =>
                    activeWorkspaceMode === 'yayasan'
                      ? handleNavigate({ kind: 'units' })
                      : handleEnterAsYayasan()
                  }
                  onEditUnit={() => setModal({ type: 'unit', unit: activeUnit })}
                  onDeleteUnit={() => {
                    if (showFullYayasanNav) confirmDeleteUnit(activeUnit);
                  }}
                  onAddProgram={() => setModal({ type: 'program', defaultUnitId: activeUnit.id })}
                  onUpdateProgram={handleUpdateProgram}
                  onDeleteProgram={confirmDeleteProgram}
                  onAddTransaction={() =>
                    setModal({ type: 'transaction', defaultUnitId: activeUnit.id })
                  }
                  onDeleteTransaction={confirmDeleteTransaction}
                  onAddMember={(defaultLevel) =>
                    setModal({
                      type: 'member',
                      member: null,
                      defaultUnitId: activeUnit.id,
                      defaultStructureLevel: showFullYayasanNav
                        ? defaultLevel
                        : 'Koordinator / Bidang',
                    })
                  }
                  onEditMember={(member) => setModal({ type: 'member', member })}
                  onDeleteMember={confirmDeleteMember}
                  onAddTeacher={() =>
                    setModal({ type: 'teacher', teacher: null, defaultUnitId: activeUnit.id })
                  }
                  onEditTeacher={(teacher) => setModal({ type: 'teacher', teacher })}
                  onDeleteTeacher={confirmDeleteTeacher}
                  onAssignTeacherRole={(teacher) =>
                    setModal({
                      type: 'member',
                      member: null,
                      defaultUnitId: teacher.unitId,
                      defaultTeacherId: teacher.id,
                      defaultStructureLevel: 'Koordinator / Bidang',
                    })
                  }
                />
              )}

              {route.kind === 'programs' && showFullYayasanNav && (
                <ProgramsView
                  units={db.units}
                  programs={db.programs}
                  onAddProgram={() => setModal({ type: 'program' })}
                  onUpdateProgram={handleUpdateProgram}
                  onDeleteProgram={confirmDeleteProgram}
                  onSelectUnit={handleSelectUnit}
                />
              )}

              {route.kind === 'finance' && showFullYayasanNav && (
                <FinanceView
                  units={db.units}
                  transactions={db.transactions}
                  onAddTransaction={() => setModal({ type: 'transaction' })}
                  onDeleteTransaction={confirmDeleteTransaction}
                  onSelectUnit={handleSelectUnit}
                />
              )}

              {route.kind === 'members' && (
                <MembersView
                  units={scopedUnitsForRole}
                  members={scopedMembersForRole}
                  isYayasanAdmin={Boolean(showFullYayasanNav)}
                  onAddMember={() =>
                    setModal({
                      type: 'member',
                      member: null,
                      defaultUnitId: showFullYayasanNav
                        ? 'YAYASAN'
                        : currentRoleUnitId || db.units[0]?.id,
                      defaultStructureLevel: showFullYayasanNav
                        ? undefined
                        : 'Koordinator / Bidang',
                    })
                  }
                  onEditMember={(member) => setModal({ type: 'member', member })}
                  onDeleteMember={confirmDeleteMember}
                  onSelectUnit={handleSelectUnit}
                />
              )}

              {route.kind === 'accounts' && <AccountsView units={db.units} />}

              {route.kind === 'public' && showFullYayasanNav && (
                <PublicPortalView
                  db={db}
                  saving={saving}
                  onSelectUnit={handleSelectUnit}
                  onEditFoundation={() => setModal({ type: 'foundation' })}
                  onSaveFoundation={handleSaveFoundation}
                  onOpenWebsite={() => {
                    void loadPublicSite();
                    setSurface('website');
                  }}
                />
              )}

              {route.kind === 'update' && showFullYayasanNav && (
                <SystemUpdateView
                  onDataRestored={async () => {
                    await Promise.all([loadWorkspaceData(), loadPublicSite()]);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {modal?.type === 'unit' && (
        <UnitModal
          initialUnit={modal.unit}
          teachers={db?.teachers || []}
          allUnits={db?.units || []}
          canEditLeadership={Boolean(showFullYayasanNav)}
          onClose={() => setModal(null)}
          onSubmit={handleSaveUnit}
          saving={saving}
        />
      )}

      {modal?.type === 'program' && db && (
        <ProgramModal
          units={!showFullYayasanNav ? scopedUnitsForRole : db.units}
          defaultUnitId={modal.defaultUnitId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveProgram}
          saving={saving}
        />
      )}

      {modal?.type === 'transaction' && db && (
        <TransactionModal
          units={!showFullYayasanNav ? scopedUnitsForRole : db.units}
          defaultUnitId={modal.defaultUnitId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveTransaction}
          saving={saving}
        />
      )}

      {modal?.type === 'member' && db && (
        <MemberModal
          units={scopedUnitsForRole}
          teachers={scopedTeachersForRole}
          existingMembers={db.members}
          initialMember={modal.member}
          defaultUnitId={modal.defaultUnitId}
          defaultTeacherId={modal.defaultTeacherId}
          defaultStructureLevel={modal.defaultStructureLevel}
          allowYayasanOption={Boolean(showFullYayasanNav)}
          canManageLeadership={Boolean(showFullYayasanNav)}
          onClose={() => setModal(null)}
          onSubmit={handleSaveMember}
          saving={saving}
        />
      )}

      {modal?.type === 'teacher' && db && (
        <TeacherModal
          units={scopedUnitsForRole}
          initialTeacher={modal.teacher}
          defaultUnitId={modal.defaultUnitId}
          canAssignRole={Boolean(showFullYayasanNav)}
          onClose={() => setModal(null)}
          onSubmit={handleSaveTeacher}
          saving={saving}
        />
      )}

      {modal?.type === 'student' && db && (
        <StudentModal
          units={!showFullYayasanNav ? scopedUnitsForRole : db.units}
          initialStudent={modal.student}
          defaultUnitId={modal.defaultUnitId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveStudent}
          saving={saving}
        />
      )}

      {modal?.type === 'academicYear' && db && (
        <AcademicYearModal
          unit={modal.unit}
          initialAcademicYear={modal.academicYear}
          onClose={() => setModal(null)}
          onSubmit={handleSaveAcademicYear}
          saving={saving}
        />
      )}

      {modal?.type === 'subject' && db && (
        <SubjectModal
          unit={modal.unit}
          academicYears={(db.academicYears || []).filter((ay) => ay.unitId === modal.unit.id)}
          teachers={(db.teachers || []).filter((t) => t.unitId === modal.unit.id)}
          initialSubject={modal.subject}
          defaultAcademicYearId={modal.defaultAcademicYearId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveSubject}
          saving={saving}
        />
      )}

      {modal?.type === 'schedule' && db && (
        <ScheduleModal
          unit={modal.unit}
          academicYears={(db.academicYears || []).filter((ay) => ay.unitId === modal.unit.id)}
          subjects={(db.subjects || []).filter((s) => s.unitId === modal.unit.id)}
          teachers={(db.teachers || []).filter((t) => t.unitId === modal.unit.id)}
          classGroups={(db.classGroups || []).filter((cg) => cg.unitId === modal.unit.id)}
          activeDays={modal.unit.activeScheduleDays}
          prefill={modal.prefill}
          initialSchedule={modal.schedule}
          defaultAcademicYearId={modal.defaultAcademicYearId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveSchedule}
          saving={saving}
        />
      )}

      {modal?.type === 'classGroup' && db && (
        <ClassGroupModal
          unit={modal.unit}
          academicYears={(db.academicYears || []).filter((ay) => ay.unitId === modal.unit.id)}
          teachers={(db.teachers || []).filter((t) => t.unitId === modal.unit.id)}
          initialClassGroup={modal.classGroup}
          defaultAcademicYearId={modal.defaultAcademicYearId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveClassGroup}
          saving={saving}
        />
      )}

      {modal?.type === 'curriculumStandard' && db && (
        <CurriculumStandardModal
          unit={modal.unit}
          academicYears={(db.academicYears || []).filter((ay) => ay.unitId === modal.unit.id)}
          subjects={(db.subjects || []).filter((s) => s.unitId === modal.unit.id)}
          initialStandard={modal.standard}
          defaultAcademicYearId={modal.defaultAcademicYearId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveCurriculumStandard}
          saving={saving}
        />
      )}

      {modal?.type === 'calendarEvent' && db && (
        <CalendarEventModal
          unit={modal.unit}
          academicYears={(db.academicYears || []).filter((ay) => ay.unitId === modal.unit.id)}
          initialEvent={modal.event}
          defaultAcademicYearId={modal.defaultAcademicYearId}
          onClose={() => setModal(null)}
          onSubmit={handleSaveCalendarEvent}
          saving={saving}
        />
      )}

      {modal?.type === 'foundation' && db && (
        <FoundationProfileModal
          foundation={db.foundation}
          onClose={() => setModal(null)}
          onSubmit={handleSaveFoundation}
          saving={saving}
        />
      )}

      {modal?.type === 'teacherPassword' && (
        <TeacherPasswordModal
          teacher={modal.teacher}
          loginSummary={modal.summary}
          canChangeRole={Boolean(isYayasanAdmin)}
          units={db?.units || []}
          onClose={() => setModal(null)}
          onSubmit={handleSaveTeacherPassword}
          saving={saving}
        />
      )}

      {modal?.type === 'changePassword' && (
        <ChangePasswordModal
          userFullName={currentUser.fullName}
          onClose={() => setModal(null)}
          onSubmit={handleChangeOwnPassword}
          saving={saving}
        />
      )}

      {modal?.type === 'confirm' && (
        <ConfirmModal
          title={modal.title}
          message={modal.message}
          confirmLabel={modal.confirmLabel}
          onClose={() => setModal(null)}
          onConfirm={modal.onConfirm}
          saving={saving}
        />
      )}

      {printKaldikContext && db && (
        <AcademicCalendarPrintModal
          foundation={db.foundation}
          unit={printKaldikContext.unit}
          academicYear={printKaldikContext.academicYear}
          events={printKaldikContext.events}
          onClose={() => setPrintKaldikContext(null)}
        />
      )}

      {printPpdbSlip && db && (
        <PpdbRegistrationSlipModal
          foundation={db.foundation}
          data={{
            kind: 'full',
            registration: printPpdbSlip,
            units: publicSite?.units || db.units,
          }}
          onClose={() => setPrintPpdbSlip(null)}
        />
      )}

      {printPpdbReceipt && db && (
        <PpdbPaymentReceiptModal
          foundation={db.foundation}
          registration={printPpdbReceipt}
          units={publicSite?.units || db.units}
          onClose={() => setPrintPpdbReceipt(null)}
        />
      )}

      {printCardsContext && db && (
        <StudentIdCardModal
          foundation={db.foundation}
          students={printCardsContext.students}
          units={printCardsContext.units}
          onClose={() => setPrintCardsContext(null)}
        />
      )}
      </div>

      {printKaldikContext && db && (
        <div className="hidden print:block bg-white text-slate-900">
          <AcademicCalendarPrintSheet
            foundation={db.foundation}
            unit={printKaldikContext.unit}
            academicYear={printKaldikContext.academicYear}
            events={printKaldikContext.events}
          />
        </div>
      )}

      {printPpdbSlip && db && (
        <div className="hidden print:block bg-white text-slate-900">
          <PpdbRegistrationSlipSheet
            foundation={db.foundation}
            data={{
              kind: 'full',
              registration: printPpdbSlip,
              units: publicSite?.units || db.units,
            }}
          />
        </div>
      )}

      {printPpdbReceipt && db && (
        <div className="hidden print:block bg-white text-slate-900">
          <PpdbPaymentReceiptSheet
            foundation={db.foundation}
            registration={printPpdbReceipt}
            units={publicSite?.units || db.units}
          />
        </div>
      )}

      {printCardsContext && db && (
        <div className="hidden print:block bg-white text-slate-900">
          <StudentIdCardSheet
            foundation={db.foundation}
            students={printCardsContext.students}
            units={printCardsContext.units}
          />
        </div>
      )}
    </>
  );
}
