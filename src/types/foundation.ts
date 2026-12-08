export type UnitCategory =
  | 'Formal'
  | 'Non Formal'
  | 'Extrakurikuler'
  | 'Organisasi';

export type UnitStatus = 'Aktif' | 'Persiapan' | 'Nonaktif';

export type ProgramStatus = 'Perencanaan' | 'Berjalan' | 'Selesai';

export type TransactionType = 'Pemasukan' | 'Pengeluaran';

export type UserRole = 'PENGURUS_YAYASAN' | 'PENGURUS_UNIT' | 'GURU';

export type ScholarshipStatus = 'Beasiswa Penuh' | 'Subsidi Sebagian' | 'Reguler';

export type StudentStatus = 'Aktif' | 'Lulus' | 'Cuti';

export type TeacherStatus = 'Aktif' | 'Cuti' | 'Nonaktif';

export type PersonnelCategory = 'Pendidik (Guru)' | 'Tenaga Kependidikan (TU / Staf)';

export type StructureLevel =
  | 'Pembina'
  | 'Pengawas'
  | 'Pengurus Harian'
  | 'Kepala Unit'
  | 'Pengurus Unit'
  | 'Wakil / Sekretaris'
  | 'Koordinator / Bidang'
  | 'Pelaksana / Anggota';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unitId?: string;
  unitIds?: string[];
  teacherId?: string;
}

export interface AuthStatus {
  adminClaimed: boolean;
  hasEnvAdminPasscode: boolean;
}

export interface UserAccountSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unitId?: string;
  unitIds?: string[];
  teacherId?: string;
  createdAt: string;
}

export interface TeacherLoginSummary {
  teacherId: string;
  nip: string;
  fullName: string;
  unitId: string;
  email: string;
  teacherStatus: TeacherStatus;
  hasAccount: boolean;
  accountId?: string;
  accountRole?: UserRole;
  accountUnitIds?: string[];
}

export interface PublicInquiry {
  id: string;
  senderName: string;
  senderContact: string;
  targetUnitId: string;
  message: string;
  status: 'Baru' | 'Ditindaklanjuti';
  createdAt: string;
}

export interface WebsiteDisplayConfig {
  showHeroSection: boolean;
  showHeroPpdbButton: boolean;
  showStatsStrip: boolean;
  showBudgetStat: boolean;
  showAboutSection: boolean;
  showOrgStructure: boolean;
  showUnitsSection: boolean;
  showProgramsSection: boolean;
  showProgramProgress: boolean;
  showPpdbSection: boolean;
  showPpdbCommittee: boolean;
  showContactSection: boolean;
  showCentralBoard: boolean;
  showContactForm: boolean;
  showLoginButton: boolean;
  hiddenUnitIds: string[];
}

export interface FoundationInfo {
  name: string;
  tagline: string;
  legalNumber: string;
  establishedYear: number;
  headquarters: string;
  chairperson: string;
  email: string;
  phone: string;
  vision: string;
  mission: string[];
  heroGreeting?: string;
  heroTitle?: string;
  heroImage: string;
  logoUrl?: string;
  websiteConfig?: WebsiteDisplayConfig;
}

export interface FoundationUnit {
  id: string;
  code: string;
  name: string;
  category: UnitCategory;
  unitType?: string;
  headName: string;
  headTeacherId?: string;
  location: string;
  establishedYear: number;
  status: UnitStatus;
  annualBudget: number;
  beneficiariesCount: number;
  description: string;
  imageUrl: string;
  activeScheduleDays?: DayOfWeek[];
}

export interface UnitProgram {
  id: string;
  unitId: string;
  title: string;
  coordinator: string;
  status: ProgramStatus;
  progress: number;
  targetBeneficiaries: number;
  budgetAllocated: number;
  budgetUsed: number;
  deadline: string;
  summary: string;
}

export interface UnitTransaction {
  id: string;
  unitId: string;
  date: string;
  type: TransactionType;
  category: string;
  description: string;
  amount: number;
  referenceCode: string;
}

export interface TeacherRecord {
  id: string;
  nip: string;
  fullName: string;
  unitId: string;
  personnelCategory?: PersonnelCategory;
  subject: string;
  education?: string;
  email: string;
  phone: string;
  status: TeacherStatus;
  joinedYear: number;
}

export interface UnitMember {
  id: string;
  unitId: string; // 'YAYASAN' for central officials, or specific unit id
  teacherId?: string; // linked TeacherRecord id when appointed from unit's teachers
  fullName: string;
  role: string;
  division: string;
  structureLevel?: StructureLevel;
  officialIdNumber?: string;
  termPeriod?: string;
  email: string;
  phone: string;
  joinedYear: number;
}

