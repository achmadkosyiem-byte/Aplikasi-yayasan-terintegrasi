import { execFile } from 'child_process';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import zlib from 'zlib';
import { createServer as createViteServer } from 'vite';
import {
  getDistricts,
  getProvinces,
  getRegencies,
  getVillages,
  isValidDistrictCode,
  isValidProvinceCode,
  isValidRegencyCode,
} from './server/regions.ts';
import { initialSeedData } from './server/seed.ts';
import { resolveWebsiteDisplayConfig } from './src/lib/websiteDefaults.ts';
import {
  connectUnitBot,
  disconnectUnitBot,
  getAllConnectedBotStatuses,
  getUnitBotStatus,
  restoreSavedWhatsAppSessions,
  sendWhatsAppFromUnitBot,
} from './server/whatsappBot.ts';
import { DEFAULT_WHATSAPP_TEMPLATE, PPDB_COMMITTEE_ROLES } from './src/types/foundation.ts';
import type {
  AcademicCalendarEvent,
  AcademicYearRecord,
  AppUpdateStatus,
  AttendanceRecord,
  AuthUser,
  ClassGroupRecord,
  CurriculumStandardRecord,
  DayOfWeek,
  FoundationDatabase,
  FoundationInfo,
  FoundationUnit,
  GitHubCommitSnapshot,
  GuardianSource,
  ParentLifeStatus,
  ParentPersonIdentity,
  PpdbCommitteeAssignment,
  PpdbCommitteeMember,
  PpdbCommitteeRole,
  PpdbDocumentItem,
  PpdbDocumentType,
  PpdbDocumentUploadPayload,
  PpdbRegistration,
  PpdbRegistrationStatus,
  PpdbUnitConfig,
  PublicInquiry,
  PublicPpdbSlipSummary,
  PublicPpdbUnitSummary,
  ScheduleEntry,
  StructureLevel,
  StudentRecord,
  SubjectRecord,
  SystemBackupPreview,
  SystemBackupSnapshotItem,
  SystemRestoreResult,
  TeacherLoginSummary,
  TeacherRecord,
  UnitCategory,
  UnitMember,
  UnitProgram,
  UnitTransaction,
  UpdateHistoryEntry,
  UserRole,
  WebsiteDisplayConfig,
  WhatsAppUnitConfig,
} from './src/types/foundation.ts';

const execFileAsync = promisify(execFile);

const YAYASAN_APPOINTED_UNIT_LEVELS: StructureLevel[] = [
  'Kepala Unit',
  'Pengurus Unit',
  'Wakil / Sekretaris',
];

const VALID_UNIT_CATEGORIES: UnitCategory[] = [
  'Formal',
  'Non Formal',
  'Extrakurikuler',
  'Organisasi',
];

const VALID_SCHEDULE_DAYS: DayOfWeek[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

const DEFAULT_FORMAL_ACTIVE_DAYS: DayOfWeek[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const OLD_TO_NEW_UNIT_IDS: Record<string, string> = {
  'unit-pendidikan': 'unit-formal-mi',
  'unit-formal': 'unit-formal-mi',
  'unit-kesehatan': 'unit-extrakurikuler',
  'unit-sosial': 'unit-organisasi',
  'unit-ekonomi': 'unit-nonformal-pkbm',
  'unit-non-formal': 'unit-nonformal-tpq',
};

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'foundation-db.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth-store.json');
const INQUIRY_FILE = path.join(DATA_DIR, 'inquiries.json');
const UPDATE_CONFIG_FILE = path.join(DATA_DIR, 'update-config.json');
const PPDB_UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads', 'ppdb');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const BACKUP_FORMAT = 'ycn-backup-v1';
const MAX_SERVER_BACKUPS = 12;
const MAX_RESTORE_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_RESTORE_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
const MAX_RESTORE_PPDB_FILE_BYTES = 5 * 1024 * 1024;
const MAX_RESTORE_PPDB_FILES_COUNT = 500;

const ALLOWED_PPDB_DOC_TYPES: PpdbDocumentType[] = [
  'Kartu Keluarga (KK)',
  'Akta Kelahiran',
  'Pas Foto',
  'Ijazah / SKL',
];

const ALLOWED_DOC_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_PPDB_DOC_BYTES = 2 * 1024 * 1024;
const MAX_PPDB_DOCS_COUNT = 4;

function matchesAllowedMagicBytes(mimeType: string, buf: Buffer): boolean {
  if (mimeType === 'application/pdf') {
    return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function resolvePpdbUploadPath(storedName: string): string | null {
  if (!storedName || !/^[a-zA-Z0-9._-]+$/.test(storedName)) return null;
  const resolved = path.resolve(PPDB_UPLOAD_DIR, storedName);
  if (!resolved.startsWith(PPDB_UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

function deleteStoredPpdbFiles(docs?: PpdbDocumentItem[]): void {
  if (!Array.isArray(docs)) return;
  for (const doc of docs) {
    if (!doc.storedName) continue;
    const resolved = resolvePpdbUploadPath(doc.storedName);
    if (resolved && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // ignore cleanup failure
      }
    }
  }
}

function stripDocumentStorageNames(regs: PpdbRegistration[]): PpdbRegistration[] {
  return regs.map((reg) =>
    Array.isArray(reg.documents)
      ? {
          ...reg,
          documents: reg.documents.map(({ storedName: _omit, ...rest }) => rest),
        }
      : reg
  );
}

interface StoredUpdateConfig {
  repoUrl: string;
  owner: string;
  repo: string;
  branch: string;
  autoBuildAfterUpdate: boolean;
  localCommitSha: string | null;
  lastCheckedAt: string | null;
  lastRemoteCommit: GitHubCommitSnapshot | null;
  history: UpdateHistoryEntry[];
}

const DEFAULT_UPDATE_CONFIG: StoredUpdateConfig = {
  repoUrl: '',
  owner: '',
  repo: '',
  branch: 'main',
  autoBuildAfterUpdate: true,
  localCommitSha: null,
  lastCheckedAt: null,
  lastRemoteCommit: null,
  history: [],
};

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface StoredAccount {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unitId?: string;
  unitIds?: string[];
  teacherId?: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface AuthStore {
  accounts: StoredAccount[];
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function getEnvAdminPasscode(): string {
  const raw = (process.env.YAYASAN_ADMIN_PASSCODE || '').trim();
  if (!raw || raw === 'MY_ADMIN_PASSCODE') return '';
  return raw;
}

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function ensureDb(): FoundationDatabase {
  ensureDir();
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialSeedData, null, 2), 'utf-8');
    return structuredClone(initialSeedData);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as FoundationDatabase;
    if (!parsed || !parsed.foundation || !Array.isArray(parsed.units)) {
      throw new Error('Invalid DB structure');
    }
    const needsIslamicMigration =
      !parsed.foundation.logoUrl ||
      parsed.units.some((u) => !VALID_UNIT_CATEGORIES.includes(u.category as UnitCategory)) ||
      parsed.units.some((u) => u.id === 'unit-formal' || u.id === 'unit-non-formal');
    if (needsIslamicMigration) {
      const migratedDb = structuredClone(initialSeedData);
      fs.writeFileSync(DB_FILE, JSON.stringify(migratedDb, null, 2), 'utf-8');
      // Also remap any existing Pengurus Unit accounts from prior unit IDs
      const store = ensureAuthStore();
      let authMutated = false;
      store.accounts = store.accounts.map((acc) => {
        if (acc.role !== 'PENGURUS_UNIT') return acc;
        const mappedUnitId = acc.unitId ? OLD_TO_NEW_UNIT_IDS[acc.unitId] || acc.unitId : undefined;
        const mappedUnitIds = Array.isArray(acc.unitIds)
          ? acc.unitIds.map((id) => OLD_TO_NEW_UNIT_IDS[id] || id)
          : mappedUnitId
          ? [mappedUnitId]
          : [];
        if (mappedUnitId !== acc.unitId) authMutated = true;
        return {
          ...acc,
          unitId: mappedUnitId,
          unitIds: mappedUnitIds,
        };
      });
      if (authMutated) {
        saveAuthStore(store);
      }
      return migratedDb;
    }
    let mutated = false;
    if (!parsed.foundation.websiteConfig) {
      parsed.foundation = {
        ...parsed.foundation,
        websiteConfig: resolveWebsiteDisplayConfig(undefined),
      };
      mutated = true;
    }
    if (!Array.isArray(parsed.students)) {
      parsed.students = structuredClone(initialSeedData.students);
      mutated = true;
    }
    if (!Array.isArray(parsed.teachers)) {
      parsed.teachers = structuredClone(initialSeedData.teachers);
      mutated = true;
    }
    if (!Array.isArray(parsed.academicYears)) {
      parsed.academicYears = structuredClone(initialSeedData.academicYears);
      mutated = true;
    }
    if (!Array.isArray(parsed.subjects)) {
      parsed.subjects = structuredClone(initialSeedData.subjects);
      mutated = true;
    }
    if (!Array.isArray(parsed.schedules)) {
      parsed.schedules = structuredClone(initialSeedData.schedules);
      mutated = true;
    }
    if (!Array.isArray(parsed.classGroups)) {
      parsed.classGroups = structuredClone(initialSeedData.classGroups);
      mutated = true;
    }
    if (!Array.isArray(parsed.curriculumStandards)) {
      parsed.curriculumStandards = structuredClone(initialSeedData.curriculumStandards);
      mutated = true;
    }
    if (!Array.isArray(parsed.calendarEvents)) {
      parsed.calendarEvents = structuredClone(initialSeedData.calendarEvents);
      mutated = true;
    }
    if (!Array.isArray(parsed.ppdbConfigs)) {
      parsed.ppdbConfigs = structuredClone(initialSeedData.ppdbConfigs);
      mutated = true;
    } else {
      const existingConfigIds = new Set(parsed.ppdbConfigs.map((c) => c.unitId));
      parsed.ppdbConfigs = parsed.ppdbConfigs.map((cfg) => {
        const seedCfg = initialSeedData.ppdbConfigs.find((c) => c.unitId === cfg.unitId);
        let next = cfg;
        if (
          !Array.isArray(cfg.treasurerIds) ||
          !Array.isArray(cfg.verifierIds) ||
          !Array.isArray(cfg.committeeAssignments)
        ) {
          mutated = true;
          const nextTreasurerIds = Array.isArray(cfg.treasurerIds)
            ? cfg.treasurerIds
            : seedCfg?.treasurerIds || (cfg.committeeIds?.[0] ? [cfg.committeeIds[0]] : []);
          const nextVerifierIds = Array.isArray(cfg.verifierIds)
            ? cfg.verifierIds
            : seedCfg?.verifierIds || cfg.committeeIds || [];
          const nextAssignments = Array.isArray(cfg.committeeAssignments)
            ? cfg.committeeAssignments
            : seedCfg?.committeeAssignments &&
                (!Array.isArray(cfg.committeeIds) || cfg.committeeIds.length <= 3)
              ? structuredClone(seedCfg.committeeAssignments)
              : deriveAssignmentsFromLegacy(
                  cfg.committeeIds || [],
                  nextTreasurerIds,
                  nextVerifierIds
                );
          const synced = syncCommitteeFieldsFromAssignments(nextAssignments);
          next = {
            ...next,
            registrationFee:
              typeof cfg.registrationFee === 'number'
                ? cfg.registrationFee
                : seedCfg?.registrationFee ?? 150000,
            committeeIds: synced.committeeIds.length > 0 ? synced.committeeIds : cfg.committeeIds || [],
            treasurerIds:
              synced.treasurerIds.length > 0 ? synced.treasurerIds : nextTreasurerIds,
            verifierIds:
              synced.verifierIds.length > 0 ? synced.verifierIds : nextVerifierIds,
            committeeAssignments: nextAssignments,
          };
        }
        return next;
      });
      for (const unit of parsed.units) {
        if (!existingConfigIds.has(unit.id)) {
          mutated = true;
          const seedCfg = initialSeedData.ppdbConfigs.find((c) => c.unitId === unit.id);
          parsed.ppdbConfigs.push(
            seedCfg
              ? structuredClone(seedCfg)
              : {
                  unitId: unit.id,
                  isOpen: false,
                  academicYearLabel: '2026/2027',
                  periodLabel: 'Gelombang 1',
                  quota: 50,
                  registrationFee: 150000,
                  requirementsNote: '',
                  committeeIds: [],
                  treasurerIds: [],
                  verifierIds: [],
                  committeeAssignments: [],
                }
          );
        }
      }
    }
    if (!Array.isArray(parsed.ppdbRegistrations)) {
      parsed.ppdbRegistrations = structuredClone(initialSeedData.ppdbRegistrations);
      mutated = true;
    } else {
      parsed.ppdbRegistrations = parsed.ppdbRegistrations.map((reg) => {
        let next = reg;
        if (!Array.isArray(reg.unitIds) || reg.unitIds.length === 0) {
          mutated = true;
          next = {
            ...next,
            unitIds: [reg.unitId],
            enrolledUnitIds: Array.isArray(reg.enrolledUnitIds)
              ? reg.enrolledUnitIds
              : reg.enrolledStudentId
                ? [reg.unitId]
                : [],
          };
        }
        if (
          (next.status === 'Terverifikasi' || next.status === 'Diterima') &&
          (!next.treasurerVerification?.verified || !next.teamVerification?.verified)
        ) {
          mutated = true;
          const cfg = parsed.ppdbConfigs.find((c) => c.unitId === next.unitId);
          next = {
            ...next,
            treasurerVerification: next.treasurerVerification?.verified
              ? next.treasurerVerification
              : {
                  verified: true,
                  receiptNumber: `KWT-PPDB-${new Date().getFullYear()}-0001`,
                  paymentAmount: cfg?.registrationFee ?? 250000,
                  paymentMethod: 'Transfer Bank',
                  paymentDescription: 'Biaya Pendaftaran PPDB',
                  verifiedAt: next.createdAt,
                  verifiedBy: 'Bendahara PPDB Unit',
                  unitId: next.unitId,
                  receiptPrintedAt: next.createdAt,
                  receiptPrintedBy: 'Bendahara PPDB Unit',
                },
            teamVerification: next.teamVerification?.verified
              ? next.teamVerification
              : {
                  verified: true,
                  verifiedAt: next.createdAt,
                  verifiedBy: 'Tim Verifikasi PPDB Unit',
                  unitId: next.unitId,
                },
          };
        }
        return next;
      });
    }
    if (!Array.isArray(parsed.attendanceLogs)) {
      parsed.attendanceLogs = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.whatsappUnitConfigs)) {
      parsed.whatsappUnitConfigs = parsed.units.map((u) => ({
        unitId: u.id,
        enabled: false,
        senderUnitId: u.id,
        messageTemplate: DEFAULT_WHATSAPP_TEMPLATE,
        preventDuplicateMinutes: 30,
      }));
      mutated = true;
    } else {
      const waCfgIds = new Set(parsed.whatsappUnitConfigs.map((c) => c.unitId));
      for (const unit of parsed.units) {
        if (!waCfgIds.has(unit.id)) {
          mutated = true;
          parsed.whatsappUnitConfigs.push({
            unitId: unit.id,
            enabled: false,
            senderUnitId: unit.id,
            messageTemplate: DEFAULT_WHATSAPP_TEMPLATE,
            preventDuplicateMinutes: 30,
          });
        }
      }
    }
    if (Array.isArray(parsed.students)) {
      parsed.students = parsed.students.map((stu) => {
        if (!Array.isArray(stu.unitIds) || stu.unitIds.length === 0) {
          mutated = true;
          return { ...stu, unitIds: [stu.unitId] };
        }
        return stu;
      });
    }
    parsed.units = parsed.units.map((u) => {
      if (u.category === 'Formal' && (!Array.isArray(u.activeScheduleDays) || u.activeScheduleDays.length === 0)) {
        mutated = true;
        return { ...u, activeScheduleDays: [...DEFAULT_FORMAL_ACTIVE_DAYS] };
      }
      return u;
    });
    if (Array.isArray(parsed.units)) {
      const findMatchingTeacher = (unitId: string, fullName: string): TeacherRecord | undefined => {
        const norm = fullName.trim().toLowerCase();
        if (!norm) return undefined;
        return (
          parsed.teachers.find((t) => t.unitId === unitId && t.fullName.trim().toLowerCase() === norm) ||
          parsed.teachers.find((t) => t.fullName.trim().toLowerCase() === norm)
        );
      };

      parsed.units = parsed.units.map((u, idx) => {
        const existingById = u.headTeacherId
          ? parsed.teachers.find((t) => t.id === u.headTeacherId)
          : undefined;
        if (existingById) {
          if (u.headName !== existingById.fullName) {
            mutated = true;
            return { ...u, headName: existingById.fullName };
          }
          return u;
        }
        const matched = findMatchingTeacher(u.id, u.headName || '');
        if (matched) {
          mutated = true;
          return { ...u, headTeacherId: matched.id, headName: matched.fullName };
        }
        if (u.headName && u.headName !== 'Belum ditentukan') {
          const headMember = (parsed.members || []).find(
            (m) =>
              m.unitId === u.id &&
              m.structureLevel === 'Kepala Unit' &&
              m.fullName.trim().toLowerCase() === u.headName.trim().toLowerCase()
          );
          const seedTeacher = initialSeedData.teachers.find(
            (t) => t.fullName.trim().toLowerCase() === u.headName.trim().toLowerCase()
          );
          const createdTeacher: TeacherRecord = seedTeacher
            ? structuredClone(seedTeacher)
            : {
                id: `tchr-head-${u.id.replace(/[^a-zA-Z0-9-]/g, '')}`,
                nip: `GR-${u.code.replace(/[^A-Z0-9]/g, '').slice(-3) || String(idx + 1).padStart(2, '0')}-000`,
                fullName: u.headName.trim(),
                unitId: u.id,
                subject: headMember?.division || 'Pimpinan Unit & Pengajaran',
                education: 'S1/S2',
                email:
                  headMember?.email ||
                  `kepala.${u.code.toLowerCase().replace(/[^a-z0-9]/g, '')}@cendekianusantara.or.id`,
                phone: headMember?.phone || '',
                status: 'Aktif',
                joinedYear: headMember?.joinedYear || u.establishedYear || new Date().getFullYear(),
              };
          if (!parsed.teachers.some((t) => t.id === createdTeacher.id)) {
            parsed.teachers.unshift(createdTeacher);
          }
          mutated = true;
          return { ...u, headTeacherId: createdTeacher.id, headName: createdTeacher.fullName };
        }
        return u;
      });
    }
    if (Array.isArray(parsed.members)) {
      const teacherByNameAndUnit = new Map(
        parsed.teachers.map((t) => [`${t.unitId}::${t.fullName.trim().toLowerCase()}`, t.id])
      );
      const teacherByNameAny = new Map(
        parsed.teachers.map((t) => [t.fullName.trim().toLowerCase(), t.id])
      );
      parsed.members = parsed.members.map((m) => {
        let next = m;
        if (!m.structureLevel) {
          mutated = true;
          next = {
            ...next,
            structureLevel: m.unitId === 'YAYASAN' ? 'Pengurus Harian' : 'Koordinator / Bidang',
          };
        }
        if (m.unitId !== 'YAYASAN' && !m.teacherId) {
          const matchedTeacherId =
            teacherByNameAndUnit.get(`${m.unitId}::${m.fullName.trim().toLowerCase()}`) ||
            (next.structureLevel === 'Kepala Unit'
              ? teacherByNameAny.get(m.fullName.trim().toLowerCase())
              : undefined);
          if (matchedTeacherId) {
            mutated = true;
            next = { ...next, teacherId: matchedTeacherId };
          }
        }
        return next;
      });
    }
    if (mutated) {
      fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
    }
    return parsed;
  } catch {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialSeedData, null, 2), 'utf-8');
    return structuredClone(initialSeedData);
  }
}

function saveDb(db: FoundationDatabase): void {
  ensureDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function ensureAuthStore(): AuthStore {
  ensureDir();
  if (!fs.existsSync(AUTH_FILE)) {
    const initial: AuthStore = { accounts: [] };
    fs.writeFileSync(AUTH_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as AuthStore;
    if (!parsed || !Array.isArray(parsed.accounts)) {
      throw new Error('Invalid auth store');
    }
    return parsed;
  } catch {
    const initial: AuthStore = { accounts: [] };
    fs.writeFileSync(AUTH_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

function saveAuthStore(store: AuthStore): void {
  ensureDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function ensureInquiries(): PublicInquiry[] {
  ensureDir();
  if (!fs.existsSync(INQUIRY_FILE)) {
    fs.writeFileSync(INQUIRY_FILE, JSON.stringify([], null, 2), 'utf-8');
    return [];
  }
  try {
    const raw = fs.readFileSync(INQUIRY_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as PublicInquiry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveInquiries(items: PublicInquiry[]): void {
  ensureDir();
  fs.writeFileSync(INQUIRY_FILE, JSON.stringify(items, null, 2), 'utf-8');
}

function ensureUpdateConfig(): StoredUpdateConfig {
  ensureDir();
  if (!fs.existsSync(UPDATE_CONFIG_FILE)) {
    const initial = structuredClone(DEFAULT_UPDATE_CONFIG);
    fs.writeFileSync(UPDATE_CONFIG_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(UPDATE_CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredUpdateConfig>;
    return {
      repoUrl: typeof parsed.repoUrl === 'string' ? parsed.repoUrl : '',
      owner: typeof parsed.owner === 'string' ? parsed.owner : '',
      repo: typeof parsed.repo === 'string' ? parsed.repo : '',
      branch: typeof parsed.branch === 'string' && parsed.branch ? parsed.branch : 'main',
      autoBuildAfterUpdate:
        typeof parsed.autoBuildAfterUpdate === 'boolean' ? parsed.autoBuildAfterUpdate : true,
      localCommitSha: typeof parsed.localCommitSha === 'string' ? parsed.localCommitSha : null,
      lastCheckedAt: typeof parsed.lastCheckedAt === 'string' ? parsed.lastCheckedAt : null,
      lastRemoteCommit: parsed.lastRemoteCommit || null,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 15) : [],
    };
  } catch {
    return structuredClone(DEFAULT_UPDATE_CONFIG);
  }
}

function saveUpdateConfig(cfg: StoredUpdateConfig): void {
  ensureDir();
  fs.writeFileSync(
    UPDATE_CONFIG_FILE,
    JSON.stringify({ ...cfg, history: cfg.history.slice(0, 15) }, null, 2),
    'utf-8'
  );
}

interface BackupPpdbFileEntry {
  storedName: string;
  dataBase64: string;
}

interface BackupPayloadBody {
  foundationDb: FoundationDatabase;
  authStore: AuthStore;
  inquiries: PublicInquiry[];
  updateConfig: StoredUpdateConfig;
  ppdbFiles: BackupPpdbFileEntry[];
}

interface BackupEnvelope {
  format: string;
  kind: 'manual' | 'pre-update' | 'pre-restore';
  label: string;
  exportedAt: string;
  exportedBy: string;
  appVersion: string;
  checksum: string;
  payload: BackupPayloadBody;
}

function readLocalAppVersion(): string {
  try {
    const pkgRaw = fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8');
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function resolveBackupFilePath(fileName: string): string | null {
  if (!fileName || !/^ycn-backup-[a-zA-Z0-9_-]+\.json\.gz$/.test(fileName)) {
    return null;
  }
  const resolved = path.resolve(BACKUPS_DIR, fileName);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function collectPpdbUploadFiles(): BackupPpdbFileEntry[] {
  if (!fs.existsSync(PPDB_UPLOAD_DIR)) return [];
  const entries = fs.readdirSync(PPDB_UPLOAD_DIR, { withFileTypes: true });
  const files: BackupPpdbFileEntry[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!/^[a-zA-Z0-9._-]+$/.test(entry.name)) continue;
    const resolved = resolvePpdbUploadPath(entry.name);
    if (!resolved) continue;
    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile() || stat.size > MAX_RESTORE_PPDB_FILE_BYTES) continue;
      const buf = fs.readFileSync(resolved);
      files.push({
        storedName: entry.name,
        dataBase64: buf.toString('base64'),
      });
    } catch {
      // skip unreadable file
    }
  }
  return files;
}

function buildBackupBuffer(meta: {
  exportedBy: string;
  label?: string;
  kind?: 'manual' | 'pre-update' | 'pre-restore';
}): { gzipBuffer: Buffer; envelope: BackupEnvelope } {
  const db = ensureDb();
  const authStore = ensureAuthStore();
  const inquiries = ensureInquiries();
  const updateConfig = ensureUpdateConfig();
  const ppdbFiles = collectPpdbUploadFiles();

  const payload: BackupPayloadBody = {
    foundationDb: db,
    authStore,
    inquiries,
    updateConfig,
    ppdbFiles,
  };

  const checksum = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');

  const envelope: BackupEnvelope = {
    format: BACKUP_FORMAT,
    kind: meta.kind || 'manual',
    label: (meta.label || '').trim() || 'Backup Manual Yayasan',
    exportedAt: new Date().toISOString(),
    exportedBy: meta.exportedBy,
    appVersion: readLocalAppVersion(),
    checksum,
    payload,
  };

  const jsonBuf = Buffer.from(JSON.stringify(envelope), 'utf-8');
  const gzipBuffer = zlib.gzipSync(jsonBuf, { level: 6 });
  return { gzipBuffer, envelope };
}

function summarizeBackupEnvelope(
  envelope: BackupEnvelope,
  checksumValid: boolean
): SystemBackupPreview {
  const db = envelope.payload.foundationDb;
  const authAccounts = Array.isArray(envelope.payload.authStore?.accounts)
    ? envelope.payload.authStore.accounts.length
    : 0;
  const inquiriesCount = Array.isArray(envelope.payload.inquiries)
    ? envelope.payload.inquiries.length
    : 0;
  const ppdbFilesCount = Array.isArray(envelope.payload.ppdbFiles)
    ? envelope.payload.ppdbFiles.length
    : 0;
  return {
    format: envelope.format,
    exportedAt: envelope.exportedAt,
    exportedBy: envelope.exportedBy,
    appVersion: envelope.appVersion || '0.0.0',
    checksumValid,
    foundationName: db.foundation?.name || 'Yayasan',
    unitsCount: Array.isArray(db.units) ? db.units.length : 0,
    programsCount: Array.isArray(db.programs) ? db.programs.length : 0,
    transactionsCount: Array.isArray(db.transactions) ? db.transactions.length : 0,
    teachersCount: Array.isArray(db.teachers) ? db.teachers.length : 0,
    studentsCount: Array.isArray(db.students) ? db.students.length : 0,
    ppdbCount: Array.isArray(db.ppdbRegistrations) ? db.ppdbRegistrations.length : 0,
    attendanceCount: Array.isArray(db.attendanceLogs) ? db.attendanceLogs.length : 0,
    accountsCount: authAccounts,
    inquiriesCount,
    ppdbFilesCount,
  };
}

function createServerBackupSnapshot(meta: {
  createdBy: string;
  label?: string;
  kind?: 'manual' | 'pre-update' | 'pre-restore';
}): SystemBackupSnapshotItem {
  ensureDir();
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  const kind = meta.kind || 'manual';
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
    '-',
    String(now.getUTCHours()).padStart(2, '0'),
    String(now.getUTCMinutes()).padStart(2, '0'),
    String(now.getUTCSeconds()).padStart(2, '0'),
  ].join('');
  const rand = crypto.randomBytes(3).toString('hex');
  const fileName = `ycn-backup-${kind}-${stamp}-${rand}.json.gz`;
  const targetPath = resolveBackupFilePath(fileName);
  if (!targetPath) {
    throw new Error('Nama berkas snapshot backup tidak valid.');
  }

  const { gzipBuffer, envelope } = buildBackupBuffer({
    exportedBy: meta.createdBy,
    label: meta.label,
    kind: meta.kind,
  });
  fs.writeFileSync(targetPath, gzipBuffer);

  // Prune old snapshots beyond MAX_SERVER_BACKUPS
  try {
    const allFiles = fs
      .readdirSync(BACKUPS_DIR)
      .filter((name) => Boolean(resolveBackupFilePath(name)))
      .map((name) => {
        const fp = path.join(BACKUPS_DIR, name);
        const st = fs.statSync(fp);
        return { name, fp, mtimeMs: st.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const stale of allFiles.slice(MAX_SERVER_BACKUPS)) {
      fs.unlinkSync(stale.fp);
    }
  } catch {
    // ignore pruning errors
  }

  const summary = summarizeBackupEnvelope(envelope, true);
  return {
    fileName,
    label: envelope.label,
    kind: envelope.kind,
    createdAt: envelope.exportedAt,
    createdBy: envelope.exportedBy,
    sizeBytes: gzipBuffer.length,
    foundationName: summary.foundationName,
    unitsCount: summary.unitsCount,
    teachersCount: summary.teachersCount,
    studentsCount: summary.studentsCount,
    ppdbCount: summary.ppdbCount,
    accountsCount: summary.accountsCount,
    ppdbFilesCount: summary.ppdbFilesCount,
  };
}

function parseAndValidateBackupBuffer(rawBuf: Buffer): {
  envelope: BackupEnvelope;
  preview: SystemBackupPreview;
} {
  if (!Buffer.isBuffer(rawBuf) || rawBuf.length === 0) {
    throw new Error('Berkas backup kosong atau tidak terbaca.');
  }
  if (rawBuf.length > MAX_RESTORE_ARCHIVE_BYTES) {
    throw new Error('Ukuran berkas backup melebihi batas maksimal 50 MB.');
  }

  let jsonText: string;
  const isGzip = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
  try {
    if (isGzip) {
      const uncompressed = zlib.gunzipSync(rawBuf, {
        maxOutputLength: MAX_RESTORE_UNCOMPRESSED_BYTES,
      });
      jsonText = uncompressed.toString('utf-8');
    } else {
      jsonText = rawBuf.toString('utf-8');
    }
  } catch {
    throw new Error('Berkas backup gagal didekompresi. Pastikan berkas tidak rusak.');
  }

  let parsed: BackupEnvelope;
  try {
    parsed = JSON.parse(jsonText) as BackupEnvelope;
  } catch {
    throw new Error('Format berkas backup bukan JSON / arsip backup yayasan yang valid.');
  }

  if (!parsed || parsed.format !== BACKUP_FORMAT || !parsed.payload || typeof parsed.payload !== 'object') {
    throw new Error('Format berkas backup tidak dikenali (wajib format backup aplikasi yayasan).');
  }

  const db = parsed.payload.foundationDb;
  if (
    !db ||
    typeof db !== 'object' ||
    !db.foundation ||
    typeof db.foundation.name !== 'string' ||
    !Array.isArray(db.units)
  ) {
    throw new Error('Struktur data yayasan di dalam berkas backup tidak lengkap atau rusak.');
  }

  let checksumValid = false;
  if (typeof parsed.checksum === 'string' && parsed.checksum.trim().length > 0) {
    const actualChecksum = crypto
      .createHash('sha256')
      .update(JSON.stringify(parsed.payload))
      .digest('hex');
    if (actualChecksum !== parsed.checksum.trim()) {
      throw new Error('Verifikasi checksum berkas backup gagal — berkas mungkin rusak atau telah diubah.');
    }
    checksumValid = true;
  }

  if (parsed.payload.authStore !== undefined) {
    if (!Array.isArray(parsed.payload.authStore.accounts)) {
      throw new Error('Struktur data akun pengguna pada berkas backup tidak valid.');
    }
    for (const acc of parsed.payload.authStore.accounts) {
      if (
        !acc ||
        typeof acc.id !== 'string' ||
        typeof acc.email !== 'string' ||
        typeof acc.role !== 'string' ||
        typeof acc.passwordSalt !== 'string' ||
        typeof acc.passwordHash !== 'string'
      ) {
        throw new Error('Terdapat entri akun pengguna yang tidak valid di dalam berkas backup.');
      }
    }
  }

  if (parsed.payload.ppdbFiles !== undefined) {
    if (!Array.isArray(parsed.payload.ppdbFiles)) {
      throw new Error('Struktur lampiran berkas PPDB pada backup tidak valid.');
    }
    if (parsed.payload.ppdbFiles.length > MAX_RESTORE_PPDB_FILES_COUNT) {
      throw new Error('Jumlah lampiran PPDB dalam backup melebihi batas yang diizinkan.');
    }
    for (const f of parsed.payload.ppdbFiles) {
      if (
        !f ||
        typeof f.storedName !== 'string' ||
        !/^[a-zA-Z0-9._-]+$/.test(f.storedName) ||
        typeof f.dataBase64 !== 'string'
      ) {
        throw new Error('Terdapat nama berkas lampiran PPDB yang tidak aman/valid di dalam backup.');
      }
      const decoded = Buffer.from(f.dataBase64, 'base64');
      if (decoded.length > MAX_RESTORE_PPDB_FILE_BYTES) {
        throw new Error(`Lampiran ${f.storedName} melebihi batas ukuran 5 MB.`);
      }
    }
  }

  const preview = summarizeBackupEnvelope(parsed, checksumValid);
  return { envelope: parsed, preview };
}

function listServerBackupSnapshots(): SystemBackupSnapshotItem[] {
  ensureDir();
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  const entries = fs.readdirSync(BACKUPS_DIR, { withFileTypes: true });
  const items: SystemBackupSnapshotItem[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const resolved = resolveBackupFilePath(entry.name);
    if (!resolved) continue;
    try {
      const buf = fs.readFileSync(resolved);
      const { envelope, preview } = parseAndValidateBackupBuffer(buf);
      items.push({
        fileName: entry.name,
        label: envelope.label || 'Snapshot Backup',
        kind: envelope.kind || 'manual',
        createdAt: envelope.exportedAt,
        createdBy: envelope.exportedBy || 'Pengurus Yayasan',
        sizeBytes: buf.length,
        foundationName: preview.foundationName,
        unitsCount: preview.unitsCount,
        teachersCount: preview.teachersCount,
        studentsCount: preview.studentsCount,
        ppdbCount: preview.ppdbCount,
        accountsCount: preview.accountsCount,
        ppdbFilesCount: preview.ppdbFilesCount,
      });
    } catch {
      // skip invalid/corrupted snapshot file
    }
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function applyValidatedBackupRestore(
  envelope: BackupEnvelope,
  preview: SystemBackupPreview,
  options: {
    restoreAuthAccounts: boolean;
    restoreInquiries: boolean;
    restoreUpdateConfig: boolean;
  },
  actorName: string
): SystemRestoreResult {
  const safetySnapshot = createServerBackupSnapshot({
    createdBy: actorName,
    kind: 'pre-restore',
    label: `Snapshot otomatis sebelum restore (${preview.foundationName})`,
  });

  saveDb(envelope.payload.foundationDb);
  // Run normalization/migration check immediately so restored DB is cleanly shaped
  ensureDb();

  let restoredAuthAccounts = false;
  if (
    options.restoreAuthAccounts &&
    envelope.payload.authStore &&
    Array.isArray(envelope.payload.authStore.accounts)
  ) {
    saveAuthStore(envelope.payload.authStore);
    restoredAuthAccounts = true;
  }

  let restoredInquiries = false;
  if (options.restoreInquiries && Array.isArray(envelope.payload.inquiries)) {
    saveInquiries(envelope.payload.inquiries);
    restoredInquiries = true;
  }

  let restoredUpdateConfig = false;
  if (options.restoreUpdateConfig && envelope.payload.updateConfig) {
    saveUpdateConfig(envelope.payload.updateConfig);
    restoredUpdateConfig = true;
  }

  if (Array.isArray(envelope.payload.ppdbFiles)) {
    if (!fs.existsSync(PPDB_UPLOAD_DIR)) {
      fs.mkdirSync(PPDB_UPLOAD_DIR, { recursive: true });
    }
    for (const file of envelope.payload.ppdbFiles) {
      const target = resolvePpdbUploadPath(file.storedName);
      if (!target) continue;
      const decoded = Buffer.from(file.dataBase64, 'base64');
      fs.writeFileSync(target, decoded);
    }
  }

  return {
    ok: true,
    restoredAt: new Date().toISOString(),
    safetySnapshotFileName: safetySnapshot.fileName,
    summary: preview,
    restoredAuthAccounts,
    restoredInquiries,
    restoredUpdateConfig,
  };
}

function parseGitHubRepoInput(
  rawInput: string
): { owner: string; repo: string; repoUrl: string; cloneUrl: string } | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed || trimmed.length > 250) return null;

  let owner = '';
  let repo = '';

  if (/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*(\.git)?$/.test(trimmed)) {
    const parts = trimmed.replace(/\.git$/i, '').split('/');
    owner = parts[0];
    repo = parts[1];
  } else {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
        return null;
      }
      const segments = parsed.pathname
        .replace(/^\/+|\/+$/g, '')
        .split('/')
        .filter(Boolean);
      if (segments.length !== 2) return null;
      owner = segments[0];
      repo = segments[1].replace(/\.git$/i, '');
    } catch {
      return null;
    }
  }

  const validSegment = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
  if (
    !validSegment.test(owner) ||
    !validSegment.test(repo) ||
    owner.includes('..') ||
    repo.includes('..')
  ) {
    return null;
  }

  return {
    owner,
    repo,
    repoUrl: `https://github.com/${owner}/${repo}`,
    cloneUrl: `https://github.com/${owner}/${repo}.git`,
  };
}

function validateBranchName(rawBranch: string): string | null {
  const b = String(rawBranch || '').trim();
  if (
    !b ||
    b.length > 100 ||
    b.startsWith('-') ||
    b.startsWith('/') ||
    b.endsWith('/') ||
    b.includes('..') ||
    b.includes('//') ||
    b.includes('@{') ||
    b.endsWith('.lock') ||
    !/^[A-Za-z0-9._/-]+$/.test(b)
  ) {
    return null;
  }
  return b;
}

function getLocalPackageVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

async function getLocalGitHeadSha(): Promise<{ hasGitRepo: boolean; headSha: string | null }> {
  const appRoot = path.resolve(process.cwd());
  const gitDir = path.join(appRoot, '.git');
  if (!fs.existsSync(gitDir)) {
    return { hasGitRepo: false, headSha: null };
  }
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], {
      cwd: appRoot,
      timeout: 5000,
    });
    const sha = stdout.trim();
    return { hasGitRepo: true, headSha: sha || null };
  } catch {
    return { hasGitRepo: true, headSha: null };
  }
}

function buildSafeGitEnv(): NodeJS.ProcessEnv {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const baseEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME || os.tmpdir(),
    GIT_TERMINAL_PROMPT: '0',
  };
  if (token) {
    const basicToken = Buffer.from(`x-access-token:${token}`, 'utf-8').toString('base64');
    baseEnv.GIT_CONFIG_COUNT = '1';
    baseEnv.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraheader';
    baseEnv.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${basicToken}`;
  }
  return baseEnv;
}

async function fetchLatestGitHubCommit(
  owner: string,
  repo: string,
  branch: string
): Promise<GitHubCommitSnapshot> {
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(branch)}`;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Yayasan-Cendekia-Nusantara-Updater',
  };
  const token = (process.env.GITHUB_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(apiUrl, { headers });
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        `Repositori ${owner}/${repo} atau branch "${branch}" tidak ditemukan di GitHub.`
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Akses GitHub ditolak atau melebihi batas kuota. Pastikan repositori bersifat publik atau GITHUB_TOKEN telah diatur di server.'
      );
    }
    throw new Error(`Gagal menghubungi GitHub (HTTP ${response.status}).`);
  }
  const payload = (await response.json()) as {
    sha?: string;
    html_url?: string;
    commit?: {
      message?: string;
      author?: { name?: string; date?: string };
    };
  };
  const sha = String(payload.sha || '').trim();
  if (!sha) {
    throw new Error('Respons commit GitHub tidak lengkap.');
  }
  return {
    sha,
    shortSha: sha.slice(0, 7),
    message: String(payload.commit?.message || 'Pembaruan repositori').split('\n')[0],
    authorName: String(payload.commit?.author?.name || 'Kontributor GitHub'),
    committedAt: String(payload.commit?.author?.date || new Date().toISOString()),
    htmlUrl:
      typeof payload.html_url === 'string' && payload.html_url.startsWith('https://github.com/')
        ? payload.html_url
        : undefined,
  };
}

async function buildAppUpdateStatus(cfg: StoredUpdateConfig): Promise<AppUpdateStatus> {
  const { hasGitRepo, headSha } = await getLocalGitHeadSha();
  const effectiveLocalSha = headSha || cfg.localCommitSha;
  const remoteSha = cfg.lastRemoteCommit?.sha || null;
  const updateAvailable = Boolean(remoteSha && effectiveLocalSha !== remoteSha);
  return {
    repoUrl: cfg.repoUrl,
    owner: cfg.owner,
    repo: cfg.repo,
    branch: cfg.branch,
    autoBuildAfterUpdate: cfg.autoBuildAfterUpdate,
    localVersion: getLocalPackageVersion(),
    hasGitRepo,
    localCommitSha: effectiveLocalSha,
    localShortSha: effectiveLocalSha ? effectiveLocalSha.slice(0, 7) : null,
    lastCheckedAt: cfg.lastCheckedAt,
    lastRemoteCommit: cfg.lastRemoteCommit,
    updateAvailable,
    hasServerGitHubToken: Boolean((process.env.GITHUB_TOKEN || '').trim()),
    history: cfg.history,
  };
}

const PROTECTED_UPDATE_TOP_DIRS = new Set([
  '.git',
  'data',
  'node_modules',
  'dist',
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
]);

function syncDirectorySafe(stagingRoot: string, appRoot: string): number {
  let copiedCount = 0;
  const walk = (currentDir: string) => {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.resolve(currentDir, entry.name);
      if (!srcPath.startsWith(stagingRoot + path.sep)) continue;
      const relPath = path.relative(stagingRoot, srcPath);
      if (!relPath || relPath.startsWith('..') || path.isAbsolute(relPath)) continue;

      const topSegment = relPath.split(path.sep)[0];
      if (PROTECTED_UPDATE_TOP_DIRS.has(topSegment) || topSegment.startsWith('.env')) {
        continue;
      }

      const lstat = fs.lstatSync(srcPath);
      if (lstat.isSymbolicLink()) continue;

      const destPath = path.resolve(appRoot, relPath);
      if (!destPath.startsWith(appRoot + path.sep)) continue;

      if (lstat.isDirectory()) {
        if (!fs.existsSync(destPath)) {
          fs.mkdirSync(destPath, { recursive: true });
        }
        walk(srcPath);
      } else if (lstat.isFile()) {
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(srcPath, destPath);
        copiedCount += 1;
      }
    }
  };
  walk(stagingRoot);
  return copiedCount;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const { hash } = hashPassword(password, salt);
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function verifyConstantTimeString(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload {
  user: AuthUser;
  exp: number;
}

function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    user,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!payload.user || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload.user;
  } catch {
    return null;
  }
}

function getUserUnitIds(user: AuthUser): string[] {
  const list = Array.isArray(user.unitIds) ? [...user.unitIds] : [];
  if (user.unitId && !list.includes(user.unitId)) {
    list.push(user.unitId);
  }
  return list;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesi berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }
  req.user = user;
  next();
}

function requireFoundationAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user || req.user.role !== 'PENGURUS_YAYASAN') {
    res.status(403).json({
      error: 'Akses ditolak. Fitur ini khusus untuk Pengurus Yayasan pusat.',
    });
    return;
  }
  next();
}

