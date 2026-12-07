import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import type { WhatsAppConnectionState, WhatsAppRuntimeStatus } from '../src/types/foundation.ts';

interface SilentLogger {
  level: string;
  child(obj: Record<string, unknown>): SilentLogger;
  trace(obj: unknown, msg?: string): void;
  debug(obj: unknown, msg?: string): void;
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

const silentLogger: SilentLogger = {
  level: 'silent',
  child() {
    return silentLogger;
  },
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
};

interface UnitBotSession {
  unitId: string;
  socket: WASocket | null;
  state: WhatsAppConnectionState;
  connectedPhone?: string;
  connectedName?: string;
  qrDataUrl?: string | null;
  lastError?: string | null;
  updatedAt: string;
  manualDisconnect: boolean;
  reconnectTimer?: ReturnType<typeof setTimeout>;
  connectingPromise?: Promise<WhatsAppRuntimeStatus>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const WA_SESSIONS_ROOT = path.resolve(DATA_DIR, 'whatsapp-sessions');
const sessions = new Map<string, UnitBotSession>();

function getSafeUnitSessionDir(unitId: string): string {
  const safeId = unitId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId || safeId !== unitId) {
    throw new Error('ID unit tidak valid untuk sesi WhatsApp.');
  }
  const resolved = path.resolve(WA_SESSIONS_ROOT, safeId);
  if (!resolved.startsWith(WA_SESSIONS_ROOT + path.sep)) {
    throw new Error('Lokasi penyimpanan sesi WhatsApp tidak valid.');
  }
  return resolved;
}

function ensureSessionRecord(unitId: string): UnitBotSession {
  let rec = sessions.get(unitId);
  if (!rec) {
    rec = {
      unitId,
      socket: null,
      state: 'disconnected',
      qrDataUrl: null,
      lastError: null,
      updatedAt: new Date().toISOString(),
      manualDisconnect: false,
    };
    sessions.set(unitId, rec);
  }
  return rec;
}

function extractPhoneFromJid(jid?: string | null): string | undefined {
  if (!jid) return undefined;
  const raw = jid.split('@')[0]?.split(':')[0] || '';
  const digits = raw.replace(/\D/g, '');
  return digits || undefined;
}

export function normalizeWhatsAppPhone(rawPhone: string): string | null {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith('8')) {
    normalized = `62${normalized}`;
  }
  if (normalized.length < 9 || normalized.length > 16) {
    return null;
  }
  return normalized;
}

export function getUnitBotStatus(unitId: string): WhatsAppRuntimeStatus {
  const rec = ensureSessionRecord(unitId);
  return {
    unitId: rec.unitId,
    state: rec.state,
    connectedPhone: rec.connectedPhone,
    connectedName: rec.connectedName,
    qrDataUrl: rec.qrDataUrl || null,
    lastError: rec.lastError || null,
    updatedAt: rec.updatedAt,
  };
}

export function getAllConnectedBotStatuses(): WhatsAppRuntimeStatus[] {
  return Array.from(sessions.values()).map((rec) => ({
    unitId: rec.unitId,
    state: rec.state,
    connectedPhone: rec.connectedPhone,
    connectedName: rec.connectedName,
    qrDataUrl: null,
    lastError: rec.lastError || null,
    updatedAt: rec.updatedAt,
  }));
}

function cleanupOldSocket(rec: UnitBotSession) {
  if (rec.reconnectTimer) {
    clearTimeout(rec.reconnectTimer);
    rec.reconnectTimer = undefined;
  }
  if (rec.socket) {
    try {
      rec.socket.ev.removeAllListeners('connection.update');
      rec.socket.ev.removeAllListeners('creds.update');
      rec.socket.end(undefined);
    } catch {
      // Ignore cleanup errors
    }
    rec.socket = null;
  }
}

