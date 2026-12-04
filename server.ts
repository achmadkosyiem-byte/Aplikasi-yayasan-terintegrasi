import { execFile } from 'child_process';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';
import { initialSeedData } from './server/seed.ts';
import type {
  AcademicCalendarEvent,
  AcademicYearRecord,
  AppUpdateStatus,
  AuthUser,
  ClassGroupRecord,
  CurriculumStandardRecord,
  DayOfWeek,
  FoundationDatabase,
  FoundationInfo,
  FoundationUnit,
  GitHubCommitSnapshot,
  PublicInquiry,
  ScheduleEntry,
  StructureLevel,
  StudentRecord,
  SubjectRecord,
  TeacherRecord,
  UnitCategory,
  UnitMember,
  UnitProgram,
  UnitTransaction,
  UpdateHistoryEntry,
  UserRole,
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
    parsed.units = parsed.units.map((u) => {
      if (u.category === 'Formal' && (!Array.isArray(u.activeScheduleDays) || u.activeScheduleDays.length === 0)) {
        mutated = true;
        return { ...u, activeScheduleDays: [...DEFAULT_FORMAL_ACTIVE_DAYS] };
      }
      return u;
    });
    if (Array.isArray(parsed.members)) {
      const teacherByNameAndUnit = new Map(
        parsed.teachers.map((t) => [`${t.unitId}::${t.fullName.toLowerCase()}`, t.id])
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
          const matchedTeacherId = teacherByNameAndUnit.get(
            `${m.unitId}::${m.fullName.toLowerCase()}`
          );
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

function sanitizeDbForUser(db: FoundationDatabase, user: AuthUser): FoundationDatabase {
  if (user.role === 'PENGURUS_YAYASAN') {
    return db;
  }
  const allowedUnits = getUserUnitIds(user);
  return {
    foundation: db.foundation,
    units: db.units.filter((u) => allowedUnits.includes(u.id)),
    programs: db.programs.filter((p) => allowedUnits.includes(p.unitId)),
    transactions: db.transactions.filter((t) => allowedUnits.includes(t.unitId)),
    members: db.members.filter((m) => allowedUnits.includes(m.unitId)),
    teachers: db.teachers.filter((t) => allowedUnits.includes(t.unitId)),
    students: db.students.filter((s) => allowedUnits.includes(s.unitId)),
    academicYears: (db.academicYears || []).filter((ay) => allowedUnits.includes(ay.unitId)),
    subjects: (db.subjects || []).filter((sub) => allowedUnits.includes(sub.unitId)),
    schedules: (db.schedules || []).filter((sch) => allowedUnits.includes(sch.unitId)),
    classGroups: (db.classGroups || []).filter((cg) => allowedUnits.includes(cg.unitId)),
    curriculumStandards: (db.curriculumStandards || []).filter((std) =>
      allowedUnits.includes(std.unitId)
    ),
    calendarEvents: (db.calendarEvents || []).filter((ev) => allowedUnits.includes(ev.unitId)),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // ==========================================
  // PUBLIC WEBSITE ENDPOINTS
  // ==========================================
  app.get('/api/public', (_req, res) => {
    const db = ensureDb();
    res.json({
      foundation: db.foundation,
      units: db.units.filter((u) => u.status !== 'Nonaktif'),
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

    const store = ensureAuthStore();
    const account = store.accounts.find((a) => a.email === email);

    if (!account || !verifyPassword(password, account.passwordSalt, account.passwordHash)) {
      res.status(401).json({
        error: 'Email atau kata sandi tidak sesuai.',
      });
      return;
    }

    const unitIds = Array.isArray(account.unitIds)
      ? account.unitIds
      : account.unitId
      ? [account.unitId]
      : [];

    const user: AuthUser = {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
      unitId: account.unitId || unitIds[0],
      unitIds,
    };
    const token = signToken(user);
    res.json({ token, user });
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
        createdAt: a.createdAt,
      }))
    );
  });

  app.post('/api/auth/users', requireAuth, requireFoundationAdmin, (req, res) => {
    const body = req.body as {
      email?: string;
      fullName?: string;
      password?: string;
      role?: UserRole;
      unitId?: string;
      unitIds?: string[];
    };
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    const password = String(body.password || '');
    const role: UserRole =
      body.role === 'PENGURUS_YAYASAN' ? 'PENGURUS_YAYASAN' : 'PENGURUS_UNIT';

    const db = ensureDb();
    const validUnitSet = new Set(db.units.map((u) => u.id));
    const requestedUnits = Array.isArray(body.unitIds)
      ? body.unitIds.filter((id) => validUnitSet.has(id))
      : body.unitId && validUnitSet.has(body.unitId)
      ? [body.unitId]
      : [];

    if (!email || !email.includes('@') || !fullName || password.length < 6) {
      res.status(400).json({
        error: 'Email valid, nama lengkap, dan kata sandi minimal 6 karakter wajib diisi.',
      });
      return;
    }

    if (role === 'PENGURUS_UNIT' && requestedUnits.length === 0) {
      res.status(400).json({ error: 'Minimal 1 unit penempatan wajib dipilih untuk Pengurus Unit.' });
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
      unitId: role === 'PENGURUS_UNIT' ? requestedUnits[0] : undefined,
      unitIds: role === 'PENGURUS_UNIT' ? requestedUnits : undefined,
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

  app.put('/api/foundation', requireAuth, requireFoundationAdmin, (req, res) => {
    const db = ensureDb();
    const payload = req.body as Partial<FoundationInfo>;
    db.foundation = {
      ...db.foundation,
      ...payload,
      mission: Array.isArray(payload.mission) ? payload.mission : db.foundation.mission,
    };
    saveDb(db);
    res.json(db);
  });

  app.post('/api/units', requireAuth, requireFoundationAdmin, (req, res) => {
    const db = ensureDb();
    const body = req.body as Omit<FoundationUnit, 'id'>;
    if (!body.name || !body.code) {
      res.status(400).json({ error: 'Nama dan kode unit wajib diisi.' });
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
      headName: String(body.headName || 'Belum ditentukan').trim(),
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
    db.units[idx] = {
      ...db.units[idx],
      ...body,
      id,
      // Only Pengurus Yayasan determines Kepala Unit
      headName:
        user.role === 'PENGURUS_YAYASAN' && body.headName !== undefined
          ? String(body.headName).trim() || db.units[idx].headName
          : db.units[idx].headName,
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
    db.students = db.students.filter((s) => s.unitId !== id);
    db.academicYears = (db.academicYears || []).filter((ay) => ay.unitId !== id);
    db.subjects = (db.subjects || []).filter((sub) => sub.unitId !== id);
    db.schedules = (db.schedules || []).filter((sch) => sch.unitId !== id);
    db.classGroups = (db.classGroups || []).filter((cg) => cg.unitId !== id);
    db.curriculumStandards = (db.curriculumStandards || []).filter((std) => std.unitId !== id);
    db.calendarEvents = (db.calendarEvents || []).filter((ev) => ev.unitId !== id);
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

    let resolvedTeacher: TeacherRecord | undefined;
    if (body.teacherId) {
      resolvedTeacher = db.teachers.find((t) => t.id === body.teacherId);
      if (!resolvedTeacher || resolvedTeacher.unitId !== targetUnitId) {
        res.status(400).json({ error: 'Guru yang dipilih tidak terdaftar pada unit ini.' });
        return;
      }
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

    if (user.role === 'PENGURUS_YAYASAN' && nextLevel === 'Kepala Unit' && targetUnitId !== 'YAYASAN') {
      const unitIdx = db.units.findIndex((u) => u.id === targetUnitId);
      if (unitIdx !== -1) {
        db.units[unitIdx].headName = newMember.fullName;
      }
    }

    saveDb(db);
    res.status(201).json({ member: newMember, db: sanitizeDbForUser(db, user) });
  });

  app.put('/api/members/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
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

    let resolvedTeacher: TeacherRecord | undefined;
    if (body.teacherId) {
      resolvedTeacher = db.teachers.find((t) => t.id === body.teacherId);
      if (!resolvedTeacher || resolvedTeacher.unitId !== nextUnitId) {
        res.status(400).json({ error: 'Guru yang dipilih tidak terdaftar pada unit ini.' });
        return;
      }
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

    if (
      user.role === 'PENGURUS_YAYASAN' &&
      nextLevel === 'Kepala Unit' &&
      nextUnitId !== 'YAYASAN'
    ) {
      const unitIdx = db.units.findIndex((u) => u.id === nextUnitId);
      if (unitIdx !== -1) {
        db.units[unitIdx].headName = db.members[idx].fullName;
      }
    }

    saveDb(db);
    res.json({ member: db.members[idx], db: sanitizeDbForUser(db, user) });
  });

  app.delete('/api/members/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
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
    const body = req.body as Omit<TeacherRecord, 'id'>;
    if (!body.fullName || !body.nip || !body.unitId) {
      res.status(400).json({ error: 'NIP/NUPTK, nama lengkap guru, dan unit wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menambah data guru di unit ini.' });
      return;
    }
    const db = ensureDb();
    const newTeacher: TeacherRecord = {
      id: makeId('tchr'),
      nip: String(body.nip).trim(),
      fullName: String(body.fullName).trim(),
      unitId: body.unitId,
      subject: String(body.subject || 'Guru Kelas / Mapel').trim(),
      education: String(body.education || '').trim() || undefined,
      email: String(body.email || '').trim(),
      phone: String(body.phone || '').trim(),
      status: body.status || 'Aktif',
      joinedYear: Number(body.joinedYear) || new Date().getFullYear(),
    };
    db.teachers.unshift(newTeacher);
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
    const body = req.body as Partial<TeacherRecord>;
    const updated: TeacherRecord = {
      ...db.teachers[idx],
      ...body,
      id,
      unitId:
        body.unitId && canAccessUnit(user, body.unitId) ? body.unitId : db.teachers[idx].unitId,
      fullName: body.fullName !== undefined ? String(body.fullName).trim() : db.teachers[idx].fullName,
    };
    db.teachers[idx] = updated;
    db.members = db.members.map((m) =>
      m.teacherId === id ? { ...m, fullName: updated.fullName, email: updated.email || m.email, phone: updated.phone || m.phone } : m
    );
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
    saveDb(db);
    res.json(sanitizeDbForUser(db, user));
  });

  // ==========================================
  // STUDENT DATA ROUTES (DATA SISWA)
  // ==========================================
  app.post('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as Omit<StudentRecord, 'id'>;
    if (!body.fullName || !body.nis || !body.unitId) {
      res.status(400).json({ error: 'NIS, nama lengkap siswa, dan unit wajib diisi.' });
      return;
    }
    if (!canAccessUnit(user, body.unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk menambah data siswa di unit ini.' });
      return;
    }
    const db = ensureDb();
    const newStudent: StudentRecord = {
      id: makeId('stu'),
      nis: String(body.nis).trim(),
      fullName: String(body.fullName).trim(),
      unitId: body.unitId,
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
    if (!canAccessUnit(user, db.students[idx].unitId)) {
      res.status(403).json({ error: 'Akses ditolak untuk mengubah data siswa unit lain.' });
      return;
    }
    const body = req.body as Partial<StudentRecord>;
    db.students[idx] = {
      ...db.students[idx],
      ...body,
      id,
      unitId:
        body.unitId && canAccessUnit(user, body.unitId) ? body.unitId : db.students[idx].unitId,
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
    if (!canAccessUnit(user, existing.unitId)) {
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
    const newStd: CurriculumStandardRecord = {
      id: makeId('std'),
      unitId: body.unitId,
      academicYearId: body.academicYearId,
      subjectId: subject.id,
      kkmScore: Math.min(100, Math.max(0, Number(body.kkmScore) || 75)),
      formativeWeight: Math.min(100, Math.max(0, Number(body.formativeWeight) || 40)),
      midtermWeight: Math.min(100, Math.max(0, Number(body.midtermWeight) || 25)),
      finalWeight: Math.min(100, Math.max(0, Number(body.finalWeight) || 35)),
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
  });
}

startServer();