function canAccessUnit(user: AuthUser, unitId: string): boolean {
  if (user.role === 'PENGURUS_YAYASAN') return true;
  return user.role === 'PENGURUS_UNIT' && getUserUnitIds(user).includes(unitId);
}

function canTeacherAccessPpdb(
  db: FoundationDatabase,
  user: AuthUser,
  unitId: string,
  requiredRole: 'any' | 'Bendahara' | 'Verifikator' = 'any'
): boolean {
  if (canAccessUnit(user, unitId)) return true;
  if (user.role !== 'GURU' || !user.teacherId || !getUserUnitIds(user).includes(unitId)) {
    return false;
  }
  const cfg = getEffectivePpdbConfig(db, unitId);
  const assignments = cfg.committeeAssignments || [];
  if (requiredRole === 'Bendahara') {
    return (
      (cfg.treasurerIds || []).includes(user.teacherId) ||
      assignments.some((a) => a.memberId === user.teacherId && a.role === 'Bendahara')
    );
  }
  if (requiredRole === 'Verifikator') {
    return (
      (cfg.verifierIds || []).includes(user.teacherId) ||
      assignments.some((a) => a.memberId === user.teacherId && a.role === 'Verifikator')
    );
  }
  return (
    (cfg.committeeIds || []).includes(user.teacherId) ||
    assignments.some((a) => a.memberId === user.teacherId)
  );
}

function sanitizeDbForUser(db: FoundationDatabase, user: AuthUser): FoundationDatabase {
  const safeRegistrations = stripDocumentStorageNames(db.ppdbRegistrations || []);
  if (user.role === 'PENGURUS_YAYASAN') {
    return {
      ...db,
      ppdbRegistrations: safeRegistrations,
    };
  }
  const allowedUnits = getUserUnitIds(user);
  const isGuru = user.role === 'GURU';
  const ppdbAllowedUnits = isGuru
    ? allowedUnits.filter((uid) => canTeacherAccessPpdb(db, user, uid, 'any'))
    : allowedUnits;

  return {
    foundation: db.foundation,
    units: db.units.filter((u) => allowedUnits.includes(u.id)),
    programs: db.programs.filter((p) => allowedUnits.includes(p.unitId)),
    transactions: isGuru ? [] : db.transactions.filter((t) => allowedUnits.includes(t.unitId)),
    members: db.members.filter((m) => allowedUnits.includes(m.unitId)),
    teachers: db.teachers.filter((t) => allowedUnits.includes(t.unitId)),
    students: db.students.filter((s) => {
      const list = Array.isArray(s.unitIds) && s.unitIds.length > 0 ? s.unitIds : [s.unitId];
      return list.some((uid) => allowedUnits.includes(uid));
    }),
    academicYears: (db.academicYears || []).filter((ay) => allowedUnits.includes(ay.unitId)),
    subjects: (db.subjects || []).filter((sub) => allowedUnits.includes(sub.unitId)),
    schedules: (db.schedules || []).filter((sch) => allowedUnits.includes(sch.unitId)),
    classGroups: (db.classGroups || []).filter((cg) => allowedUnits.includes(cg.unitId)),
    curriculumStandards: (db.curriculumStandards || []).filter((std) =>
      allowedUnits.includes(std.unitId)
    ),
    calendarEvents: (db.calendarEvents || []).filter((ev) => allowedUnits.includes(ev.unitId)),
    ppdbConfigs: (db.ppdbConfigs || []).filter((cfg) => allowedUnits.includes(cfg.unitId)),
    ppdbRegistrations: safeRegistrations.filter((reg) => {
      const list =
        Array.isArray(reg.unitIds) && reg.unitIds.length > 0 ? reg.unitIds : [reg.unitId];
      return list.some((uid) => ppdbAllowedUnits.includes(uid));
    }),
    attendanceLogs: (db.attendanceLogs || []).filter((log) => allowedUnits.includes(log.unitId)),
    whatsappUnitConfigs: (db.whatsappUnitConfigs || []).filter((cfg) =>
      allowedUnits.includes(cfg.unitId)
    ),
  };
}

function getRecordUnitIds(item: { unitId: string; unitIds?: string[] }): string[] {
  const list = Array.isArray(item.unitIds) && item.unitIds.length > 0 ? item.unitIds : [item.unitId];
  return Array.from(new Set(list.filter(Boolean)));
}