export async function connectUnitBot(unitId: string): Promise<WhatsAppRuntimeStatus> {
  const rec = ensureSessionRecord(unitId);
  if (rec.state === 'connected' && rec.socket) {
    return getUnitBotStatus(unitId);
  }
  if (rec.connectingPromise) {
    return rec.connectingPromise;
  }

  rec.connectingPromise = (async () => {
    try {
      cleanupOldSocket(rec);
      rec.manualDisconnect = false;
      rec.state = 'connecting';
      rec.lastError = null;
      rec.qrDataUrl = null;
      rec.updatedAt = new Date().toISOString();

      const authDir = getSafeUnitSessionDir(unitId);
      fs.mkdirSync(authDir, { recursive: true });

      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      let version: [number, number, number] | undefined;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        // Fallback to Baileys bundled WA Web version if offline check fails
      }

      const sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: state,
        logger: silentLogger,
        browser: Browsers.ubuntu('Yayasan Cendekia Bot'),
        printQRInTerminal: false,
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      rec.socket = sock;

      sock.ev.on('creds.update', () => {
        void saveCreds().catch(() => {
          // Ignore transient credential save error
        });
      });

      sock.ev.on('connection.update', async (update) => {
        if (rec.socket !== sock) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          try {
            rec.qrDataUrl = await QRCode.toDataURL(qr, {
              width: 280,
              margin: 2,
              color: {
                dark: '#0f172a',
                light: '#ffffff',
              },
            });
            rec.state = 'qr_ready';
            rec.lastError = null;
            rec.updatedAt = new Date().toISOString();
          } catch {
            rec.lastError = 'Gagal membuat gambar QR WhatsApp.';
          }
        }

        if (connection === 'open') {
          rec.state = 'connected';
          rec.qrDataUrl = null;
          rec.lastError = null;
          rec.connectedPhone = extractPhoneFromJid(sock.user?.id);
          rec.connectedName = sock.user?.name || 'WhatsApp Bot Unit';
          rec.updatedAt = new Date().toISOString();
        } else if (connection === 'close') {
          const statusCode = (
            lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
          )?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;

          if (rec.manualDisconnect) {
            rec.state = 'disconnected';
            rec.qrDataUrl = null;
            rec.connectedPhone = undefined;
            rec.connectedName = undefined;
            rec.updatedAt = new Date().toISOString();
            return;
          }

          if (isLoggedOut) {
            cleanupOldSocket(rec);
            try {
              fs.rmSync(authDir, { recursive: true, force: true });
            } catch {
              // ignore
            }
            rec.state = 'logged_out';
            rec.qrDataUrl = null;
            rec.connectedPhone = undefined;
            rec.connectedName = undefined;
            rec.lastError = 'Sesi WhatsApp Web terputus dari perangkat. Silakan scan QR ulang.';
            rec.updatedAt = new Date().toISOString();
            return;
          }

          // Reconnect automatically (e.g., 515 restartRequired after QR scan or network drop)
          rec.state = 'connecting';
          rec.qrDataUrl = null;
          rec.lastError =
            statusCode && statusCode !== DisconnectReason.restartRequired
              ? `Menghubungkan ulang WhatsApp Web (kode ${statusCode})...`
              : null;
          rec.updatedAt = new Date().toISOString();

          cleanupOldSocket(rec);
          rec.reconnectTimer = setTimeout(() => {
            void connectUnitBot(unitId);
          }, statusCode === DisconnectReason.restartRequired ? 800 : 3000);
        }
      });

      return getUnitBotStatus(unitId);
    } catch (err) {
      rec.state = 'disconnected';
      rec.qrDataUrl = null;
      rec.lastError =
        err instanceof Error ? err.message : 'Gagal memulai koneksi WhatsApp Web.';
      rec.updatedAt = new Date().toISOString();
      return getUnitBotStatus(unitId);
    } finally {
      rec.connectingPromise = undefined;
    }
  })();

  return rec.connectingPromise;
}

export async function disconnectUnitBot(unitId: string): Promise<WhatsAppRuntimeStatus> {
  const rec = ensureSessionRecord(unitId);
  rec.manualDisconnect = true;
  if (rec.socket) {
    try {
      await rec.socket.logout();
    } catch {
      // Ignore logout RPC failure if socket wasn't logged in yet
    }
  }
  cleanupOldSocket(rec);

  try {
    const authDir = getSafeUnitSessionDir(unitId);
    fs.rmSync(authDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }

  rec.state = 'disconnected';
  rec.qrDataUrl = null;
  rec.connectedPhone = undefined;
  rec.connectedName = undefined;
  rec.lastError = null;
  rec.updatedAt = new Date().toISOString();
  return getUnitBotStatus(unitId);
}

export async function sendWhatsAppFromUnitBot(
  senderUnitId: string,
  rawPhone: string,
  message: string
): Promise<{ ok: boolean; normalizedPhone?: string; error?: string }> {
  const normalizedPhone = normalizeWhatsAppPhone(rawPhone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: 'Nomor WhatsApp orang tua/wali belum diisi atau formatnya tidak valid.',
    };
  }

  const rec = ensureSessionRecord(senderUnitId);
  if (rec.state !== 'connected' || !rec.socket) {
    return {
      ok: false,
      normalizedPhone,
      error: `Bot WhatsApp pada unit pengirim (${senderUnitId}) belum terhubung. Silakan scan QR WhatsApp Web terlebih dahulu.`,
    };
  }

  try {
    const jid = `${normalizedPhone}@s.whatsapp.net`;
    const lookup = await rec.socket.onWhatsApp(jid).catch(() => undefined);
    const resolvedJid = lookup && lookup[0]?.exists ? lookup[0].jid : jid;
    await rec.socket.sendMessage(resolvedJid, { text: message });
    return { ok: true, normalizedPhone };
  } catch (err) {
    return {
      ok: false,
      normalizedPhone,
      error: err instanceof Error ? err.message : 'Gagal mengirim pesan WhatsApp.',
    };
  }
}

export function restoreSavedWhatsAppSessions(validUnitIds: string[]): void {
  try {
    if (!fs.existsSync(WA_SESSIONS_ROOT)) return;
    const validSet = new Set(validUnitIds);
    const entries = fs.readdirSync(WA_SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const unitId = entry.name;
      if (!validSet.has(unitId)) continue;
      const credsPath = path.join(WA_SESSIONS_ROOT, unitId, 'creds.json');
      if (fs.existsSync(credsPath)) {
        void connectUnitBot(unitId);
      }
    }
  } catch {
    // Ignore startup restore failure
  }
}