export type SemesterType = 'Ganjil' | 'Genap';

export type AcademicYearStatus = 'Aktif' | 'Direncanakan' | 'Arsip';

export type SubjectGroup =
  | 'Pendidikan Agama & Diniyah'
  | 'Umum Nasional'
  | 'Muatan Lokal & Bahasa';

export type DayOfWeek = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';

export interface AcademicYearRecord {
  id: string;
  unitId: string;
  yearLabel: string; // e.g. '2026/2027'
  semester: SemesterType;
  curriculumFramework: string;
  startDate: string;
  endDate: string;
  status: AcademicYearStatus;
}

export interface SubjectRecord {
  id: string;
  unitId: string;
  academicYearId: string;
  code: string;
  name: string;
  subjectGroup: SubjectGroup;
  gradeScope: string;
  weeklyHours: number;
  teacherId?: string;
  teacherName?: string;
}

export interface ScheduleEntry {
  id: string;
  unitId: string;
  academicYearId: string;
  subjectId: string;
  teacherId?: string;
  className: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  room: string;
}

export type SyllabusStatus = 'Tersusun' | 'Revisi' | 'Belum Tersusun';

export type AcademicEventType =
  | 'KBM Efektif'
  | 'Ujian & Asesmen'
  | 'Pembagian Rapor'
  | 'Kegiatan Diniyah'
  | 'Hari Libur';

export interface ClassGroupRecord {
  id: string;
  unitId: string;
  academicYearId: string;
  name: string; // e.g. 'Kelas 5A', 'Kelas XI IPA 1'
  gradeLevel: string; // e.g. 'Kelas 5', 'Kelas VIII', 'Kelas XI'
  programTrack: string; // e.g. 'Reguler', 'Tahfidz', 'IPA', 'Keagamaan'
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  room: string;
  capacity: number;
  studentCount: number;
}

export interface CurriculumStandardRecord {
  id: string;
  unitId: string;
  academicYearId: string;
  subjectId: string;
  kkmScore: number; // e.g. 75 or 78
  formativeWeight: number; // %
  midtermWeight: number; // %
  finalWeight: number; // %
  competencyFocus: string; // ATP / Capaian Pembelajaran ringkas
  syllabusStatus: SyllabusStatus;
}

export interface AcademicCalendarEvent {
  id: string;
  unitId: string;
  academicYearId: string;
  title: string;
  eventType: AcademicEventType;
  startDate: string;
  endDate: string;
  notes?: string;
}

export interface StudentRecord {
  id: string;
  nis: string;
  fullName: string;
  unitId: string;
  unitIds?: string[];
  gradeLevel: string;
  guardianName: string;
  guardianPhone: string;
  scholarshipStatus: ScholarshipStatus;
  status: StudentStatus;
  enrollmentYear: number;
}

export type PpdbRegistrationStatus =
  | 'Menunggu Verifikasi'
  | 'Terverifikasi Bendahara'
  | 'Kwitansi Dicetak'
  | 'Terverifikasi'
  | 'Diterima'
  | 'Ditolak';

export type ParentLifeStatus = 'Masih Hidup' | 'Sudah Meninggal';
export type GuardianSource = 'SAMA_AYAH' | 'SAMA_IBU' | 'LAINNYA';

export interface ParentPersonIdentity {
  fullName: string;
  birthPlace: string;
  birthDate: string;
  nik: string;
  lifeStatus: ParentLifeStatus;
  occupation: string;
  monthlyIncome: string;
}

export interface PpdbTreasurerVerification {
  verified: boolean;
  receiptNumber?: string;
  paymentAmount?: number;
  paymentMethod?: 'Tunai' | 'Transfer Bank' | 'Bebas Biaya / Beasiswa';
  paymentDescription?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  verifierMemberId?: string;
  unitId?: string;
  notes?: string;
  receiptPrintedAt?: string;
  receiptPrintedBy?: string;
}

export interface PpdbTeamVerification {
  verified: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  verifierMemberId?: string;
  unitId?: string;
  notes?: string;
}

export type PpdbCommitteeRole =
  | 'Penanggung Jawab'
  | 'Ketua'
  | 'Wakil'
  | 'Sekretaris'
  | 'Bendahara'
  | 'Verifikator'
  | 'Anggota';

export const PPDB_COMMITTEE_ROLES: PpdbCommitteeRole[] = [
  'Penanggung Jawab',
  'Ketua',
  'Wakil',
  'Sekretaris',
  'Bendahara',
  'Verifikator',
  'Anggota',
];

