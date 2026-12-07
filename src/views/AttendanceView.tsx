import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  CreditCard,
  Eye,
  MessageSquare,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Search,
  Send,
  Settings2,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatNumberID } from '../lib/format';
import {
  DEFAULT_WHATSAPP_TEMPLATE,
  type AttendanceRecord,
  type DayOfWeek,
  type FoundationDatabase,
  type FoundationUnit,
  type ScheduleEntry,
  type StudentRecord,
  type SubjectRecord,
  type TeacherRecord,
  type WhatsAppRuntimeStatus,
  type WhatsAppUnitConfig,
} from '../types/foundation';

interface AttendanceViewProps {
  units: FoundationUnit[];
  allUnitLabels?: FoundationUnit[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  subjects: SubjectRecord[];
  schedules: ScheduleEntry[];
  attendanceLogs: AttendanceRecord[];
  whatsappUnitConfigs: WhatsAppUnitConfig[];
  defaultUnitId?: string;
  isTeacherMode?: boolean;
  currentTeacher?: TeacherRecord | null;
  canManageWhatsAppBot?: boolean;
  onDbUpdated: (db: FoundationDatabase) => void;
  onDeleteLog?: (id: string) => void;
  onPrintUnitCards?: (unitId: string, unitStudents: StudentRecord[]) => void;
}

const TEMPLATE_VARIABLES = [
  '{wali}',
  '{nama_siswa}',
  '{nis}',
  '{unit}',
  '{guru}',
  '{mapel}',
  '{kelas}',
  '{tanggal}',
  '{waktu}',
];

function getJakartaDayAndTime(): { dayName: DayOfWeek; timeHHMM: string; sessionDate: string } {
  const now = new Date();
  const weekdayParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(now);
  const mapDay: Record<string, DayOfWeek> = {
    Sun: 'Minggu',
    Mon: 'Senin',
    Tue: 'Selasa',
    Wed: 'Rabu',
    Thu: 'Kamis',
    Fri: 'Jumat',
    Sat: 'Sabtu',
  };
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return {
    dayName: mapDay[weekdayParts] || 'Senin',
    timeHHMM: timeParts,
    sessionDate: dateParts,
  };
}

function formatWibTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function getStudentBelongsToUnit(student: StudentRecord, unitId: string): boolean {
  if (student.unitId === unitId) return true;
  return Array.isArray(student.unitIds) && student.unitIds.includes(unitId);
}

function getConnectionStateLabel(state?: WhatsAppRuntimeStatus['state']): string {
  switch (state) {
    case 'connected':
      return 'Terhubung';
    case 'qr_ready':
      return 'Menunggu Scan QR';
    case 'connecting':
      return 'Menghubungkan...';
    case 'logged_out':
      return 'Sesi Keluar';
    default:
      return 'Belum Terhubung';
  }
}

export function AttendanceView({
  units,
  allUnitLabels,
  teachers,
  students,
  subjects,
  schedules,
  attendanceLogs,
  whatsappUnitConfigs,
  defaultUnitId,
  isTeacherMode = false,
  currentTeacher = null,
  canManageWhatsAppBot = false,
  onDbUpdated,
  onDeleteLog,
  onPrintUnitCards,
}: AttendanceViewProps) {
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    defaultUnitId || units[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<'scanner' | 'whatsapp'>('scanner');

  useEffect(() => {
    if (units.length === 0) return;
    if (!selectedUnitId || !units.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(defaultUnitId && units.some((u) => u.id === defaultUnitId) ? defaultUnitId : units[0].id);
    }
  }, [units, selectedUnitId, defaultUnitId]);

  const selectedUnit = useMemo(
    () => units.find((u) => u.id === selectedUnitId) || units[0] || null,
    [units, selectedUnitId]
  );

  const unitTeachers = useMemo(
    () => teachers.filter((t) => t.unitId === selectedUnitId),
    [teachers, selectedUnitId]
  );

  const unitStudents = useMemo(
    () => students.filter((s) => getStudentBelongsToUnit(s, selectedUnitId)),
    [students, selectedUnitId]
  );

  const unitSubjects = useMemo(
    () => subjects.filter((s) => s.unitId === selectedUnitId),
    [subjects, selectedUnitId]
  );

  const unitSchedules = useMemo(
    () => schedules.filter((sch) => sch.unitId === selectedUnitId),
    [schedules, selectedUnitId]
  );

  const subjectMap = useMemo(() => new Map(unitSubjects.map((s) => [s.id, s])), [unitSubjects]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  // Teaching session context for barcode scan
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('AUTO');
  const [manualSubjectId, setManualSubjectId] = useState<string>('');
  const [manualSubjectName, setManualSubjectName] = useState<string>('');
  const [manualClassName, setManualClassName] = useState<string>('');

  useEffect(() => {
    if (isTeacherMode && currentTeacher) {
      setSelectedTeacherId(currentTeacher.id);
    } else if (!selectedTeacherId || !unitTeachers.some((t) => t.id === selectedTeacherId)) {
      setSelectedTeacherId(unitTeachers[0]?.id || '');
    }
  }, [isTeacherMode, currentTeacher, unitTeachers, selectedTeacherId]);

  const activeTeacherObj = useMemo(() => {
    if (isTeacherMode && currentTeacher) return currentTeacher;
    return unitTeachers.find((t) => t.id === selectedTeacherId) || null;
  }, [isTeacherMode, currentTeacher, unitTeachers, selectedTeacherId]);

  const teacherSchedules = useMemo(() => {
    if (!activeTeacherObj) return unitSchedules;
    const filtered = unitSchedules.filter((s) => s.teacherId === activeTeacherObj.id);
    return filtered.length > 0 ? filtered : unitSchedules;
  }, [unitSchedules, activeTeacherObj]);

  const autoMatchedSchedule = useMemo(() => {
    const { dayName, timeHHMM } = getJakartaDayAndTime();
    return (
      teacherSchedules.find(
        (sch) => sch.day === dayName && timeHHMM >= sch.startTime && timeHHMM <= sch.endTime
      ) || null
    );
  }, [teacherSchedules]);

  // Barcode input & camera scanner
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{
    duplicate: boolean;
    record: AttendanceRecord;
  } | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const scannerInstanceRef = useRef<Html5Qrcode | null>(null);
  const lastCameraScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const cameraContainerId = useMemo(
    () => `student-barcode-camera-${selectedUnitId || 'default'}`,
    [selectedUnitId]
  );

  // History filters & preview
  const todayStr = useMemo(() => getJakartaDayAndTime().sessionDate, []);
  const [filterDate, setFilterDate] = useState<string>(todayStr);
  const [filterQuery, setFilterQuery] = useState('');
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [previewLog, setPreviewLog] = useState<AttendanceRecord | null>(null);

  const unitLogs = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return attendanceLogs.filter((log) => {
      if (log.unitId !== selectedUnitId) return false;
      if (filterDate && log.sessionDate !== filterDate) return false;
      if (isTeacherMode && currentTeacher && log.teacherId && log.teacherId !== currentTeacher.id) {
        return false;
      }
      if (q) {
        const hay = `${log.studentName} ${log.studentNis} ${log.teacherName} ${log.subjectName} ${log.className || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [attendanceLogs, selectedUnitId, filterDate, filterQuery, isTeacherMode, currentTeacher]);

  const todayStats = useMemo(() => {
    const todayLogs = attendanceLogs.filter(
      (l) =>
        l.unitId === selectedUnitId &&
        l.sessionDate === todayStr &&
        (!isTeacherMode || !currentTeacher || !l.teacherId || l.teacherId === currentTeacher.id)
    );
    const waSent = todayLogs.filter((l) => l.whatsappStatus === 'Terkirim').length;
    const waPending = todayLogs.filter((l) => l.whatsappStatus !== 'Terkirim').length;
    return { total: todayLogs.length, waSent, waPending };
  }, [attendanceLogs, selectedUnitId, todayStr, isTeacherMode, currentTeacher]);

  // WhatsApp Bot & Config state
  const currentUnitConfig = useMemo(() => {
    const found = whatsappUnitConfigs.find((c) => c.unitId === selectedUnitId);
    return (
      found || {
        unitId: selectedUnitId,
        enabled: false,
        senderUnitId: selectedUnitId,
        messageTemplate: DEFAULT_WHATSAPP_TEMPLATE,
        preventDuplicateMinutes: 30,
      }
    );
  }, [whatsappUnitConfigs, selectedUnitId]);

  const [waEnabled, setWaEnabled] = useState(currentUnitConfig.enabled);
  const [waSenderUnitId, setWaSenderUnitId] = useState(
    currentUnitConfig.senderUnitId || selectedUnitId
  );
  const [waTemplate, setWaTemplate] = useState(
    currentUnitConfig.messageTemplate || DEFAULT_WHATSAPP_TEMPLATE
  );
  const [waDuplicateMins, setWaDuplicateMins] = useState(
    currentUnitConfig.preventDuplicateMinutes ?? 30
  );
  const [waSaving, setWaSaving] = useState(false);
  const [waNotice, setWaNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [waRuntimeStatus, setWaRuntimeStatus] = useState<WhatsAppRuntimeStatus | null>(null);
  const [allBotStatuses, setAllBotStatuses] = useState<WhatsAppRuntimeStatus[]>([]);
  const [unitLabels, setUnitLabels] = useState<
    Array<{ id: string; code: string; name: string; category: string }>
  >([]);
  const [waActionLoading, setWaActionLoading] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testingWa, setTestingWa] = useState(false);

  useEffect(() => {
    setWaEnabled(currentUnitConfig.enabled);
    setWaSenderUnitId(currentUnitConfig.senderUnitId || selectedUnitId);
    setWaTemplate(currentUnitConfig.messageTemplate || DEFAULT_WHATSAPP_TEMPLATE);
    setWaDuplicateMins(currentUnitConfig.preventDuplicateMinutes ?? 30);
    setWaNotice(null);
  }, [currentUnitConfig, selectedUnitId]);

  const fetchWaStatus = useCallback(async () => {
    if (!selectedUnitId) return;
    try {
      const res = await api.getWhatsAppStatus(selectedUnitId);
      setWaRuntimeStatus(res.status);
      setAllBotStatuses(res.allBots);
      setUnitLabels(res.unitLabels);
    } catch {
      // ignore transient polling error
    }
  }, [selectedUnitId]);

  useEffect(() => {
    void fetchWaStatus();
  }, [fetchWaStatus]);

  // Poll every 2 seconds while QR pairing / connecting is active
  useEffect(() => {
    if (
      waRuntimeStatus?.state !== 'connecting' &&
      waRuntimeStatus?.state !== 'qr_ready'
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchWaStatus();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [waRuntimeStatus?.state, fetchWaStatus]);

  const availableSenderUnits = useMemo(() => {
    if (unitLabels.length > 0) return unitLabels;
    const source = allUnitLabels && allUnitLabels.length > 0 ? allUnitLabels : units;
    return source.map((u) => ({ id: u.id, code: u.code, name: u.name, category: u.category }));
  }, [unitLabels, allUnitLabels, units]);

  const botStatusMap = useMemo(
    () => new Map(allBotStatuses.map((b) => [b.unitId, b])),
    [allBotStatuses]
  );

  const senderBotStatus = botStatusMap.get(waSenderUnitId) || null;

  const submitBarcodeScan = useCallback(
    async (rawCode: string, forceResend = false) => {
      const code = rawCode.trim();
      if (!code || !selectedUnitId) return;

      setScanning(true);
      setScanError(null);
      try {
        const chosenScheduleId =
          selectedScheduleId === 'AUTO'
            ? autoMatchedSchedule?.id
            : selectedScheduleId === 'MANUAL'
              ? undefined
              : selectedScheduleId;

        const chosenSubjectObj =
          manualSubjectId ? unitSubjects.find((s) => s.id === manualSubjectId) : undefined;

        const res = await api.scanAttendance({
          unitId: selectedUnitId,
          barcode: code,
          teacherId: activeTeacherObj?.id,
          scheduleId: chosenScheduleId,
          subjectId: chosenSubjectObj?.id,
          subjectName:
            manualSubjectName.trim() ||
            (chosenScheduleId
              ? subjectMap.get(
                  unitSchedules.find((s) => s.id === chosenScheduleId)?.subjectId || ''
                )?.name
              : chosenSubjectObj?.name),
          className: manualClassName.trim() || undefined,
          forceResend,
        });
        setScanResult({ duplicate: res.duplicate, record: res.record });
        onDbUpdated(res.db);
        setBarcodeInput('');
        if (!cameraActive) {
          window.setTimeout(() => barcodeInputRef.current?.focus(), 60);
        }
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Gagal memproses scan barcode.');
      } finally {
        setScanning(false);
      }
    },
    [
      selectedUnitId,
      selectedScheduleId,
      autoMatchedSchedule,
      manualSubjectId,
      unitSubjects,
      activeTeacherObj,
      manualSubjectName,
      subjectMap,
      unitSchedules,
      manualClassName,
      onDbUpdated,
      cameraActive,
    ]
  );

  const stopCameraScanner = useCallback(async () => {
    const instance = scannerInstanceRef.current;
    scannerInstanceRef.current = null;
    setCameraActive(false);
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // ignore stop error
      }
      try {
        instance.clear();
      } catch {
        // ignore clear error
      }
    }
  }, []);

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    setCameraError(null);

    const start = async () => {
      try {
        const html5QrCode = new Html5Qrcode(cameraContainerId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          verbose: false,
        });
        scannerInstanceRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 260, height: 130 } },
          (decodedText) => {
            if (cancelled) return;
            const now = Date.now();
            const prev = lastCameraScanRef.current;
            if (prev.code === decodedText && now - prev.time < 3000) {
              return;
            }
            lastCameraScanRef.current = { code: decodedText, time: now };
            void submitBarcodeScan(decodedText);
          },
          () => {
            // ignore frame decode miss
          }
        );
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? `Kamera tidak dapat dibuka (${err.message}). Anda tetap dapat menggunakan alat scan barcode USB atau ketik NIS manual.`
              : 'Kamera tidak tersedia atau izin kamera ditolak. Gunakan scan barcode USB atau ketik NIS manual.'
          );
          setCameraActive(false);
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      void stopCameraScanner();
    };
  }, [cameraActive, cameraContainerId, submitBarcodeScan, stopCameraScanner]);

  useEffect(() => {
    if (activeTab !== 'scanner' && cameraActive) {
      void stopCameraScanner();
    }
  }, [activeTab, cameraActive, stopCameraScanner]);

  const handleResendWa = async (record: AttendanceRecord) => {
    setResendingId(record.id);
    setScanError(null);
    try {
      const res = await api.resendAttendanceWhatsApp(record.id);
      onDbUpdated(res.db);
      setScanResult({ duplicate: false, record: res.record });
      if (!res.ok) {
        setScanError(res.record.whatsappError || 'Pengiriman ulang WhatsApp gagal.');
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal mengirim ulang pesan WhatsApp.');
    } finally {
      setResendingId(null);
    }
  };

  const handleSaveWaConfig = async () => {
    if (!selectedUnitId) return;
    setWaSaving(true);
    setWaNotice(null);
    try {
      const res = await api.saveWhatsAppConfig(selectedUnitId, {
        enabled: waEnabled,
        senderUnitId: waSenderUnitId || selectedUnitId,
        messageTemplate: waTemplate,
        preventDuplicateMinutes: waDuplicateMins,
      });
      onDbUpdated(res.db);
      setWaNotice({
        type: 'ok',
        text: 'Pengaturan Bot WhatsApp & unit pengirim berhasil disimpan.',
      });
    } catch (err) {
      setWaNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan bot WhatsApp.',
      });
    } finally {
      setWaSaving(false);
    }
  };

  const handleConnectWaBot = async () => {
    if (!selectedUnitId) return;
    setWaActionLoading(true);
    setWaNotice(null);
    try {
      const res = await api.connectWhatsAppBot(selectedUnitId);
      setWaRuntimeStatus(res.status);
      window.setTimeout(() => void fetchWaStatus(), 1200);
    } catch (err) {
      setWaNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memulai koneksi WhatsApp Web.',
      });
    } finally {
      setWaActionLoading(false);
    }
  };

  const handleDisconnectWaBot = async () => {
    if (!selectedUnitId) return;
    setWaActionLoading(true);
    setWaNotice(null);
    try {
      const res = await api.disconnectWhatsAppBot(selectedUnitId);
      setWaRuntimeStatus(res.status);
      void fetchWaStatus();
      setWaNotice({
        type: 'ok',
        text: 'Sesi WhatsApp Web unit telah diputuskan. Anda dapat scan ulang QR dengan nomor baru.',
      });
    } catch (err) {
      setWaNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memutuskan sesi WhatsApp Web.',
      });
    } finally {
      setWaActionLoading(false);
    }
  };

  const handleTestWaBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUnitId || !testPhone.trim()) return;
    setTestingWa(true);
    setWaNotice(null);
    try {
      const res = await api.testWhatsAppBot(selectedUnitId, {
        phone: testPhone.trim(),
        senderUnitId: waSenderUnitId || selectedUnitId,
      });
      setWaNotice({
        type: 'ok',
        text: `Pesan uji coba berhasil terkirim ke ${res.normalizedPhone || testPhone}.`,
      });
    } catch (err) {
      setWaNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim pesan uji coba WhatsApp.',
      });
    } finally {
      setTestingWa(false);
    }
  };

  const previewRenderedMessage = useMemo(() => {
    const sampleTeacher = activeTeacherObj?.fullName || unitTeachers[0]?.fullName || 'Ustadz Ahmad Fauzi';
    const sampleSubject =
      manualSubjectName.trim() || unitSubjects[0]?.name || 'Tahfidz & Bahasa Arab';
    const sampleClass = manualClassName.trim() || unitStudents[0]?.gradeLevel || 'Kelas 7A';
    const sampleStudent = unitStudents[0];
    const nowClock = getJakartaDayAndTime();
    const replacements: Record<string, string> = {
      '{wali}': sampleStudent?.guardianName || 'Bapak/Ibu Wali Santri',
      '{nama_siswa}': sampleStudent?.fullName || 'Muhammad Al-Fatih',
      '{nis}': sampleStudent?.nis || '2025001',
      '{unit}': selectedUnit?.name || 'Unit Pendidikan',
      '{guru}': sampleTeacher,
      '{mapel}': sampleSubject,
      '{kelas}': sampleClass,
      '{tanggal}': nowClock.sessionDate,
      '{waktu}': nowClock.timeHHMM,
    };
    let text = waTemplate || DEFAULT_WHATSAPP_TEMPLATE;
    for (const [token, val] of Object.entries(replacements)) {
      text = text.split(token).join(val);
    }
    return text;
  }, [
    waTemplate,
    activeTeacherObj,
    unitTeachers,
    manualSubjectName,
    unitSubjects,
    manualClassName,
    unitStudents,
    selectedUnit,
  ]);

  if (!selectedUnit) {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-8 text-center">
        <p className="text-sm font-medium text-slate-900">Belum ada unit pendidikan terdaftar.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-semibold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Absensi Barcode Siswa &amp; Notifikasi WhatsApp
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Scan barcode kartu identitas siswa kepada guru pengajar untuk mencatat kehadiran dan
            mengirim laporan otomatis ke WhatsApp orang tua.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {units.length > 1 && (
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              aria-label="Pilih unit absensi"
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          )}
          {onPrintUnitCards && unitStudents.length > 0 && (
            <button
              type="button"
              onClick={() => onPrintUnitCards(selectedUnitId, unitStudents)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Cetak Kartu Barcode ({unitStudents.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'scanner'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>Scan Barcode &amp; Riwayat Absensi</span>
          </button>
          {canManageWhatsAppBot && (
            <button
              type="button"
              onClick={() => setActiveTab('whatsapp')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'whatsapp'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Pengaturan Bot WhatsApp &amp; QR</span>
            </button>
          )}
        </div>

        {/* Clean unboxed WhatsApp bot status line */}
        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Notifikasi WA Orang Tua:</span>
          <span className={waEnabled ? 'font-semibold text-emerald-800' : 'font-medium text-slate-500'}>
            {waEnabled ? 'Aktif' : 'Nonaktif'}
          </span>
          <span className="text-slate-300">·</span>
          <span>
            Pengirim:{' '}
            <strong className="text-slate-800">
              {availableSenderUnits.find((u) => u.id === waSenderUnitId)?.name || selectedUnit.name}
            </strong>
          </span>
          <span className="text-slate-300">·</span>
          <span
            className={
              senderBotStatus?.state === 'connected'
                ? 'font-semibold text-emerald-800'
                : 'text-amber-700 font-medium'
            }
          >
            {senderBotStatus?.state === 'connected'
              ? `Bot Terhubung (${senderBotStatus.connectedPhone || 'Aktif'})`
              : 'Bot Belum Terhubung'}
          </span>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500 block">Absensi Hari Ini ({selectedUnit.code})</span>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatNumberID(todayStats.total)} Scan
          </p>
          <p className="text-xs text-slate-500 mt-1">Tanggal {todayStr}</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500 block">WhatsApp Orang Tua Terkirim</span>
          <p className="text-xl font-semibold text-emerald-800 mt-1.5 tabular-nums">
            {formatNumberID(todayStats.waSent)} Pesan
          </p>
          <p className="text-xs text-slate-500 mt-1">Terkirim otomatis ke nomor wali</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500 block">Perlu Kirim Ulang / Bot Off</span>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatNumberID(todayStats.waPending)} Catatan
          </p>
          <p className="text-xs text-slate-500 mt-1">Dapat dikirim ulang dari riwayat di bawah</p>
        </div>
      </section>

      {activeTab === 'scanner' ? (
        <div className="space-y-6">
          {/* Teaching Session & Barcode Scanner Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Teaching Session Context + Input */}
            <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  1. Sesi Jam Pelajaran Guru &amp; Scan Kartu Siswa
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih sesi pelajaran (atau otomatis sesuai jadwal aktif), lalu scan barcode kartu
                  siswa.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guru Pengajar Saat Ini
                  </label>
                  {isTeacherMode && currentTeacher ? (
                    <div className="px-3 py-2 text-sm font-medium bg-stone-50 border border-stone-200 rounded-lg text-slate-900">
                      {currentTeacher.fullName}
                    </div>
                  ) : (
                    <select
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      {unitTeachers.length === 0 && <option value="">Belum ada data guru</option>}
                      {unitTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName} {t.subject ? `· ${t.subject}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jadwal / Jam Pelajaran
                  </label>
                  <select
                    value={selectedScheduleId}
                    onChange={(e) => setSelectedScheduleId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="AUTO">
                      {autoMatchedSchedule
                        ? `Otomatis (${autoMatchedSchedule.day} ${autoMatchedSchedule.startTime} · ${subjectMap.get(autoMatchedSchedule.subjectId)?.name || 'Mapel'})`
                        : 'Otomatis Sesuai Jam Sekarang'}
                    </option>
                    {teacherSchedules.map((sch) => {
                      const subjName = subjectMap.get(sch.subjectId)?.name || sch.subjectId;
                      return (
                        <option key={sch.id} value={sch.id}>
                          {sch.day} {sch.startTime}–{sch.endTime} · {subjName} ({sch.className})
                        </option>
                      );
                    })}
                    <option value="MANUAL">Isi Mapel / Kelas Manual</option>
                  </select>
                </div>

                {(selectedScheduleId === 'MANUAL' || unitSchedules.length === 0) && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Mata Pelajaran / Kegiatan
                      </label>
                      <div className="space-y-2">
                        {unitSubjects.length > 0 && (
                          <select
                            value={manualSubjectId}
                            onChange={(e) => {
                              setManualSubjectId(e.target.value);
                              const found = unitSubjects.find((s) => s.id === e.target.value);
                              if (found) setManualSubjectName(found.name);
                            }}
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                          >
                            <option value="">-- Pilih dari daftar mapel atau ketik --</option>
                            {unitSubjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="text"
                          value={manualSubjectName}
                          onChange={(e) => setManualSubjectName(e.target.value)}
                          placeholder={
                            activeTeacherObj?.subject || 'Misal: Matematika / Tahfidz / Mengaji'
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Kelas / Rombel (Opsional)
                      </label>
                      <input
                        type="text"
                        value={manualClassName}
                        onChange={(e) => setManualClassName(e.target.value)}
                        placeholder="Kosongkan untuk pakai kelas default siswa"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Barcode Scanner Input Form (USB Barcode Reader / Manual NIS) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitBarcodeScan(barcodeInput);
                }}
                className="pt-2 border-t border-slate-200 space-y-3"
              >
                <label className="block text-xs font-medium text-slate-700">
                  Scan Barcode USB / Input NIS Kartu Siswa
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px]">
                    <ScanBarcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      ref={barcodeInputRef}
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="Arahkan scanner barcode ke kartu atau ketik NIS..."
                      autoFocus
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={scanning || !barcodeInput.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{scanning ? 'Memproses...' : 'Catat & Kirim WA'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Mendukung scanner barcode USB/Bluetooth (otomatis kirim saat tekan Enter) maupun
                  input manual NIS siswa.
                </p>
              </form>

              {scanError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center justify-between gap-3">
                  <span>{scanError}</span>
                  <button
                    type="button"
                    onClick={() => setScanError(null)}
                    className="underline font-medium shrink-0"
                  >
                    Tutup
                  </button>
                </div>
              )}

              {scanResult && (
                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    scanResult.duplicate
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-emerald-50/60 border-emerald-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          scanResult.duplicate ? 'text-amber-700' : 'text-emerald-800'
                        }`}
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {scanResult.record.studentName}{' '}
                          <span className="font-mono text-xs font-normal text-slate-600">
                            (NIS {scanResult.record.studentNis})
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {scanResult.duplicate
                            ? 'Siswa sudah tercatat hadir pada jam pelajaran ini dalam rentang waktu anti-duplikat.'
                            : `Kehadiran dicatat pada ${scanResult.record.subjectName} bersama ${scanResult.record.teacherName}.`}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {formatWibTime(scanResult.record.scannedAt)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Status WhatsApp Orang Tua: </span>
                      <strong
                        className={
                          scanResult.record.whatsappStatus === 'Terkirim'
                            ? 'text-emerald-800'
                            : 'text-amber-800'
                        }
                      >
                        {scanResult.record.whatsappStatus}
                      </strong>
                      {scanResult.record.whatsappTargetPhone && (
                        <span className="font-mono text-slate-600 ml-1.5">
                          ({scanResult.record.whatsappTargetPhone})
                        </span>
                      )}
                      {scanResult.record.whatsappError && (
                        <span className="block text-[11px] text-rose-700 mt-0.5">
                          {scanResult.record.whatsappError}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {scanResult.duplicate ? (
                        <button
                          type="button"
                          onClick={() => void submitBarcodeScan(scanResult.record.studentNis, true)}
                          disabled={scanning}
                          className="px-3 py-1 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-50 whitespace-nowrap"
                        >
                          Scan &amp; Kirim Ulang Sekarang
                        </button>
                      ) : (
                        scanResult.record.whatsappStatus !== 'Terkirim' && (
                          <button
                            type="button"
                            onClick={() => void handleResendWa(scanResult.record)}
                            disabled={resendingId === scanResult.record.id}
                            className="px-3 py-1 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 whitespace-nowrap"
                          >
                            Kirim Ulang WA
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Camera Barcode Scanner */}
            <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    2. Scanner Kamera Perangkat
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gunakan kamera HP/laptop untuk memindai barcode pada kartu identitas siswa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (cameraActive) {
                      void stopCameraScanner();
                    } else {
                      setCameraActive(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    cameraActive
                      ? 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                      : 'bg-emerald-800 text-white hover:bg-emerald-900'
                  }`}
                >
                  {cameraActive ? (
                    <>
                      <CameraOff className="w-3.5 h-3.5" />
                      <span>Matikan Kamera</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-3.5 h-3.5" />
                      <span>Aktifkan Kamera</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center overflow-hidden p-3">
                <div
                  id={cameraContainerId}
                  className={`w-full ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="text-center space-y-2 max-w-xs">
                    <ScanBarcode className="w-9 h-9 text-slate-400 mx-auto" />
                    <p className="text-xs font-medium text-slate-700">
                      Kamera scanner sedang nonaktif
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Klik &ldquo;Aktifkan Kamera&rdquo; untuk mengarahkan kamera ke barcode kartu
                      siswa, atau gunakan kolom scan di sebelah kiri.
                    </p>
                  </div>
                )}
              </div>

              {cameraError && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {cameraError}
                </p>
              )}
            </section>
          </div>

          {/* Attendance Logs Table */}
          <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Riwayat Absensi &amp; Log Notifikasi WhatsApp
                </h2>
                <p className="text-xs text-slate-500">
                  Catatan kehadiran siswa beserta status pengiriman pesan WhatsApp ke orang tua.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Cari nama, NIS, guru, mapel..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 w-56"
                  />
                </div>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label="Filter tanggal absensi"
                  className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-700"
                />
                {filterDate && (
                  <button
                    type="button"
                    onClick={() => setFilterDate('')}
                    className="text-xs text-emerald-800 hover:underline whitespace-nowrap"
                  >
                    Semua Tanggal
                  </button>
                )}
              </div>
            </div>

            {unitLogs.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  Belum ada catatan absensi pada filter ini
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Lakukan scan barcode kartu siswa di atas untuk mencatat kehadiran dan mengirim pesan
                  ke orang tua.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                      <th className="py-3 px-4">Waktu Scan</th>
                      <th className="py-3 px-4">Siswa &amp; NIS</th>
                      <th className="py-3 px-4">Guru &amp; Pelajaran</th>
                      <th className="py-3 px-4">No. WA Orang Tua</th>
                      <th className="py-3 px-4">Status WhatsApp</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {unitLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatWibTime(log.scannedAt)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{log.studentName}</p>
                          <p className="text-xs font-mono text-slate-500 tabular-nums">
                            NIS {log.studentNis} · {log.className || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="font-medium text-slate-900">{log.subjectName}</p>
                          <p className="text-slate-500 mt-0.5">
                            {log.teacherName || teacherMap.get(log.teacherId || '')?.fullName || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-700 tabular-nums">
                          {log.whatsappTargetPhone || '-'}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`font-medium ${
                              log.whatsappStatus === 'Terkirim'
                                ? 'text-emerald-800'
                                : log.whatsappStatus === 'Bot Nonaktif'
                                  ? 'text-slate-600'
                                  : 'text-rose-700'
                            }`}
                          >
                            {log.whatsappStatus}
                          </span>
                          {log.whatsappError && (
                            <p className="text-[11px] text-rose-600 mt-0.5 max-w-[220px] truncate">
                              {log.whatsappError}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewLog(log)}
                            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg transition-colors"
                            title="Lihat isi pesan WhatsApp"
                            aria-label={`Lihat pesan untuk ${log.studentName}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResendWa(log)}
                            disabled={resendingId === log.id}
                            className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors disabled:opacity-50"
                            title="Kirim ulang WhatsApp ke orang tua"
                            aria-label={`Kirim ulang WhatsApp untuk ${log.studentName}`}
                          >
                            <RefreshCw
                              className={`w-4 h-4 ${resendingId === log.id ? 'animate-spin' : ''}`}
                            />
                          </button>
                          {onDeleteLog && !isTeacherMode && (
                            <button
                              type="button"
                              onClick={() => onDeleteLog(log.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                              title="Hapus catatan absensi"
                              aria-label={`Hapus catatan ${log.studentName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Tab 2: Pengaturan Bot WhatsApp & Scan QR WhatsApp Web */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: WhatsApp Web QR Pairing */}
          <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  1. Tautkan Nomor Bot WhatsApp ({selectedUnit.code})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jadikan nomor WhatsApp unit ini sebagai bot pengirim pesan cukup dengan scan QR
                  seperti WhatsApp Web.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchWaStatus()}
                className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg"
                title="Segarkan status koneksi"
                aria-label="Segarkan status bot WhatsApp"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 bg-[#fbf9f4] border border-stone-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Status Perangkat Unit Ini:</span>
                <span
                  className={`font-semibold ${
                    waRuntimeStatus?.state === 'connected'
                      ? 'text-emerald-800'
                      : waRuntimeStatus?.state === 'qr_ready' || waRuntimeStatus?.state === 'connecting'
                        ? 'text-amber-700'
                        : 'text-slate-700'
                  }`}
                >
                  {getConnectionStateLabel(waRuntimeStatus?.state)}
                </span>
              </div>
              {waRuntimeStatus?.connectedPhone && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Nomor Tertaut:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    +{waRuntimeStatus.connectedPhone}{' '}
                    {waRuntimeStatus.connectedName ? `(${waRuntimeStatus.connectedName})` : ''}
                  </span>
                </div>
              )}
              {waRuntimeStatus?.lastError && (
                <p className="text-[11px] text-rose-700 pt-1">{waRuntimeStatus.lastError}</p>
              )}
            </div>

            {/* QR Display Area */}
            <div className="border border-slate-200 rounded-xl p-5 bg-white text-center space-y-3">
              {waRuntimeStatus?.state === 'connected' ? (
                <div className="py-4 space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-800 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">
                    WhatsApp Web Unit Sudah Terhubung
                  </p>
                  <p className="text-xs text-slate-500">
                    Nomor ini siap digunakan untuk mengirim pesan absensi ke orang tua siswa.
                  </p>
                </div>
              ) : waRuntimeStatus?.qrDataUrl ? (
                <div className="space-y-3">
                  <img
                    src={waRuntimeStatus.qrDataUrl}
                    alt={`QR WhatsApp Web ${selectedUnit.name}`}
                    className="w-56 h-56 mx-auto border border-slate-200 rounded-lg p-2 bg-white"
                  />
                  <div className="text-left text-xs text-slate-600 bg-slate-50 rounded-lg p-3 space-y-1">
                    <p className="font-semibold text-slate-900">Cara menautkan nomor WhatsApp:</p>
                    <ol className="list-decimal pl-4 space-y-0.5">
                      <li>Buka aplikasi WhatsApp di HP admin/unit.</li>
                      <li>Buka menu <strong>Perangkat Tertaut</strong> &rarr; <strong>Tautkan Perangkat</strong>.</li>
                      <li>Arahkan kamera HP ke kode QR di atas hingga status menjadi Terhubung.</li>
                    </ol>
                  </div>
                </div>
              ) : (
                <div className="py-6 space-y-2">
                  <QrCode className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-700">
                    {waRuntimeStatus?.state === 'connecting'
                      ? 'Menyiapkan kode QR WhatsApp Web...'
                      : 'Klik "Hubungkan & Tampilkan QR" untuk menautkan nomor WhatsApp unit ini.'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {waRuntimeStatus?.state !== 'connected' && (
                  <button
                    type="button"
                    onClick={() => void handleConnectWaBot()}
                    disabled={waActionLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>
                      {waActionLoading
                        ? 'Menyiapkan...'
                        : waRuntimeStatus?.qrDataUrl
                          ? 'Muat Ulang QR'
                          : 'Hubungkan & Tampilkan QR'}
                    </span>
                  </button>
                )}

                {(waRuntimeStatus?.state === 'connected' ||
                  waRuntimeStatus?.state === 'qr_ready' ||
                  waRuntimeStatus?.state === 'connecting') && (
                  <button
                    type="button"
                    onClick={() => void handleDisconnectWaBot()}
                    disabled={waActionLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <Unplug className="w-3.5 h-3.5" />
                    <span>Putuskan &amp; Ganti Nomor</span>
                  </button>
                )}
              </div>
            </div>

            {/* Test Message Box */}
            <form
              onSubmit={(e) => void handleTestWaBot(e)}
              className="pt-4 border-t border-slate-200 space-y-2.5"
            >
              <label className="block text-xs font-medium text-slate-700">
                Uji Coba Kirim Pesan dari Unit Pengirim Terpilih
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                />
                <button
                  type="submit"
                  disabled={testingWa || !testPhone.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingWa ? 'Mengirim...' : 'Kirim Tes'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Right: Routing & Template Config */}
          <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                2. Pengaturan Pengiriman Pesan ke Orang Tua ({selectedUnit.name})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tentukan apakah notifikasi aktif, dari bot unit mana pesan dikirimkan, serta isi
                pesan yang diterima wali siswa.
              </p>
            </div>

            {waNotice && (
              <div
                className={`p-3 rounded-lg border text-xs ${
                  waNotice.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {waNotice.text}
              </div>
            )}

            <label className="flex items-start gap-3 p-3.5 bg-[#fbf9f4] border border-stone-200 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={waEnabled}
                onChange={(e) => setWaEnabled(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
              />
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Aktifkan Notifikasi WhatsApp Otomatis saat Absensi
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Setiap kali kartu siswa di-scan ke guru pengajar, sistem langsung mengirim pesan
                  WhatsApp ke nomor orang tua / wali siswa tersebut.
                </p>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kirim Pesan Melalui Bot WhatsApp Unit Mana?
                </label>
                <select
                  value={waSenderUnitId}
                  onChange={(e) => setWaSenderUnitId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {availableSenderUnits.map((u) => {
                    const st = botStatusMap.get(u.id);
                    const stateTxt =
                      st?.state === 'connected'
                        ? `Terhubung (+${st.connectedPhone || 'WA'})`
                        : 'Belum Terhubung';
                    return (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name} [{stateTxt}]
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Anda dapat memakai nomor WA unit ini sendiri atau meminjam bot WA dari unit lain
                  di yayasan yang sudah terhubung.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jeda Anti-Duplikat Scan (Menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={waDuplicateMins}
                  onChange={(e) => setWaDuplicateMins(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Mencegah pengiriman ganda jika kartu siswa yang sama ter-scan ulang dalam durasi
                  jam pelajaran tersebut (0 = tanpa jeda).
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">
                  Template Pesan ke Orang Tua
                </label>
                <button
                  type="button"
                  onClick={() => setWaTemplate(DEFAULT_WHATSAPP_TEMPLATE)}
                  className="inline-flex items-center gap-1 text-xs text-emerald-800 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Gunakan Template Standar</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_VARIABLES.map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => setWaTemplate((prev) => `${prev}${prev.endsWith(' ') ? '' : ' '}${token}`)}
                    className="px-2 py-1 text-[11px] font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors"
                  >
                    + {token}
                  </button>
                ))}
              </div>

              <textarea
                rows={5}
                value={waTemplate}
                onChange={(e) => setWaTemplate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 leading-relaxed"
              />
            </div>

            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <MessageSquare className="w-3.5 h-3.5 text-emerald-800" />
                <span>Pratinjau Pesan yang Diterima Orang Tua</span>
              </div>
              <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                {previewRenderedMessage}
              </pre>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveWaConfig()}
                disabled={waSaving}
                className="px-5 py-2.5 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {waSaving ? 'Menyimpan...' : 'Simpan Pengaturan Bot WhatsApp'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Message Preview Modal */}
      {previewLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Detail Pesan WhatsApp Absensi"
        >
          <div className="bg-white border border-stone-200 rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Detail Pesan WhatsApp · {previewLog.studentName}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewLog(null)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded"
                aria-label="Tutup detail pesan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                <span>
                  Tujuan: <strong className="font-mono text-slate-900">{previewLog.whatsappTargetPhone || '-'}</strong>
                </span>
                <span>
                  Status: <strong className="text-slate-900">{previewLog.whatsappStatus}</strong>
                </span>
              </div>
              <pre className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg whitespace-pre-wrap font-sans text-slate-800 leading-relaxed">
                {previewLog.whatsappMessagePreview || 'Tidak ada pratinjau pesan.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
