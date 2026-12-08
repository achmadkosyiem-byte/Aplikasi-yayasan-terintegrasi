import type {
  AcademicCalendarEvent,
  AcademicYearRecord,
  AppUpdateStatus,
  AttendanceRecord,
  AuthStatus,
  AuthUser,
  ClassGroupRecord,
  CurriculumStandardRecord,
  DayOfWeek,
  FoundationDatabase,
  FoundationInfo,
  FoundationUnit,
  GuardianSource,
  ParentPersonIdentity,
  PpdbCommitteeAssignment,
  PpdbDocumentUploadPayload,
  PpdbRegistration,
  PpdbRegistrationStatus,
  PpdbUnitConfig,
  PublicInquiry,
  PublicPpdbSlipSummary,
  PublicSiteData,
  RegionItem,
  ScheduleEntry,
  StudentRecord,
  SubjectRecord,
  SystemBackupPreview,
  SystemBackupSnapshotItem,
  SystemRestoreResult,
  TeacherLoginSummary,
  TeacherRecord,
  UnitMember,
  UnitProgram,
  UnitTransaction,
  UpdateHistoryEntry,
  UserAccountSummary,
  UserRole,
  WhatsAppRuntimeStatus,
  WhatsAppUnitConfig,
} from '../types/foundation';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });
  if (!res.ok) {
    let message =
      res.status === 413
        ? 'Ukuran data atau file yang dikirim terlalu besar.'
        : `Terjadi kesalahan pada server (HTTP ${res.status}).`;
    let needsTeacherActivation = false;
    try {
      const err = (await res.json()) as { error?: string; needsTeacherActivation?: boolean };
      if (err.error) message = err.error;
      if (err.needsTeacherActivation) needsTeacherActivation = true;
    } catch {
      // ignore json parse error for plain-text responses (e.g. 413 / 502)
    }
    const error = new Error(message) as Error & { needsTeacherActivation?: boolean };
    if (needsTeacherActivation) {
      error.needsTeacherActivation = true;
    }
    throw error;
  }
  return res.json() as Promise<T>;
}