export interface PpdbCommitteeAssignment {
  memberId: string; // teacher.id or member.id
  role: PpdbCommitteeRole;
}

export interface PpdbCommitteeMember {
  id: string; // teacher.id or member.id
  source: 'teacher' | 'member';
  fullName: string;
  roleLabel: string;
  ppdbRole?: PpdbCommitteeRole;
  ppdbRoles?: PpdbCommitteeRole[];
}

export interface PpdbUnitConfig {
  unitId: string;
  isOpen: boolean;
  academicYearLabel: string;
  periodLabel: string;
  quota: number;
  registrationFee?: number;
  requirementsNote: string;
  committeeIds: string[]; // IDs of unit teachers or unit members assigned to Panitia PPDB
  treasurerIds?: string[]; // Subset or unit personnel acting as Bendahara PPDB unit
  verifierIds?: string[]; // Subset or unit personnel acting as Verifikator PPDB unit
  committeeAssignments?: PpdbCommitteeAssignment[]; // Structured Panitia PPDB role assignments
}

export interface RegionItem {
  code: string;
  name: string;
}

export interface RegionSelection {
  provinceCode: string;
  provinceName: string;
  regencyCode: string;
  regencyName: string;
  districtCode: string;
  districtName: string;
  villageCode: string;
  villageName: string;
  addressDetail?: string;
}

export type PpdbDocumentType =
  | 'Kartu Keluarga (KK)'
  | 'Akta Kelahiran'
  | 'Pas Foto'
  | 'Ijazah / SKL';

export interface PpdbDocumentItem {
  id: string;
  docType: PpdbDocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storedName?: string;
  uploadedAt: string;
}

export interface PpdbDocumentUploadPayload {
  docType: PpdbDocumentType;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}

export interface PpdbRegistration {
  id: string;
  registrationNumber: string;
  unitId: string; // Primary selected unit
  unitIds?: string[]; // All selected units across active PPDB units
  fullName: string;
  gender: 'Laki-laki' | 'Perempuan';
  birthPlace: string;
  birthDate: string;
  previousSchool: string;
  targetProgram: string;
  father?: ParentPersonIdentity;
  mother?: ParentPersonIdentity;
  guardianSource?: GuardianSource;
  guardian?: ParentPersonIdentity;
  guardianName: string;
  guardianRelation?: 'Ayah' | 'Ibu' | 'Wali';
  guardianOccupation?: string;
  guardianPhone: string;
  provinceCode?: string;
  provinceName?: string;
  regencyCode?: string;
  regencyName?: string;
  districtCode?: string;
  districtName?: string;
  villageCode?: string;
  villageName?: string;
  addressDetail?: string;
  address: string;
  notes?: string;
  documents?: PpdbDocumentItem[];
  treasurerVerification?: PpdbTreasurerVerification;
  teamVerification?: PpdbTeamVerification;
  status: PpdbRegistrationStatus;
  enrolledStudentId?: string;
  enrolledUnitIds?: string[];
  createdAt: string;
}

export interface PublicPpdbSlipSummary {
  registrationNumber: string;
  fullName: string;
  gender: 'Laki-laki' | 'Perempuan';
  birthPlace: string;
  birthDate: string;
  previousSchool: string;
  targetProgram: string;
  unitNames: string[];
  address: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  guardianRelation: 'Ayah' | 'Ibu' | 'Wali';
  guardianSource: GuardianSource;
  guardianPhone: string;
  documentsCount: number;
  documentNames: string[];
  status: PpdbRegistrationStatus;
  createdAt: string;
}

export type WhatsAppDeliveryStatus =
  | 'Terkirim'
  | 'Bot Nonaktif'
  | 'Nomor Tidak Valid'
  | 'Gagal';

export type WhatsAppConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'qr_ready'
  | 'connected'
  | 'logged_out';

export const DEFAULT_WHATSAPP_TEMPLATE =
  "Assalamu'alaikum Wr. Wb.\n\nYth. Bapak/Ibu *{wali}*,\nKami menginformasikan bahwa ananda *{nama_siswa}* (NIS: {nis}) telah melakukan scan kehadiran dan sedang mengikuti jam pelajaran *{mapel}* bersama guru pengajar *{guru}* di *{unit}* ({kelas}) pada {tanggal} pukul {waktu} WIB.\n\nTerima kasih atas perhatian dan kerja sama Bapak/Ibu.\n— Sistem Absensi {unit}";