function canAccessAnyUnit(user: AuthUser, unitIds: string[]): boolean {
  if (user.role === 'PENGURUS_YAYASAN') return true;
  return unitIds.some((uid) => canAccessUnit(user, uid));
}

function deriveAssignmentsFromLegacy(
  committeeIds: string[] = [],
  treasurerIds: string[] = [],
  verifierIds: string[] = []
): PpdbCommitteeAssignment[] {
  const assignments: PpdbCommitteeAssignment[] = [];
  const seen = new Set<string>();
  const pushRole = (memberId: string, role: PpdbCommitteeRole) => {
    const cleanId = String(memberId || '').trim();
    if (!cleanId) return;
    const key = `${cleanId}::${role}`;
    if (seen.has(key)) return;
    seen.add(key);
    assignments.push({ memberId: cleanId, role });
  };
  for (const id of treasurerIds) pushRole(id, 'Bendahara');
  for (const id of verifierIds) pushRole(id, 'Verifikator');
  const assignedIds = new Set(assignments.map((a) => a.memberId));
  for (const id of committeeIds) {
    const cleanId = String(id || '').trim();
    if (cleanId && !assignedIds.has(cleanId)) {
      pushRole(cleanId, 'Anggota');
    }
  }
  return assignments;
}

function syncCommitteeFieldsFromAssignments(assignments: PpdbCommitteeAssignment[]): {
  committeeIds: string[];
  treasurerIds: string[];
  verifierIds: string[];
} {
  const committeeSet = new Set<string>();
  const treasurerSet = new Set<string>();
  const verifierSet = new Set<string>();
  for (const item of assignments) {
    committeeSet.add(item.memberId);
    if (item.role === 'Bendahara') treasurerSet.add(item.memberId);
    if (item.role === 'Verifikator') verifierSet.add(item.memberId);
  }
  return {
    committeeIds: Array.from(committeeSet),
    treasurerIds: Array.from(treasurerSet),
    verifierIds: Array.from(verifierSet),
  };
}

function resolveUnitCommitteeMembers(
  db: FoundationDatabase,
  unitId: string,
  committeeIds: string[],
  treasurerIds: string[] = [],
  verifierIds: string[] = [],
  committeeAssignments: PpdbCommitteeAssignment[] = []
): PpdbCommitteeMember[] {
  const unitTeachers = new Map(
    (db.teachers || []).filter((t) => t.unitId === unitId).map((t) => [t.id, t])
  );
  const unitMembers = new Map(
    (db.members || []).filter((m) => m.unitId === unitId).map((m) => [m.id, m])
  );

  const effectiveAssignments =
    Array.isArray(committeeAssignments) && committeeAssignments.length > 0
      ? committeeAssignments
      : deriveAssignmentsFromLegacy(committeeIds, treasurerIds, verifierIds);

  const rolesByMember = new Map<string, PpdbCommitteeRole[]>();
  for (const item of effectiveAssignments) {
    const list = rolesByMember.get(item.memberId) || [];
    if (!list.includes(item.role)) {
      list.push(item.role);
      rolesByMember.set(item.memberId, list);
    }
  }

  const resolved: Array<{ sortRank: number; member: PpdbCommitteeMember }> = [];
  for (const [id, roles] of rolesByMember.entries()) {
    const sortedRoles = [...roles].sort(
      (a, b) => PPDB_COMMITTEE_ROLES.indexOf(a) - PPDB_COMMITTEE_ROLES.indexOf(b)
    );
    const sortRank = PPDB_COMMITTEE_ROLES.indexOf(sortedRoles[0] || 'Anggota');
    const teacher = unitTeachers.get(id);
    if (teacher) {
      resolved.push({
        sortRank,
        member: {
          id: teacher.id,
          source: 'teacher',
          fullName: teacher.fullName,
          roleLabel: `Guru · ${teacher.subject}`,
          ppdbRole: sortedRoles[0],
          ppdbRoles: sortedRoles,
        },
      });
      continue;
    }
    const member = unitMembers.get(id);
    if (member) {
      resolved.push({
        sortRank,
        member: {
          id: member.id,
          source: 'member',
          fullName: member.fullName,
          roleLabel: member.role,
          ppdbRole: sortedRoles[0],
          ppdbRoles: sortedRoles,
        },
      });
    }
  }

  resolved.sort((a, b) => a.sortRank - b.sortRank);
  return resolved.map((r) => r.member);
}

function getEffectivePpdbConfig(db: FoundationDatabase, unitId: string): PpdbUnitConfig {
  const existing = (db.ppdbConfigs || []).find((c) => c.unitId === unitId);
  if (existing) {
    const assignments = Array.isArray(existing.committeeAssignments)
      ? existing.committeeAssignments
      : deriveAssignmentsFromLegacy(
          existing.committeeIds || [],
          existing.treasurerIds || [],
          existing.verifierIds || []
        );
    return {
      ...existing,
      registrationFee: typeof existing.registrationFee === 'number' ? existing.registrationFee : 150000,
      treasurerIds: Array.isArray(existing.treasurerIds) ? existing.treasurerIds : [],
      verifierIds: Array.isArray(existing.verifierIds) ? existing.verifierIds : [],
      committeeAssignments: assignments,
    };
  }
  return {
    unitId,
    isOpen: false,
    academicYearLabel: '2026/2027',
    periodLabel: 'Belum Dibuka',
    quota: 50,
    registrationFee: 150000,
    requirementsNote: '',
    committeeIds: [],
    treasurerIds: [],
    verifierIds: [],
    committeeAssignments: [],
  };
}

function validateParentIdentityInput(
  raw: unknown,
  label: string
): { ok: true; data: ParentPersonIdentity } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: `Data identitas ${label} wajib dilengkapi.` };
  }
  const obj = raw as Partial<ParentPersonIdentity>;
  const fullName = String(obj.fullName || '').trim();
  const birthPlace = String(obj.birthPlace || '').trim();
  const birthDate = String(obj.birthDate || '').trim();
  const nik = String(obj.nik || '').replace(/\s+/g, '').trim();
  const lifeStatus: ParentLifeStatus =
    obj.lifeStatus === 'Sudah Meninggal' ? 'Sudah Meninggal' : 'Masih Hidup';
  const occupationRaw = String(obj.occupation || '').trim();
  const monthlyIncomeRaw = String(obj.monthlyIncome || '').trim();

  if (!fullName || !birthPlace || !birthDate) {
    return {
      ok: false,
      error: `Nama, tempat lahir, dan tanggal lahir ${label} wajib diisi.`,
    };
  }
  if (fullName.length > 120 || birthPlace.length > 100 || occupationRaw.length > 120 || monthlyIncomeRaw.length > 100) {
    return { ok: false, error: `Panjang isian data ${label} melebihi batas.` };
  }

  if (lifeStatus === 'Masih Hidup') {
    if (!/^\d{16}$/.test(nik)) {
      return {
        ok: false,
        error: `NIK ${label} wajib diisi berupa 16 digit angka sesuai KTP/KK.`,
      };
    }
    if (!occupationRaw || !monthlyIncomeRaw) {
      return {
        ok: false,
        error: `Pekerjaan dan penghasilan ${label} wajib diisi.`,
      };
    }
  } else if (nik && !/^\d{16}$/.test(nik)) {
    return {
      ok: false,
      error: `NIK ${label} harus berupa 16 digit angka jika diisi.`,
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      birthPlace,
      birthDate,
      nik,
      lifeStatus,
      occupation: lifeStatus === 'Sudah Meninggal' ? occupationRaw || '-' : occupationRaw,
      monthlyIncome:
        lifeStatus === 'Sudah Meninggal'
          ? monthlyIncomeRaw || 'Tidak Berpenghasilan'
          : monthlyIncomeRaw,
    },
  };
}