export const api = {
  getPublicSite(): Promise<PublicSiteData> {
    return request<PublicSiteData>('/api/public');
  },

  submitInquiry(payload: {
    senderName: string;
    senderContact: string;
    targetUnitId: string;
    message: string;
  }): Promise<{ ok: boolean; id: string }> {
    return request('/api/public/inquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getProvinces(): Promise<RegionItem[]> {
    return request<RegionItem[]>('/api/regions/provinces');
  },

  getRegencies(provinceCode: string): Promise<RegionItem[]> {
    return request<RegionItem[]>(`/api/regions/regencies/${encodeURIComponent(provinceCode)}`);
  },

  getDistricts(regencyCode: string): Promise<RegionItem[]> {
    return request<RegionItem[]>(`/api/regions/districts/${encodeURIComponent(regencyCode)}`);
  },

  getVillages(districtCode: string): Promise<RegionItem[]> {
    return request<RegionItem[]>(`/api/regions/villages/${encodeURIComponent(districtCode)}`);
  },

  submitPublicPpdb(payload: {
    unitId?: string;
    unitIds: string[];
    fullName: string;
    gender: 'Laki-laki' | 'Perempuan';
    birthPlace: string;
    birthDate: string;
    previousSchool: string;
    targetProgram: string;
    father: ParentPersonIdentity;
    mother: ParentPersonIdentity;
    guardianSource: GuardianSource;
    guardian?: ParentPersonIdentity;
    guardianPhone: string;
    provinceCode: string;
    provinceName: string;
    regencyCode: string;
    regencyName: string;
    districtCode: string;
    districtName: string;
    villageCode: string;
    villageName: string;
    addressDetail: string;
    address?: string;
    notes?: string;
    documents?: PpdbDocumentUploadPayload[];
  }): Promise<{
    ok: boolean;
    registrationNumber: string;
    unitName: string;
    unitNames: string[];
    status: PpdbRegistrationStatus;
    slip: PublicPpdbSlipSummary;
  }> {
    return request('/api/public/ppdb', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAuthStatus(): Promise<AuthStatus> {
    return request<AuthStatus>('/api/auth/status');
  },

  bootstrapAdmin(payload: {
    email: string;
    fullName: string;
    password: string;
  }): Promise<{ token: string; user: AuthUser }> {
    return request('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: AuthUser }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  activateTeacher(payload: {
    email: string;
    nip: string;
    password: string;
  }): Promise<{ token: string; user: AuthUser }> {
    return request('/api/auth/activate-teacher', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ ok: boolean }> {
    return request('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getUsers(): Promise<UserAccountSummary[]> {
    return request<UserAccountSummary[]>('/api/auth/users');
  },

  getTeacherAccounts(): Promise<TeacherLoginSummary[]> {
    return request<TeacherLoginSummary[]>('/api/auth/teacher-accounts');
  },

  setTeacherPassword(payload: {
    teacherId: string;
    password?: string;
    role?: UserRole;
    unitIds?: string[];
  }): Promise<{ ok: boolean }> {
    return request('/api/auth/teacher-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createUser(payload: {
    email: string;
    fullName: string;
    password: string;
    role: UserRole;
    unitId?: string;
    unitIds?: string[];
    teacherId?: string;
  }): Promise<UserAccountSummary> {
    return request<UserAccountSummary>('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteUser(id: string): Promise<{ ok: boolean }> {
    return request(`/api/auth/users/${id}`, {
      method: 'DELETE',
    });
  },

  getInquiries(): Promise<PublicInquiry[]> {
    return request<PublicInquiry[]>('/api/inquiries');
  },

  updateInquiryStatus(id: string, status: 'Baru' | 'Ditindaklanjuti'): Promise<PublicInquiry> {
    return request(`/api/inquiries/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },

  deleteInquiry(id: string): Promise<{ ok: boolean }> {
    return request(`/api/inquiries/${id}`, {
      method: 'DELETE',
    });
  },

  getFoundation(): Promise<FoundationDatabase> {
    return request<FoundationDatabase>('/api/foundation');
  },

  updateFoundation(payload: Partial<FoundationInfo>): Promise<FoundationDatabase> {
    return request<FoundationDatabase>('/api/foundation', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  createUnit(payload: Omit<FoundationUnit, 'id'>): Promise<{ unit: FoundationUnit; db: FoundationDatabase }> {
    return request('/api/units', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUnit(
    id: string,
    payload: Partial<FoundationUnit>
  ): Promise<{ unit: FoundationUnit; db: FoundationDatabase }> {
    return request(`/api/units/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteUnit(id: string): Promise<FoundationDatabase> {
    return request(`/api/units/${id}`, {
      method: 'DELETE',
    });
  },

  createProgram(payload: Omit<UnitProgram, 'id'>): Promise<{ program: UnitProgram; db: FoundationDatabase }> {
    return request('/api/programs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateProgram(
    id: string,
    payload: Partial<UnitProgram>
  ): Promise<{ program: UnitProgram; db: FoundationDatabase }> {
    return request(`/api/programs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteProgram(id: string): Promise<FoundationDatabase> {
    return request(`/api/programs/${id}`, {
      method: 'DELETE',
    });
  },

  createTransaction(
    payload: Omit<UnitTransaction, 'id'>
  ): Promise<{ transaction: UnitTransaction; db: FoundationDatabase }> {
    return request('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteTransaction(id: string): Promise<FoundationDatabase> {
    return request(`/api/transactions/${id}`, {
      method: 'DELETE',
    });
  },

  createMember(payload: Omit<UnitMember, 'id'>): Promise<{ member: UnitMember; db: FoundationDatabase }> {
    return request('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateMember(
    id: string,
    payload: Partial<UnitMember>
  ): Promise<{ member: UnitMember; db: FoundationDatabase }> {
    return request(`/api/members/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteMember(id: string): Promise<FoundationDatabase> {
    return request(`/api/members/${id}`, {
      method: 'DELETE',
    });
  },

  createTeacher(
    payload: Omit<TeacherRecord, 'id'> & {
      loginPassword?: string;
      loginRole?: UserRole;
      loginUnitIds?: string[];
    }
  ): Promise<{ teacher: TeacherRecord; db: FoundationDatabase }> {
    return request('/api/teachers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTeacher(
    id: string,
    payload: Partial<TeacherRecord>
  ): Promise<{ teacher: TeacherRecord; db: FoundationDatabase }> {
    return request(`/api/teachers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteTeacher(id: string): Promise<FoundationDatabase> {
    return request(`/api/teachers/${id}`, {
      method: 'DELETE',
    });
  },

  createStudent(payload: Omit<StudentRecord, 'id'>): Promise<{ student: StudentRecord; db: FoundationDatabase }> {
    return request('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateStudent(
    id: string,
    payload: Partial<StudentRecord>
  ): Promise<{ student: StudentRecord; db: FoundationDatabase }> {
    return request(`/api/students/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteStudent(id: string): Promise<FoundationDatabase> {
    return request(`/api/students/${id}`, {
      method: 'DELETE',
    });
  },

  createAcademicYear(
    payload: Omit<AcademicYearRecord, 'id'>
  ): Promise<{ academicYear: AcademicYearRecord; db: FoundationDatabase }> {
    return request('/api/curriculum/academic-years', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAcademicYear(
    id: string,
    payload: Partial<AcademicYearRecord>
  ): Promise<{ academicYear: AcademicYearRecord; db: FoundationDatabase }> {
    return request(`/api/curriculum/academic-years/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteAcademicYear(id: string): Promise<FoundationDatabase> {
    return request(`/api/curriculum/academic-years/${id}`, {
      method: 'DELETE',
    });
  },

  createSubject(
    payload: Omit<SubjectRecord, 'id'>
  ): Promise<{ subject: SubjectRecord; db: FoundationDatabase }> {
    return request('/api/curriculum/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSubject(
    id: string,
    payload: Partial<SubjectRecord>
  ): Promise<{ subject: SubjectRecord; db: FoundationDatabase }> {
    return request(`/api/curriculum/subjects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteSubject(id: string): Promise<FoundationDatabase> {
    return request(`/api/curriculum/subjects/${id}`, {
      method: 'DELETE',
    });
  },

  createSchedule(
    payload: Omit<ScheduleEntry, 'id'>
  ): Promise<{ schedule: ScheduleEntry; db: FoundationDatabase }> {
    return request('/api/curriculum/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSchedule(
    id: string,
    payload: Partial<ScheduleEntry>
  ): Promise<{ schedule: ScheduleEntry; db: FoundationDatabase }> {
    return request(`/api/curriculum/schedules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteSchedule(id: string): Promise<FoundationDatabase> {
    return request(`/api/curriculum/schedules/${id}`, {
      method: 'DELETE',
    });
  },

  createClassGroup(
    payload: Omit<ClassGroupRecord, 'id'>
  ): Promise<{ classGroup: ClassGroupRecord; db: FoundationDatabase }> {
    return request('/api/curriculum/class-groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateClassGroup(
    id: string,
    payload: Partial<ClassGroupRecord>
  ): Promise<{ classGroup: ClassGroupRecord; db: FoundationDatabase }> {
    return request(`/api/curriculum/class-groups/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteClassGroup(id: string): Promise<FoundationDatabase> {
    return request(`/api/curriculum/class-groups/${id}`, {
      method: 'DELETE',
    });
  },

  createCurriculumStandard(
    payload: Omit<CurriculumStandardRecord, 'id'>
  ): Promise<{ standard: CurriculumStandardRecord; db: FoundationDatabase }> {
    return request('/api/curriculum/standards', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCurriculumStandard(
    id: string,
    payload: Partial<CurriculumStandardRecord>
  ): Promise<{ standard: CurriculumStandardRecord; db: FoundationDatabase }> {
    return request(`/api/curriculum/standards/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteCurriculumStandard(id: string): Promise<FoundationDatabase> {
    return request(`/api/curriculum/standards/${id}`, {
      method: 'DELETE',
    });
  },

  createCalendarEvent(
    payload: Omit<AcademicCalendarEvent, 'id'>
  ): Promise<{ event: AcademicCalendarEvent; db: FoundationDatabase }> {
    return request('/api/curriculum/calendar-events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCalendarEvent(
    id: string,
    payload: Partial<AcademicCalendarEvent>
  ): Promise<{ event: AcademicCalendarEvent; db: FoundationDatabase }> {
    return request(`/api/curriculum/calendar-events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteCalendarEvent(id: string): Promise<FoundationDatabase> {
    return request(`/api/curriculum/calendar-events/${id}`, {
      method: 'DELETE',
    });
  },

  updateActiveScheduleDays(
    unitId: string,
    activeDays: DayOfWeek[]
  ): Promise<{ unit: FoundationUnit; db: FoundationDatabase }> {
    return request(`/api/curriculum/units/${unitId}/active-days`, {
      method: 'PUT',
      body: JSON.stringify({ activeDays }),
    });
  },

  getAppUpdateStatus(): Promise<AppUpdateStatus> {
    return request('/api/system/update-status');
  },

  saveAppUpdateConfig(payload: {
    repoUrl: string;
    branch: string;
    autoBuildAfterUpdate: boolean;
  }): Promise<AppUpdateStatus> {
    return request('/api/system/update-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  checkAppUpdate(payload?: {
    repoUrl?: string;
    branch?: string;
  }): Promise<AppUpdateStatus> {
    return request('/api/system/check-update', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  applyAppUpdate(payload?: {
    repoUrl?: string;
    branch?: string;
    autoBuildAfterUpdate?: boolean;
  }): Promise<{ status: AppUpdateStatus; result: UpdateHistoryEntry }> {
    return request('/api/system/apply-update', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  getSystemBackups(): Promise<SystemBackupSnapshotItem[]> {
    return request<SystemBackupSnapshotItem[]>('/api/system/backups');
  },

  createSystemBackup(label?: string): Promise<SystemBackupSnapshotItem> {
    return request<SystemBackupSnapshotItem>('/api/system/backups', {
      method: 'POST',
      body: JSON.stringify({ label }),
    });
  },

  async downloadSystemBackupBlob(
    fileName?: string
  ): Promise<{ blob: Blob; fileName: string }> {
    const headers: Record<string, string> = {};
    if (inMemoryToken) {
      headers['Authorization'] = `Bearer ${inMemoryToken}`;
    }
    const url = fileName
      ? `/api/system/backups/${encodeURIComponent(fileName)}/download`
      : '/api/system/backup/download';
    const res = await fetch(url, { headers });
    if (!res.ok) {
      let message = `Gagal mengunduh file backup (HTTP ${res.status}).`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore
      }
      throw new Error(message);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
    const resolvedName =
      fileName ||
      (match?.[1] ? decodeURIComponent(match[1]) : 'yayasan-backup.ycnbackup.gz');
    const blob = await res.blob();
    return { blob, fileName: resolvedName };
  },

  deleteSystemBackup(fileName: string): Promise<{ ok: boolean }> {
    return request(`/api/system/backups/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
    });
  },

  async previewRestoreFile(file: File): Promise<SystemBackupPreview> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
    };
    if (inMemoryToken) {
      headers['Authorization'] = `Bearer ${inMemoryToken}`;
    }
    const body = await file.arrayBuffer();
    const res = await fetch('/api/system/restore/preview', {
      method: 'POST',
      headers,
      body,
    });
    if (!res.ok) {
      let message = `File backup tidak valid (HTTP ${res.status}).`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore
      }
      throw new Error(message);
    }
    return res.json() as Promise<SystemBackupPreview>;
  },

  async restoreFromFile(
    file: File,
    options: {
      restoreAuthAccounts: boolean;
      restoreInquiries: boolean;
      restoreUpdateConfig: boolean;
    }
  ): Promise<SystemRestoreResult> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
    };
    if (inMemoryToken) {
      headers['Authorization'] = `Bearer ${inMemoryToken}`;
    }
    const params = new URLSearchParams({
      restoreAuthAccounts: options.restoreAuthAccounts ? '1' : '0',
      restoreInquiries: options.restoreInquiries ? '1' : '0',
      restoreUpdateConfig: options.restoreUpdateConfig ? '1' : '0',
    });
    const body = await file.arrayBuffer();
    const res = await fetch(`/api/system/restore?${params.toString()}`, {
      method: 'POST',
      headers,
      body,
    });
    if (!res.ok) {
      let message =
        res.status === 413
          ? 'Ukuran file backup terlalu besar (maksimal 50 MB).'
          : `Gagal memulihkan data dari backup (HTTP ${res.status}).`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore
      }
      throw new Error(message);
    }
    return res.json() as Promise<SystemRestoreResult>;
  },

  restoreFromSnapshot(
    fileName: string,
    options: {
      restoreAuthAccounts: boolean;
      restoreInquiries: boolean;
      restoreUpdateConfig: boolean;
    }
  ): Promise<SystemRestoreResult> {
    return request<SystemRestoreResult>(
      `/api/system/backups/${encodeURIComponent(fileName)}/restore`,
      {
        method: 'POST',
        body: JSON.stringify(options),
      }
    );
  },

  updatePpdbConfig(
    unitId: string,
    payload: {
      isOpen: boolean;
      academicYearLabel: string;
      periodLabel: string;
      quota: number;
      registrationFee?: number;
      requirementsNote: string;
      committeeIds: string[];
      treasurerIds?: string[];
      verifierIds?: string[];
      committeeAssignments?: PpdbCommitteeAssignment[];
    }
  ): Promise<{ config: PpdbUnitConfig; db: FoundationDatabase }> {
    return request(`/api/ppdb/config/${unitId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  verifyPpdbPayment(
    id: string,
    payload: {
      unitId?: string;
      paymentAmount: number;
      paymentMethod: 'Tunai' | 'Transfer Bank' | 'Bebas Biaya / Beasiswa';
      paymentDescription: string;
      verifierMemberId?: string;
      verifiedByName?: string;
      notes?: string;
    }
  ): Promise<{ registration: PpdbRegistration; db: FoundationDatabase }> {
    return request(`/api/ppdb/registrations/${id}/verify-payment`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  printPpdbReceipt(
    id: string
  ): Promise<{ registration: PpdbRegistration; db: FoundationDatabase }> {
    return request(`/api/ppdb/registrations/${id}/print-receipt`, {
      method: 'POST',
    });
  },

  verifyPpdbTeam(
    id: string,
    payload: {
      unitId?: string;
      verifierMemberId?: string;
      verifiedByName?: string;
      notes?: string;
    }
  ): Promise<{ registration: PpdbRegistration; db: FoundationDatabase }> {
    return request(`/api/ppdb/registrations/${id}/verify-team`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updatePpdbRegistrationStatus(
    id: string,
    status: PpdbRegistrationStatus
  ): Promise<{ registration: PpdbRegistration; db: FoundationDatabase }> {
    return request(`/api/ppdb/registrations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },

  enrollPpdbRegistration(
    id: string,
    unitId?: string
  ): Promise<{ student: StudentRecord; registration: PpdbRegistration; db: FoundationDatabase }> {
    return request(`/api/ppdb/registrations/${id}/enroll`, {
      method: 'POST',
      body: JSON.stringify(unitId ? { unitId } : {}),
    });
  },

  deletePpdbRegistration(id: string): Promise<FoundationDatabase> {
    return request(`/api/ppdb/registrations/${id}`, {
      method: 'DELETE',
    });
  },

  async fetchPpdbDocumentBlob(regId: string, docId: string): Promise<Blob> {
    const headers: Record<string, string> = {};
    if (inMemoryToken) {
      headers['Authorization'] = `Bearer ${inMemoryToken}`;
    }
    const res = await fetch(
      `/api/ppdb/registrations/${encodeURIComponent(regId)}/documents/${encodeURIComponent(docId)}`,
      { headers }
    );
    if (!res.ok) {
      let message = `Gagal mengunduh dokumen pendaftar (HTTP ${res.status}).`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore json parse error
      }
      throw new Error(message);
    }
    return res.blob();
  },

  scanAttendance(payload: {
    unitId: string;
    barcode: string;
    teacherId?: string;
    scheduleId?: string;
    subjectId?: string;
    subjectName?: string;
    className?: string;
    forceResend?: boolean;
  }): Promise<{
    ok: boolean;
    duplicate: boolean;
    record: AttendanceRecord;
    db: FoundationDatabase;
  }> {
    return request('/api/attendance/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resendAttendanceWhatsApp(id: string): Promise<{
    ok: boolean;
    record: AttendanceRecord;
    db: FoundationDatabase;
  }> {
    return request(`/api/attendance/${encodeURIComponent(id)}/resend-whatsapp`, {
      method: 'POST',
    });
  },

  deleteAttendanceLog(id: string): Promise<FoundationDatabase> {
    return request(`/api/attendance/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getWhatsAppStatus(unitId: string): Promise<{
    status: WhatsAppRuntimeStatus;
    allBots: WhatsAppRuntimeStatus[];
    unitLabels: Array<{ id: string; code: string; name: string; category: string }>;
  }> {
    return request(`/api/whatsapp/${encodeURIComponent(unitId)}/status`);
  },

  saveWhatsAppConfig(
    unitId: string,
    payload: Omit<WhatsAppUnitConfig, 'unitId' | 'updatedAt'>
  ): Promise<{ config: WhatsAppUnitConfig; db: FoundationDatabase }> {
    return request(`/api/whatsapp/${encodeURIComponent(unitId)}/config`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  connectWhatsAppBot(unitId: string): Promise<{ status: WhatsAppRuntimeStatus }> {
    return request(`/api/whatsapp/${encodeURIComponent(unitId)}/connect`, {
      method: 'POST',
    });
  },

  disconnectWhatsAppBot(unitId: string): Promise<{ status: WhatsAppRuntimeStatus }> {
    return request(`/api/whatsapp/${encodeURIComponent(unitId)}/disconnect`, {
      method: 'POST',
    });
  },

  testWhatsAppBot(
    unitId: string,
    payload: { phone: string; senderUnitId?: string; message?: string }
  ): Promise<{ ok: boolean; normalizedPhone?: string }> {
    return request(`/api/whatsapp/${encodeURIComponent(unitId)}/test`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