export interface AttendanceRecord {
  id: string;
  unitId: string;
  studentId: string;
  studentNis: string;
  studentName: string;
  barcodeScanned: string;
  teacherId?: string;
  teacherName: string;
  subjectId?: string;
  subjectName: string;
  scheduleId?: string;
  className?: string;
  sessionDate: string;
  scannedAt: string;
  whatsappStatus: WhatsAppDeliveryStatus;
  whatsappTargetPhone?: string;
  whatsappSenderUnitId?: string;
  whatsappMessagePreview?: string;
  whatsappError?: string;
}

export interface WhatsAppUnitConfig {
  unitId: string;
  enabled: boolean;
  senderUnitId: string;
  messageTemplate: string;
  preventDuplicateMinutes: number;
  updatedAt?: string;
}

export interface WhatsAppRuntimeStatus {
  unitId: string;
  state: WhatsAppConnectionState;
  connectedPhone?: string;
  connectedName?: string;
  qrDataUrl?: string | null;
  lastError?: string | null;
  updatedAt: string;
}

export interface FoundationDatabase {
  foundation: FoundationInfo;
  units: FoundationUnit[];
  programs: UnitProgram[];
  transactions: UnitTransaction[];
  members: UnitMember[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  academicYears: AcademicYearRecord[];
  subjects: SubjectRecord[];
  schedules: ScheduleEntry[];
  classGroups: ClassGroupRecord[];
  curriculumStandards: CurriculumStandardRecord[];
  calendarEvents: AcademicCalendarEvent[];
  ppdbConfigs: PpdbUnitConfig[];
  ppdbRegistrations: PpdbRegistration[];
  attendanceLogs?: AttendanceRecord[];
  whatsappUnitConfigs?: WhatsAppUnitConfig[];
}

export interface PublicPpdbUnitSummary {
  unitId: string;
  isOpen: boolean;
  academicYearLabel: string;
  periodLabel: string;
  quota: number;
  registrationFee?: number;
  requirementsNote: string;
  committee: PpdbCommitteeMember[];
}

export interface PublicSiteData {
  foundation: FoundationInfo;
  units: FoundationUnit[];
  programs: Array<{
    id: string;
    unitId: string;
    title: string;
    status: ProgramStatus;
    progress: number;
    targetBeneficiaries: number;
    summary: string;
  }>;
  centralBoard: Array<{
    id: string;
    fullName: string;
    role: string;
    division: string;
    structureLevel?: StructureLevel;
  }>;
  unitBoard: Array<{
    id: string;
    unitId: string;
    fullName: string;
    role: string;
    division: string;
    structureLevel?: StructureLevel;
  }>;
  ppdbUnits: PublicPpdbUnitSummary[];
}

export interface GitHubCommitSnapshot {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  committedAt: string;
  htmlUrl?: string;
}

export interface UpdateHistoryEntry {
  id: string;
  appliedAt: string;
  appliedBy: string;
  repoUrl: string;
  branch: string;
  commitSha: string;
  shortSha: string;
  commitMessage: string;
  filesUpdated: number;
  buildExecuted: boolean;
  buildSuccess: boolean;
  dependenciesChanged: boolean;
  notes: string;
}

export interface AppUpdateStatus {
  repoUrl: string;
  owner: string;
  repo: string;
  branch: string;
  autoBuildAfterUpdate: boolean;
  localVersion: string;
  hasGitRepo: boolean;
  localCommitSha: string | null;
  localShortSha: string | null;
  lastCheckedAt: string | null;
  lastRemoteCommit: GitHubCommitSnapshot | null;
  updateAvailable: boolean;
  hasServerGitHubToken: boolean;
  history: UpdateHistoryEntry[];
}

export interface SystemBackupSnapshotItem {
  fileName: string;
  label: string;
  kind: 'manual' | 'pre-update' | 'pre-restore';
  createdAt: string;
  createdBy: string;
  sizeBytes: number;
  foundationName: string;
  unitsCount: number;
  teachersCount: number;
  studentsCount: number;
  ppdbCount: number;
  accountsCount: number;
  ppdbFilesCount: number;
}

export interface SystemBackupPreview {
  format: string;
  exportedAt: string;
  exportedBy: string;
  appVersion: string;
  checksumValid: boolean;
  foundationName: string;
  unitsCount: number;
  programsCount: number;
  transactionsCount: number;
  teachersCount: number;
  studentsCount: number;
  ppdbCount: number;
  attendanceCount: number;
  accountsCount: number;
  inquiriesCount: number;
  ppdbFilesCount: number;
}

export interface SystemRestoreResult {
  ok: boolean;
  restoredAt: string;
  safetySnapshotFileName: string;
  summary: SystemBackupPreview;
  restoredAuthAccounts: boolean;
  restoredInquiries: boolean;
  restoredUpdateConfig: boolean;
}
