import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Info,
  MapPin,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PdfBlobViewer } from '../components/PdfBlobViewer';
import { api } from '../lib/api';
import { formatIDR, formatNumberID } from '../lib/format';
import { PPDB_COMMITTEE_ROLES } from '../types/foundation';
import type {
  FoundationUnit,
  ParentPersonIdentity,
  PpdbCommitteeAssignment,
  PpdbCommitteeRole,
  PpdbDocumentItem,
  PpdbRegistration,
  PpdbRegistrationStatus,
  PpdbUnitConfig,
  TeacherRecord,
  UnitMember,
} from '../types/foundation';

const COMMITTEE_ROLE_META: Record<
  PpdbCommitteeRole,
  { prefix: string; hint?: string; accent: string }
> = {
  'Penanggung Jawab': {
    prefix: 'a.',
    hint: 'Pimpinan / Kepala Unit penanggung jawab PPDB',
    accent: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  Ketua: {
    prefix: 'b.',
    hint: 'Koordinator utama pelaksanaan PPDB unit',
    accent: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  Wakil: {
    prefix: 'c.',
    hint: 'Pendamping & wakil ketua panitia',
    accent: 'bg-stone-100 text-slate-800 border-stone-200',
  },
  Sekretaris: {
    prefix: 'd.',
    hint: 'Administrasi data pendaftar & bukti pendaftaran',
    accent: 'bg-stone-100 text-slate-800 border-stone-200',
  },
  Bendahara: {
    prefix: 'e.',
    hint: 'Tahap 1: Verifikasi pembayaran & terbitkan kwitansi',
    accent: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  Verifikator: {
    prefix: 'f.',
    hint: 'Tahap 3: Verifikasi kelayakan berkas setelah kwitansi dicetak',
    accent: 'bg-sky-50 text-sky-900 border-sky-200',
  },
  Anggota: {
    prefix: 'g.',
    hint: 'Anggota pelaksana & layanan informasi pendaftaran',
    accent: 'bg-stone-100 text-slate-800 border-stone-200',
  },
};

interface PpdbViewProps {
  units: FoundationUnit[];
  allUnitLabels?: FoundationUnit[];
  ppdbConfigs: PpdbUnitConfig[];
  ppdbRegistrations: PpdbRegistration[];
  teachers: TeacherRecord[];
  members: UnitMember[];
  isYayasanAdmin: boolean;
  isTeacherMode?: boolean;
  currentTeacherId?: string;
  defaultUnitId?: string;
  onSaveConfig: (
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
  ) => Promise<void>;
  onUpdateStatus: (id: string, status: PpdbRegistrationStatus) => Promise<void>;
  onVerifyPayment: (
    id: string,
    payload: {
      unitId?: string;
      paymentAmount: number;
      paymentMethod: 'Tunai' | 'Transfer Bank' | 'Bebas Biaya / Beasiswa';
      paymentDescription: string;
      verifierMemberId?: string;
      notes?: string;
    }
  ) => Promise<PpdbRegistration | null>;
  onPrintReceipt: (id: string) => Promise<PpdbRegistration | null>;
  onVerifyTeam: (
    id: string,
    payload: {
      unitId?: string;
      verifierMemberId?: string;
      notes?: string;
    }
  ) => Promise<PpdbRegistration | null>;
  onOpenPrintSlip: (reg: PpdbRegistration) => void;
  onOpenPrintReceipt: (reg: PpdbRegistration) => void;
  onEnrollStudent: (id: string, unitId?: string) => Promise<void>;
  onDeleteRegistration: (reg: PpdbRegistration) => void;
}

const STATUS_OPTIONS: PpdbRegistrationStatus[] = [
  'Menunggu Verifikasi',
  'Terverifikasi Bendahara',
  'Kwitansi Dicetak',
  'Terverifikasi',
  'Diterima',
  'Ditolak',
];

function getRegistrationUnitIds(reg: PpdbRegistration): string[] {
  const list =
    Array.isArray(reg.unitIds) && reg.unitIds.length > 0 ? reg.unitIds : [reg.unitId];
  return Array.from(new Set(list.filter(Boolean)));
}

function getRegistrationEnrolledUnitIds(reg: PpdbRegistration): string[] {
  if (Array.isArray(reg.enrolledUnitIds) && reg.enrolledUnitIds.length > 0) {
    return reg.enrolledUnitIds;
  }
  return reg.enrolledStudentId ? [reg.unitId] : [];
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PpdbView({
  units,
  allUnitLabels,
  ppdbConfigs,
  ppdbRegistrations,
  teachers,
  members,
  isYayasanAdmin,
  isTeacherMode = false,
  currentTeacherId,
  defaultUnitId,
  onSaveConfig,
  onUpdateStatus,
  onVerifyPayment,
  onPrintReceipt,
  onVerifyTeam,
  onOpenPrintSlip,
  onOpenPrintReceipt,
  onEnrollStudent,
  onDeleteRegistration,
}: PpdbViewProps) {
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    () => defaultUnitId || units[0]?.id || ''
  );

  useEffect(() => {
    if (!selectedUnitId || !units.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(defaultUnitId || units[0]?.id || '');
    }
  }, [units, defaultUnitId, selectedUnitId]);

  const activeUnit = useMemo(
    () => units.find((u) => u.id === selectedUnitId) || units[0] || null,
    [units, selectedUnitId]
  );

  const currentConfig = useMemo<PpdbUnitConfig | null>(() => {
    if (!activeUnit) return null;
    const found = ppdbConfigs.find((c) => c.unitId === activeUnit.id);
    if (found) return found;
    return {
      unitId: activeUnit.id,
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
    };
  }, [activeUnit, ppdbConfigs]);

  const [isOpen, setIsOpen] = useState(false);
  const [academicYearLabel, setAcademicYearLabel] = useState('2026/2027');
  const [periodLabel, setPeriodLabel] = useState('Gelombang 1');
  const [quota, setQuota] = useState('50');
  const [registrationFee, setRegistrationFee] = useState('150000');
  const [requirementsNote, setRequirementsNote] = useState('');
  const [committeeAssignments, setCommitteeAssignments] = useState<PpdbCommitteeAssignment[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'ALL' | PpdbRegistrationStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyRegId, setBusyRegId] = useState<string | null>(null);
  const [loadingDocKey, setLoadingDocKey] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    reg: PpdbRegistration;
    doc: PpdbDocumentItem;
    blob: Blob;
    objectUrl: string;
  } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  // Sequential verification & parent detail modals
  const [treasurerModalReg, setTreasurerModalReg] = useState<PpdbRegistration | null>(null);
  const [payAmount, setPayAmount] = useState('150000');
  const [payMethod, setPayMethod] = useState<'Tunai' | 'Transfer Bank' | 'Bebas Biaya / Beasiswa'>('Tunai');
  const [payDescription, setPayDescription] = useState('Biaya Pendaftaran & Formulir PPDB');
  const [payTreasurerId, setPayTreasurerId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const [teamModalReg, setTeamModalReg] = useState<PpdbRegistration | null>(null);
  const [teamVerifierId, setTeamVerifierId] = useState('');
  const [teamNotes, setTeamNotes] = useState('');
  const [verifyingTeam, setVerifyingTeam] = useState(false);

  const [parentDetailReg, setParentDetailReg] = useState<PpdbRegistration | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const handleOpenDocument = async (reg: PpdbRegistration, doc: PpdbDocumentItem) => {
    const docKey = `${reg.id}:${doc.id}`;
    setLoadingDocKey(docKey);
    setDocError(null);
    try {
      const fetchedBlob = await api.fetchPpdbDocumentBlob(reg.id, doc.id);
      const typedBlob =
        fetchedBlob.type || !doc.mimeType
          ? fetchedBlob
          : new Blob([fetchedBlob], { type: doc.mimeType });
      const objectUrl = URL.createObjectURL(typedBlob);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = objectUrl;
      setPreviewDoc({ reg, doc, blob: typedBlob, objectUrl });
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Gagal membuka dokumen pendaftar.');
    } finally {
      setLoadingDocKey(null);
    }
  };

  const handleClosePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewDoc(null);
  };

  useEffect(() => {
    if (!currentConfig) return;
    setIsOpen(Boolean(currentConfig.isOpen));
    setAcademicYearLabel(currentConfig.academicYearLabel || '2026/2027');
    setPeriodLabel(currentConfig.periodLabel || '');
    setQuota(String(currentConfig.quota ?? 50));
    setRegistrationFee(String(currentConfig.registrationFee ?? 150000));
    setRequirementsNote(currentConfig.requirementsNote || '');

    if (
      Array.isArray(currentConfig.committeeAssignments) &&
      currentConfig.committeeAssignments.length > 0
    ) {
      setCommitteeAssignments(currentConfig.committeeAssignments);
    } else {
      const fallback: PpdbCommitteeAssignment[] = [];
      const seen = new Set<string>();
      const pushFallback = (memberId: string, role: PpdbCommitteeRole) => {
        const key = `${memberId}::${role}`;
        if (!memberId || seen.has(key)) return;
        seen.add(key);
        fallback.push({ memberId, role });
      };
      (currentConfig.treasurerIds || []).forEach((id) => pushFallback(id, 'Bendahara'));
      (currentConfig.verifierIds || []).forEach((id) => pushFallback(id, 'Verifikator'));
      const assigned = new Set(fallback.map((f) => f.memberId));
      (currentConfig.committeeIds || []).forEach((id) => {
        if (!assigned.has(id)) pushFallback(id, 'Anggota');
      });
      setCommitteeAssignments(fallback);
    }
    setSavedNotice(false);
  }, [currentConfig]);

  // Selectable teacher list strictly from teachers registered in activeUnit
  const unitTeacherCandidates = useMemo(() => {
    if (!activeUnit) return [];
    return teachers
      .filter((t) => t.unitId === activeUnit.id && t.status !== 'Nonaktif')
      .map((t) => ({
        id: t.id,
        fullName: t.fullName,
        badge: 'Guru Unit',
        detail: `${t.nip} · ${t.subject}`,
      }));
  }, [activeUnit, teachers]);

  // Lookup map including unit members only for resolving already-saved legacy IDs
  const unitStaffLookup = useMemo(() => {
    if (!activeUnit) return [];
    const teacherIds = new Set(unitTeacherCandidates.map((t) => t.id));
    const unitMembers = members.filter(
      (m) => m.unitId === activeUnit.id && (!m.teacherId || !teacherIds.has(m.teacherId))
    );
    return [
      ...unitTeacherCandidates,
      ...unitMembers.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        badge: m.structureLevel || 'Pengurus Unit',
        detail: m.role,
      })),
    ];
  }, [activeUnit, unitTeacherCandidates, members]);

  const unitLabelMap = useMemo(() => {
    const source = allUnitLabels && allUnitLabels.length > 0 ? allUnitLabels : units;
    return new Map(source.map((u) => [u.id, u]));
  }, [allUnitLabels, units]);

  const unitRegistrations = useMemo(() => {
    if (!activeUnit) return [];
    return ppdbRegistrations.filter((r) => getRegistrationUnitIds(r).includes(activeUnit.id));
  }, [activeUnit, ppdbRegistrations]);

  const filteredRegistrations = useMemo(() => {
    return unitRegistrations.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.fullName.toLowerCase().includes(q) ||
          r.registrationNumber.toLowerCase().includes(q) ||
          r.guardianName.toLowerCase().includes(q) ||
          r.previousSchool.toLowerCase().includes(q) ||
          (r.districtName || '').toLowerCase().includes(q) ||
          (r.regencyName || '').toLowerCase().includes(q) ||
          (r.provinceName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [unitRegistrations, statusFilter, searchQuery]);

  const openUnitCount = useMemo(
    () =>
      units.filter((u) => {
        const cfg = ppdbConfigs.find((c) => c.unitId === u.id);
        return Boolean(cfg?.isOpen);
      }).length,
    [units, ppdbConfigs]
  );

  const acceptedCount = unitRegistrations.filter((r) => r.status === 'Diterima').length;
  const enrolledCount = unitRegistrations.filter((r) =>
    getRegistrationEnrolledUnitIds(r).includes(activeUnit?.id || '')
  ).length;

  const staffById = useMemo(
    () => new Map(unitStaffLookup.map((p) => [p.id, p])),
    [unitStaffLookup]
  );

  const committeeIds = useMemo(
    () => Array.from(new Set(committeeAssignments.map((a) => a.memberId))),
    [committeeAssignments]
  );

  const treasurerIds = useMemo(
    () =>
      Array.from(
        new Set(committeeAssignments.filter((a) => a.role === 'Bendahara').map((a) => a.memberId))
      ),
    [committeeAssignments]
  );

  const verifierIds = useMemo(
    () =>
      Array.from(
        new Set(
          committeeAssignments.filter((a) => a.role === 'Verifikator').map((a) => a.memberId)
        )
      ),
    [committeeAssignments]
  );

  const mergedTotalCommitteeCount = committeeIds.length;

  const addRoleAssignment = (role: PpdbCommitteeRole, memberId: string) => {
    if (!memberId) return;
    setCommitteeAssignments((prev) => {
      if (prev.some((a) => a.role === role && a.memberId === memberId)) return prev;
      return [...prev, { memberId, role }];
    });
  };

  const removeRoleAssignment = (role: PpdbCommitteeRole, memberId: string) => {
    setCommitteeAssignments((prev) =>
      prev.filter((a) => !(a.role === role && a.memberId === memberId))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUnit) return;
    setSavingConfig(true);
    setSavedNotice(false);
    try {
      await onSaveConfig(activeUnit.id, {
        isOpen,
        academicYearLabel: academicYearLabel.trim() || '2026/2027',
        periodLabel: periodLabel.trim(),
        quota: Math.max(0, Number(quota) || 0),
        registrationFee: Math.max(0, Number(registrationFee) || 0),
        requirementsNote: requirementsNote.trim(),
        committeeIds,
        treasurerIds,
        verifierIds,
        committeeAssignments,
      });
      setSavedNotice(true);
    } catch {
      // Error banner is handled by parent onSaveConfig
    } finally {
      setSavingConfig(false);
    }
  };

  const handleQuickToggle = async () => {
    if (!activeUnit) return;
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    setSavingConfig(true);
    setSavedNotice(false);
    try {
      await onSaveConfig(activeUnit.id, {
        isOpen: nextOpen,
        academicYearLabel: academicYearLabel.trim() || '2026/2027',
        periodLabel: periodLabel.trim(),
        quota: Math.max(0, Number(quota) || 0),
        registrationFee: Math.max(0, Number(registrationFee) || 0),
        requirementsNote: requirementsNote.trim(),
        committeeIds,
        treasurerIds,
        verifierIds,
        committeeAssignments,
      });
      setSavedNotice(true);
    } catch {
      setIsOpen(!nextOpen);
    } finally {
      setSavingConfig(false);
    }
  };

  const openTreasurerModal = (reg: PpdbRegistration) => {
    setDocError(null);
    setTreasurerModalReg(reg);
    const existingTv = reg.treasurerVerification;
    setPayAmount(
      String(
        existingTv?.paymentAmount ?? currentConfig?.registrationFee ?? 150000
      )
    );
    setPayMethod(existingTv?.paymentMethod || 'Tunai');
    setPayDescription(
      existingTv?.paymentDescription || 'Biaya Pendaftaran & Formulir PPDB'
    );
    setPayTreasurerId(existingTv?.verifierMemberId || treasurerIds[0] || '');
    setPayNotes(existingTv?.notes || '');
  };

  const handleConfirmTreasurerVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!treasurerModalReg || !activeUnit) return;
    setVerifyingPayment(true);
    try {
      const updated = await onVerifyPayment(treasurerModalReg.id, {
        unitId: activeUnit.id,
        paymentAmount: Math.max(0, Number(payAmount) || 0),
        paymentMethod: payMethod,
        paymentDescription:
          payDescription.trim() || 'Biaya Pendaftaran & Formulir PPDB',
        verifierMemberId: payTreasurerId || undefined,
        notes: payNotes.trim() || undefined,
      });
      if (updated) {
        setTreasurerModalReg(null);
      }
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleTriggerPrintReceipt = async (reg: PpdbRegistration) => {
    setBusyRegId(reg.id);
    setDocError(null);
    try {
      if (reg.treasurerVerification?.receiptPrintedAt) {
        onOpenPrintReceipt(reg);
        return;
      }
      const updated = await onPrintReceipt(reg.id);
      if (updated) {
        onOpenPrintReceipt(updated);
      }
    } finally {
      setBusyRegId(null);
    }
  };

  const openTeamVerificationModal = (reg: PpdbRegistration) => {
    setDocError(null);
    setTeamModalReg(reg);
    setTeamVerifierId(reg.teamVerification?.verifierMemberId || verifierIds[0] || '');
    setTeamNotes(reg.teamVerification?.notes || '');
  };

  const handleConfirmTeamVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamModalReg || !activeUnit) return;
    setVerifyingTeam(true);
    try {
      const updated = await onVerifyTeam(teamModalReg.id, {
        unitId: activeUnit.id,
        verifierMemberId: teamVerifierId || undefined,
        notes: teamNotes.trim() || undefined,
      });
      if (updated) {
        setTeamModalReg(null);
      }
    } finally {
      setVerifyingTeam(false);
    }
  };

  if (!activeUnit) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Belum ada unit lembaga yang tersedia untuk pengelolaan PPDB.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Unit Selector */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Penerimaan Peserta Didik &amp; Santri Baru
          </p>
          <h1
            className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PPDB &amp; Panitia Pendaftaran Unit
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Aktifkan pendaftaran unit, tetapkan panitia PPDB dari guru/pengurus unit, dan verifikasi
            calon siswa/santri baru dari halaman website.
          </p>
        </div>

        {units.length > 1 && (
          <div className="w-full sm:w-72">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
              {isYayasanAdmin ? 'Pilih Unit / Lembaga' : 'Unit Kelolaan Anda'}
            </label>
            <select
              value={activeUnit.id}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            >
              {units.map((u) => {
                const cfg = ppdbConfigs.find((c) => c.unitId === u.id);
                return (
                  <option key={u.id} value={u.id}>
                    {u.name} — {cfg?.isOpen ? 'PPDB Aktif' : 'Nonaktif'}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Status PPDB {activeUnit.code}</p>
          <p
            className={`text-lg font-semibold mt-1 ${
              isOpen ? 'text-emerald-800' : 'text-slate-700'
            }`}
          >
            {isOpen ? 'Dibuka (Aktif)' : 'Ditutup (Nonaktif)'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {openUnitCount} dari {units.length} unit membuka PPDB
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Panitia &amp; Tim Verifikasi Unit</p>
          <p className="text-lg font-semibold text-slate-900 mt-1 tabular-nums">
            {mergedTotalCommitteeCount} Orang
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {treasurerIds.length} Bendahara · {verifierIds.length} Tim Verifikasi
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Pendaftar Masuk</p>
          <p className="text-lg font-semibold text-slate-900 mt-1 tabular-nums">
            {formatNumberID(unitRegistrations.length)} Calon
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Kuota unit: {formatNumberID(Number(quota) || 0)} kursi
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Diterima &amp; Masuk Induk</p>
          <p className="text-lg font-semibold text-slate-900 mt-1 tabular-nums">
            {acceptedCount} / {enrolledCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Diterima · Tercatat ke Data Siswa</p>
        </div>
      </div>

      {/* Pengaturan Aktivasi PPDB & Panitia PPDB Unit */}
      {isTeacherMode ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-emerald-800" />
                Status &amp; Susunan Panitia PPDB — {activeUnit.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {academicYearLabel} · {periodLabel} · Biaya Pendaftaran:{' '}
                {formatIDR(Math.max(0, Number(registrationFee) || 0))}
              </p>
            </div>
            <span
              className={`px-3 py-1 text-xs font-semibold rounded-lg border ${
                isOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {isOpen ? 'PPDB Aktif' : 'PPDB Nonaktif'}
            </span>
          </div>
          {committeeAssignments.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
              {committeeAssignments.map((item) => {
                const staff = staffById.get(item.memberId);
                const isSelf = currentTeacherId && item.memberId === currentTeacherId;
                return (
                  <span
                    key={`${item.role}-${item.memberId}`}
                    className={`px-2.5 py-1 text-xs rounded-lg border ${
                      isSelf
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                        : 'bg-stone-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {item.role}: {staff?.fullName || item.memberId}
                    {isSelf ? ' (Anda)' : ''}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-800" />
              Aktivasi PPDB &amp; Penunjukan Panitia — {activeUnit.name}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Jika minimal satu unit mengaktifkan PPDB, tombol Daftar di halaman website publik akan
              aktif otomatis.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleQuickToggle()}
            disabled={savingConfig}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              isOpen
                ? 'bg-emerald-800 text-white border-emerald-800 hover:bg-emerald-900'
                : 'bg-stone-100 text-slate-800 border-stone-300 hover:bg-stone-200'
            }`}
          >
            {isOpen ? 'Status: PPDB Aktif (Klik untuk Tutup)' : 'Status: PPDB Nonaktif (Klik untuk Aktifkan)'}
          </button>
        </div>

        {savedNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
            <span>
              Pengaturan PPDB dan susunan Panitia PPDB untuk <strong>{activeUnit.name}</strong>{' '}
              berhasil disimpan dan diperbarui di website.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tahun Ajaran PPDB
            </label>
            <input
              type="text"
              value={academicYearLabel}
              onChange={(e) => setAcademicYearLabel(e.target.value)}
              placeholder="2026/2027"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Gelombang / Periode Pendaftaran
            </label>
            <input
              type="text"
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              placeholder="Gelombang 1 · Jan–Jun 2026"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Kuota Penerimaan (Siswa/Santri)
            </label>
            <input
              type="number"
              min={0}
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Biaya Pendaftaran Default (Rp)
            </label>
            <input
              type="number"
              min={0}
              step={5000}
              value={registrationFee}
              onChange={(e) => setRegistrationFee(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              {formatIDR(Math.max(0, Number(registrationFee) || 0))} (acuan Bendahara PPDB)
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Catatan &amp; Persyaratan Pendaftaran (Ditampilkan di Website)
          </label>
          <textarea
            rows={2}
            value={requirementsNote}
            onChange={(e) => setRequirementsNote(e.target.value)}
            placeholder="Tuliskan persyaratan berkas, usia minimal, atau jadwal observasi calon siswa/santri..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
          />
        </div>

        {/* Susunan Panitia PPDB (Role & Guru Terpilih) */}
        <div className="pt-2 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-800" />
                Susunan Panitia PPDB — {activeUnit.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih guru terdaftar pada unit ini untuk masing-masing jabatan Panitia PPDB.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium tabular-nums">
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                Bendahara: {treasurerIds.length}
              </span>
              <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200">
                Verifikator: {verifierIds.length}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                Total Guru Terpilih: {mergedTotalCommitteeCount}
              </span>
            </div>
          </div>

          {unitTeacherCandidates.length === 0 ? (
            <p className="text-xs text-slate-500 p-4 bg-stone-50 border border-stone-200 rounded-lg">
              Belum ada pendidik/tendik aktif yang terdaftar pada {activeUnit.name}. Tambahkan di
              menu Data Pendidik &amp; Tendik terlebih dahulu untuk memilih Panitia PPDB.
            </p>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#fbf9f4] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3.5 w-48">Jabatan / Role</th>
                    <th className="py-2.5 px-3.5">Guru Terpilih</th>
                    <th className="py-2.5 px-3.5 w-72">Pilih Guru Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs bg-white">
                  {PPDB_COMMITTEE_ROLES.map((role) => {
                    const meta = COMMITTEE_ROLE_META[role];
                    const assignedForRole = committeeAssignments.filter((a) => a.role === role);
                    const assignedMemberIds = new Set(assignedForRole.map((a) => a.memberId));
                    const availableTeachers = unitTeacherCandidates.filter(
                      (person) => !assignedMemberIds.has(person.id)
                    );

                    return (
                      <tr key={role} className="hover:bg-stone-50/60">
                        <td className="py-2.5 px-3.5 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${meta.accent}`}
                          >
                            {meta.prefix} {role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 align-middle">
                          {assignedForRole.length === 0 ? (
                            <span className="text-[11px] text-slate-400 italic">
                              Belum dipilih
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {assignedForRole.map((item) => {
                                const staff = staffById.get(item.memberId);
                                return (
                                  <span
                                    key={`${role}-${item.memberId}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-stone-50 border border-slate-200 rounded-lg text-xs text-slate-900"
                                    title={staff?.detail || ''}
                                  >
                                    <span className="font-medium">
                                      {staff ? staff.fullName : item.memberId}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => removeRoleAssignment(role, item.memberId)}
                                      className="p-0.5 text-slate-400 hover:text-rose-700 rounded transition-colors"
                                      aria-label={`Hapus ${staff?.fullName || item.memberId} dari jabatan ${role}`}
                                      title="Keluarkan dari jabatan ini"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 align-middle">
                          <select
                            aria-label={`Pilih guru untuk jabatan ${role}`}
                            value=""
                            disabled={availableTeachers.length === 0}
                            onChange={(e) => {
                              if (e.target.value) {
                                addRoleAssignment(role, e.target.value);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 disabled:bg-slate-50 disabled:text-slate-400"
                          >
                            <option value="">
                              {availableTeachers.length === 0
                                ? 'Semua guru unit sudah dipilih'
                                : `+ Pilih guru (${availableTeachers.length})...`}
                            </option>
                            {availableTeachers.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.fullName} ({person.detail})
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isOpen}
              onChange={(e) => setIsOpen(e.target.checked)}
              className="rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
            />
            <span>Aktifkan PPDB untuk {activeUnit.name}</span>
          </label>

          <button
            type="submit"
            disabled={savingConfig}
            className="px-5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan & Panitia PPDB'}
          </button>
        </div>
      </form>
      )}

      {/* Daftar Pendaftar PPDB Masuk */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daftar Pendaftar Masuk — {activeUnit.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Alur wajib berurutan: <strong>1. Verifikasi Bendahara PPDB</strong> &rarr;{' '}
              <strong>2. Cetak Kwitansi Pembayaran</strong> &rarr;{' '}
              <strong>3. Tim Verifikasi PPDB Unit</strong> &rarr; Masuk Data Siswa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama / no. daftar..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | PpdbRegistrationStatus)
              }
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              <option value="ALL">Semua Status ({unitRegistrations.length})</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {docError && (
          <div className="mx-5 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-3 text-xs text-rose-800">
            <span>{docError}</span>
            <button
              type="button"
              onClick={() => setDocError(null)}
              className="p-1 text-rose-600 hover:text-rose-800"
              aria-label="Tutup pesan kesalahan dokumen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#fbf9f4] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">No. Daftar</th>
                <th className="py-3 px-4">Calon Siswa / Santri</th>
                <th className="py-3 px-4">Program &amp; Lembaga Pilihan</th>
                <th className="py-3 px-4">Orang Tua, Wali &amp; Alamat</th>
                <th className="py-3 px-4">Berkas Dokumen</th>
                <th className="py-3 px-4">Alur Verifikasi Unit &amp; Status</th>
                <th className="py-3 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredRegistrations.map((reg) => {
                const regUnitIds = getRegistrationUnitIds(reg);
                const regEnrolledIds = getRegistrationEnrolledUnitIds(reg);
                const isEnrolledInActiveUnit = regEnrolledIds.includes(activeUnit.id);
                const hasUnenrolledUnits = regUnitIds.some(
                  (uid) => !regEnrolledIds.includes(uid)
                );
                const isBusy = busyRegId === reg.id;
                const docs = reg.documents || [];
                const regionSummary = [
                  reg.villageName ? `Desa/Kel. ${reg.villageName}` : '',
                  reg.districtName ? `Kec. ${reg.districtName}` : '',
                  reg.regencyName || '',
                  reg.provinceName || '',
                ]
                  .filter(Boolean)
                  .join(', ');

                const treasurerDone = Boolean(reg.treasurerVerification?.verified);
                const receiptPrinted = Boolean(reg.treasurerVerification?.receiptPrintedAt);
                const teamDone = Boolean(reg.teamVerification?.verified);
                const isRejected = reg.status === 'Ditolak';

                return (
                  <tr key={reg.id} className="hover:bg-stone-50/70">
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <span className="font-mono font-semibold text-slate-900 block">
                        {reg.registrationNumber}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(reg.createdAt).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenPrintSlip(reg)}
                        className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors"
                        title="Cetak Bukti Pendaftaran PPDB"
                      >
                        <Printer className="w-3 h-3" />
                        Bukti Daftar
                      </button>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-semibold text-slate-900">{reg.fullName}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {reg.gender} · {reg.birthPlace}, {reg.birthDate}
                      </p>
                      <p className="text-[11px] text-slate-500">Asal: {reg.previousSchool}</p>
                      {reg.notes && (
                        <p className="text-[11px] text-emerald-900 mt-1">Catatan: {reg.notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-medium text-slate-800">{reg.targetProgram}</p>
                      <div className="mt-1.5 space-y-1">
                        {regUnitIds.map((uid) => {
                          const unitObj = unitLabelMap.get(uid);
                          const isCurrent = uid === activeUnit.id;
                          const isUidEnrolled = regEnrolledIds.includes(uid);
                          return (
                            <div
                              key={uid}
                              className={`text-[11px] flex items-center gap-1.5 ${
                                isCurrent ? 'font-semibold text-emerald-900' : 'text-slate-600'
                              }`}
                            >
                              <span>• {unitObj ? unitObj.name : uid}</span>
                              {unitObj?.category && (
                                <span className="text-slate-400">({unitObj.category})</span>
                              )}
                              {isUidEnrolled && (
                                <span className="text-emerald-700 font-medium">· Tercatat</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top min-w-[215px]">
                      <p className="font-medium text-slate-900">
                        {reg.guardianName}
                        {reg.guardianRelation && (
                          <span className="ml-1 text-[11px] font-normal text-slate-500">
                            ({reg.guardianRelation})
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-slate-600">{reg.guardianPhone}</p>
                      {(reg.father || reg.mother) && (
                        <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                          {reg.father && (
                            <p className="truncate max-w-[230px]">
                              Ayah: <span className="font-medium text-slate-800">{reg.father.fullName}</span>{' '}
                              <span className="text-slate-400">({reg.father.lifeStatus})</span>
                            </p>
                          )}
                          {reg.mother && (
                            <p className="truncate max-w-[230px]">
                              Ibu: <span className="font-medium text-slate-800">{reg.mother.fullName}</span>{' '}
                              <span className="text-slate-400">({reg.mother.lifeStatus})</span>
                            </p>
                          )}
                        </div>
                      )}
                      {regionSummary ? (
                        <div className="mt-1 space-y-0.5 max-w-[230px]">
                          <p
                            className="text-[11px] text-emerald-900 flex items-start gap-1"
                            title={regionSummary}
                          >
                            <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-emerald-700" />
                            <span className="line-clamp-2">{regionSummary}</span>
                          </p>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 max-w-[230px] truncate" title={reg.address}>
                          {reg.address}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setParentDetailReg(reg)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-sky-800 hover:text-sky-950 underline underline-offset-2"
                      >
                        <Info className="w-3 h-3" />
                        Detail Lengkap Ortu &amp; Wali
                      </button>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      {docs.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Belum ada berkas</span>
                      ) : (
                        <div className="space-y-1.5 min-w-[155px]">
                          {docs.map((doc) => {
                            const isLoading = loadingDocKey === `${reg.id}:${doc.id}`;
                            return (
                              <button
                                key={doc.id}
                                type="button"
                                disabled={isLoading}
                                onClick={() => void handleOpenDocument(reg, doc)}
                                className="w-full flex items-center justify-between gap-2 px-2 py-1 text-left text-[11px] bg-stone-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-md text-slate-700 hover:text-emerald-900 transition-colors"
                                title={`Lihat ${doc.docType} (${doc.fileName})`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <FileText className="w-3 h-3 text-emerald-800 shrink-0" />
                                  <span className="truncate font-medium">{doc.docType}</span>
                                </span>
                                <span className="flex items-center gap-1 shrink-0 text-[10px] text-slate-500">
                                  {isLoading ? '...' : formatFileSize(doc.sizeBytes)}
                                  <Eye className="w-3 h-3 text-emerald-800" />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top min-w-[235px] space-y-2">
                      {(() => {
                        const canActAsTreasurer =
                          !isTeacherMode ||
                          Boolean(currentTeacherId && treasurerIds.includes(currentTeacherId));
                        const canActAsVerifier =
                          !isTeacherMode ||
                          Boolean(currentTeacherId && verifierIds.includes(currentTeacherId));
                        return (
                          <>
                      {/* 1. Verifikasi Bendahara PPDB Unit */}
                      <div className="space-y-1.5">
                        {treasurerDone ? (
                          <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-emerald-900">
                                1. Bendahara PPDB ✓
                              </span>
                              {!isRejected && !teamDone && canActAsTreasurer && (
                                <button
                                  type="button"
                                  onClick={() => openTreasurerModal(reg)}
                                  className="text-[10px] text-emerald-800 underline hover:text-emerald-950"
                                >
                                  Ubah
                                </button>
                              )}
                            </div>
                            <p className="text-slate-700 font-mono text-[10px] mt-0.5">
                              {reg.treasurerVerification?.receiptNumber} ·{' '}
                              {formatIDR(reg.treasurerVerification?.paymentAmount || 0)}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              Oleh: {reg.treasurerVerification?.verifiedBy}
                            </p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || isRejected || !canActAsTreasurer}
                            onClick={() => openTreasurerModal(reg)}
                            title={
                              !canActAsTreasurer
                                ? 'Khusus Guru yang ditunjuk sebagai Bendahara PPDB Unit'
                                : 'Verifikasi pembayaran oleh Bendahara PPDB Unit'
                            }
                            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 disabled:opacity-40 transition-colors"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>1. Verifikasi Bendahara Unit</span>
                          </button>
                        )}

                        {/* 2. Cetak Kwitansi Pembayaran */}
                        <button
                          type="button"
                          disabled={isBusy || !treasurerDone}
                          onClick={() => void handleTriggerPrintReceipt(reg)}
                          title={
                            treasurerDone
                              ? 'Cetak Kwitansi Pembayaran PPDB'
                              : 'Harus diverifikasi Bendahara PPDB unit terlebih dahulu'
                          }
                          className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                            receiptPrinted
                              ? 'text-emerald-900 bg-emerald-50 border-emerald-300 hover:bg-emerald-100'
                              : treasurerDone
                                ? 'text-sky-950 bg-sky-50 border-sky-300 hover:bg-sky-100'
                                : 'text-slate-400 bg-slate-50 border-slate-200 cursor-not-allowed'
                          }`}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>
                            {receiptPrinted
                              ? '2. Kwitansi Dicetak ✓ (Cetak Ulang)'
                              : '2. Cetak Kwitansi Pembayaran'}
                          </span>
                        </button>

                        {/* 3. Tim Verifikasi PPDB Unit */}
                        {teamDone ? (
                          <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[11px]">
                            <p className="font-semibold text-emerald-900">
                              3. Tim Verifikasi PPDB ✓
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              Oleh: {reg.teamVerification?.verifiedBy}
                            </p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              isBusy ||
                              isRejected ||
                              !treasurerDone ||
                              !receiptPrinted ||
                              !canActAsVerifier
                            }
                            onClick={() => openTeamVerificationModal(reg)}
                            title={
                              !canActAsVerifier
                                ? 'Khusus Guru yang ditunjuk sebagai Tim Verifikator PPDB Unit'
                                : !treasurerDone
                                  ? 'Selesaikan verifikasi Bendahara PPDB terlebih dahulu'
                                  : !receiptPrinted
                                    ? 'Cetak kwitansi pembayaran terlebih dahulu sebelum verifikasi tim'
                                    : 'Verifikasi kelayakan berkas oleh Tim Verifikasi PPDB Unit'
                            }
                            className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                              treasurerDone && receiptPrinted && !isRejected && canActAsVerifier
                                ? 'text-white bg-emerald-800 border-emerald-800 hover:bg-emerald-900'
                                : 'text-slate-400 bg-slate-50 border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>3. Tim Verifikasi PPDB Unit</span>
                          </button>
                        )}
                      </div>

                      {!isTeacherMode && (
                        <select
                          value={reg.status}
                          disabled={isBusy}
                          onChange={async (e) => {
                            setBusyRegId(reg.id);
                            try {
                              await onUpdateStatus(
                                reg.id,
                                e.target.value as PpdbRegistrationStatus
                              );
                            } finally {
                              setBusyRegId(null);
                            }
                          }}
                          className="w-full px-2.5 py-1 text-[11px] bg-white border border-slate-300 rounded-lg text-slate-800"
                        >
                          {STATUS_OPTIONS.map((st) => {
                            const optionDisabled =
                              (st === 'Terverifikasi Bendahara' && !treasurerDone) ||
                              (st === 'Kwitansi Dicetak' && (!treasurerDone || !receiptPrinted)) ||
                              ((st === 'Terverifikasi' || st === 'Diterima') &&
                                (!treasurerDone || !receiptPrinted || !teamDone));
                            return (
                              <option key={st} value={st} disabled={optionDisabled}>
                                Status: {st}
                              </option>
                            );
                          })}
                        </select>
                      )}
                          </>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      {isTeacherMode ? (
                        <span className="text-[11px] text-slate-500">
                          {isEnrolledInActiveUnit
                            ? 'Masuk Data Siswa'
                            : teamDone
                              ? 'Siap diterima Pengurus Unit'
                              : reg.status}
                        </span>
                      ) : (
                      <div className="inline-flex flex-col items-end gap-1.5">
                        <div className="inline-flex items-center gap-1.5">
                          {isEnrolledInActiveUnit ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                              <UserCheck className="w-3.5 h-3.5" />
                              Masuk Data Siswa
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || isRejected || !teamDone}
                              onClick={async () => {
                                setBusyRegId(reg.id);
                                try {
                                  await onEnrollStudent(reg.id, activeUnit.id);
                                } finally {
                                  setBusyRegId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-40 transition-colors"
                              title={
                                !teamDone
                                  ? 'Selesaikan Verifikasi Bendahara -> Cetak Kwitansi -> Tim Verifikasi PPDB Unit terlebih dahulu'
                                  : `Terima dan masukkan ke Data Siswa (${activeUnit.name})`
                              }
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              {regUnitIds.length > 1 ? 'Masuk Unit Ini' : 'Masukkan ke Siswa'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteRegistration(reg)}
                            className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                            aria-label={`Hapus pendaftaran ${reg.fullName}`}
                            title="Hapus Pendaftar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {isYayasanAdmin && regUnitIds.length > 1 && hasUnenrolledUnits && (
                          <button
                            type="button"
                            disabled={isBusy || isRejected || !teamDone}
                            onClick={async () => {
                              setBusyRegId(reg.id);
                              try {
                                await onEnrollStudent(reg.id);
                              } finally {
                                setBusyRegId(null);
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-40 transition-colors"
                            title="Masukkan ke Data Siswa untuk semua unit pilihan sekaligus"
                          >
                            Masuk Semua Unit ({regUnitIds.length})
                          </button>
                        )}
                      </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredRegistrations.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Belum ada pendaftar PPDB untuk {activeUnit.name} sesuai filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* In-App Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${previewDoc.doc.docType}`}
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-[#fbf9f4]">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-800">
                  {previewDoc.doc.docType}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {previewDoc.reg.fullName} ({previewDoc.reg.registrationNumber}) —{' '}
                  {previewDoc.doc.fileName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Ukuran: {formatFileSize(previewDoc.doc.sizeBytes)} · Tipe:{' '}
                  {previewDoc.doc.mimeType}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.objectUrl}
                  download={previewDoc.doc.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh
                </a>
                <button
                  type="button"
                  onClick={handleClosePreview}
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  aria-label="Tutup pratinjau dokumen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-stone-100 flex-1 overflow-auto flex items-center justify-center">
              {previewDoc.doc.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.objectUrl}
                  alt={`${previewDoc.doc.docType} - ${previewDoc.reg.fullName}`}
                  className="max-h-[70vh] w-auto object-contain rounded-lg border border-slate-200 bg-white shadow-xs"
                />
              ) : previewDoc.doc.mimeType === 'application/pdf' ? (
                <PdfBlobViewer
                  blob={previewDoc.blob}
                  objectUrl={previewDoc.objectUrl}
                  fileName={previewDoc.doc.fileName}
                />
              ) : (
                <div className="text-center p-8 text-xs text-slate-600 space-y-3">
                  <p>Pratinjau langsung tidak tersedia untuk format berkas ini.</p>
                  <a
                    href={previewDoc.objectUrl}
                    download={previewDoc.doc.fileName}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Berkas ({previewDoc.doc.fileName})
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Verifikasi Bendahara PPDB Unit */}
      {treasurerModalReg && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Verifikasi Bendahara PPDB Unit"
        >
          <form
            onSubmit={handleConfirmTreasurerVerify}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-[#fbf9f4] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-amber-800">
                  Tahap 1 · Verifikasi Pembayaran PPDB
                </p>
                <h3 className="text-base font-semibold text-slate-900">
                  Bendahara PPDB — {activeUnit.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTreasurerModalReg(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Tutup modal verifikasi bendahara"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-1">
                <p className="font-semibold text-slate-900">
                  {treasurerModalReg.fullName}{' '}
                  <span className="font-mono text-slate-500">
                    ({treasurerModalReg.registrationNumber})
                  </span>
                </p>
                <p className="text-slate-600">
                  Wali: {treasurerModalReg.guardianName} ({treasurerModalReg.guardianRelation || 'Wali'}) ·{' '}
                  {treasurerModalReg.guardianPhone}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nominal Pembayaran (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                  <p className="text-[11px] text-emerald-800 mt-1 font-medium">
                    {formatIDR(Math.max(0, Number(payAmount) || 0))}
                  </p>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Metode Pembayaran
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => {
                      const next = e.target.value as
                        | 'Tunai'
                        | 'Transfer Bank'
                        | 'Bebas Biaya / Beasiswa';
                      setPayMethod(next);
                      if (next === 'Bebas Biaya / Beasiswa') {
                        setPayAmount('0');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Tunai">Tunai</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Bebas Biaya / Beasiswa">Bebas Biaya / Beasiswa</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Keterangan Pembayaran (Tercetak di Kwitansi)
                </label>
                <input
                  type="text"
                  required
                  value={payDescription}
                  onChange={(e) => setPayDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Petugas Bendahara PPDB Unit
                </label>
                <select
                  value={payTreasurerId}
                  onChange={(e) => setPayTreasurerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">Otomatis (Akun Pengurus Login Saat Ini)</option>
                  {unitTeacherCandidates.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                      {treasurerIds.includes(p.id) ? ' — (Bendahara PPDB Unit)' : ` — (${p.detail})`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Catatan Bendahara (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Misal: Lunas biaya formulir & registrasi awal..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#fbf9f4] border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTreasurerModalReg(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={verifyingPayment}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50"
              >
                {verifyingPayment
                  ? 'Memverifikasi...'
                  : 'Sahkan Pembayaran & Terbitkan No. Kwitansi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Tim Verifikasi PPDB Unit */}
      {teamModalReg && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tim Verifikasi PPDB Unit"
        >
          <form
            onSubmit={handleConfirmTeamVerify}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-[#fbf9f4] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-800">
                  Tahap 3 · Verifikasi Akhir Berkas &amp; Kelayakan
                </p>
                <h3 className="text-base font-semibold text-slate-900">
                  Tim Verifikasi PPDB — {activeUnit.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTeamModalReg(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Tutup modal tim verifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-1">
                <p className="font-semibold text-slate-900">
                  {teamModalReg.fullName}{' '}
                  <span className="font-mono text-slate-500">
                    ({teamModalReg.registrationNumber})
                  </span>
                </p>
                <p className="text-emerald-900">
                  ✓ Kwitansi <strong>{teamModalReg.treasurerVerification?.receiptNumber}</strong> telah
                  diverifikasi Bendahara ({teamModalReg.treasurerVerification?.verifiedBy}) dan
                  dicetak.
                </p>
                <p className="text-slate-600">
                  Berkas terunggah: {(teamModalReg.documents || []).length} dokumen
                </p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Petugas Tim Verifikasi PPDB Unit
                </label>
                <select
                  value={teamVerifierId}
                  onChange={(e) => setTeamVerifierId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">Otomatis (Akun Pengurus Login Saat Ini)</option>
                  {unitTeacherCandidates.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                      {verifierIds.includes(p.id)
                        ? ' — (Verifikator PPDB Unit)'
                        : ` — (${p.detail})`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Catatan Tim Verifikasi (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={teamNotes}
                  onChange={(e) => setTeamNotes(e.target.value)}
                  placeholder="Misal: Berkas KK, Akta, & data orang tua lengkap dan valid..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#fbf9f4] border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTeamModalReg(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={verifyingTeam}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50"
              >
                {verifyingTeam ? 'Memverifikasi...' : 'Sahkan Verifikasi Tim PPDB Unit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Detail Orang Tua & Wali */}
      {parentDetailReg && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Detail Identitas Orang Tua dan Wali"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-[#fbf9f4] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-800">
                  Identitas Orang Tua &amp; Wali Pendaftar
                </p>
                <h3 className="text-base font-semibold text-slate-900">
                  {parentDetailReg.fullName} ({parentDetailReg.registrationNumber})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setParentDetailReg(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Tutup detail orang tua"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(
                  [
                    { title: 'Ayah Kandung', data: parentDetailReg.father },
                    { title: 'Ibu Kandung', data: parentDetailReg.mother },
                    {
                      title: `Wali Aktif (${parentDetailReg.guardianRelation || 'Wali'})`,
                      data: parentDetailReg.guardian,
                    },
                  ] as Array<{ title: string; data?: ParentPersonIdentity }>
                ).map((blk) => (
                  <div
                    key={blk.title}
                    className="border border-slate-200 rounded-xl p-4 bg-stone-50/70 space-y-2"
                  >
                    <h4 className="font-semibold text-slate-900 border-b border-slate-200 pb-1.5">
                      {blk.title}
                    </h4>
                    {blk.data ? (
                      <dl className="space-y-1.5">
                        <div>
                          <dt className="text-slate-500">Nama Lengkap</dt>
                          <dd className="font-semibold text-slate-900">{blk.data.fullName}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Tempat, Tanggal Lahir</dt>
                          <dd className="font-medium text-slate-800">
                            {blk.data.birthPlace}, {blk.data.birthDate}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">NIK (16 Digit)</dt>
                          <dd className="font-mono text-slate-800">{blk.data.nik || '-'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Status</dt>
                          <dd
                            className={`font-semibold ${
                              blk.data.lifeStatus === 'Sudah Meninggal'
                                ? 'text-rose-700'
                                : 'text-emerald-800'
                            }`}
                          >
                            {blk.data.lifeStatus}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Pekerjaan</dt>
                          <dd className="font-medium text-slate-800">{blk.data.occupation}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Penghasilan</dt>
                          <dd className="font-medium text-slate-800">{blk.data.monthlyIncome}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-slate-500">
                        {blk.title.startsWith('Wali')
                          ? `${parentDetailReg.guardianName} · ${parentDetailReg.guardianOccupation || '-'}`
                          : 'Data terperinci tidak tersedia.'}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-1">
                <p className="font-semibold text-slate-900">Kontak Wali &amp; Domisili</p>
                <p className="text-slate-700">
                  No. Telepon / WhatsApp:{' '}
                  <span className="font-mono font-semibold">{parentDetailReg.guardianPhone}</span>
                </p>
                <p className="text-slate-600">{parentDetailReg.address}</p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#fbf9f4] border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = parentDetailReg;
                  setParentDetailReg(null);
                  onOpenPrintSlip(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Bukti Pendaftaran
              </button>
              <button
                type="button"
                onClick={() => setParentDetailReg(null)}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