async function startServer() {
  const app = express();
  app.use(
    '/api/system/restore',
    express.raw({
      type: [
        'application/octet-stream',
        'application/gzip',
        'application/x-gzip',
        'application/json',
      ],
      limit: '50mb',
    })
  );
  app.use('/api/public/ppdb', express.json({ limit: '12mb' }));
  app.use('/api/foundation', express.json({ limit: '4mb' }));
  app.use('/api/units', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '2mb' }));

  // ==========================================
  // INDONESIAN ADMINISTRATIVE REGIONS ROUTES
  // ==========================================
  app.get('/api/regions/provinces', async (_req, res) => {
    const items = await getProvinces();
    res.json(items);
  });

  app.get('/api/regions/regencies/:provinceCode', async (req, res) => {
    const provinceCode = String(req.params.provinceCode || '').trim();
    if (!isValidProvinceCode(provinceCode)) {
      res.status(400).json({ error: 'Kode provinsi tidak valid.' });
      return;
    }
    const items = await getRegencies(provinceCode);
    res.json(items);
  });

  app.get('/api/regions/districts/:regencyCode', async (req, res) => {
    const regencyCode = String(req.params.regencyCode || '').trim();
    if (!isValidRegencyCode(regencyCode)) {
      res.status(400).json({ error: 'Kode kabupaten/kota tidak valid.' });
      return;
    }
    const items = await getDistricts(regencyCode);
    res.json(items);
  });

  app.get('/api/regions/villages/:districtCode', async (req, res) => {
    const districtCode = String(req.params.districtCode || '').trim();
    if (!isValidDistrictCode(districtCode)) {
      res.status(400).json({ error: 'Kode kecamatan tidak valid.' });
      return;
    }
    const items = await getVillages(districtCode);
    res.json(items);
  });

  // ==========================================
  // PUBLIC WEBSITE ENDPOINTS
  // ==========================================
  app.get('/api/public', (_req, res) => {
    const db = ensureDb();
    const visibleUnits = db.units.filter((u) => u.status !== 'Nonaktif');
    const ppdbUnits: PublicPpdbUnitSummary[] = visibleUnits.map((unit) => {
      const cfg = getEffectivePpdbConfig(db, unit.id);
      return {
        unitId: unit.id,
        isOpen: Boolean(cfg.isOpen),
        academicYearLabel: cfg.academicYearLabel || '2026/2027',
        periodLabel: cfg.periodLabel || '',
        quota: Math.max(0, Number(cfg.quota) || 0),
        registrationFee: typeof cfg.registrationFee === 'number' ? cfg.registrationFee : 150000,
        requirementsNote: cfg.requirementsNote || '',
        committee: resolveUnitCommitteeMembers(
          db,
          unit.id,
          cfg.committeeIds || [],
          cfg.treasurerIds || [],
          cfg.verifierIds || [],
          cfg.committeeAssignments || []
        ),
      };
    });

    res.json({
      foundation: {
        ...db.foundation,
        websiteConfig: resolveWebsiteDisplayConfig(db.foundation.websiteConfig),
      },
      units: visibleUnits,
      programs: db.programs.map((p) => ({
        id: p.id,
        unitId: p.unitId,
        title: p.title,
        status: p.status,
        progress: p.progress,
        targetBeneficiaries: p.targetBeneficiaries,
        summary: p.summary,
      })),
      centralBoard: db.members
        .filter((m) => m.unitId === 'YAYASAN')
        .map((m) => ({
          id: m.id,
          fullName: m.fullName,
          role: m.role,
          division: m.division,
          structureLevel: m.structureLevel || 'Pengurus Harian',
        })),
      unitBoard: db.members
        .filter((m) => m.unitId !== 'YAYASAN')
        .map((m) => ({
          id: m.id,
          unitId: m.unitId,
          fullName: m.fullName,
          role: m.role,
          division: m.division,
          structureLevel: m.structureLevel || 'Koordinator / Bidang',
        })),
      ppdbUnits,
    });
  });

  app.post('/api/public/ppdb', (req, res) => {
    const body = req.body as Partial<PpdbRegistration> & {
      documents?: PpdbDocumentUploadPayload[];
    };
    const rawUnitIds = Array.isArray(body.unitIds)
      ? body.unitIds.map((u) => String(u || '').trim()).filter(Boolean)
      : body.unitId
        ? [String(body.unitId).trim()]
        : [];
    const requestedUnitIds = Array.from(new Set(rawUnitIds));

    const fullName = String(body.fullName || '').trim();
    const gender = body.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
    const birthPlace = String(body.birthPlace || '').trim();
    const birthDate = String(body.birthDate || '').trim();
    const previousSchool = String(body.previousSchool || '').trim();
    const targetProgram = String(body.targetProgram || '').trim();
    const fatherCheck = validateParentIdentityInput(body.father, 'Ayah Kandung');
    if (!fatherCheck.ok) {
      res.status(400).json({ error: fatherCheck.error });
      return;
    }
    const motherCheck = validateParentIdentityInput(body.mother, 'Ibu Kandung');
    if (!motherCheck.ok) {
      res.status(400).json({ error: motherCheck.error });
      return;
    }

    const guardianSource: GuardianSource =
      body.guardianSource === 'SAMA_AYAH' ||
      body.guardianSource === 'SAMA_IBU' ||
      body.guardianSource === 'LAINNYA'
        ? body.guardianSource
        : 'LAINNYA';

    let resolvedGuardian: ParentPersonIdentity;
    let guardianRelation: 'Ayah' | 'Ibu' | 'Wali' = 'Wali';
    if (guardianSource === 'SAMA_AYAH') {
      if (fatherCheck.data.lifeStatus === 'Sudah Meninggal') {
        res.status(400).json({
          error:
            'Wali tidak dapat disamakan dengan Ayah karena status Ayah sudah meninggal. Silakan pilih Ibu atau isi identitas Wali secara manual.',
        });
        return;
      }
      resolvedGuardian = { ...fatherCheck.data };
      guardianRelation = 'Ayah';
    } else if (guardianSource === 'SAMA_IBU') {
      if (motherCheck.data.lifeStatus === 'Sudah Meninggal') {
        res.status(400).json({
          error:
            'Wali tidak dapat disamakan dengan Ibu karena status Ibu sudah meninggal. Silakan pilih Ayah atau isi identitas Wali secara manual.',
        });
        return;
      }
      resolvedGuardian = { ...motherCheck.data };
      guardianRelation = 'Ibu';
    } else {
      const guardianCheck = validateParentIdentityInput(body.guardian, 'Wali');
      if (!guardianCheck.ok) {
        res.status(400).json({ error: guardianCheck.error });
        return;
      }
      if (guardianCheck.data.lifeStatus === 'Sudah Meninggal') {
        res.status(400).json({
          error: 'Status Wali harus Masih Hidup karena berperan sebagai penanggung jawab aktif calon siswa.',
        });
        return;
      }
      resolvedGuardian = guardianCheck.data;
      guardianRelation = 'Wali';
    }

    const guardianName = resolvedGuardian.fullName;
    const guardianOccupation = resolvedGuardian.occupation;
    const guardianPhone = String(body.guardianPhone || '').trim();

    const provinceCode = String(body.provinceCode || '').trim();
    const provinceName = String(body.provinceName || '').trim();
    const regencyCode = String(body.regencyCode || '').trim();
    const regencyName = String(body.regencyName || '').trim();
    const districtCode = String(body.districtCode || '').trim();
    const districtName = String(body.districtName || '').trim();
    const villageCode = String(body.villageCode || '').trim();
    const villageName = String(body.villageName || '').trim();
    const addressDetail = String(body.addressDetail || '').trim();

    const hasStructuredRegion =
      Boolean(provinceName) &&
      Boolean(regencyName) &&
      Boolean(districtName) &&
      Boolean(villageName) &&
      Boolean(addressDetail);

    const address = hasStructuredRegion
      ? `${addressDetail}, Desa/Kel. ${villageName}, Kec. ${districtName}, ${regencyName}, Prov. ${provinceName}`
      : String(body.address || '').trim();

    const notes = String(body.notes || '').trim();

    if (
      requestedUnitIds.length === 0 ||
      !fullName ||
      !birthPlace ||
      !birthDate ||
      !guardianPhone ||
      !address
    ) {
      res.status(400).json({
        error:
          'Minimal satu lembaga tujuan, identitas calon siswa/santri, data lengkap Ayah/Ibu/Wali, nomor WhatsApp/telepon, serta alamat wilayah wajib dilengkapi.',
      });
      return;
    }

    if (
      (provinceCode && !isValidProvinceCode(provinceCode)) ||
      (regencyCode && !isValidRegencyCode(regencyCode)) ||
      (districtCode && !isValidDistrictCode(districtCode))
    ) {
      res.status(400).json({ error: 'Kode wilayah administratif tidak valid.' });
      return;
    }

    if (
      fullName.length > 120 ||
      birthPlace.length > 100 ||
      previousSchool.length > 150 ||
      targetProgram.length > 200 ||
      guardianPhone.length > 40 ||
      addressDetail.length > 300 ||
      address.length > 500 ||
      notes.length > 500
    ) {
      res.status(400).json({ error: 'Panjang data isian melebihi batas yang diizinkan.' });
      return;
    }

    const db = ensureDb();
    const anyOpen = (db.ppdbConfigs || []).some((cfg) => {
      const targetUnit = db.units.find((u) => u.id === cfg.unitId && u.status !== 'Nonaktif');
      return Boolean(targetUnit && cfg.isOpen);
    });
    if (!anyOpen) {
      res.status(400).json({
        error:
          'Pendaftaran siswa/santri baru (PPDB) saat ini belum dibuka oleh unit lembaga mana pun.',
      });
      return;
    }

    const resolvedUnits: FoundationUnit[] = [];
    for (const uid of requestedUnitIds) {
      const unit = db.units.find((u) => u.id === uid && u.status !== 'Nonaktif');
      if (!unit) {
        res.status(404).json({ error: 'Salah satu lembaga/unit tujuan yang dipilih tidak ditemukan.' });
        return;
      }
      const cfg = getEffectivePpdbConfig(db, unit.id);
      if (!cfg.isOpen) {
        res.status(400).json({
          error: `PPDB pada lembaga ${unit.name} saat ini sedang ditutup. Hapus centang lembaga tersebut atau pilih lembaga yang membuka PPDB.`,
        });
        return;
      }
      resolvedUnits.push(unit);
    }

    // Validate and store uploaded documents securely inside PPDB_UPLOAD_DIR
    const rawDocuments = Array.isArray(body.documents) ? body.documents : [];
    if (rawDocuments.length > MAX_PPDB_DOCS_COUNT) {
      res.status(400).json({
        error: `Maksimal ${MAX_PPDB_DOCS_COUNT} dokumen pendukung yang dapat diunggah sekaligus.`,
      });
      return;
    }

    const savedDocuments: PpdbDocumentItem[] = [];
    try {
      if (rawDocuments.length > 0 && !fs.existsSync(PPDB_UPLOAD_DIR)) {
        fs.mkdirSync(PPDB_UPLOAD_DIR, { recursive: true });
      }
      for (const rawDoc of rawDocuments) {
        const docType = rawDoc.docType;
        if (!ALLOWED_PPDB_DOC_TYPES.includes(docType)) {
          throw new Error('Jenis dokumen PPDB tidak dikenali.');
        }
        const rawMime = String(rawDoc.mimeType || '').toLowerCase().trim();
        const mimeType =
          rawMime === 'image/jpg' || rawMime === 'image/pjpeg' ? 'image/jpeg' : rawMime;
        const ext = ALLOWED_DOC_MIME_TO_EXT[mimeType];
        if (!ext) {
          throw new Error(
            `Format file untuk ${docType} harus berupa PDF, JPG, PNG, atau WEBP.`
          );
        }
        const base64Clean = String(rawDoc.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
        if (!base64Clean) {
          throw new Error(`Isi file untuk ${docType} tidak valid.`);
        }
        const buffer = Buffer.from(base64Clean, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_PPDB_DOC_BYTES) {
          throw new Error(`Ukuran file ${docType} maksimal 2 MB.`);
        }
        if (!matchesAllowedMagicBytes(mimeType, buffer)) {
          throw new Error(
            `Konten file ${docType} tidak sesuai format ${ext.toUpperCase()} yang diizinkan.`
          );
        }

        const safeDisplayName =
          String(rawDoc.fileName || `dokumen${ext}`)
            .replace(/[^a-zA-Z0-9._\-\s]/g, '_')
            .trim()
            .slice(0, 120) || `dokumen${ext}`;
        const storedName = `${crypto.randomUUID()}${ext}`;
        const targetPath = resolvePpdbUploadPath(storedName);
        if (!targetPath) {
          throw new Error('Lokasi penyimpanan dokumen tidak valid.');
        }
        fs.writeFileSync(targetPath, buffer);
        savedDocuments.push({
          id: makeId('doc'),
          docType,
          fileName: safeDisplayName,
          mimeType,
          sizeBytes: buffer.length,
          storedName,
          uploadedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      deleteStoredPpdbFiles(savedDocuments);
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memproses dokumen yang diunggah.',
      });
      return;
    }

    const primaryUnit = resolvedUnits[0];
    const seq = (db.ppdbRegistrations || []).length + 1;
    const yearPrefix = new Date().getFullYear();
    const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const registrationNumber = `PPDB-${yearPrefix}-${String(seq).padStart(4, '0')}-${randomSuffix}`;

    const entry: PpdbRegistration = {
      id: makeId('ppdb'),
      registrationNumber,
      unitId: primaryUnit.id,
      unitIds: resolvedUnits.map((u) => u.id),
      fullName,
      gender,
      birthPlace,
      birthDate,
      previousSchool: previousSchool || '-',
      targetProgram:
        targetProgram || resolvedUnits.map((u) => u.unitType || u.name).join(' + '),
      father: fatherCheck.data,
      mother: motherCheck.data,
      guardianSource,
      guardian: resolvedGuardian,
      guardianName,
      guardianRelation,
      guardianOccupation: guardianOccupation || undefined,
      guardianPhone,
      provinceCode: provinceCode || undefined,
      provinceName: provinceName || undefined,
      regencyCode: regencyCode || undefined,
      regencyName: regencyName || undefined,
      districtCode: districtCode || undefined,
      districtName: districtName || undefined,
      villageCode: villageCode || undefined,
      villageName: villageName || undefined,
      addressDetail: addressDetail || undefined,
      address,
      notes: notes || undefined,
      documents: savedDocuments,
      treasurerVerification: {
        verified: false,
      },
      teamVerification: {
        verified: false,
      },
      status: 'Menunggu Verifikasi',
      enrolledUnitIds: [],
      createdAt: new Date().toISOString(),
    };

    db.ppdbRegistrations = [entry, ...(db.ppdbRegistrations || [])];
    saveDb(db);

    const slip: PublicPpdbSlipSummary = {
      registrationNumber: entry.registrationNumber,
      fullName: entry.fullName,
      gender: entry.gender,
      birthPlace: entry.birthPlace,
      birthDate: entry.birthDate,
      previousSchool: entry.previousSchool,
      targetProgram: entry.targetProgram,
      unitNames: resolvedUnits.map((u) => u.name),
      address: entry.address,
      fatherName: fatherCheck.data.fullName,
      motherName: motherCheck.data.fullName,
      guardianName: entry.guardianName,
      guardianRelation,
      guardianSource,
      guardianPhone: entry.guardianPhone,
      documentsCount: savedDocuments.length,
      documentNames: savedDocuments.map((d) => `${d.docType} (${d.fileName})`),
      status: entry.status,
      createdAt: entry.createdAt,
    };

    res.status(201).json({
      ok: true,
      registrationNumber: entry.registrationNumber,
      unitName: resolvedUnits.map((u) => u.name).join(', '),
      unitNames: resolvedUnits.map((u) => u.name),
      status: entry.status,
      slip,
    });
  });

  app.post('/api/public/inquiries', (req, res) => {
    const body = req.body as Partial<PublicInquiry>;
    const senderName = String(body.senderName || '').trim();
    const senderContact = String(body.senderContact || '').trim();
    const targetUnitId = String(body.targetUnitId || 'YAYASAN').trim();
    const message = String(body.message || '').trim();

    if (!senderName || !senderContact || !message) {
      res.status(400).json({ error: 'Nama, kontak, dan pesan wajib diisi.' });
      return;
    }
    if (senderName.length > 120 || senderContact.length > 120 || message.length > 2000) {
      res.status(400).json({ error: 'Panjang teks melebihi batas yang diizinkan.' });
      return;
    }

    const inquiries = ensureInquiries();
    const item: PublicInquiry = {
      id: makeId('inq'),
      senderName,
      senderContact,
      targetUnitId,
      message,
      status: 'Baru',
      createdAt: new Date().toISOString(),
    };
    inquiries.unshift(item);
    saveInquiries(inquiries);
    res.status(201).json({ ok: true, id: item.id });
  });

  // ==========================================
  // AUTHENTICATION & ACCOUNT ROUTES
  // ==========================================
  app.get('/api/auth/status', (_req, res) => {
    const store = ensureAuthStore();
    const adminClaimed = store.accounts.some((a) => a.role === 'PENGURUS_YAYASAN');
    res.json({
      adminClaimed,
      hasEnvAdminPasscode: Boolean(getEnvAdminPasscode()),
    });
  });

  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const envPasscode = getEnvAdminPasscode();
    if (envPasscode) {
      res.status(403).json({
        error: 'Aktivasi otomatis dikunci karena passcode admin sudah dikonfigurasi di server.',
      });
      return;
    }
    const store = ensureAuthStore();
    if (store.accounts.some((a) => a.role === 'PENGURUS_YAYASAN')) {
      res.status(409).json({
        error: 'Akun Pengurus Yayasan sudah diaktivasi. Silakan masuk menggunakan email dan kata sandi Anda.',
      });
      return;
    }

    const body = req.body as { email?: string; fullName?: string; password?: string };
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    const password = String(body.password || '');

    if (!email || !email.includes('@') || !fullName || password.length < 6) {
      res.status(400).json({
        error: 'Email valid, nama lengkap, dan kata sandi minimal 6 karakter wajib diisi.',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const account: StoredAccount = {
      id: makeId('acc'),
      email,
      fullName,
      role: 'PENGURUS_YAYASAN',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(account);
    saveAuthStore(store);

    const user: AuthUser = {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
    };
    const token = signToken(user);
    res.status(201).json({ token, user });
  });

  // Unified login: only email + password, no role selection required during login
  app.post('/api/auth/login', (req, res) => {
    const body = req.body as { email?: string; password?: string };
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!password) {
      res.status(400).json({ error: 'Kata sandi wajib diisi.' });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    if (envPasscode && verifyConstantTimeString(password, envPasscode)) {
      const db = ensureDb();
      const user: AuthUser = {
        id: 'env-admin',
        email: email || db.foundation.email,
        fullName: db.foundation.chairperson,
        role: 'PENGURUS_YAYASAN',
      };
      const token = signToken(user);
      res.json({ token, user });
      return;
    }

    if (!email) {
      res.status(400).json({ error: 'Email akun wajib diisi.' });
      return;
    }

    const db = ensureDb();
    const store = ensureAuthStore();
    const account = store.accounts.find((a) => a.email === email);

    if (!account) {
      const matchedTeacher = (db.teachers || []).find(
        (t) => t.email.trim().toLowerCase() === email
      );
      if (matchedTeacher) {
        if (matchedTeacher.status === 'Nonaktif') {
          res.status(403).json({
            error: 'Status kepegawaian guru saat ini Nonaktif. Hubungi Pengurus Unit atau Yayasan.',
          });
          return;
        }
        res.status(403).json({
          error:
            'Akun guru Anda terdaftar, namun kata sandi belum diaktivasi. Gunakan tab Aktivasi Login Guru dengan Email & NIP Anda.',
          needsTeacherActivation: true,
        });
        return;
      }
      res.status(401).json({
        error: 'Email atau kata sandi tidak sesuai.',
      });
      return;
    }

    if (!verifyPassword(password, account.passwordSalt, account.passwordHash)) {
      res.status(401).json({
        error: 'Email atau kata sandi tidak sesuai.',
      });
      return;
    }

    const linkedTeacher = account.teacherId
      ? (db.teachers || []).find((t) => t.id === account.teacherId)
      : (db.teachers || []).find((t) => t.email.trim().toLowerCase() === account.email);

    if (account.role === 'GURU' && linkedTeacher?.status === 'Nonaktif') {
      res.status(403).json({
        error: 'Status kepegawaian guru saat ini Nonaktif. Hubungi Pengurus Unit atau Yayasan.',
      });
      return;
    }

    const unitIds =
      account.role === 'GURU' && linkedTeacher
        ? [linkedTeacher.unitId]
        : Array.isArray(account.unitIds)
          ? account.unitIds
          : account.unitId
            ? [account.unitId]
            : [];

    const user: AuthUser = {
      id: account.id,
      email: account.email,
      fullName: linkedTeacher?.fullName || account.fullName,
      role: account.role,
      unitId: (account.role === 'GURU' && linkedTeacher?.unitId) || account.unitId || unitIds[0],
      unitIds,
      teacherId: account.teacherId || linkedTeacher?.id,
    };
    const token = signToken(user);
    res.json({ token, user });
  });

  // First-time teacher activation using registered Email + NIP
  app.post('/api/auth/activate-teacher', (req, res) => {
    const body = req.body as { email?: string; nip?: string; password?: string };
    const email = String(body.email || '').trim().toLowerCase();
    const nip = String(body.nip || '').trim();
    const password = String(body.password || '');

    if (!email || !email.includes('@') || !nip || password.length < 6) {
      res.status(400).json({
        error: 'Email guru, NIP/Kode Guru, dan kata sandi baru (min. 6 karakter) wajib diisi.',
      });
      return;
    }

    const db = ensureDb();
    const teacher = (db.teachers || []).find(
      (t) =>
        t.email.trim().toLowerCase() === email &&
        t.nip.trim().toLowerCase() === nip.toLowerCase()
    );

    if (!teacher) {
      res.status(401).json({
        error: 'Email atau NIP guru tidak cocok dengan data guru yayasan.',
      });
      return;
    }

    if (teacher.status === 'Nonaktif') {
      res.status(403).json({
        error: 'Status kepegawaian guru saat ini Nonaktif. Hubungi Pengurus Unit atau Yayasan.',
      });
      return;
    }

    const store = ensureAuthStore();
    const alreadyExists = store.accounts.some(
      (a) => a.teacherId === teacher.id || a.email === email
    );
    if (alreadyExists) {
      res.status(409).json({
        error:
          'Akun login guru ini sudah diaktivasi. Silakan masuk menggunakan email dan kata sandi Anda.',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const created: StoredAccount = {
      id: makeId('acc'),
      email,
      fullName: teacher.fullName,
      role: 'GURU',
      unitId: teacher.unitId,
      unitIds: [teacher.unitId],
      teacherId: teacher.id,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(created);
    saveAuthStore(store);

    const user: AuthUser = {
      id: created.id,
      email: created.email,
      fullName: created.fullName,
      role: created.role,
      unitId: created.unitId,
      unitIds: created.unitIds,
      teacherId: teacher.id,
    };
    const token = signToken(user);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.id === 'env-admin') {
      res.status(400).json({
        error: 'Kata sandi admin berbasis environment server diubah melalui pengaturan variabel server.',
      });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 6) {
      res.status(400).json({
        error: 'Kata sandi saat ini dan kata sandi baru (min. 6 karakter) wajib diisi.',
      });
      return;
    }
    const store = ensureAuthStore();
    const idx = store.accounts.findIndex((a) => a.id === user.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    if (!verifyPassword(currentPassword, store.accounts[idx].passwordSalt, store.accounts[idx].passwordHash)) {
      res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    store.accounts[idx] = {
      ...store.accounts[idx],
      passwordSalt: salt,
      passwordHash: hash,
    };
    saveAuthStore(store);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.get('/api/auth/users', requireAuth, requireFoundationAdmin, (_req, res) => {
    const store = ensureAuthStore();
    res.json(
      store.accounts.map((a) => ({
        id: a.id,
        email: a.email,
        fullName: a.fullName,
        role: a.role,
        unitId: a.unitId,
        unitIds: Array.isArray(a.unitIds) ? a.unitIds : a.unitId ? [a.unitId] : [],
        teacherId: a.teacherId,
        createdAt: a.createdAt,
      }))
    );
  });

  app.get('/api/auth/teacher-accounts', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({ error: 'Akses ditolak untuk melihat direktori login guru.' });
      return;
    }
    const db = ensureDb();
    const store = ensureAuthStore();
    const visibleTeachers =
      user.role === 'PENGURUS_YAYASAN'
        ? db.teachers || []
        : (db.teachers || []).filter((t) => canAccessUnit(user, t.unitId));

    const summaries: TeacherLoginSummary[] = visibleTeachers.map((teacher) => {
      const emailNorm = teacher.email.trim().toLowerCase();
      const acc = store.accounts.find(
        (a) => a.teacherId === teacher.id || (emailNorm && a.email === emailNorm)
      );
      return {
        teacherId: teacher.id,
        nip: teacher.nip,
        fullName: teacher.fullName,
        unitId: teacher.unitId,
        email: teacher.email,
        teacherStatus: teacher.status,
        hasAccount: Boolean(acc),
        accountId: acc?.id,
        accountRole: acc?.role,
        accountUnitIds: acc
          ? Array.isArray(acc.unitIds) && acc.unitIds.length > 0
            ? acc.unitIds
            : acc.unitId
              ? [acc.unitId]
              : []
          : undefined,
      };
    });
    res.json(summaries);
  });

  app.post('/api/auth/teacher-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({ error: 'Akses ditolak untuk mengatur akun login PTK.' });
      return;
    }
    const body = req.body as {
      teacherId?: string;
      password?: string;
      role?: UserRole;
      unitIds?: string[];
    };
    const teacherId = String(body.teacherId || '').trim();
    const password = String(body.password || '');
    if (!teacherId) {
      res.status(400).json({ error: 'Data pendidik / tenaga kependidikan wajib dipilih.' });
      return;
    }

    const db = ensureDb();
    const teacher = (db.teachers || []).find((t) => t.id === teacherId);
    if (!teacher) {
      res.status(404).json({ error: 'Data pendidik / tenaga kependidikan tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, teacher.unitId)) {
      res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengatur akun PTK unit lain.' });
      return;
    }
    const email = teacher.email.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({
        error: 'Lengkapi email yang valid pada Data PTK terlebih dahulu sebelum mengatur akses login.',
      });
      return;
    }

    const store = ensureAuthStore();
    const existingIdx = store.accounts.findIndex(
      (a) => a.teacherId === teacher.id || a.email === email
    );
    const conflictingEmailIdx = store.accounts.findIndex(
      (a, idx) => a.email === email && idx !== existingIdx
    );
    if (conflictingEmailIdx !== -1) {
      res.status(409).json({
        error: 'Email ini sudah digunakan oleh akun lain.',
      });
      return;
    }

    if (existingIdx === -1 && password.length < 6) {
      res.status(400).json({
        error: 'Kata sandi baru minimal 6 karakter wajib diisi untuk aktivasi akun baru.',
      });
      return;
    }
    if (existingIdx !== -1 && password.length > 0 && password.length < 6) {
      res.status(400).json({
        error: 'Kata sandi baru minimal 6 karakter.',
      });
      return;
    }
    if (existingIdx !== -1 && !password && user.role !== 'PENGURUS_YAYASAN') {
      res.status(400).json({
        error: 'Kata sandi baru minimal 6 karakter wajib diisi.',
      });
      return;
    }

    const validUnitSet = new Set(db.units.map((u) => u.id));
    const requestedUnitIds = Array.isArray(body.unitIds)
      ? Array.from(new Set(body.unitIds.map((id) => String(id || '').trim()).filter((id) => validUnitSet.has(id))))
      : [];

    if (existingIdx !== -1) {
      const prev = store.accounts[existingIdx];
      let nextRole = prev.role;
      if (
        user.role === 'PENGURUS_YAYASAN' &&
        (body.role === 'GURU' || body.role === 'PENGURUS_UNIT' || body.role === 'PENGURUS_YAYASAN')
      ) {
        nextRole = body.role;
      }
      const nextUnitIds =
        nextRole === 'PENGURUS_YAYASAN'
          ? undefined
          : nextRole === 'GURU'
            ? [teacher.unitId]
            : user.role === 'PENGURUS_YAYASAN' && requestedUnitIds.length > 0
              ? requestedUnitIds
              : Array.isArray(prev.unitIds) && prev.unitIds.length > 0
                ? prev.unitIds
                : [teacher.unitId];

      const passwordPatch = password ? hashPassword(password) : null;
      store.accounts[existingIdx] = {
        ...prev,
        email,
        fullName: teacher.fullName,
        teacherId: teacher.id,
        role: nextRole,
        unitId: nextRole === 'PENGURUS_YAYASAN' ? undefined : nextUnitIds?.[0] || teacher.unitId,
        unitIds: nextUnitIds,
        passwordSalt: passwordPatch ? passwordPatch.salt : prev.passwordSalt,
        passwordHash: passwordPatch ? passwordPatch.hash : prev.passwordHash,
      };
    } else {
      const nextRole: UserRole =
        user.role === 'PENGURUS_YAYASAN' &&
        (body.role === 'PENGURUS_UNIT' || body.role === 'PENGURUS_YAYASAN')
          ? body.role
          : 'GURU';
      const nextUnitIds =
        nextRole === 'PENGURUS_YAYASAN'
          ? undefined
          : nextRole === 'PENGURUS_UNIT' &&
              user.role === 'PENGURUS_YAYASAN' &&
              requestedUnitIds.length > 0
            ? requestedUnitIds
            : [teacher.unitId];
      const { salt, hash } = hashPassword(password);
      store.accounts.push({
        id: makeId('acc'),
        email,
        fullName: teacher.fullName,
        role: nextRole,
        unitId: nextRole === 'PENGURUS_YAYASAN' ? undefined : nextUnitIds?.[0] || teacher.unitId,
        unitIds: nextUnitIds,
        teacherId: teacher.id,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: new Date().toISOString(),
      });
    }
    saveAuthStore(store);
    res.json({ ok: true });
  });

  app.post('/api/auth/users', requireAuth, requireFoundationAdmin, (req, res) => {
    const body = req.body as {
      email?: string;
      fullName?: string;
      password?: string;
      role?: UserRole;
      unitId?: string;
      unitIds?: string[];
      teacherId?: string;
    };
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    const password = String(body.password || '');
    const role: UserRole =
      body.role === 'PENGURUS_YAYASAN'
        ? 'PENGURUS_YAYASAN'
        : body.role === 'GURU'
          ? 'GURU'
          : 'PENGURUS_UNIT';

    const db = ensureDb();
    const validUnitSet = new Set(db.units.map((u) => u.id));
    const linkedTeacher = body.teacherId
      ? (db.teachers || []).find((t) => t.id === body.teacherId)
      : undefined;

    const requestedUnits = Array.isArray(body.unitIds)
      ? body.unitIds.filter((id) => validUnitSet.has(id))
      : body.unitId && validUnitSet.has(body.unitId)
      ? [body.unitId]
      : linkedTeacher
      ? [linkedTeacher.unitId]
      : [];

    if (!email || !email.includes('@') || !fullName || password.length < 6) {
      res.status(400).json({
        error: 'Email valid, nama lengkap, dan kata sandi minimal 6 karakter wajib diisi.',
      });
      return;
    }

    if ((role === 'PENGURUS_UNIT' || role === 'GURU') && requestedUnits.length === 0) {
      res.status(400).json({ error: 'Minimal 1 unit penempatan wajib dipilih untuk Pengurus Unit / Guru.' });
      return;
    }

    const store = ensureAuthStore();
    if (store.accounts.some((a) => a.email === email)) {
      res.status(409).json({ error: 'Email akun ini sudah terdaftar.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const created: StoredAccount = {
      id: makeId('acc'),
      email,
      fullName,
      role,
      unitId: role === 'PENGURUS_YAYASAN' ? undefined : requestedUnits[0],
      unitIds: role === 'PENGURUS_YAYASAN' ? undefined : requestedUnits,
      teacherId: linkedTeacher?.id,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(created);
    saveAuthStore(store);

    res.status(201).json({
      id: created.id,
      email: created.email,
      fullName: created.fullName,
      role: created.role,
      unitId: created.unitId,
      unitIds: created.unitIds,
      teacherId: created.teacherId,
      createdAt: created.createdAt,
    });
  });

  app.delete(
    '/api/auth/users/:id',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      const { id } = req.params;
      if (req.user?.id === id) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' });
        return;
      }
      const store = ensureAuthStore();
      store.accounts = store.accounts.filter((a) => a.id !== id);
      saveAuthStore(store);
      res.json({ ok: true });
    }
  );

  // ==========================================
  // PROTECTED WORKSPACE ROUTES (AUTH + RBAC)
  // ==========================================
  app.get('/api/inquiries', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'GURU') {
      res.status(403).json({ error: 'Akses ditolak untuk melihat pesan masuk website.' });
      return;
    }
    const inquiries = ensureInquiries();
    if (user.role === 'PENGURUS_YAYASAN') {
      res.json(inquiries);
      return;
    }
    const allowed = getUserUnitIds(user);
    res.json(inquiries.filter((i) => allowed.includes(i.targetUnitId)));
  });

  app.put('/api/inquiries/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const inquiries = ensureInquiries();
    const idx = inquiries.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pesan tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, inquiries[idx].targetUnitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk pesan unit lain.' });
      return;
    }
    const status = req.body?.status === 'Ditindaklanjuti' ? 'Ditindaklanjuti' : 'Baru';
    inquiries[idx].status = status;
    saveInquiries(inquiries);
    res.json(inquiries[idx]);
  });

  app.delete('/api/inquiries/:id', requireAuth, requireFoundationAdmin, (req, res) => {
    const inquiries = ensureInquiries().filter((i) => i.id !== req.params.id);
    saveInquiries(inquiries);
    res.json({ ok: true });
  });

  app.get('/api/foundation', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = ensureDb();
    res.json(sanitizeDbForUser(db, req.user!));
  });

  app.put('/api/foundation', requireAuth, requireFoundationAdmin, (req: AuthenticatedRequest, res) => {
    const db = ensureDb();
    const payload = req.body as Partial<FoundationInfo>;
    const validUnitIds = new Set(db.units.map((u) => u.id));

    const nextName =
      typeof payload.name === 'string' ? payload.name.trim() : db.foundation.name;
    if (!nextName) {
      res.status(400).json({ error: 'Nama yayasan wajib diisi.' });
      return;
    }

    const cleanStr = (val: unknown, fallback: string) =>
      typeof val === 'string' ? val.trim() : fallback;

    const cleanOptionalStr = (val: unknown, fallback?: string) =>
      typeof val === 'string' ? val.trim() : fallback;

    const nextYearRaw =
      typeof payload.establishedYear === 'number'
        ? payload.establishedYear
        : Number(payload.establishedYear);
    const nextEstablishedYear =
      Number.isFinite(nextYearRaw) && nextYearRaw >= 1900 && nextYearRaw <= 2100
        ? Math.round(nextYearRaw)
        : db.foundation.establishedYear;

    const nextMission = Array.isArray(payload.mission)
      ? payload.mission.map((item) => String(item || '').trim()).filter(Boolean)
      : db.foundation.mission;

    const currentWebsiteConfig = resolveWebsiteDisplayConfig(db.foundation.websiteConfig);
    const nextWebsiteConfig: WebsiteDisplayConfig = payload.websiteConfig
      ? resolveWebsiteDisplayConfig({
          ...currentWebsiteConfig,
          ...payload.websiteConfig,
          hiddenUnitIds: Array.isArray(payload.websiteConfig.hiddenUnitIds)
            ? payload.websiteConfig.hiddenUnitIds
                .map((id) => String(id || '').trim())
                .filter((id) => validUnitIds.has(id))
            : currentWebsiteConfig.hiddenUnitIds,
        })
      : currentWebsiteConfig;

    db.foundation = {
      ...db.foundation,
      name: nextName,
      tagline: cleanStr(payload.tagline, db.foundation.tagline),
      legalNumber: cleanStr(payload.legalNumber, db.foundation.legalNumber),
      establishedYear: nextEstablishedYear,
      headquarters: cleanStr(payload.headquarters, db.foundation.headquarters),
      chairperson: cleanStr(payload.chairperson, db.foundation.chairperson),
      email: cleanStr(payload.email, db.foundation.email),
      phone: cleanStr(payload.phone, db.foundation.phone),
      vision: cleanStr(payload.vision, db.foundation.vision),
      mission: nextMission.length > 0 ? nextMission : db.foundation.mission,
      heroGreeting: cleanOptionalStr(payload.heroGreeting, db.foundation.heroGreeting),
      heroTitle: cleanOptionalStr(payload.heroTitle, db.foundation.heroTitle),
      heroImage: cleanStr(payload.heroImage, db.foundation.heroImage),
      logoUrl: cleanOptionalStr(payload.logoUrl, db.foundation.logoUrl),
      websiteConfig: nextWebsiteConfig,
    };
    saveDb(db);
    res.json(sanitizeDbForUser(db, req.user!));
  });

  app.post('/api/units', requireAuth, requireFoundationAdmin, (req, res) => {
    const db = ensureDb();
    const body = req.body as Omit<FoundationUnit, 'id'>;
    if (!body.name || !body.code) {
      res.status(400).json({ error: 'Nama dan kode unit wajib diisi.' });
      return;
    }
    const requestedHeadTeacherId = String(body.headTeacherId || '').trim();
    const headTeacher = requestedHeadTeacherId
      ? (db.teachers || []).find((t) => t.id === requestedHeadTeacherId)
      : undefined;
    if ((db.teachers || []).length > 0 && !headTeacher) {
      res.status(400).json({
        error: 'Pejabat Kepala Unit wajib dipilih dari daftar Data Guru Yayasan.',
      });
      return;
    }
    const category: UnitCategory = VALID_UNIT_CATEGORIES.includes(body.category as UnitCategory)
      ? (body.category as UnitCategory)
      : 'Formal';
    const newUnit: FoundationUnit = {
      id: makeId('unit'),
      code: String(body.code).trim(),
      name: String(body.name).trim(),
      category,
      unitType: String(body.unitType || '').trim() || undefined,
      headTeacherId: headTeacher?.id,
      headName: headTeacher ? headTeacher.fullName : String(body.headName || 'Belum ditentukan').trim(),
      location: String(body.location || 'Kantor Pusat').trim(),
      establishedYear: Number(body.establishedYear) || new Date().getFullYear(),
      status: body.status || 'Aktif',
      annualBudget: Math.max(0, Number(body.annualBudget) || 0),
      beneficiariesCount: Math.max(0, Number(body.beneficiariesCount) || 0),
      description: String(body.description || '').trim(),
      imageUrl: String(body.imageUrl || '').trim(),
    };
    db.units.push(newUnit);
    saveDb(db);
    res.status(201).json({ unit: newUnit, db });
  });

  app.put('/api/units/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { id } = req.params;
    if (!canAccessUnit(user, id)) {
      res.status(403).json({ error: 'Anda hanya dapat mengubah unit yang Anda kelola.' });
      return;
    }
    const db = ensureDb();
    const idx = db.units.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    const body = req.body as Partial<FoundationUnit>;
    let nextHeadTeacherId = db.units[idx].headTeacherId;
    let nextHeadName = db.units[idx].headName;
    if (user.role === 'PENGURUS_YAYASAN' && body.headTeacherId !== undefined) {
      const requestedId = String(body.headTeacherId || '').trim();
      const headTeacher = (db.teachers || []).find((t) => t.id === requestedId);
      if (!headTeacher) {
        res.status(400).json({
          error: 'Pejabat Kepala Unit wajib dipilih dari daftar Data Guru Yayasan.',
        });
        return;
      }
      nextHeadTeacherId = headTeacher.id;
      nextHeadName = headTeacher.fullName;
    }

    db.units[idx] = {
      ...db.units[idx],
      ...body,
      id,
      headTeacherId: nextHeadTeacherId,
      headName: nextHeadName,
      annualBudget:
        body.annualBudget !== undefined
          ? Math.max(0, Number(body.annualBudget))
          : db.units[idx].annualBudget,
      beneficiariesCount:
        body.beneficiariesCount !== undefined
          ? Math.max(0, Number(body.beneficiariesCount))
          : db.units[idx].beneficiariesCount,
    };
    saveDb(db);
    res.json({ unit: db.units[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/units/:id', requireAuth, requireFoundationAdmin, (req, res) => {
    const db = ensureDb();
    const { id } = req.params;
    const exists = db.units.some((u) => u.id === id);
    if (!exists) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    db.units = db.units.filter((u) => u.id !== id);
    db.programs = db.programs.filter((p) => p.unitId !== id);
    db.transactions = db.transactions.filter((t) => t.unitId !== id);
    db.members = db.members.filter((m) => m.unitId !== id);
    db.teachers = db.teachers.filter((t) => t.unitId !== id);
    db.students = db.students
      .map((s): StudentRecord | null => {
        const remaining = getRecordUnitIds(s).filter((uid) => uid !== id);
        if (remaining.length === 0) return null;
        return { ...s, unitId: remaining[0], unitIds: remaining };
      })
      .filter((s): s is StudentRecord => s !== null);
    db.academicYears = (db.academicYears || []).filter((ay) => ay.unitId !== id);
    db.subjects = (db.subjects || []).filter((sub) => sub.unitId !== id);
    db.schedules = (db.schedules || []).filter((sch) => sch.unitId !== id);
    db.classGroups = (db.classGroups || []).filter((cg) => cg.unitId !== id);
    db.curriculumStandards = (db.curriculumStandards || []).filter((std) => std.unitId !== id);
    db.calendarEvents = (db.calendarEvents || []).filter((ev) => ev.unitId !== id);
    db.ppdbConfigs = (db.ppdbConfigs || []).filter((cfg) => cfg.unitId !== id);
    db.ppdbRegistrations = (db.ppdbRegistrations || [])
      .map((reg): PpdbRegistration | null => {
        const remaining = getRecordUnitIds(reg).filter((uid) => uid !== id);
        if (remaining.length === 0) return null;
        return {
          ...reg,
          unitId: remaining[0],
          unitIds: remaining,
          enrolledUnitIds: (reg.enrolledUnitIds || []).filter((uid) => uid !== id),
        };
      })
      .filter((reg): reg is PpdbRegistration => reg !== null);
    db.attendanceLogs = (db.attendanceLogs || []).filter((log) => log.unitId !== id);
    db.whatsappUnitConfigs = (db.whatsappUnitConfigs || []).filter((cfg) => cfg.unitId !== id);
    void disconnectUnitBot(id);
    saveDb(db);
    res.json(db);
  });

  app.post('/api/programs', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<UnitProgram, 'id'>;
    if (!body.unitId || !body.title) {
      res.status(400).json({ error: 'Unit dan judul program wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menambah program di unit ini.' });
      return;
    }
    const db = ensureDb();
    const newProgram: UnitProgram = {
      id: makeId('prog'),
      unitId: body.unitId,
      title: String(body.title).trim(),
      coordinator: String(body.coordinator || 'Koordinator Unit').trim(),
      status: body.status || 'Perencanaan',
      progress: Math.min(100, Math.max(0, Number(body.progress) || 0)),
      targetBeneficiaries: Math.max(0, Number(body.targetBeneficiaries) || 0),
      budgetAllocated: Math.max(0, Number(body.budgetAllocated) || 0),
      budgetUsed: Math.max(0, Number(body.budgetUsed) || 0),
      deadline: String(body.deadline || '2026-12-31'),
      summary: String(body.summary || '').trim(),
    };
    db.programs.unshift(newProgram);
    saveDb(db);
    res.status(201).json({ program: newProgram, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/programs/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.programs.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Program tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, db.programs[idx].unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah program unit lain.' });
      return;
    }
    const body = req.body as Partial<UnitProgram>;
    db.programs[idx] = {
      ...db.programs[idx],
      ...body,
      id,
      unitId: db.programs[idx].unitId,
      progress:
        body.progress !== undefined
          ? Math.min(100, Math.max(0, Number(body.progress)))
          : db.programs[idx].progress,
    };
    saveDb(db);
    res.json({ program: db.programs[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/programs/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.programs.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Program tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus program unit lain.' });
      return;
    }
    db.programs = db.programs.filter((p) => p.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  app.post('/api/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<UnitTransaction, 'id'>;
    if (!body.unitId || !body.description || !body.amount) {
      res.status(400).json({ error: 'Unit, keterangan, dan nominal wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mencatat transaksi unit lain.' });
      return;
    }
    const db = ensureDb();
    const prefix = body.type === 'Pemasukan' ? 'IN' : 'OUT';
    const newTx: UnitTransaction = {
      id: makeId('trx'),
      unitId: body.unitId,
      date: body.date || new Date().toISOString().slice(0, 10),
      type: body.type || 'Pemasukan',
      category: String(body.category || 'Operasional').trim(),
      description: String(body.description).trim(),
      amount: Math.max(0, Number(body.amount)),
      referenceCode:
        String(body.referenceCode || '').trim() ||
        `${prefix}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    };
    db.transactions.unshift(newTx);
    saveDb(db);
    res.status(201).json({ transaction: newTx, db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.transactions.find((t) => t.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus transaksi unit lain.' });
      return;
    }
    db.transactions = db.transactions.filter((t) => t.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  app.post('/api/members', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({ error: 'Akses ditolak untuk menambah data jabatan struktural.' });
      return;
    }
    const body = req.body as Omit<UnitMember, 'id'>;
    if (!body.role) {
      res.status(400).json({ error: 'Jabatan struktural wajib diisi.' });
      return;
    }
    const targetUnitId =
      body.unitId || (user.role === 'PENGURUS_UNIT' ? getUserUnitIds(user)[0] : 'YAYASAN');
    if (user.role === 'PENGURUS_UNIT' && (targetUnitId === 'YAYASAN' || !canAccessUnit(user, targetUnitId))) {
      res.status(403).json({ error: 'Anda hanya dapat menambahkan struktur di unit yang Anda kelola.' });
      return;
    }

    const db = ensureDb();
    const defaultLevel: StructureLevel =
      targetUnitId === 'YAYASAN' ? 'Pengurus Harian' : 'Koordinator / Bidang';
    const nextLevel: StructureLevel = body.structureLevel || defaultLevel;

    if (user.role === 'PENGURUS_UNIT' && YAYASAN_APPOINTED_UNIT_LEVELS.includes(nextLevel)) {
      res.status(403).json({
        error: 'Kepala Unit dan Pengurus Unit hanya dapat ditentukan oleh Pengurus Yayasan.',
      });
      return;
    }

    const isKepalaUnit = nextLevel === 'Kepala Unit' && targetUnitId !== 'YAYASAN';
    let resolvedTeacher: TeacherRecord | undefined;
    if (body.teacherId) {
      resolvedTeacher = db.teachers.find((t) => t.id === body.teacherId);
      if (!resolvedTeacher) {
        res.status(400).json({ error: 'Guru yang dipilih tidak ditemukan di data guru yayasan.' });
        return;
      }
      if (!isKepalaUnit && resolvedTeacher.unitId !== targetUnitId) {
        res.status(400).json({ error: 'Guru yang dipilih tidak terdaftar pada unit ini.' });
        return;
      }
    } else if (isKepalaUnit) {
      res.status(400).json({
        error: 'Pejabat Kepala Unit wajib dipilih dari daftar Data Guru Yayasan.',
      });
      return;
    } else if (user.role === 'PENGURUS_UNIT') {
      res.status(400).json({
        error: 'Pengurus Unit wajib memilih guru yang terdaftar pada data unit ini.',
      });
      return;
    }

    const resolvedName = String(resolvedTeacher?.fullName || body.fullName || '').trim();
    if (!resolvedName) {
      res.status(400).json({ error: 'Nama lengkap atau data guru wajib dipilih.' });
      return;
    }

    const newMember: UnitMember = {
      id: makeId('mem'),
      unitId: targetUnitId,
      teacherId: resolvedTeacher?.id,
      fullName: resolvedName,
      role: String(body.role).trim(),
      division: String(body.division || 'Umum').trim(),
      structureLevel: nextLevel,
      officialIdNumber: String(body.officialIdNumber || '').trim(),
      termPeriod: String(body.termPeriod || '').trim(),
      email: String(body.email || resolvedTeacher?.email || '').trim(),
      phone: String(body.phone || resolvedTeacher?.phone || '').trim(),
      joinedYear: Number(body.joinedYear) || resolvedTeacher?.joinedYear || new Date().getFullYear(),
    };
    db.members.push(newMember);

    if (user.role === 'PENGURUS_YAYASAN' && isKepalaUnit && resolvedTeacher) {
      const unitIdx = db.units.findIndex((u) => u.id === targetUnitId);
      if (unitIdx !== -1) {
        db.units[unitIdx].headName = resolvedTeacher.fullName;
        db.units[unitIdx].headTeacherId = resolvedTeacher.id;
      }
    }

    saveDb(db);
    res.status(201).json({ member: newMember, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/members/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah data pejabat/pengurus.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.members.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data pejabat/pengurus tidak ditemukan.' });
      return;
    }
    const existing = db.members[idx];
    if (user.role === 'PENGURUS_UNIT' && !canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah data unit lain.' });
      return;
    }
    const body = req.body as Partial<UnitMember>;
    const existingLevel = existing.structureLevel || 'Koordinator / Bidang';
    const nextLevel = body.structureLevel || existingLevel;

    if (
      user.role === 'PENGURUS_UNIT' &&
      (YAYASAN_APPOINTED_UNIT_LEVELS.includes(existingLevel) ||
        YAYASAN_APPOINTED_UNIT_LEVELS.includes(nextLevel))
    ) {
      res.status(403).json({
        error: 'Kepala Unit dan Pengurus Unit hanya dapat diubah oleh Pengurus Yayasan.',
      });
      return;
    }

    const nextUnitId =
      user.role === 'PENGURUS_YAYASAN' && body.unitId
        ? body.unitId
        : body.unitId && canAccessUnit(user, body.unitId)
        ? body.unitId
        : existing.unitId;

    const isKepalaUnit = nextLevel === 'Kepala Unit' && nextUnitId !== 'YAYASAN';
    const targetTeacherId = body.teacherId !== undefined ? body.teacherId : existing.teacherId;
    let resolvedTeacher: TeacherRecord | undefined;
    if (targetTeacherId) {
      resolvedTeacher = db.teachers.find((t) => t.id === targetTeacherId);
      if (!resolvedTeacher) {
        res.status(400).json({ error: 'Guru yang dipilih tidak ditemukan di data guru yayasan.' });
        return;
      }
      if (!isKepalaUnit && nextUnitId !== 'YAYASAN' && resolvedTeacher.unitId !== nextUnitId) {
        res.status(400).json({ error: 'Guru yang dipilih tidak terdaftar pada unit ini.' });
        return;
      }
    } else if (isKepalaUnit) {
      res.status(400).json({
        error: 'Pejabat Kepala Unit wajib dipilih dari daftar Data Guru Yayasan.',
      });
      return;
    }

    db.members[idx] = {
      ...existing,
      ...body,
      id,
      unitId: nextUnitId,
      teacherId: body.teacherId !== undefined ? resolvedTeacher?.id : existing.teacherId,
      structureLevel: nextLevel,
      fullName: resolvedTeacher
        ? resolvedTeacher.fullName
        : body.fullName !== undefined
        ? String(body.fullName).trim()
        : existing.fullName,
      role: body.role !== undefined ? String(body.role).trim() : existing.role,
      division: body.division !== undefined ? String(body.division).trim() : existing.division,
    };

    if (user.role === 'PENGURUS_YAYASAN' && isKepalaUnit && resolvedTeacher) {
      const unitIdx = db.units.findIndex((u) => u.id === nextUnitId);
      if (unitIdx !== -1) {
        db.units[unitIdx].headName = resolvedTeacher.fullName;
        db.units[unitIdx].headTeacherId = resolvedTeacher.id;
      }
    }

    saveDb(db);
    res.json({ member: db.members[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/members/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus data pejabat/pengurus.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.members.find((m) => m.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data pejabat/pengurus tidak ditemukan.' });
      return;
    }
    if (user.role === 'PENGURUS_UNIT' && !canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus data unit lain.' });
      return;
    }
    if (
      user.role === 'PENGURUS_UNIT' &&
      YAYASAN_APPOINTED_UNIT_LEVELS.includes(existing.structureLevel || 'Koordinator / Bidang')
    ) {
      res.status(403).json({
        error: 'Kepala Unit dan Pengurus Unit hanya dapat diberhentikan oleh Pengurus Yayasan.',
      });
      return;
    }
    db.members = db.members.filter((m) => m.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // ==========================================
  // TEACHER DATA ROUTES (DATA GURU UNIT)
  // ==========================================
  app.post('/api/teachers', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<TeacherRecord, 'id'> & {
      loginPassword?: string;
      loginRole?: UserRole;
      loginUnitIds?: string[];
    };
    if (!body.fullName || !body.nip || !body.unitId) {
      res.status(400).json({ error: 'NIP/NIY, nama lengkap, dan unit wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menambah data pendidik / tendik di unit ini.' });
      return;
    }
    const loginPassword = String(body.loginPassword || '');
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    if (loginPassword && loginPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi login awal minimal 6 karakter.' });
      return;
    }
    if (loginPassword && (!cleanEmail || !cleanEmail.includes('@'))) {
      res.status(400).json({ error: 'Email yang valid wajib diisi jika mengatur kata sandi login.' });
      return;
    }

    const db = ensureDb();
    const store = loginPassword && cleanEmail ? ensureAuthStore() : null;
    if (store && store.accounts.some((a) => a.email === cleanEmail)) {
      res.status(409).json({
        error: `Email ${cleanEmail} sudah terdaftar untuk akun login lain. Gunakan email berbeda atau atur ulang akses di daftar akun.`,
      });
      return;
    }

    const category =
      body.personnelCategory === 'Tenaga Kependidikan (TU / Staf)'
        ? 'Tenaga Kependidikan (TU / Staf)'
        : 'Pendidik (Guru)';

    const newTeacher: TeacherRecord = {
      id: makeId('tchr'),
      nip: String(body.nip).trim(),
      fullName: String(body.fullName).trim(),
      unitId: body.unitId,
      personnelCategory: category,
      subject: String(
        body.subject || (category === 'Tenaga Kependidikan (TU / Staf)' ? 'Tata Usaha / Administrasi' : 'Guru Kelas / Mapel')
      ).trim(),
      education: String(body.education || '').trim() || undefined,
      email: String(body.email || '').trim(),
      phone: String(body.phone || '').trim(),
      status: body.status || 'Aktif',
      joinedYear: Number(body.joinedYear) || new Date().getFullYear(),
    };
    db.teachers.unshift(newTeacher);

    if (store && loginPassword && cleanEmail) {
      const validUnitSet = new Set(db.units.map((u) => u.id));
      const requestedUnitIds = Array.isArray(body.loginUnitIds)
        ? Array.from(
            new Set(
              body.loginUnitIds
                .map((id) => String(id || '').trim())
                .filter((id) => validUnitSet.has(id) && canAccessUnit(user, id))
            )
          )
        : [];
      const nextRole: UserRole =
        user.role === 'PENGURUS_YAYASAN' &&
        (body.loginRole === 'PENGURUS_UNIT' || body.loginRole === 'PENGURUS_YAYASAN')
          ? body.loginRole
          : 'GURU';
      const nextUnitIds =
        nextRole === 'PENGURUS_YAYASAN'
          ? undefined
          : nextRole === 'PENGURUS_UNIT' && requestedUnitIds.length > 0
            ? requestedUnitIds
            : [newTeacher.unitId];

      const { salt, hash } = hashPassword(loginPassword);
      store.accounts.push({
        id: makeId('acc'),
        email: cleanEmail,
        fullName: newTeacher.fullName,
        role: nextRole,
        unitId: nextRole === 'PENGURUS_YAYASAN' ? undefined : nextUnitIds?.[0] || newTeacher.unitId,
        unitIds: nextUnitIds,
        teacherId: newTeacher.id,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: new Date().toISOString(),
      });
      saveAuthStore(store);
    }

    saveDb(db);
    res.status(201).json({ teacher: newTeacher, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/teachers/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.teachers.findIndex((t) => t.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data guru tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, db.teachers[idx].unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah data guru unit lain.' });
      return;
    }
    const body = req.body as Partial<TeacherRecord> & { loginPassword?: string };
    const { loginPassword: _omitLoginPassword, ...teacherPatch } = body;
    const updated: TeacherRecord = {
      ...db.teachers[idx],
      ...teacherPatch,
      id,
      unitId:
        body.unitId && canAccessUnit(user, body.unitId) ? body.unitId : db.teachers[idx].unitId,
      fullName: body.fullName !== undefined ? String(body.fullName).trim() : db.teachers[idx].fullName,
    };
    db.teachers[idx] = updated;
    db.members = db.members.map((m) =>
      m.teacherId === id ? { ...m, fullName: updated.fullName, email: updated.email || m.email, phone: updated.phone || m.phone } : m
    );
    db.units = db.units.map((u) =>
      u.headTeacherId === id ? { ...u, headName: updated.fullName } : u
    );

    const store = ensureAuthStore();
    let authMutated = false;
    const nextEmailLower = updated.email.trim().toLowerCase();
    store.accounts = store.accounts.map((acc) => {
      if (acc.teacherId !== id) return acc;
      authMutated = true;
      const emailTaken =
        nextEmailLower &&
        store.accounts.some((other) => other.id !== acc.id && other.email === nextEmailLower);
      return {
        ...acc,
        fullName: updated.fullName,
        email: nextEmailLower && nextEmailLower.includes('@') && !emailTaken ? nextEmailLower : acc.email,
        unitId: acc.role === 'GURU' ? updated.unitId : acc.unitId,
        unitIds: acc.role === 'GURU' ? [updated.unitId] : acc.unitIds,
      };
    });
    if (authMutated) {
      saveAuthStore(store);
    }

    saveDb(db);
    res.json({ teacher: updated, db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/teachers/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.teachers.find((t) => t.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data guru tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus data guru unit lain.' });
      return;
    }
    db.teachers = db.teachers.filter((t) => t.id !== id);
    db.units = db.units.map((u) =>
      u.headTeacherId === id ? { ...u, headTeacherId: undefined } : u
    );
    db.members = db.members.map((m) => (m.teacherId === id ? { ...m, teacherId: undefined } : m));
    db.subjects = (db.subjects || []).map((s) =>
      s.teacherId === id ? { ...s, teacherId: undefined } : s
    );
    db.schedules = (db.schedules || []).map((sch) =>
      sch.teacherId === id ? { ...sch, teacherId: undefined } : sch
    );
    db.classGroups = (db.classGroups || []).map((cg) =>
      cg.homeroomTeacherId === id ? { ...cg, homeroomTeacherId: undefined } : cg
    );

    const store = ensureAuthStore();
    const prevCount = store.accounts.length;
    store.accounts = store.accounts
      .filter((acc) => !(acc.teacherId === id && acc.role === 'GURU'))
      .map((acc) => (acc.teacherId === id ? { ...acc, teacherId: undefined } : acc));
    if (store.accounts.length !== prevCount || store.accounts.some((acc) => acc.teacherId === id)) {
      saveAuthStore(store);
    }
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // ==========================================
  // STUDENT DATA ROUTES (DATA SISWA)
  // ==========================================
  app.post('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<StudentRecord, 'id'>;
    const rawUnitIds = Array.isArray(body.unitIds) && body.unitIds.length > 0
      ? body.unitIds
      : body.unitId
        ? [body.unitId]
        : [];
    const requestedUnitIds = Array.from(new Set(rawUnitIds.map((u) => String(u || '').trim()).filter(Boolean)));
    if (!body.fullName || !body.nis || requestedUnitIds.length === 0) {
      res.status(400).json({ error: 'NIS, nama lengkap siswa, dan minimal 1 unit wajib diisi.' });
      return;
    }
    if (!requestedUnitIds.every((uid) => canAccessUnit(user, uid))) {
      res.status(403).json({ error: 'Akses ditolak untuk menambah data siswa di unit lain.' });
      return;
    }
    const db = ensureDb();
    const validSet = new Set(db.units.map((u) => u.id));
    const finalUnitIds = requestedUnitIds.filter((uid) => validSet.has(uid));
    if (finalUnitIds.length === 0) {
      res.status(400).json({ error: 'Unit penyelenggara yang dipilih tidak valid.' });
      return;
    }
    const newStudent: StudentRecord = {
      id: makeId('stu'),
      nis: String(body.nis).trim(),
      fullName: String(body.fullName).trim(),
      unitId: finalUnitIds[0],
      unitIds: finalUnitIds,
      gradeLevel: String(body.gradeLevel || 'Kelas 1').trim(),
      guardianName: String(body.guardianName || '-').trim(),
      guardianPhone: String(body.guardianPhone || '-').trim(),
      scholarshipStatus: body.scholarshipStatus || 'Reguler',
      status: body.status || 'Aktif',
      enrollmentYear: Number(body.enrollmentYear) || new Date().getFullYear(),
    };
    db.students.unshift(newStudent);
    saveDb(db);
    res.status(201).json({ student: newStudent, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.students.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
      return;
    }
    const existing = db.students[idx];
    const existingUnitIds = getRecordUnitIds(existing);
    if (!canAccessAnyUnit(user, existingUnitIds)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah data siswa unit lain.' });
      return;
    }
    const body = req.body as Partial<StudentRecord>;
    let nextUnitIds = existingUnitIds;
    if (Array.isArray(body.unitIds) && body.unitIds.length > 0) {
      const validSet = new Set(db.units.map((u) => u.id));
      const requested = Array.from(
        new Set(body.unitIds.map((u) => String(u || '').trim()).filter((u) => validSet.has(u)))
      );
      if (user.role === 'PENGURUS_YAYASAN') {
        if (requested.length > 0) nextUnitIds = requested;
      } else {
        const preservedOutside = existingUnitIds.filter((uid) => !canAccessUnit(user, uid));
        const allowedRequested = requested.filter((uid) => canAccessUnit(user, uid));
        const merged = Array.from(new Set([...preservedOutside, ...allowedRequested]));
        if (merged.length > 0) nextUnitIds = merged;
      }
    } else if (body.unitId && canAccessUnit(user, body.unitId)) {
      nextUnitIds = Array.from(new Set([body.unitId, ...existingUnitIds.filter((u) => !canAccessUnit(user, u))]));
    }
    db.students[idx] = {
      ...existing,
      ...body,
      id,
      unitId: nextUnitIds[0] || existing.unitId,
      unitIds: nextUnitIds,
    };
    saveDb(db);
    res.json({ student: db.students[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.students.find((s) => s.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
      return;
    }
    if (!canAccessAnyUnit(user, getRecordUnitIds(existing))) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus data siswa unit lain.' });
      return;
    }
    db.students = db.students.filter((s) => s.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // ==========================================
  // CURRICULUM ROUTES (KHUSUS UNIT FORMAL)
  // ==========================================
  app.post('/api/curriculum/academic-years', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<AcademicYearRecord, 'id'>;
    if (!body.unitId || !body.yearLabel) {
      res.status(400).json({ error: 'Unit formal dan tahun ajaran wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengelola kurikulum unit ini.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === body.unitId);
    if (!unit || unit.category !== 'Formal') {
      res.status(400).json({ error: 'Menu Kurikulum hanya berlaku untuk unit pendidikan Formal.' });
      return;
    }
    const nextStatus = body.status || 'Direncanakan';
    if (nextStatus === 'Aktif') {
      db.academicYears = db.academicYears.map((ay) =>
        ay.unitId === body.unitId && ay.status === 'Aktif' ? { ...ay, status: 'Arsip' } : ay
      );
    }
    const newAcademicYear: AcademicYearRecord = {
      id: makeId('ay'),
      unitId: body.unitId,
      yearLabel: String(body.yearLabel).trim(),
      semester: body.semester || 'Ganjil',
      curriculumFramework: String(
        body.curriculumFramework || 'Kurikulum Merdeka & Kemenag Terpadu'
      ).trim(),
      startDate: String(body.startDate || '2026-07-13'),
      endDate: String(body.endDate || '2026-12-19'),
      status: nextStatus,
    };
    db.academicYears.unshift(newAcademicYear);
    saveDb(db);
    res.status(201).json({ academicYear: newAcademicYear, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/curriculum/academic-years/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.academicYears.findIndex((ay) => ay.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data tahun ajaran tidak ditemukan.' });
      return;
    }
    const existing = db.academicYears[idx];
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah tahun ajaran unit lain.' });
      return;
    }
    const body = req.body as Partial<AcademicYearRecord>;
    if (body.status === 'Aktif') {
      db.academicYears = db.academicYears.map((ay) =>
        ay.unitId === existing.unitId && ay.id !== id && ay.status === 'Aktif'
          ? { ...ay, status: 'Arsip' }
          : ay
      );
    }
    const updatedIdx = db.academicYears.findIndex((ay) => ay.id === id);
    db.academicYears[updatedIdx] = {
      ...db.academicYears[updatedIdx],
      ...body,
      id,
      unitId: existing.unitId,
      yearLabel:
        body.yearLabel !== undefined
          ? String(body.yearLabel).trim()
          : db.academicYears[updatedIdx].yearLabel,
      curriculumFramework:
        body.curriculumFramework !== undefined
          ? String(body.curriculumFramework).trim()
          : db.academicYears[updatedIdx].curriculumFramework,
    };
    saveDb(db);
    res.json({ academicYear: db.academicYears[updatedIdx], db: sanitizeDbForUser(db, user) });
  });

  app.delete(
    '/api/curriculum/academic-years/:id',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const { id } = req.params;
      const existing = db.academicYears.find((ay) => ay.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Data tahun ajaran tidak ditemukan.' });
        return;
      }
      if (!canAccessUnit(user, existing.unitId)) {
        res.status(403).json({ error: 'Akses ditolak untuk menghapus tahun ajaran unit lain.' });
        return;
      }
      db.academicYears = db.academicYears.filter((ay) => ay.id !== id);
      db.subjects = db.subjects.filter((s) => s.academicYearId !== id);
      db.schedules = db.schedules.filter((sch) => sch.academicYearId !== id);
      db.classGroups = (db.classGroups || []).filter((cg) => cg.academicYearId !== id);
      db.curriculumStandards = (db.curriculumStandards || []).filter(
        (std) => std.academicYearId !== id
      );
      db.calendarEvents = (db.calendarEvents || []).filter((ev) => ev.academicYearId !== id);
      saveDb(db);
      res.json(sanitizeDbForUser(db, user));
    }
  );

  app.post('/api/curriculum/subjects', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<SubjectRecord, 'id'>;
    if (!body.unitId || !body.academicYearId || !body.code || !body.name) {
      res.status(400).json({ error: 'Unit, tahun ajaran, kode, dan nama mata pelajaran wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengelola mata pelajaran unit ini.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === body.unitId);
    if (!unit || unit.category !== 'Formal') {
      res.status(400).json({ error: 'Mata pelajaran hanya dapat ditambahkan pada unit Formal.' });
      return;
    }
    const ay = db.academicYears.find(
      (item) => item.id === body.academicYearId && item.unitId === body.unitId
    );
    if (!ay) {
      res.status(400).json({ error: 'Tahun ajaran tidak sesuai dengan unit yang dipilih.' });
      return;
    }
    const teacher = body.teacherId
      ? db.teachers.find((t) => t.id === body.teacherId && t.unitId === body.unitId)
      : undefined;
    const newSubject: SubjectRecord = {
      id: makeId('subj'),
      unitId: body.unitId,
      academicYearId: body.academicYearId,
      code: String(body.code).trim().toUpperCase(),
      name: String(body.name).trim(),
      subjectGroup: body.subjectGroup || 'Umum Nasional',
      gradeScope: String(body.gradeScope || 'Semua Tingkat').trim(),
      weeklyHours: Math.max(1, Number(body.weeklyHours) || 2),
      teacherId: teacher?.id,
      teacherName: teacher?.fullName || String(body.teacherName || '').trim() || undefined,
    };
    db.subjects.unshift(newSubject);
    saveDb(db);
    res.status(201).json({ subject: newSubject, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/curriculum/subjects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.subjects.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data mata pelajaran tidak ditemukan.' });
      return;
    }
    const existing = db.subjects[idx];
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah mata pelajaran unit lain.' });
      return;
    }
    const body = req.body as Partial<SubjectRecord>;
    const teacher =
      body.teacherId !== undefined
        ? db.teachers.find((t) => t.id === body.teacherId && t.unitId === existing.unitId)
        : existing.teacherId
          ? db.teachers.find((t) => t.id === existing.teacherId && t.unitId === existing.unitId)
          : undefined;
    db.subjects[idx] = {
      ...existing,
      ...body,
      id,
      unitId: existing.unitId,
      code: body.code !== undefined ? String(body.code).trim().toUpperCase() : existing.code,
      name: body.name !== undefined ? String(body.name).trim() : existing.name,
      weeklyHours:
        body.weeklyHours !== undefined ? Math.max(1, Number(body.weeklyHours)) : existing.weeklyHours,
      teacherId: body.teacherId !== undefined ? teacher?.id : existing.teacherId,
      teacherName:
        body.teacherId !== undefined
          ? teacher?.fullName || undefined
          : body.teacherName !== undefined
            ? String(body.teacherName).trim() || undefined
            : existing.teacherName,
    };
    saveDb(db);
    res.json({ subject: db.subjects[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/curriculum/subjects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.subjects.find((s) => s.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data mata pelajaran tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus mata pelajaran unit lain.' });
      return;
    }
    db.subjects = db.subjects.filter((s) => s.id !== id);
    db.schedules = db.schedules.filter((sch) => sch.subjectId !== id);
    db.curriculumStandards = (db.curriculumStandards || []).filter((std) => std.subjectId !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  app.post('/api/curriculum/schedules', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<ScheduleEntry, 'id'>;
    if (!body.unitId || !body.academicYearId || !body.subjectId || !body.className) {
      res
        .status(400)
        .json({ error: 'Unit, tahun ajaran, mata pelajaran, dan kelas wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menambah jadwal pelajaran unit ini.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === body.unitId);
    if (!unit || unit.category !== 'Formal') {
      res.status(400).json({ error: 'Jadwal pelajaran hanya dapat dibuat pada unit Formal.' });
      return;
    }
    const subject = db.subjects.find(
      (s) => s.id === body.subjectId && s.unitId === body.unitId
    );
    if (!subject) {
      res.status(400).json({ error: 'Mata pelajaran tidak terdaftar pada unit ini.' });
      return;
    }
    const teacher = body.teacherId
      ? db.teachers.find((t) => t.id === body.teacherId && t.unitId === body.unitId)
      : subject.teacherId
        ? db.teachers.find((t) => t.id === subject.teacherId && t.unitId === body.unitId)
        : undefined;

    const newSchedule: ScheduleEntry = {
      id: makeId('sch'),
      unitId: body.unitId,
      academicYearId: body.academicYearId,
      subjectId: subject.id,
      teacherId: teacher?.id,
      className: String(body.className).trim(),
      day: body.day || 'Senin',
      startTime: String(body.startTime || '07:30').trim(),
      endTime: String(body.endTime || '09:00').trim(),
      room: String(body.room || 'Ruang Kelas').trim(),
    };
    db.schedules.push(newSchedule);
    saveDb(db);
    res.status(201).json({ schedule: newSchedule, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/curriculum/schedules/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.schedules.findIndex((sch) => sch.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data jadwal pelajaran tidak ditemukan.' });
      return;
    }
    const existing = db.schedules[idx];
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah jadwal unit lain.' });
      return;
    }
    const body = req.body as Partial<ScheduleEntry>;
    const subject = body.subjectId
      ? db.subjects.find((s) => s.id === body.subjectId && s.unitId === existing.unitId)
      : db.subjects.find((s) => s.id === existing.subjectId);
    if (!subject) {
      res.status(400).json({ error: 'Mata pelajaran tidak ditemukan pada unit ini.' });
      return;
    }
    const teacher =
      body.teacherId !== undefined
        ? db.teachers.find((t) => t.id === body.teacherId && t.unitId === existing.unitId)
        : existing.teacherId
          ? db.teachers.find((t) => t.id === existing.teacherId && t.unitId === existing.unitId)
          : undefined;
    db.schedules[idx] = {
      ...existing,
      ...body,
      id,
      unitId: existing.unitId,
      subjectId: subject.id,
      teacherId: body.teacherId !== undefined ? teacher?.id : existing.teacherId,
      className:
        body.className !== undefined ? String(body.className).trim() : existing.className,
      room: body.room !== undefined ? String(body.room).trim() : existing.room,
    };
    saveDb(db);
    res.json({ schedule: db.schedules[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/curriculum/schedules/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.schedules.find((sch) => sch.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data jadwal pelajaran tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus jadwal unit lain.' });
      return;
    }
    db.schedules = db.schedules.filter((sch) => sch.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // Rombel & Wali Kelas
  app.post('/api/curriculum/class-groups', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<ClassGroupRecord, 'id'>;
    if (!body.unitId || !body.academicYearId || !body.name) {
      res.status(400).json({ error: 'Unit, tahun ajaran, dan nama rombel wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengelola rombel unit ini.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === body.unitId);
    if (!unit || unit.category !== 'Formal') {
      res.status(400).json({ error: 'Rombel & wali kelas hanya berlaku untuk unit Formal.' });
      return;
    }
    const teacher = body.homeroomTeacherId
      ? db.teachers.find((t) => t.id === body.homeroomTeacherId && t.unitId === body.unitId)
      : undefined;
    const newClassGroup: ClassGroupRecord = {
      id: makeId('cg'),
      unitId: body.unitId,
      academicYearId: body.academicYearId,
      name: String(body.name).trim(),
      gradeLevel: String(body.gradeLevel || 'Kelas 1').trim(),
      programTrack: String(body.programTrack || 'Reguler').trim(),
      homeroomTeacherId: teacher?.id,
      homeroomTeacherName: teacher?.fullName || String(body.homeroomTeacherName || '').trim() || undefined,
      room: String(body.room || 'Ruang Kelas').trim(),
      capacity: Math.max(1, Number(body.capacity) || 30),
      studentCount: Math.max(0, Number(body.studentCount) || 0),
    };
    db.classGroups.unshift(newClassGroup);
    saveDb(db);
    res.status(201).json({ classGroup: newClassGroup, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/curriculum/class-groups/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.classGroups.findIndex((cg) => cg.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data rombel tidak ditemukan.' });
      return;
    }
    const existing = db.classGroups[idx];
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah rombel unit lain.' });
      return;
    }
    const body = req.body as Partial<ClassGroupRecord>;
    const teacher =
      body.homeroomTeacherId !== undefined
        ? db.teachers.find((t) => t.id === body.homeroomTeacherId && t.unitId === existing.unitId)
        : existing.homeroomTeacherId
          ? db.teachers.find((t) => t.id === existing.homeroomTeacherId && t.unitId === existing.unitId)
          : undefined;
    db.classGroups[idx] = {
      ...existing,
      ...body,
      id,
      unitId: existing.unitId,
      name: body.name !== undefined ? String(body.name).trim() : existing.name,
      gradeLevel: body.gradeLevel !== undefined ? String(body.gradeLevel).trim() : existing.gradeLevel,
      programTrack:
        body.programTrack !== undefined ? String(body.programTrack).trim() : existing.programTrack,
      room: body.room !== undefined ? String(body.room).trim() : existing.room,
      capacity: body.capacity !== undefined ? Math.max(1, Number(body.capacity)) : existing.capacity,
      studentCount:
        body.studentCount !== undefined
          ? Math.max(0, Number(body.studentCount))
          : existing.studentCount,
      homeroomTeacherId:
        body.homeroomTeacherId !== undefined ? teacher?.id : existing.homeroomTeacherId,
      homeroomTeacherName:
        body.homeroomTeacherId !== undefined
          ? teacher?.fullName || undefined
          : body.homeroomTeacherName !== undefined
            ? String(body.homeroomTeacherName).trim() || undefined
            : existing.homeroomTeacherName,
    };
    saveDb(db);
    res.json({ classGroup: db.classGroups[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/curriculum/class-groups/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.classGroups.find((cg) => cg.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data rombel tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus rombel unit lain.' });
      return;
    }
    db.classGroups = db.classGroups.filter((cg) => cg.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // KKM / KKTP & Silabus
  app.post('/api/curriculum/standards', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<CurriculumStandardRecord, 'id'>;
    if (!body.unitId || !body.academicYearId || !body.subjectId) {
      res.status(400).json({ error: 'Unit, tahun ajaran, dan mata pelajaran wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengelola KKM & silabus unit ini.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === body.unitId);
    if (!unit || unit.category !== 'Formal') {
      res.status(400).json({ error: 'KKM & Silabus hanya berlaku untuk unit Formal.' });
      return;
    }
    const subject = db.subjects.find(
      (s) => s.id === body.subjectId && s.unitId === body.unitId
    );
    if (!subject) {
      res.status(400).json({ error: 'Matapelajaran tidak terdaftar pada unit ini.' });
      return;
    }
    const clampPct = (val: unknown, fallback: number): number => {
      if (val === undefined || val === null || val === '') return fallback;
      const num = Number(val);
      return Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : fallback;
    };
    const newStd: CurriculumStandardRecord = {
      id: makeId('std'),
      unitId: body.unitId,
      academicYearId: body.academicYearId,
      subjectId: subject.id,
      kkmScore: clampPct(body.kkmScore, 75),
      formativeWeight: clampPct(body.formativeWeight, 40),
      midtermWeight: clampPct(body.midtermWeight, 25),
      finalWeight: clampPct(body.finalWeight, 35),
      competencyFocus: String(body.competencyFocus || '').trim(),
      syllabusStatus: body.syllabusStatus || 'Tersusun',
    };
    db.curriculumStandards.unshift(newStd);
    saveDb(db);
    res.status(201).json({ standard: newStd, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/curriculum/standards/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.curriculumStandards.findIndex((std) => std.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data KKM & silabus tidak ditemukan.' });
      return;
    }
    const existing = db.curriculumStandards[idx];
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah KKM & silabus unit lain.' });
      return;
    }
    const body = req.body as Partial<CurriculumStandardRecord>;
    db.curriculumStandards[idx] = {
      ...existing,
      ...body,
      id,
      unitId: existing.unitId,
      kkmScore:
        body.kkmScore !== undefined
          ? Math.min(100, Math.max(0, Number(body.kkmScore)))
          : existing.kkmScore,
      formativeWeight:
        body.formativeWeight !== undefined
          ? Math.min(100, Math.max(0, Number(body.formativeWeight)))
          : existing.formativeWeight,
      midtermWeight:
        body.midtermWeight !== undefined
          ? Math.min(100, Math.max(0, Number(body.midtermWeight)))
          : existing.midtermWeight,
      finalWeight:
        body.finalWeight !== undefined
          ? Math.min(100, Math.max(0, Number(body.finalWeight)))
          : existing.finalWeight,
      competencyFocus:
        body.competencyFocus !== undefined
          ? String(body.competencyFocus).trim()
          : existing.competencyFocus,
    };
    saveDb(db);
    res.json({ standard: db.curriculumStandards[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/curriculum/standards/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const existing = db.curriculumStandards.find((std) => std.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data KKM & silabus tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus KKM & silabus unit lain.' });
      return;
    }
    db.curriculumStandards = db.curriculumStandards.filter((std) => std.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // Kalender Akademik
  app.post('/api/curriculum/calendar-events', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<AcademicCalendarEvent, 'id'>;
    if (!body.unitId || !body.academicYearId || !body.title || !body.startDate) {
      res.status(400).json({ error: 'Unit, tahun ajaran, nama agenda, dan tanggal wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengelola kalender akademik unit ini.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === body.unitId);
    if (!unit || unit.category !== 'Formal') {
      res.status(400).json({ error: 'Kalender akademik hanya berlaku untuk unit Formal.' });
      return;
    }
    const newEvent: AcademicCalendarEvent = {
      id: makeId('cal'),
      unitId: body.unitId,
      academicYearId: body.academicYearId,
      title: String(body.title).trim(),
      eventType: body.eventType || 'KBM Efektif',
      startDate: String(body.startDate),
      endDate: String(body.endDate || body.startDate),
      notes: String(body.notes || '').trim() || undefined,
    };
    db.calendarEvents.push(newEvent);
    saveDb(db);
    res.status(201).json({ event: newEvent, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/curriculum/calendar-events/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.calendarEvents.findIndex((ev) => ev.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agenda kalender akademik tidak ditemukan.' });
      return;
    }
    const existing = db.calendarEvents[idx];
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah kalender akademik unit lain.' });
      return;
    }
    const body = req.body as Partial<AcademicCalendarEvent>;
    db.calendarEvents[idx] = {
      ...existing,
      ...body,
      id,
      unitId: existing.unitId,
      title: body.title !== undefined ? String(body.title).trim() : existing.title,
      notes: body.notes !== undefined ? String(body.notes).trim() || undefined : existing.notes,
    };
    saveDb(db);
    res.json({ event: db.calendarEvents[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete(
    '/api/curriculum/calendar-events/:id',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const { id } = req.params;
      const existing = db.calendarEvents.find((ev) => ev.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Agenda kalender akademik tidak ditemukan.' });
        return;
      }
      if (!canAccessUnit(user, existing.unitId)) {
        res.status(403).json({ error: 'Akses ditolak untuk menghapus kalender akademik unit lain.' });
        return;
      }
      db.calendarEvents = db.calendarEvents.filter((ev) => ev.id !== id);
      saveDb(db);
      res.json(sanitizeDbForUser(db, user));
    }
  );

  // Pengaturan Hari Aktif Jadwal Pelajaran (1 Minggu)
  app.put(
    '/api/curriculum/units/:unitId/active-days',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const { unitId } = req.params;
      if (!canAccessUnit(user, unitId)) {
        res.status(403).json({ error: 'Akses ditolak untuk mengubah pengaturan hari unit lain.' });
        return;
      }
      const db = ensureDb();
      const idx = db.units.findIndex((u) => u.id === unitId);
      if (idx === -1) {
        res.status(404).json({ error: 'Unit tidak ditemukan.' });
        return;
      }
      if (db.units[idx].category !== 'Formal') {
        res.status(400).json({ error: 'Pengaturan hari jadwal hanya berlaku untuk unit Formal.' });
        return;
      }
      const rawDays = Array.isArray(req.body?.activeDays) ? (req.body.activeDays as unknown[]) : [];
      const cleanedDays = VALID_SCHEDULE_DAYS.filter((d) => rawDays.includes(d));
      if (cleanedDays.length === 0) {
        res.status(400).json({ error: 'Minimal 1 hari aktif sekolah harus dipilih.' });
        return;
      }
      db.units[idx] = {
        ...db.units[idx],
        activeScheduleDays: cleanedDays,
      };
      saveDb(db);
      res.json({ unit: db.units[idx], db: sanitizeDbForUser(db, user) });
    }
  );

  // ==========================================
  // PPDB MANAGEMENT ROUTES (UNIT & YAYASAN)
  // ==========================================
  app.put('/api/ppdb/config/:unitId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { unitId } = req.params;
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah pengaturan PPDB unit lain.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) {
      res.status(404).json({ error: 'Unit lembaga tidak ditemukan.' });
      return;
    }

    const body = req.body as Partial<PpdbUnitConfig>;
    const validTeacherIds = new Set(
      (db.teachers || []).filter((t) => t.unitId === unitId).map((t) => t.id)
    );
    const validMemberIds = new Set(
      (db.members || []).filter((m) => m.unitId === unitId).map((m) => m.id)
    );
    const validateUnitPersonList = (rawList: unknown): string[] | null => {
      if (!Array.isArray(rawList)) return [];
      const cleaned: string[] = [];
      for (const rawId of rawList) {
        const cid = String(rawId || '').trim();
        if (!cid || cleaned.includes(cid)) continue;
        if (!validTeacherIds.has(cid) && !validMemberIds.has(cid)) {
          return null;
        }
        cleaned.push(cid);
      }
      return cleaned;
    };

    const cleanedCommitteeIds = validateUnitPersonList(body.committeeIds);
    const cleanedTreasurerIds =
      body.treasurerIds !== undefined ? validateUnitPersonList(body.treasurerIds) : null;
    const cleanedVerifierIds =
      body.verifierIds !== undefined ? validateUnitPersonList(body.verifierIds) : null;

    if (
      cleanedCommitteeIds === null ||
      (body.treasurerIds !== undefined && cleanedTreasurerIds === null) ||
      (body.verifierIds !== undefined && cleanedVerifierIds === null)
    ) {
      res.status(400).json({
        error: 'Panitia PPDB, Bendahara, dan Tim Verifikasi hanya boleh dipilih dari guru atau pengurus pada unit ini.',
      });
      return;
    }

    const existing = getEffectivePpdbConfig(db, unitId);
    let finalAssignments: PpdbCommitteeAssignment[];
    let mergedCommitteeIds: string[];
    let finalTreasurerIds: string[];
    let finalVerifierIds: string[];

    if (Array.isArray(body.committeeAssignments)) {
      const cleanedAssignments: PpdbCommitteeAssignment[] = [];
      const seenPairs = new Set<string>();
      for (const rawItem of body.committeeAssignments) {
        if (!rawItem || typeof rawItem !== 'object') {
          res.status(400).json({ error: 'Format susunan Panitia PPDB tidak valid.' });
          return;
        }
        const memberId = String(rawItem.memberId || '').trim();
        const role = String(rawItem.role || '').trim() as PpdbCommitteeRole;
        if (!PPDB_COMMITTEE_ROLES.includes(role)) {
          res.status(400).json({
            error: `Jabatan Panitia PPDB "${role}" tidak dikenali.`,
          });
          return;
        }
        if (!validTeacherIds.has(memberId) && !validMemberIds.has(memberId)) {
          res.status(400).json({
            error:
              'Seluruh personel Panitia PPDB hanya boleh dipilih dari guru atau pengurus pada unit ini.',
          });
          return;
        }
        const pairKey = `${memberId}::${role}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          cleanedAssignments.push({ memberId, role });
        }
      }
      cleanedAssignments.sort(
        (a, b) => PPDB_COMMITTEE_ROLES.indexOf(a.role) - PPDB_COMMITTEE_ROLES.indexOf(b.role)
      );
      finalAssignments = cleanedAssignments;
      const synced = syncCommitteeFieldsFromAssignments(cleanedAssignments);
      mergedCommitteeIds = synced.committeeIds;
      finalTreasurerIds = synced.treasurerIds;
      finalVerifierIds = synced.verifierIds;
    } else {
      finalTreasurerIds =
        cleanedTreasurerIds !== null ? cleanedTreasurerIds : existing.treasurerIds || [];
      finalVerifierIds =
        cleanedVerifierIds !== null ? cleanedVerifierIds : existing.verifierIds || [];
      mergedCommitteeIds = Array.from(
        new Set([...cleanedCommitteeIds, ...finalTreasurerIds, ...finalVerifierIds])
      );
      finalAssignments = deriveAssignmentsFromLegacy(
        cleanedCommitteeIds,
        finalTreasurerIds,
        finalVerifierIds
      );
    }

    const nextConfig: PpdbUnitConfig = {
      unitId,
      isOpen: typeof body.isOpen === 'boolean' ? body.isOpen : existing.isOpen,
      academicYearLabel:
        body.academicYearLabel !== undefined
          ? String(body.academicYearLabel).trim() || '2026/2027'
          : existing.academicYearLabel,
      periodLabel:
        body.periodLabel !== undefined ? String(body.periodLabel).trim() : existing.periodLabel,
      quota:
        body.quota !== undefined ? Math.max(0, Number(body.quota) || 0) : existing.quota,
      registrationFee:
        body.registrationFee !== undefined
          ? Math.max(0, Number(body.registrationFee) || 0)
          : existing.registrationFee ?? 150000,
      requirementsNote:
        body.requirementsNote !== undefined
          ? String(body.requirementsNote).trim()
          : existing.requirementsNote,
      committeeIds: mergedCommitteeIds,
      treasurerIds: finalTreasurerIds,
      verifierIds: finalVerifierIds,
      committeeAssignments: finalAssignments,
    };

    const configs = db.ppdbConfigs || [];
    const idx = configs.findIndex((c) => c.unitId === unitId);
    if (idx === -1) {
      configs.push(nextConfig);
    } else {
      configs[idx] = nextConfig;
    }
    db.ppdbConfigs = configs;
    saveDb(db);
    res.json({ config: nextConfig, db: sanitizeDbForUser(db, user) });
  });

  // Tahap 1 Verifikasi: Bendahara PPDB Unit memverifikasi pembayaran pendaftaran
  app.post(
    '/api/ppdb/registrations/:id/verify-payment',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const { id } = req.params;
      const regs = db.ppdbRegistrations || [];
      const idx = regs.findIndex((r) => r.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
        return;
      }
      const reg = regs[idx];
      const regUnitIds = getRecordUnitIds(reg);
      const unitId = String(req.body?.unitId || reg.unitId).trim();
      if (!regUnitIds.includes(unitId) || !canTeacherAccessPpdb(db, user, unitId, 'Bendahara')) {
        res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Bendahara PPDB atau Pengurus Unit terkait.' });
        return;
      }
      if (reg.status === 'Ditolak') {
        res.status(400).json({ error: 'Pendaftar berstatus Ditolak tidak dapat diverifikasi.' });
        return;
      }

      const paymentAmount = Math.max(0, Number(req.body?.paymentAmount ?? 0));
      if (!Number.isFinite(paymentAmount)) {
        res.status(400).json({ error: 'Nominal pembayaran tidak valid.' });
        return;
      }
      const paymentMethodRaw = String(req.body?.paymentMethod || 'Tunai').trim();
      const paymentMethod: 'Tunai' | 'Transfer Bank' | 'Bebas Biaya / Beasiswa' =
        paymentMethodRaw === 'Transfer Bank' || paymentMethodRaw === 'Bebas Biaya / Beasiswa'
          ? paymentMethodRaw
          : 'Tunai';
      const paymentDescription =
        String(req.body?.paymentDescription || 'Biaya Pendaftaran & Formulir PPDB').trim().slice(0, 200);
      const notes = String(req.body?.notes || '').trim().slice(0, 300);

      let verifiedBy = String(req.body?.verifiedByName || '').trim().slice(0, 120) || user.fullName;
      const verifierMemberId = req.body?.verifierMemberId
        ? String(req.body.verifierMemberId).trim()
        : '';
      if (verifierMemberId) {
        const matchedTeacher = (db.teachers || []).find(
          (t) => t.unitId === unitId && t.id === verifierMemberId
        );
        const matchedMember = (db.members || []).find(
          (m) => m.unitId === unitId && m.id === verifierMemberId
        );
        if (!matchedTeacher && !matchedMember) {
          res.status(400).json({ error: 'Personel Bendahara PPDB tidak ditemukan di unit ini.' });
          return;
        }
        verifiedBy = matchedTeacher ? matchedTeacher.fullName : matchedMember!.fullName;
      }

      const existingReceipt = reg.treasurerVerification?.receiptNumber;
      const yearPrefix = new Date().getFullYear();
      const seq = regs.filter((r) => r.treasurerVerification?.receiptNumber).length + 1;
      const rand4 = crypto.randomBytes(2).toString('hex').toUpperCase();
      const receiptNumber =
        existingReceipt || `KWT-PPDB-${yearPrefix}-${String(seq).padStart(4, '0')}-${rand4}`;

      const nextStatus: PpdbRegistrationStatus =
        reg.status === 'Menunggu Verifikasi' ? 'Terverifikasi Bendahara' : reg.status;

      regs[idx] = {
        ...reg,
        treasurerVerification: {
          ...reg.treasurerVerification,
          verified: true,
          receiptNumber,
          paymentAmount,
          paymentMethod,
          paymentDescription,
          verifiedAt: new Date().toISOString(),
          verifiedBy,
          verifierMemberId: verifierMemberId || undefined,
          unitId,
          notes: notes || undefined,
        },
        status: nextStatus,
      };
      db.ppdbRegistrations = regs;
      saveDb(db);
      res.json({
        registration: stripDocumentStorageNames([regs[idx]])[0],
        db: sanitizeDbForUser(db, user),
      });
    }
  );

  // Tahap 2 Verifikasi: Cetak Kwitansi Pembayaran (wajib sudah diverifikasi Bendahara PPDB)
  app.post(
    '/api/ppdb/registrations/:id/print-receipt',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const { id } = req.params;
      const regs = db.ppdbRegistrations || [];
      const idx = regs.findIndex((r) => r.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
        return;
      }
      const reg = regs[idx];
      const regUnitIds = getRecordUnitIds(reg);
      if (!regUnitIds.some((uid) => canTeacherAccessPpdb(db, user, uid, 'any'))) {
        res.status(403).json({ error: 'Akses ditolak untuk mencetak kwitansi unit lain.' });
        return;
      }
      if (!reg.treasurerVerification?.verified) {
        res.status(400).json({
          error:
            'Pendaftar harus diverifikasi oleh Bendahara PPDB unit terlebih dahulu sebelum mencetak kwitansi pembayaran.',
        });
        return;
      }

      const printedAt = reg.treasurerVerification.receiptPrintedAt || new Date().toISOString();
      const printedBy = reg.treasurerVerification.receiptPrintedBy || user.fullName;
      const nextStatus: PpdbRegistrationStatus =
        reg.status === 'Menunggu Verifikasi' || reg.status === 'Terverifikasi Bendahara'
          ? 'Kwitansi Dicetak'
          : reg.status;

      regs[idx] = {
        ...reg,
        treasurerVerification: {
          ...reg.treasurerVerification,
          receiptPrintedAt: printedAt,
          receiptPrintedBy: printedBy,
        },
        status: nextStatus,
      };
      db.ppdbRegistrations = regs;
      saveDb(db);
      res.json({
        registration: stripDocumentStorageNames([regs[idx]])[0],
        db: sanitizeDbForUser(db, user),
      });
    }
  );

  // Tahap 3 Verifikasi: Verifikasi Tim Verifikasi PPDB Unit (wajib setelah kwitansi dicetak)
  app.post(
    '/api/ppdb/registrations/:id/verify-team',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const { id } = req.params;
      const regs = db.ppdbRegistrations || [];
      const idx = regs.findIndex((r) => r.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
        return;
      }
      const reg = regs[idx];
      const regUnitIds = getRecordUnitIds(reg);
      if (!regUnitIds.some((uid) => canTeacherAccessPpdb(db, user, uid, 'Verifikator'))) {
        res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Tim Verifikasi PPDB atau Pengurus Unit terkait.' });
        return;
      }
      if (reg.status === 'Ditolak') {
        res.status(400).json({ error: 'Pendaftar berstatus Ditolak tidak dapat diverifikasi.' });
        return;
      }
      if (!reg.treasurerVerification?.verified) {
        res.status(400).json({
          error: 'Pendaftar harus diverifikasi oleh Bendahara PPDB unit terlebih dahulu.',
        });
        return;
      }
      if (!reg.treasurerVerification?.receiptPrintedAt) {
        res.status(400).json({
          error:
            'Kwitansi pembayaran harus dicetak terlebih dahulu sebelum diverifikasi oleh Tim Verifikasi PPDB unit.',
        });
        return;
      }

      const unitId = String(req.body?.unitId || reg.treasurerVerification.unitId || reg.unitId).trim();
      if (!regUnitIds.includes(unitId) || !canTeacherAccessPpdb(db, user, unitId, 'Verifikator')) {
        res.status(403).json({ error: 'Unit verifikasi tidak sesuai dengan hak akses Anda.' });
        return;
      }

      let verifiedBy = String(req.body?.verifiedByName || '').trim().slice(0, 120) || user.fullName;
      const verifierMemberId = req.body?.verifierMemberId
        ? String(req.body.verifierMemberId).trim()
        : '';
      if (verifierMemberId) {
        const matchedTeacher = (db.teachers || []).find(
          (t) => t.unitId === unitId && t.id === verifierMemberId
        );
        const matchedMember = (db.members || []).find(
          (m) => m.unitId === unitId && m.id === verifierMemberId
        );
        if (!matchedTeacher && !matchedMember) {
          res.status(400).json({ error: 'Personel Tim Verifikasi PPDB tidak ditemukan di unit ini.' });
          return;
        }
        verifiedBy = matchedTeacher ? matchedTeacher.fullName : matchedMember!.fullName;
      }
      const notes = String(req.body?.notes || '').trim().slice(0, 300);

      const nextStatus: PpdbRegistrationStatus =
        reg.status === 'Diterima' ? 'Diterima' : 'Terverifikasi';

      regs[idx] = {
        ...reg,
        teamVerification: {
          verified: true,
          verifiedAt: new Date().toISOString(),
          verifiedBy,
          verifierMemberId: verifierMemberId || undefined,
          unitId,
          notes: notes || undefined,
        },
        status: nextStatus,
      };
      db.ppdbRegistrations = regs;
      saveDb(db);
      res.json({
        registration: stripDocumentStorageNames([regs[idx]])[0],
        db: sanitizeDbForUser(db, user),
      });
    }
  );

  app.put('/api/ppdb/registrations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const regs = db.ppdbRegistrations || [];
    const idx = regs.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
      return;
    }
    const existingReg = regs[idx];
    if (!canAccessAnyUnit(user, getRecordUnitIds(existingReg))) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah status pendaftar unit lain.' });
      return;
    }
    const allowedStatuses: PpdbRegistrationStatus[] = [
      'Menunggu Verifikasi',
      'Terverifikasi Bendahara',
      'Kwitansi Dicetak',
      'Terverifikasi',
      'Diterima',
      'Ditolak',
    ];
    const nextStatus = req.body?.status as PpdbRegistrationStatus;
    if (!allowedStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Status pendaftaran tidak valid.' });
      return;
    }

    if (
      (nextStatus === 'Terverifikasi Bendahara' ||
        nextStatus === 'Kwitansi Dicetak' ||
        nextStatus === 'Terverifikasi' ||
        nextStatus === 'Diterima') &&
      !existingReg.treasurerVerification?.verified
    ) {
      res.status(400).json({
        error: 'Pendaftar harus diverifikasi oleh Bendahara PPDB unit terlebih dahulu.',
      });
      return;
    }
    if (
      (nextStatus === 'Kwitansi Dicetak' || nextStatus === 'Terverifikasi' || nextStatus === 'Diterima') &&
      !existingReg.treasurerVerification?.receiptPrintedAt
    ) {
      res.status(400).json({
        error: 'Kwitansi pembayaran harus dicetak terlebih dahulu sebelum status dilanjutkan.',
      });
      return;
    }
    if ((nextStatus === 'Terverifikasi' || nextStatus === 'Diterima') && !existingReg.teamVerification?.verified) {
      res.status(400).json({
        error: 'Pendaftar harus diverifikasi oleh Tim Verifikasi PPDB unit setelah kwitansi dicetak.',
      });
      return;
    }

    regs[idx] = { ...existingReg, status: nextStatus };
    db.ppdbRegistrations = regs;
    saveDb(db);
    res.json({
      registration: stripDocumentStorageNames([regs[idx]])[0],
      db: sanitizeDbForUser(db, user),
    });
  });

  app.post('/api/ppdb/registrations/:id/enroll', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const regs = db.ppdbRegistrations || [];
    const idx = regs.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
      return;
    }
    const reg = regs[idx];
    const regUnitIds = getRecordUnitIds(reg);
    if (!canAccessAnyUnit(user, regUnitIds)) {
      res.status(403).json({ error: 'Akses ditolak untuk menerima pendaftar unit lain.' });
      return;
    }
    if (
      !reg.treasurerVerification?.verified ||
      !reg.treasurerVerification?.receiptPrintedAt ||
      !reg.teamVerification?.verified
    ) {
      res.status(400).json({
        error:
          'Pendaftar belum menyelesaikan alur verifikasi PPDB (Verifikasi Bendahara -> Cetak Kwitansi -> Tim Verifikasi PPDB Unit).',
      });
      return;
    }

    const requestedUnitId = req.body?.unitId ? String(req.body.unitId).trim() : '';
    let targetUnitIdsToEnroll: string[] = [];
    if (requestedUnitId) {
      if (!regUnitIds.includes(requestedUnitId) || !canAccessUnit(user, requestedUnitId)) {
        res.status(403).json({ error: 'Unit tujuan pendaftaran tidak sesuai hak akses Anda.' });
        return;
      }
      targetUnitIdsToEnroll = [requestedUnitId];
    } else if (user.role === 'PENGURUS_YAYASAN') {
      targetUnitIdsToEnroll = regUnitIds;
    } else {
      targetUnitIdsToEnroll = regUnitIds.filter((uid) => canAccessUnit(user, uid));
    }

    const existingEnrolledUnitIds = Array.isArray(reg.enrolledUnitIds)
      ? reg.enrolledUnitIds
      : reg.enrolledStudentId
        ? [reg.unitId]
        : [];
    const alreadyStudent = reg.enrolledStudentId
      ? db.students.find((s) => s.id === reg.enrolledStudentId)
      : undefined;

    if (
      alreadyStudent &&
      targetUnitIdsToEnroll.every((uid) => existingEnrolledUnitIds.includes(uid))
    ) {
      res.status(400).json({
        error: 'Pendaftar ini sudah tercatat ke dalam Data Siswa untuk unit yang dipilih.',
      });
      return;
    }

    const mergedEnrolledUnits = Array.from(
      new Set([...existingEnrolledUnitIds, ...targetUnitIdsToEnroll])
    );

    let studentRecord: StudentRecord;
    if (alreadyStudent) {
      const mergedStudentUnits = Array.from(
        new Set([...getRecordUnitIds(alreadyStudent), ...targetUnitIdsToEnroll])
      );
      const stuIdx = db.students.findIndex((s) => s.id === alreadyStudent.id);
      db.students[stuIdx] = {
        ...alreadyStudent,
        unitId: mergedStudentUnits[0],
        unitIds: mergedStudentUnits,
      };
      studentRecord = db.students[stuIdx];
    } else {
      const primaryUnit = db.units.find((u) => u.id === mergedEnrolledUnits[0]);
      const codePrefix = (primaryUnit?.code || 'YCN').split('-').pop() || 'STU';
      const year = new Date().getFullYear();
      studentRecord = {
        id: makeId('stu'),
        nis: `${codePrefix}-${year}-${String(db.students.length + 101)}`,
        fullName: reg.fullName,
        unitId: mergedEnrolledUnits[0],
        unitIds: mergedEnrolledUnits,
        gradeLevel: reg.targetProgram || primaryUnit?.unitType || 'Siswa Baru',
        guardianName: reg.guardianName,
        guardianPhone: reg.guardianPhone,
        scholarshipStatus: 'Reguler',
        status: 'Aktif',
        enrollmentYear: year,
      };
      db.students.unshift(studentRecord);
    }

    regs[idx] = {
      ...reg,
      status: 'Diterima',
      enrolledStudentId: studentRecord.id,
      enrolledUnitIds: mergedEnrolledUnits,
    };
    db.ppdbRegistrations = regs;
    saveDb(db);
    res.status(201).json({
      student: studentRecord,
      registration: regs[idx],
      db: sanitizeDbForUser(db, user),
    });
  });

  app.get(
    '/api/ppdb/registrations/:regId/documents/:docId',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const { regId, docId } = req.params;
      const reg = (db.ppdbRegistrations || []).find((r) => r.id === regId);
      if (!reg) {
        res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
        return;
      }
      if (!getRecordUnitIds(reg).some((uid) => canTeacherAccessPpdb(db, user, uid, 'any'))) {
        res.status(403).json({ error: 'Akses ditolak untuk membuka dokumen pendaftar unit lain.' });
        return;
      }
      const doc = (reg.documents || []).find((d) => d.id === docId);
      if (!doc || !doc.storedName) {
        res.status(404).json({ error: 'Dokumen pendaftar tidak ditemukan.' });
        return;
      }
      const filePath = resolvePpdbUploadPath(doc.storedName);
      if (!filePath || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Berkas dokumen tidak tersedia di server.' });
        return;
      }
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${encodeURIComponent(doc.fileName)}"`
      );
      res.sendFile(filePath);
    }
  );

  app.delete('/api/ppdb/registrations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = ensureDb();
    const { id } = req.params;
    const regs = db.ppdbRegistrations || [];
    const existing = regs.find((r) => r.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Data pendaftar PPDB tidak ditemukan.' });
      return;
    }
    if (!canAccessAnyUnit(user, getRecordUnitIds(existing))) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus pendaftar unit lain.' });
      return;
    }
    deleteStoredPpdbFiles(existing.documents);
    db.ppdbRegistrations = regs.filter((r) => r.id !== id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // ==========================================
  // GITHUB APPLICATION UPDATE ROUTES (YAYASAN ADMIN ONLY)
  // ==========================================
  app.get(
    '/api/system/update-status',
    requireAuth,
    requireFoundationAdmin,
    async (_req: AuthenticatedRequest, res) => {
      const cfg = ensureUpdateConfig();
      const status = await buildAppUpdateStatus(cfg);
      res.json(status);
    }
  );

  app.put(
    '/api/system/update-config',
    requireAuth,
    requireFoundationAdmin,
    async (req: AuthenticatedRequest, res) => {
      const rawRepo = String(req.body?.repoUrl || '').trim();
      const rawBranch = String(req.body?.branch || 'main').trim();
      const autoBuildAfterUpdate =
        typeof req.body?.autoBuildAfterUpdate === 'boolean'
          ? req.body.autoBuildAfterUpdate
          : true;

      const parsedRepo = parseGitHubRepoInput(rawRepo);
      if (!parsedRepo) {
        res.status(400).json({
          error:
            'URL repositori GitHub tidak valid. Gunakan format https://github.com/pemilik/repositori atau pemilik/repositori.',
        });
        return;
      }

      const validBranch = validateBranchName(rawBranch);
      if (!validBranch) {
        res.status(400).json({
          error: 'Nama branch tidak valid. Gunakan huruf, angka, titik, garis miring, atau strip.',
        });
        return;
      }

      const cfg = ensureUpdateConfig();
      const repoChanged =
        cfg.repoUrl !== parsedRepo.repoUrl || cfg.branch !== validBranch;
      const nextCfg: StoredUpdateConfig = {
        ...cfg,
        repoUrl: parsedRepo.repoUrl,
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        branch: validBranch,
        autoBuildAfterUpdate,
        lastCheckedAt: repoChanged ? null : cfg.lastCheckedAt,
        lastRemoteCommit: repoChanged ? null : cfg.lastRemoteCommit,
      };
      saveUpdateConfig(nextCfg);
      const status = await buildAppUpdateStatus(nextCfg);
      res.json(status);
    }
  );

  app.post(
    '/api/system/check-update',
    requireAuth,
    requireFoundationAdmin,
    async (req: AuthenticatedRequest, res) => {
      const cfg = ensureUpdateConfig();
      const rawRepo =
        req.body?.repoUrl !== undefined ? String(req.body.repoUrl).trim() : cfg.repoUrl;
      const rawBranch =
        req.body?.branch !== undefined ? String(req.body.branch).trim() : cfg.branch;

      const parsedRepo = parseGitHubRepoInput(rawRepo);
      if (!parsedRepo) {
        res.status(400).json({
          error:
            'Konfigurasikan URL repositori GitHub yang valid terlebih dahulu (contoh: https://github.com/pemilik/repositori).',
        });
        return;
      }

      const validBranch = validateBranchName(rawBranch || 'main');
      if (!validBranch) {
        res.status(400).json({ error: 'Nama branch GitHub tidak valid.' });
        return;
      }

      try {
        const latestCommit = await fetchLatestGitHubCommit(
          parsedRepo.owner,
          parsedRepo.repo,
          validBranch
        );
        const nextCfg: StoredUpdateConfig = {
          ...cfg,
          repoUrl: parsedRepo.repoUrl,
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          branch: validBranch,
          lastCheckedAt: new Date().toISOString(),
          lastRemoteCommit: latestCommit,
        };
        saveUpdateConfig(nextCfg);
        const status = await buildAppUpdateStatus(nextCfg);
        res.json(status);
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Gagal memeriksa pembaruan dari GitHub.',
        });
      }
    }
  );

  app.post(
    '/api/system/apply-update',
    requireAuth,
    requireFoundationAdmin,
    async (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const cfg = ensureUpdateConfig();
      const rawRepo =
        req.body?.repoUrl !== undefined ? String(req.body.repoUrl).trim() : cfg.repoUrl;
      const rawBranch =
        req.body?.branch !== undefined ? String(req.body.branch).trim() : cfg.branch;
      const autoBuildAfterUpdate =
        typeof req.body?.autoBuildAfterUpdate === 'boolean'
          ? req.body.autoBuildAfterUpdate
          : cfg.autoBuildAfterUpdate;

      const parsedRepo = parseGitHubRepoInput(rawRepo);
      if (!parsedRepo) {
        res.status(400).json({
          error: 'URL repositori GitHub tidak valid atau belum dikonfigurasi.',
        });
        return;
      }
      const validBranch = validateBranchName(rawBranch || 'main');
      if (!validBranch) {
        res.status(400).json({ error: 'Nama branch GitHub tidak valid.' });
        return;
      }

      const appRoot = path.resolve(process.cwd());
      const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ycn-github-update-'));

      try {
        const latestCommit = await fetchLatestGitHubCommit(
          parsedRepo.owner,
          parsedRepo.repo,
          validBranch
        );

        const safeGitEnv = buildSafeGitEnv();
        await execFileAsync(
          'git',
          ['clone', '--depth', '1', '--branch', validBranch, '--', parsedRepo.cloneUrl, stagingDir],
          {
            env: safeGitEnv,
            timeout: 90000,
          }
        );

        const stagedPkgPath = path.join(stagingDir, 'package.json');
        if (!fs.existsSync(stagedPkgPath)) {
          res.status(400).json({
            error:
              'Repositori GitHub yang dipilih tidak memiliki package.json di direktori utama sehingga pembaruan dibatalkan.',
          });
          return;
        }

        let dependenciesChanged = false;
        try {
          const currentPkg = JSON.parse(
            fs.readFileSync(path.join(appRoot, 'package.json'), 'utf-8')
          ) as { dependencies?: Record<string, string> };
          const stagedPkg = JSON.parse(fs.readFileSync(stagedPkgPath, 'utf-8')) as {
            dependencies?: Record<string, string>;
          };
          dependenciesChanged =
            JSON.stringify(currentPkg.dependencies || {}) !==
            JSON.stringify(stagedPkg.dependencies || {});
        } catch {
          dependenciesChanged = false;
        }

        // Save automatic safety snapshot on server before syncing application code
        try {
          createServerBackupSnapshot({
            createdBy: user.fullName,
            kind: 'pre-update',
            label: `Snapshot otomatis sebelum update (${latestCommit.shortSha})`,
          });
        } catch {
          // Non-fatal if snapshot write skips, protected data directory is still preserved
        }

        const filesUpdated = syncDirectorySafe(stagingDir, appRoot);

        // If the deployment directory itself is a git repository, try fast-forwarding metadata safely
        if (fs.existsSync(path.join(appRoot, '.git'))) {
          try {
            await execFileAsync(
              'git',
              ['fetch', '--depth', '1', '--', parsedRepo.cloneUrl, validBranch],
              { cwd: appRoot, env: safeGitEnv, timeout: 45000 }
            );
            await execFileAsync('git', ['merge', '--ff-only', 'FETCH_HEAD'], {
              cwd: appRoot,
              env: safeGitEnv,
              timeout: 30000,
            });
          } catch {
            // Staged source files are already synchronized cleanly above
          }
        }

        let buildExecuted = false;
        let buildSuccess = true;
        let buildNote = '';
        if (autoBuildAfterUpdate) {
          buildExecuted = true;
          try {
            await execFileAsync('npm', ['run', 'build'], {
              cwd: appRoot,
              timeout: 120000,
            });
          } catch {
            buildSuccess = false;
            buildNote = 'File diperbarui, namun build ulang perlu dijalankan manual.';
          }
        }

        const entry: UpdateHistoryEntry = {
          id: makeId('upd'),
          appliedAt: new Date().toISOString(),
          appliedBy: user.fullName,
          repoUrl: parsedRepo.repoUrl,
          branch: validBranch,
          commitSha: latestCommit.sha,
          shortSha: latestCommit.shortSha,
          commitMessage: latestCommit.message,
          filesUpdated,
          buildExecuted,
          buildSuccess,
          dependenciesChanged,
          notes:
            buildNote ||
            (dependenciesChanged
              ? 'Pembaruan berhasil; terdapat perubahan dependensi (disarankan jalankan npm install & restart server).'
              : 'Pembaruan kode aplikasi berhasil diterapkan dan data yayasan tetap terjaga.'),
        };

        const nextCfg: StoredUpdateConfig = {
          repoUrl: parsedRepo.repoUrl,
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          branch: validBranch,
          autoBuildAfterUpdate,
          localCommitSha: latestCommit.sha,
          lastCheckedAt: new Date().toISOString(),
          lastRemoteCommit: latestCommit,
          history: [entry, ...cfg.history].slice(0, 15),
        };
        saveUpdateConfig(nextCfg);

        const status = await buildAppUpdateStatus(nextCfg);
        res.json({ status, result: entry });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Gagal mengunduh atau menerapkan pembaruan dari GitHub.',
        });
      } finally {
        try {
          fs.rmSync(stagingDir, { recursive: true, force: true });
        } catch {
          // Ignore temporary cleanup failure
        }
      }
    }
  );

  // ==========================================
  // SYSTEM BACKUP & RESTORE ROUTES (YAYASAN ADMIN ONLY)
  // ==========================================
  app.get(
    '/api/system/backups',
    requireAuth,
    requireFoundationAdmin,
    (_req: AuthenticatedRequest, res) => {
      try {
        const snapshots = listServerBackupSnapshots();
        res.json(snapshots);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memuat daftar snapshot backup.',
        });
      }
    }
  );

  app.post(
    '/api/system/backups',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const user = req.user!;
        const rawLabel =
          typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 100) : '';
        const snapshot = createServerBackupSnapshot({
          createdBy: user.fullName,
          kind: 'manual',
          label: rawLabel || 'Snapshot Manual Pengurus Yayasan',
        });
        res.status(201).json(snapshot);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal membuat snapshot backup di server.',
        });
      }
    }
  );

  app.get(
    '/api/system/backup/download',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const user = req.user!;
        const { gzipBuffer } = buildBackupBuffer({
          exportedBy: user.fullName,
          kind: 'manual',
          label: 'Unduhan Backup Langsung',
        });
        const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const fileName = `yayasan-backup-${datePart}.ycnbackup.gz`;
        res.setHeader('Content-Type', 'application/gzip');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.send(gzipBuffer);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal membuat file unduhan backup.',
        });
      }
    }
  );

  app.get(
    '/api/system/backups/:fileName/download',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      const fileName = String(req.params.fileName || '');
      const target = resolveBackupFilePath(fileName);
      if (!target || !fs.existsSync(target)) {
        res.status(404).json({ error: 'Berkas snapshot backup tidak ditemukan.' });
        return;
      }
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.sendFile(target);
    }
  );

  app.delete(
    '/api/system/backups/:fileName',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      const fileName = String(req.params.fileName || '');
      const target = resolveBackupFilePath(fileName);
      if (!target || !fs.existsSync(target)) {
        res.status(404).json({ error: 'Berkas snapshot backup tidak ditemukan.' });
        return;
      }
      try {
        fs.unlinkSync(target);
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus berkas snapshot backup.' });
      }
    }
  );

  app.post(
    '/api/system/restore/preview',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const rawBuf = Buffer.isBuffer(req.body)
          ? req.body
          : typeof req.body === 'object' && req.body !== null
            ? Buffer.from(JSON.stringify(req.body), 'utf-8')
            : Buffer.alloc(0);
        const { preview } = parseAndValidateBackupBuffer(rawBuf);
        res.json(preview);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Berkas backup tidak valid.',
        });
      }
    }
  );

  app.post(
    '/api/system/restore',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      try {
        const user = req.user!;
        const rawBuf = Buffer.isBuffer(req.body)
          ? req.body
          : typeof req.body === 'object' && req.body !== null
            ? Buffer.from(JSON.stringify(req.body), 'utf-8')
            : Buffer.alloc(0);
        const { envelope, preview } = parseAndValidateBackupBuffer(rawBuf);
        const restoreAuthAccounts = req.query.restoreAuthAccounts !== '0';
        const restoreInquiries = req.query.restoreInquiries !== '0';
        const restoreUpdateConfig = req.query.restoreUpdateConfig === '1';

        const result = applyValidatedBackupRestore(
          envelope,
          preview,
          { restoreAuthAccounts, restoreInquiries, restoreUpdateConfig },
          user.fullName
        );
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memulihkan data dari berkas backup.',
        });
      }
    }
  );

  app.post(
    '/api/system/backups/:fileName/restore',
    requireAuth,
    requireFoundationAdmin,
    (req: AuthenticatedRequest, res) => {
      const fileName = String(req.params.fileName || '');
      const target = resolveBackupFilePath(fileName);
      if (!target || !fs.existsSync(target)) {
        res.status(404).json({ error: 'Berkas snapshot backup tidak ditemukan.' });
        return;
      }
      try {
        const user = req.user!;
        const rawBuf = fs.readFileSync(target);
        const { envelope, preview } = parseAndValidateBackupBuffer(rawBuf);
        const restoreAuthAccounts = req.body?.restoreAuthAccounts !== false;
        const restoreInquiries = req.body?.restoreInquiries !== false;
        const restoreUpdateConfig = req.body?.restoreUpdateConfig === true;

        const result = applyValidatedBackupRestore(
          envelope,
          preview,
          { restoreAuthAccounts, restoreInquiries, restoreUpdateConfig },
          user.fullName
        );
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memulihkan data dari snapshot.',
        });
      }
    }
  );

  // ==========================================
  // STUDENT BARCODE ATTENDANCE & WHATSAPP BOT ROUTES
  // ==========================================
  function getJakartaClockParts(date = new Date()): {
    sessionDate: string;
    timeHHMM: string;
    dayName: DayOfWeek;
    displayDate: string;
  } {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    const weekdayShort = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
    }).format(date);
    const weekdayMap: Record<string, DayOfWeek> = {
      Mon: 'Senin',
      Tue: 'Selasa',
      Wed: 'Rabu',
      Thu: 'Kamis',
      Fri: 'Jumat',
      Sat: 'Sabtu',
      Sun: 'Minggu',
    };
    const displayDate = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);

    return {
      sessionDate: dateParts,
      timeHHMM: timeParts,
      dayName: weekdayMap[weekdayShort] || 'Senin',
      displayDate,
    };
  }

  function resolveUnitWaConfig(db: FoundationDatabase, unitId: string): WhatsAppUnitConfig {
    const existing = (db.whatsappUnitConfigs || []).find((c) => c.unitId === unitId);
    if (existing) {
      return {
        unitId: existing.unitId,
        enabled: Boolean(existing.enabled),
        senderUnitId:
          existing.senderUnitId && db.units.some((u) => u.id === existing.senderUnitId)
            ? existing.senderUnitId
            : unitId,
        messageTemplate: existing.messageTemplate?.trim() || DEFAULT_WHATSAPP_TEMPLATE,
        preventDuplicateMinutes:
          typeof existing.preventDuplicateMinutes === 'number' && existing.preventDuplicateMinutes >= 0
            ? existing.preventDuplicateMinutes
            : 30,
        updatedAt: existing.updatedAt,
      };
    }
    return {
      unitId,
      enabled: false,
      senderUnitId: unitId,
      messageTemplate: DEFAULT_WHATSAPP_TEMPLATE,
      preventDuplicateMinutes: 30,
    };
  }

  function renderWhatsAppTemplate(
    template: string,
    vars: {
      wali: string;
      namaSiswa: string;
      nis: string;
      unit: string;
      guru: string;
      mapel: string;
      kelas: string;
      tanggal: string;
      waktu: string;
    }
  ): string {
    return template
      .replace(/\{wali\}/gi, vars.wali)
      .replace(/\{nama_siswa\}/gi, vars.namaSiswa)
      .replace(/\{nis\}/gi, vars.nis)
      .replace(/\{unit\}/gi, vars.unit)
      .replace(/\{guru\}/gi, vars.guru)
      .replace(/\{mapel\}/gi, vars.mapel)
      .replace(/\{kelas\}/gi, vars.kelas)
      .replace(/\{tanggal\}/gi, vars.tanggal)
      .replace(/\{waktu\}/gi, vars.waktu);
  }

  function findStudentByBarcodeInUnit(
    db: FoundationDatabase,
    unitId: string,
    rawBarcode: string
  ): StudentRecord | undefined {
    const cleaned = String(rawBarcode || '').trim();
    if (!cleaned) return undefined;
    const stripped = cleaned.replace(/^SISWA[:\-]/i, '').trim().toLowerCase();
    const cleanedLower = cleaned.toLowerCase();
    return (db.students || []).find((stu) => {
      const unitIds = getRecordUnitIds(stu);
      if (!unitIds.includes(unitId)) return false;
      return (
        stu.nis.trim().toLowerCase() === cleanedLower ||
        stu.nis.trim().toLowerCase() === stripped ||
        stu.id.trim().toLowerCase() === cleanedLower ||
        stu.id.trim().toLowerCase() === stripped
      );
    });
  }

  app.post('/api/attendance/scan', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as {
      unitId?: string;
      barcode?: string;
      teacherId?: string;
      scheduleId?: string;
      subjectId?: string;
      subjectName?: string;
      className?: string;
      forceResend?: boolean;
    };

    const unitId = String(body.unitId || '').trim();
    const barcode = String(body.barcode || '').trim();
    if (!unitId || !barcode) {
      res.status(400).json({ error: 'Unit dan kode barcode kartu siswa wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mencatat absensi pada unit ini.' });
      return;
    }

    const db = ensureDb();
    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }

    const student = findStudentByBarcodeInUnit(db, unitId, barcode);
    if (!student) {
      res.status(404).json({
        error: `Kartu siswa dengan barcode "${barcode}" tidak ditemukan di unit ${unit.name}.`,
      });
      return;
    }

    let resolvedTeacher: TeacherRecord | undefined;
    if (user.role === 'GURU') {
      resolvedTeacher =
        (user.teacherId
          ? db.teachers.find((t) => t.id === user.teacherId && t.unitId === unitId)
          : undefined) ||
        db.teachers.find(
          (t) =>
            t.unitId === unitId &&
            t.email.trim().toLowerCase() === user.email.trim().toLowerCase()
        );
    } else if (body.teacherId) {
      resolvedTeacher = db.teachers.find(
        (t) => t.id === body.teacherId && t.unitId === unitId
      );
    }
    if (!resolvedTeacher && body.teacherId && user.role !== 'GURU') {
      res.status(400).json({ error: 'Guru pengajar yang dipilih tidak terdaftar pada unit ini.' });
      return;
    }
    if (!resolvedTeacher) {
      resolvedTeacher = db.teachers.find((t) => t.unitId === unitId);
    }

    const teacherName = resolvedTeacher?.fullName || user.fullName;
    const clock = getJakartaClockParts();

    let resolvedSchedule: ScheduleEntry | undefined;
    if (body.scheduleId) {
      resolvedSchedule = (db.schedules || []).find(
        (sch) => sch.id === body.scheduleId && sch.unitId === unitId
      );
    } else if (resolvedTeacher) {
      const unitActiveYearIds = new Set(
        (db.academicYears || [])
          .filter((ay) => ay.unitId === unitId && ay.status === 'Aktif')
          .map((ay) => ay.id)
      );
      resolvedSchedule = (db.schedules || []).find(
        (sch) =>
          sch.unitId === unitId &&
          sch.teacherId === resolvedTeacher!.id &&
          sch.day === clock.dayName &&
          (unitActiveYearIds.size === 0 || unitActiveYearIds.has(sch.academicYearId)) &&
          clock.timeHHMM >= sch.startTime &&
          clock.timeHHMM <= sch.endTime
      );
    }

    const resolvedSubjectObj =
      (resolvedSchedule
        ? (db.subjects || []).find((s) => s.id === resolvedSchedule!.subjectId)
        : undefined) ||
      (body.subjectId
        ? (db.subjects || []).find((s) => s.id === body.subjectId && s.unitId === unitId)
        : undefined);

    const subjectName =
      String(body.subjectName || '').trim() ||
      resolvedSubjectObj?.name ||
      resolvedTeacher?.subject ||
      'Kegiatan Belajar Mengajar';
    const className =
      String(body.className || '').trim() ||
      resolvedSchedule?.className ||
      student.gradeLevel ||
      '-';

    const waConfig = resolveUnitWaConfig(db, unitId);
    const preventMins = waConfig.preventDuplicateMinutes;
    if (!body.forceResend && preventMins > 0) {
      const cutoffMs = Date.now() - preventMins * 60 * 1000;
      const existingRecent = (db.attendanceLogs || []).find(
        (log) =>
          log.unitId === unitId &&
          log.studentId === student.id &&
          log.sessionDate === clock.sessionDate &&
          log.subjectName.toLowerCase() === subjectName.toLowerCase() &&
          new Date(log.scannedAt).getTime() >= cutoffMs
      );
      if (existingRecent) {
        res.json({
          ok: true,
          duplicate: true,
          record: existingRecent,
          db: sanitizeDbForUser(db, user),
        });
        return;
      }
    }

    const renderedMessage = renderWhatsAppTemplate(waConfig.messageTemplate, {
      wali: student.guardianName || 'Orang Tua/Wali',
      namaSiswa: student.fullName,
      nis: student.nis,
      unit: unit.name,
      guru: teacherName,
      mapel: subjectName,
      kelas: className,
      tanggal: clock.displayDate,
      waktu: clock.timeHHMM,
    });

    let whatsappStatus: AttendanceRecord['whatsappStatus'] = 'Bot Nonaktif';
    let whatsappTargetPhone: string | undefined = student.guardianPhone || undefined;
    let whatsappError: string | undefined;

    if (waConfig.enabled) {
      const sendResult = await sendWhatsAppFromUnitBot(
        waConfig.senderUnitId,
        student.guardianPhone,
        renderedMessage
      );
      if (sendResult.ok) {
        whatsappStatus = 'Terkirim';
        whatsappTargetPhone = sendResult.normalizedPhone;
      } else if (!sendResult.normalizedPhone) {
        whatsappStatus = 'Nomor Tidak Valid';
        whatsappError = sendResult.error;
      } else {
        whatsappStatus = 'Gagal';
        whatsappTargetPhone = sendResult.normalizedPhone;
        whatsappError = sendResult.error;
      }
    }

    const newRecord: AttendanceRecord = {
      id: makeId('att'),
      unitId,
      studentId: student.id,
      studentNis: student.nis,
      studentName: student.fullName,
      barcodeScanned: barcode,
      teacherId: resolvedTeacher?.id,
      teacherName,
      subjectId: resolvedSubjectObj?.id,
      subjectName,
      scheduleId: resolvedSchedule?.id,
      className,
      sessionDate: clock.sessionDate,
      scannedAt: new Date().toISOString(),
      whatsappStatus,
      whatsappTargetPhone,
      whatsappSenderUnitId: waConfig.senderUnitId,
      whatsappMessagePreview: renderedMessage,
      whatsappError,
    };

    db.attendanceLogs = [newRecord, ...(db.attendanceLogs || [])].slice(0, 1500);
    saveDb(db);
    res.status(201).json({
      ok: true,
      duplicate: false,
      record: newRecord,
      db: sanitizeDbForUser(db, user),
    });
  });

  app.post(
    '/api/attendance/:id/resend-whatsapp',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const db = ensureDb();
      const idx = (db.attendanceLogs || []).findIndex((r) => r.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Catatan absensi tidak ditemukan.' });
        return;
      }
      const existing = db.attendanceLogs![idx];
      if (!canAccessUnit(user, existing.unitId)) {
        res.status(403).json({ error: 'Akses ditolak untuk mengirim ulang pesan absensi unit lain.' });
        return;
      }

      const student = db.students.find((s) => s.id === existing.studentId);
      const unit = db.units.find((u) => u.id === existing.unitId);
      const waConfig = resolveUnitWaConfig(db, existing.unitId);
      const clock = getJakartaClockParts(new Date(existing.scannedAt));
      const message =
        existing.whatsappMessagePreview ||
        renderWhatsAppTemplate(waConfig.messageTemplate, {
          wali: student?.guardianName || 'Orang Tua/Wali',
          namaSiswa: existing.studentName,
          nis: existing.studentNis,
          unit: unit?.name || existing.unitId,
          guru: existing.teacherName,
          mapel: existing.subjectName,
          kelas: existing.className || '-',
          tanggal: clock.displayDate,
          waktu: clock.timeHHMM,
        });

      const phone = student?.guardianPhone || existing.whatsappTargetPhone || '';
      const sendResult = await sendWhatsAppFromUnitBot(waConfig.senderUnitId, phone, message);

      db.attendanceLogs![idx] = {
        ...existing,
        whatsappStatus: sendResult.ok
          ? 'Terkirim'
          : !sendResult.normalizedPhone
            ? 'Nomor Tidak Valid'
            : 'Gagal',
        whatsappTargetPhone: sendResult.normalizedPhone || existing.whatsappTargetPhone,
        whatsappSenderUnitId: waConfig.senderUnitId,
        whatsappMessagePreview: message,
        whatsappError: sendResult.ok ? undefined : sendResult.error,
      };
      saveDb(db);
      res.json({
        ok: sendResult.ok,
        record: db.attendanceLogs![idx],
        db: sanitizeDbForUser(db, user),
      });
    }
  );

  app.delete('/api/attendance/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({ error: 'Hanya pengurus unit atau yayasan yang dapat menghapus log absensi.' });
      return;
    }
    const db = ensureDb();
    const existing = (db.attendanceLogs || []).find((r) => r.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Catatan absensi tidak ditemukan.' });
      return;
    }
    if (!canAccessUnit(user, existing.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghapus log absensi unit lain.' });
      return;
    }
    db.attendanceLogs = (db.attendanceLogs || []).filter((r) => r.id !== req.params.id);
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  app.get('/api/whatsapp/:unitId/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { unitId } = req.params;
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk melihat status bot WhatsApp unit lain.' });
      return;
    }
    const db = ensureDb();
    const unitExists = db.units.some((u) => u.id === unitId);
    if (!unitExists) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    const allBots = getAllConnectedBotStatuses();
    const status = getUnitBotStatus(unitId);
    res.json({
      status,
      allBots,
      unitLabels: db.units.map((u) => ({ id: u.id, code: u.code, name: u.name, category: u.category })),
    });
  });

  app.put('/api/whatsapp/:unitId/config', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { unitId } = req.params;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({
        error: 'Hanya Pengurus Unit atau Pengurus Yayasan yang dapat mengatur bot WhatsApp unit.',
      });
      return;
    }
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah pengaturan WhatsApp unit lain.' });
      return;
    }
    const db = ensureDb();
    if (!db.units.some((u) => u.id === unitId)) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    const body = req.body as Partial<WhatsAppUnitConfig>;
    const senderUnitId = String(body.senderUnitId || unitId).trim();
    if (!db.units.some((u) => u.id === senderUnitId)) {
      res.status(400).json({ error: 'Unit pengirim pesan WhatsApp tidak ditemukan.' });
      return;
    }

    const template = String(body.messageTemplate || DEFAULT_WHATSAPP_TEMPLATE).trim();
    if (!template || template.length > 1500) {
      res.status(400).json({ error: 'Template pesan WhatsApp wajib diisi (maksimal 1500 karakter).' });
      return;
    }

    const nextCfg: WhatsAppUnitConfig = {
      unitId,
      enabled: Boolean(body.enabled),
      senderUnitId,
      messageTemplate: template,
      preventDuplicateMinutes: Math.min(
        480,
        Math.max(0, Number.isFinite(Number(body.preventDuplicateMinutes)) ? Number(body.preventDuplicateMinutes) : 30)
      ),
      updatedAt: new Date().toISOString(),
    };

    const list = db.whatsappUnitConfigs || [];
    const idx = list.findIndex((c) => c.unitId === unitId);
    if (idx === -1) {
      list.push(nextCfg);
    } else {
      list[idx] = nextCfg;
    }
    db.whatsappUnitConfigs = list;
    saveDb(db);
    res.json({ config: nextCfg, db: sanitizeDbForUser(db, user) });
  });

  app.post('/api/whatsapp/:unitId/connect', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { unitId } = req.params;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({
        error: 'Hanya Pengurus Unit atau Pengurus Yayasan yang dapat menautkan WhatsApp Web unit.',
      });
      return;
    }
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menghubungkan WhatsApp unit lain.' });
      return;
    }
    const db = ensureDb();
    if (!db.units.some((u) => u.id === unitId)) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    const status = await connectUnitBot(unitId);
    res.json({ status });
  });

  app.post('/api/whatsapp/:unitId/disconnect', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { unitId } = req.params;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({
        error: 'Hanya Pengurus Unit atau Pengurus Yayasan yang dapat memutuskan bot WhatsApp unit.',
      });
      return;
    }
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk memutuskan WhatsApp unit lain.' });
      return;
    }
    const status = await disconnectUnitBot(unitId);
    res.json({ status });
  });

  app.post('/api/whatsapp/:unitId/test', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { unitId } = req.params;
    if (user.role !== 'PENGURUS_YAYASAN' && user.role !== 'PENGURUS_UNIT') {
      res.status(403).json({
        error: 'Hanya Pengurus Unit atau Pengurus Yayasan yang dapat menguji pengiriman WhatsApp.',
      });
      return;
    }
    if (!canAccessUnit(user, unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk unit lain.' });
      return;
    }
    const db = ensureDb();
    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) {
      res.status(404).json({ error: 'Unit tidak ditemukan.' });
      return;
    }
    const body = req.body as { phone?: string; senderUnitId?: string; message?: string };
    const phone = String(body.phone || '').trim();
    const waConfig = resolveUnitWaConfig(db, unitId);
    const senderUnitId =
      body.senderUnitId && db.units.some((u) => u.id === body.senderUnitId)
        ? body.senderUnitId
        : waConfig.senderUnitId;

    const testMessage =
      String(body.message || '').trim() ||
      `[Uji Coba Bot WhatsApp]\nPesan test dari *${unit.name}* (${db.foundation.name}). Koneksi WhatsApp Web berfungsi normal.`;

    const result = await sendWhatsAppFromUnitBot(senderUnitId, phone, testMessage);
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Gagal mengirim pesan uji coba.' });
      return;
    }
    res.json({ ok: true, normalizedPhone: result.normalizedPhone });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Yayasan Cendekia Nusantara server running on http://0.0.0.0:${PORT}`);
    const bootDb = ensureDb();
    restoreSavedWhatsAppSessions(bootDb.units.map((u) => u.id));
  });
}

startServer();
