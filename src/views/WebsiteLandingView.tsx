import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  Printer,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { FoundationLogo } from '../components/FoundationLogo';
import { UnitStructureChart, YayasanStructureChart } from '../components/OrgStructureChart';
import { PdfBlobViewer } from '../components/PdfBlobViewer';
import {
  PpdbRegistrationSlipModal,
  PpdbRegistrationSlipSheet,
} from '../components/PpdbPrintComponents';
import { RegionSelector } from '../components/RegionSelector';
import { ResilientImage } from '../components/ResilientImage';
import { ProgramStatusText } from '../components/StatusText';
import { api } from '../lib/api';
import { formatCompactIDR, formatNumberID } from '../lib/format';
import { downloadPpdbRegistrationSlipPdf } from '../lib/pdfExport';
import { resolveWebsiteDisplayConfig } from '../lib/websiteDefaults';
import type {
  AuthUser,
  FoundationUnit,
  GuardianSource,
  ParentLifeStatus,
  ParentPersonIdentity,
  PpdbDocumentType,
  PpdbDocumentUploadPayload,
  PublicPpdbSlipSummary,
  PublicSiteData,
  RegionSelection,
  UnitCategory,
} from '../types/foundation';

const PPDB_DOC_SLOTS: Array<{
  docType: PpdbDocumentType;
  hint: string;
}> = [
  { docType: 'Kartu Keluarga (KK)', hint: 'PDF / JPG / PNG, maks 2 MB' },
  { docType: 'Akta Kelahiran', hint: 'PDF / JPG / PNG, maks 2 MB' },
  { docType: 'Pas Foto', hint: 'JPG / PNG / WEBP latar merah/biru, maks 2 MB' },
  { docType: 'Ijazah / SKL', hint: 'Opsional bila belum lulus, PDF / JPG / PNG, maks 2 MB' },
];

const EMPTY_REGION_SELECTION: RegionSelection = {
  provinceCode: '',
  provinceName: '',
  regencyCode: '',
  regencyName: '',
  districtCode: '',
  districtName: '',
  villageCode: '',
  villageName: '',
  addressDetail: '',
};

const EMPTY_PARENT_IDENTITY: ParentPersonIdentity = {
  fullName: '',
  birthPlace: '',
  birthDate: '',
  nik: '',
  lifeStatus: 'Masih Hidup',
  occupation: '',
  monthlyIncome: '',
};

const INCOME_BRACKETS = [
  'Tidak Berpenghasilan',
  '< Rp 1.000.000',
  'Rp 1.000.000 – Rp 2.500.000',
  'Rp 2.500.000 – Rp 5.000.000',
  'Rp 5.000.000 – Rp 10.000.000',
  '> Rp 10.000.000',
];

const FOUR_CATEGORIES: UnitCategory[] = [
  'Formal',
  'Non Formal',
  'Extrakurikuler',
  'Organisasi',
];

interface WebsiteLandingViewProps {
  site: PublicSiteData;
  currentUser: AuthUser | null;
  onOpenLogin: () => void;
  onOpenDashboard: () => void;
}

export function WebsiteLandingView({
  site,
  currentUser,
  onOpenLogin,
  onOpenDashboard,
}: WebsiteLandingViewProps) {
  const {
    foundation,
    units,
    programs,
    centralBoard,
    unitBoard = [],
    ppdbUnits = [],
  } = site;
  const webCfg = useMemo(
    () => resolveWebsiteDisplayConfig(foundation.websiteConfig),
    [foundation.websiteConfig]
  );
  const hiddenUnitIdsSet = useMemo(
    () => new Set(webCfg.hiddenUnitIds || []),
    [webCfg.hiddenUnitIds]
  );
  const visibleDirectoryUnits = useMemo(
    () => units.filter((u) => !hiddenUnitIdsSet.has(u.id)),
    [units, hiddenUnitIdsSet]
  );

  const [selectedCategory, setSelectedCategory] = useState<'ALL' | UnitCategory>('ALL');
  const [activeStructureScope, setActiveStructureScope] = useState<string>('YAYASAN');
  const [activeUnitDetail, setActiveUnitDetail] = useState<FoundationUnit | null>(null);

  // PPDB Registration Form & Popup State
  const ppdbByUnitId = useMemo(
    () => new Map(ppdbUnits.map((item) => [item.unitId, item])),
    [ppdbUnits]
  );
  const openPpdbUnits = useMemo(() => ppdbUnits.filter((item) => item.isOpen), [ppdbUnits]);
  const openPpdbUnitIdsSet = useMemo(
    () => new Set(openPpdbUnits.map((item) => item.unitId)),
    [openPpdbUnits]
  );
  const hasAnyOpenPpdb = openPpdbUnits.length > 0;

  const activePpdbUnits = useMemo(
    () => units.filter((u) => openPpdbUnitIdsSet.has(u.id)),
    [units, openPpdbUnitIdsSet]
  );

  const [ppdbModalOpen, setPpdbModalOpen] = useState(false);
  const [ppdbStep, setPpdbStep] = useState<1 | 2 | 3 | 4>(1);
  const [previewPpdbUnitId, setPreviewPpdbUnitId] = useState<string>(
    () => openPpdbUnits[0]?.unitId || units[0]?.id || ''
  );
  const [selectedPpdbUnitIds, setSelectedPpdbUnitIds] = useState<string[]>(() =>
    openPpdbUnits[0]?.unitId ? [openPpdbUnits[0].unitId] : []
  );
  const [studentFullName, setStudentFullName] = useState('');
  const [studentGender, setStudentGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [birthPlace, setBirthPlace] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [targetProgram, setTargetProgram] = useState('');
  const [fatherData, setFatherData] = useState<ParentPersonIdentity>(() => ({
    ...EMPTY_PARENT_IDENTITY,
  }));
  const [motherData, setMotherData] = useState<ParentPersonIdentity>(() => ({
    ...EMPTY_PARENT_IDENTITY,
  }));
  const [guardianSource, setGuardianSource] = useState<GuardianSource>('SAMA_AYAH');
  const [manualGuardianData, setManualGuardianData] = useState<ParentPersonIdentity>(() => ({
    ...EMPTY_PARENT_IDENTITY,
  }));
  const [guardianPhone, setGuardianPhone] = useState('');
  const [regionAddress, setRegionAddress] = useState<RegionSelection>(EMPTY_REGION_SELECTION);
  const [ppdbNotes, setPpdbNotes] = useState('');
  const [uploadedDocs, setUploadedDocs] = useState<
    Record<PpdbDocumentType, (PpdbDocumentUploadPayload & { sizeBytes: number }) | undefined>
  >({
    'Kartu Keluarga (KK)': undefined,
    'Akta Kelahiran': undefined,
    'Pas Foto': undefined,
    'Ijazah / SKL': undefined,
  });
  const [submittingPpdb, setSubmittingPpdb] = useState(false);
  const [ppdbError, setPpdbError] = useState('');
  const [ppdbReceipt, setPpdbReceipt] = useState<{
    registrationNumber: string;
    unitNames: string[];
    status: string;
    slip: PublicPpdbSlipSummary;
  } | null>(null);
  const [printSlip, setPrintSlip] = useState<PublicPpdbSlipSummary | null>(null);
  const [previewUploadedDoc, setPreviewUploadedDoc] =
    useState<PpdbDocumentUploadPayload | null>(null);
  const [savingDirectPdf, setSavingDirectPdf] = useState(false);

  const ppdbModalBodyRef = useRef<HTMLDivElement>(null);
  const fileInputRefs = useRef<Partial<Record<PpdbDocumentType, HTMLInputElement | null>>>({});
  const pickingFileRef = useRef(false);

  const effectiveGuardian = useMemo<ParentPersonIdentity>(() => {
    if (guardianSource === 'SAMA_AYAH') return fatherData;
    if (guardianSource === 'SAMA_IBU') return motherData;
    return manualGuardianData;
  }, [guardianSource, fatherData, motherData, manualGuardianData]);

  const effectiveGuardianRelation: 'Ayah' | 'Ibu' | 'Wali' =
    guardianSource === 'SAMA_AYAH'
      ? 'Ayah'
      : guardianSource === 'SAMA_IBU'
        ? 'Ibu'
        : 'Wali';

  useEffect(() => {
    if (!previewPpdbUnitId || !units.some((u) => u.id === previewPpdbUnitId)) {
      setPreviewPpdbUnitId(openPpdbUnits[0]?.unitId || units[0]?.id || '');
    }
  }, [units, openPpdbUnits, previewPpdbUnitId]);

  useEffect(() => {
    setSelectedPpdbUnitIds((prev) => prev.filter((id) => openPpdbUnitIdsSet.has(id)));
  }, [openPpdbUnitIdsSet]);

  useEffect(() => {
    if (
      activeStructureScope !== 'YAYASAN' &&
      !visibleDirectoryUnits.some((u) => u.id === activeStructureScope)
    ) {
      setActiveStructureScope('YAYASAN');
    }
  }, [activeStructureScope, visibleDirectoryUnits]);

  useEffect(() => {
    if (!ppdbModalOpen) return;
    let releaseTimer: number | undefined;
    const handleWindowFocus = () => {
      if (pickingFileRef.current) {
        releaseTimer = window.setTimeout(() => {
          pickingFileRef.current = false;
        }, 450);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (previewUploadedDoc) {
        setPreviewUploadedDoc(null);
        return;
      }
      if (printSlip) {
        setPrintSlip(null);
        return;
      }
      if (pickingFileRef.current) {
        return;
      }
      // Keep multi-step modal open if user is uploading docs on step 4
      if (ppdbStep === 4) {
        return;
      }
      setPpdbModalOpen(false);
    };
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      if (releaseTimer) window.clearTimeout(releaseTimer);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [ppdbModalOpen, ppdbStep, previewUploadedDoc, printSlip]);

  const previewPpdbUnit = useMemo(
    () => units.find((u) => u.id === previewPpdbUnitId) || null,
    [units, previewPpdbUnitId]
  );
  const previewPpdbConfig = previewPpdbUnitId ? ppdbByUnitId.get(previewPpdbUnitId) || null : null;

  const togglePpdbUnit = (unitId: string) => {
    if (!openPpdbUnitIdsSet.has(unitId)) return;
    setSelectedPpdbUnitIds((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
    );
  };

  const openPpdbPopup = (preselectUnitId?: string) => {
    setPpdbError('');
    setPpdbStep(1);
    if (preselectUnitId && openPpdbUnitIdsSet.has(preselectUnitId)) {
      setSelectedPpdbUnitIds((prev) =>
        prev.includes(preselectUnitId) ? prev : [...prev, preselectUnitId]
      );
    } else if (selectedPpdbUnitIds.length === 0 && openPpdbUnits[0]?.unitId) {
      setSelectedPpdbUnitIds([openPpdbUnits[0].unitId]);
    }
    setPpdbModalOpen(true);
  };

  const validatePpdbStep = (step: 1 | 2 | 3): string | null => {
    if (step === 1) {
      if (!hasAnyOpenPpdb) {
        return 'Pendaftaran siswa/santri baru saat ini belum dibuka oleh unit lembaga mana pun.';
      }
      const validSelectedIds = selectedPpdbUnitIds.filter((id) => openPpdbUnitIdsSet.has(id));
      if (validSelectedIds.length === 0) {
        return 'Pilih minimal satu lembaga aktif yang ingin dimasuki calon siswa/santri.';
      }
      return null;
    }
    if (step === 2) {
      if (!studentFullName.trim() || !birthPlace.trim() || !birthDate) {
        return 'Nama lengkap, tempat lahir, dan tanggal lahir calon siswa/santri wajib diisi.';
      }
      if (
        !regionAddress.provinceName ||
        !regionAddress.regencyName ||
        !regionAddress.districtName ||
        !regionAddress.villageName ||
        !regionAddress.addressDetail?.trim()
      ) {
        return 'Alamat lengkap wajib memilih Provinsi, Kabupaten/Kota, Kecamatan, Desa/Kelurahan, dan detail jalan/RT/RW.';
      }
      return null;
    }
    if (step === 3) {
      const checkParent = (p: ParentPersonIdentity, label: string): string | null => {
        if (!p.fullName.trim() || !p.birthPlace.trim() || !p.birthDate) {
          return `Nama lengkap, tempat lahir, dan tanggal lahir ${label} wajib diisi.`;
        }
        const cleanNik = p.nik.replace(/\s+/g, '').trim();
        if (p.lifeStatus === 'Masih Hidup') {
          if (!/^\d{16}$/.test(cleanNik)) {
            return `NIK ${label} wajib diisi 16 digit angka sesuai KK/KTP.`;
          }
          if (!p.occupation.trim() || !p.monthlyIncome.trim()) {
            return `Pekerjaan dan penghasilan ${label} wajib diisi.`;
          }
        } else if (cleanNik && !/^\d{16}$/.test(cleanNik)) {
          return `NIK ${label} harus 16 digit angka jika diisi.`;
        }
        return null;
      };

      const errFather = checkParent(fatherData, 'Ayah Kandung');
      if (errFather) return errFather;

      const errMother = checkParent(motherData, 'Ibu Kandung');
      if (errMother) return errMother;

      if (guardianSource === 'SAMA_AYAH' && fatherData.lifeStatus === 'Sudah Meninggal') {
        return 'Wali tidak dapat disamakan dengan Ayah karena berstatus Sudah Meninggal. Silakan pilih Wali sama dengan Ibu atau isi kolom Wali secara manual.';
      }
      if (guardianSource === 'SAMA_IBU' && motherData.lifeStatus === 'Sudah Meninggal') {
        return 'Wali tidak dapat disamakan dengan Ibu karena berstatus Sudah Meninggal. Silakan pilih Wali sama dengan Ayah atau isi kolom Wali secara manual.';
      }
      if (guardianSource === 'LAINNYA') {
        const errGuardian = checkParent(manualGuardianData, 'Wali');
        if (errGuardian) return errGuardian;
        if (manualGuardianData.lifeStatus === 'Sudah Meninggal') {
          return 'Status Wali harus Masih Hidup sebagai penanggung jawab aktif calon siswa.';
        }
      }

      if (!guardianPhone.trim()) {
        return 'Nomor WhatsApp/telepon aktif orang tua/wali wajib diisi.';
      }
      return null;
    }
    return null;
  };

  const handleNextPpdbStep = () => {
    setPpdbError('');
    if (ppdbStep < 4) {
      const err = validatePpdbStep(ppdbStep as 1 | 2 | 3);
      if (err) {
        setPpdbError(err);
        return;
      }
      setPpdbStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
    }
  };

  const resolveAllowedMime = (file: File): string | null => {
    const rawMime = (file.type || '').toLowerCase().trim();
    if (rawMime === 'image/jpg' || rawMime === 'image/pjpeg') return 'image/jpeg';
    if (
      rawMime === 'application/pdf' ||
      rawMime === 'image/jpeg' ||
      rawMime === 'image/png' ||
      rawMime === 'image/webp'
    ) {
      return rawMime;
    }
    const lowerName = (file.name || '').toLowerCase();
    if (lowerName.endsWith('.pdf')) return 'application/pdf';
    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.webp')) return 'image/webp';
    return null;
  };

  const handleSelectPpdbFile = (
    docType: PpdbDocumentType,
    file: File | null,
    inputEl?: HTMLInputElement | null
  ) => {
    pickingFileRef.current = false;
    setPpdbError('');
    if (!file) {
      if (inputEl) inputEl.value = '';
      setUploadedDocs((prev) => ({ ...prev, [docType]: undefined }));
      return;
    }
    const normalizedMime = resolveAllowedMime(file);
    if (!normalizedMime) {
      if (inputEl) inputEl.value = '';
      setPpdbError(`Format file ${docType} harus PDF, JPG, PNG, atau WEBP.`);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      if (inputEl) inputEl.value = '';
      setPpdbError(`Ukuran file ${docType} melebihi batas maksimal 2 MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        setPpdbError(`Gagal membaca isi file ${docType}.`);
        return;
      }
      setUploadedDocs((prev) => ({
        ...prev,
        [docType]: {
          docType,
          fileName: file.name,
          mimeType: normalizedMime,
          dataBase64: base64,
          sizeBytes: file.size,
        },
      }));
    };
    reader.onerror = () => {
      setPpdbError(`Gagal membaca file ${docType}.`);
    };
    reader.onloadend = () => {
      if (inputEl) {
        inputEl.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  // Contact / Inquiry Form State
  const [senderName, setSenderName] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [targetUnitId, setTargetUnitId] = useState('YAYASAN');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const categories = FOUR_CATEGORIES;

  useEffect(() => {
    if (
      targetUnitId !== 'YAYASAN' &&
      !visibleDirectoryUnits.some((u) => u.id === targetUnitId)
    ) {
      setTargetUnitId('YAYASAN');
    }
  }, [targetUnitId, visibleDirectoryUnits]);

  const filteredUnits = useMemo(() => {
    if (selectedCategory === 'ALL') return visibleDirectoryUnits;
    return visibleDirectoryUnits.filter((u) => u.category === selectedCategory);
  }, [visibleDirectoryUnits, selectedCategory]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const totalBeneficiaries = units.reduce((acc, u) => acc + u.beneficiariesCount, 0);
  const totalBudget = units.reduce((acc, u) => acc + u.annualBudget, 0);
  const activeYears = Math.max(1, new Date().getFullYear() - foundation.establishedYear);

  const handlePpdbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPpdbError('');
    setPpdbReceipt(null);

    for (const stepNum of [1, 2, 3] as const) {
      const err = validatePpdbStep(stepNum);
      if (err) {
        setPpdbStep(stepNum);
        setPpdbError(err);
        return;
      }
    }

    const validSelectedIds = selectedPpdbUnitIds.filter((id) => openPpdbUnitIdsSet.has(id));
    const docsPayload: PpdbDocumentUploadPayload[] = Object.values(uploadedDocs)
      .filter((item): item is PpdbDocumentUploadPayload & { sizeBytes: number } => Boolean(item))
      .map(({ sizeBytes: _omit, ...payload }) => payload);

    setSubmittingPpdb(true);
    try {
      const sanitizeParent = (p: ParentPersonIdentity): ParentPersonIdentity => ({
        fullName: p.fullName.trim(),
        birthPlace: p.birthPlace.trim(),
        birthDate: p.birthDate,
        nik: p.nik.replace(/\s+/g, '').trim(),
        lifeStatus: p.lifeStatus,
        occupation: p.lifeStatus === 'Sudah Meninggal' ? p.occupation.trim() || '-' : p.occupation.trim(),
        monthlyIncome:
          p.lifeStatus === 'Sudah Meninggal'
            ? p.monthlyIncome.trim() || 'Tidak Berpenghasilan'
            : p.monthlyIncome.trim(),
      });

      const cleanFather = sanitizeParent(fatherData);
      const cleanMother = sanitizeParent(motherData);
      const cleanManualGuardian =
        guardianSource === 'LAINNYA' ? sanitizeParent(manualGuardianData) : undefined;

      const res = await api.submitPublicPpdb({
        unitId: validSelectedIds[0],
        unitIds: validSelectedIds,
        fullName: studentFullName.trim(),
        gender: studentGender,
        birthPlace: birthPlace.trim(),
        birthDate,
        previousSchool: previousSchool.trim(),
        targetProgram: targetProgram.trim(),
        father: cleanFather,
        mother: cleanMother,
        guardianSource,
        guardian: cleanManualGuardian,
        guardianPhone: guardianPhone.trim(),
        provinceCode: regionAddress.provinceCode,
        provinceName: regionAddress.provinceName,
        regencyCode: regionAddress.regencyCode,
        regencyName: regionAddress.regencyName,
        districtCode: regionAddress.districtCode,
        districtName: regionAddress.districtName,
        villageCode: regionAddress.villageCode,
        villageName: regionAddress.villageName,
        addressDetail: (regionAddress.addressDetail || '').trim(),
        notes: ppdbNotes.trim() || undefined,
        documents: docsPayload,
      });
      setPpdbReceipt({
        registrationNumber: res.registrationNumber,
        unitNames:
          Array.isArray(res.unitNames) && res.unitNames.length > 0
            ? res.unitNames
            : [res.unitName],
        status: res.status,
        slip: res.slip,
      });
      setStudentFullName('');
      setBirthPlace('');
      setBirthDate('');
      setPreviousSchool('');
      setTargetProgram('');
      setFatherData({ ...EMPTY_PARENT_IDENTITY });
      setMotherData({ ...EMPTY_PARENT_IDENTITY });
      setGuardianSource('SAMA_AYAH');
      setManualGuardianData({ ...EMPTY_PARENT_IDENTITY });
      setGuardianPhone('');
      setRegionAddress(EMPTY_REGION_SELECTION);
      setPpdbNotes('');
      setUploadedDocs({
        'Kartu Keluarga (KK)': undefined,
        'Akta Kelahiran': undefined,
        'Pas Foto': undefined,
        'Ijazah / SKL': undefined,
      });
      setPpdbStep(1);
      ppdbModalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setPpdbError(err instanceof Error ? err.message : 'Gagal mengirim formulir pendaftaran.');
      ppdbModalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmittingPpdb(false);
    }
  };

  const handleSaveReceiptPdfDirect = async (slip: PublicPpdbSlipSummary) => {
    setSavingDirectPdf(true);
    try {
      await downloadPpdbRegistrationSlipPdf(foundation, { kind: 'public', slip });
    } catch (err) {
      setPpdbError(
        err instanceof Error ? err.message : 'Gagal membuat file PDF bukti pendaftaran.'
      );
    } finally {
      setSavingDirectPdf(false);
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess(false);
    if (!senderName.trim() || !senderContact.trim() || !message.trim()) {
      setSubmitError('Mohon lengkapi nama, kontak (email/WhatsApp), dan pesan Anda.');
      return;
    }
    setSubmitting(true);
    try {
      await api.submitInquiry({
        senderName: senderName.trim(),
        senderContact: senderContact.trim(),
        targetUnitId,
        message: message.trim(),
      });
      setSubmitSuccess(true);
      setSenderName('');
      setSenderContact('');
      setMessage('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderParentSectionFields = (
    title: string,
    person: ParentPersonIdentity,
    onUpdate: (next: ParentPersonIdentity) => void,
    allowDeceased = true
  ) => {
    const isDeceased = person.lifeStatus === 'Sudah Meninggal';
    return (
      <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
            {title}
          </h5>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Status:</span>
            <select
              value={person.lifeStatus}
              onChange={(e) => {
                const nextStatus = e.target.value as ParentLifeStatus;
                onUpdate({
                  ...person,
                  lifeStatus: nextStatus,
                  occupation:
                    nextStatus === 'Sudah Meninggal' && !person.occupation ? '-' : person.occupation,
                  monthlyIncome:
                    nextStatus === 'Sudah Meninggal'
                      ? 'Tidak Berpenghasilan'
                      : person.monthlyIncome,
                });
              }}
              className="px-2.5 py-1 text-xs bg-stone-50 border border-slate-300 rounded-lg text-slate-900 font-medium"
            >
              <option value="Masih Hidup">Masih Hidup</option>
              {allowDeceased && <option value="Sudah Meninggal">Sudah Meninggal</option>}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Lengkap <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={person.fullName}
              onChange={(e) => onUpdate({ ...person, fullName: e.target.value })}
              placeholder={`Nama lengkap ${title}`}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              NIK (16 Digit){' '}
              {!isDeceased ? (
                <span className="text-rose-600">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(Opsional)</span>
              )}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              value={person.nik}
              onChange={(e) =>
                onUpdate({ ...person, nik: e.target.value.replace(/\D/g, '').slice(0, 16) })
              }
              placeholder="16 digit NIK sesuai KK/KTP"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              required={!isDeceased}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tempat Lahir <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={person.birthPlace}
              onChange={(e) => onUpdate({ ...person, birthPlace: e.target.value })}
              placeholder="Kota / Kabupaten lahir"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tanggal Lahir <span className="text-rose-600">*</span>
            </label>
            <input
              type="date"
              value={person.birthDate}
              onChange={(e) => onUpdate({ ...person, birthDate: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pekerjaan {!isDeceased && <span className="text-rose-600">*</span>}
            </label>
            <input
              type="text"
              value={person.occupation}
              disabled={isDeceased}
              onChange={(e) => onUpdate({ ...person, occupation: e.target.value })}
              placeholder={isDeceased ? 'Tidak aktif' : 'Contoh: Guru, Wiraswasta, Petani, IRT'}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-stone-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              required={!isDeceased}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Penghasilan per Bulan {!isDeceased && <span className="text-rose-600">*</span>}
            </label>
            <select
              value={person.monthlyIncome}
              disabled={isDeceased}
              onChange={(e) => onUpdate({ ...person, monthlyIncome: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-stone-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              required={!isDeceased}
            >
              <option value="">-- Pilih Kisaran Penghasilan --</option>
              {INCOME_BRACKETS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
    <div
      className={`min-h-screen bg-[#fbf9f4] text-slate-900 flex flex-col ${
        printSlip ? 'print:hidden' : ''
      }`}
    >
      <div className="h-1.5 w-full islamic-lattice-strip" aria-hidden="true" />
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-stone-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark + Official Logo */}
          <a
            href={webCfg.showHeroSection ? '#beranda' : '#'}
            className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="xs" />
            <span>{foundation.name}</span>
          </a>

          {/* Zone 2: Concise single-line navigation links synchronized with enabled sections */}
          <nav
            aria-label="Navigasi situs yayasan"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {webCfg.showHeroSection && (
              <a
                href="#beranda"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Beranda
              </a>
            )}
            {webCfg.showAboutSection && (
              <a
                href="#tentang"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Tentang
              </a>
            )}
            {webCfg.showUnitsSection && (
              <a
                href="#unit-kerja"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Unit Kerja
              </a>
            )}
            {webCfg.showProgramsSection && (
              <a
                href="#program"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Program
              </a>
            )}
            {webCfg.showPpdbSection && (
              <a
                href="#ppdb"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                PPDB
              </a>
            )}
            {webCfg.showContactSection && (
              <a
                href="#kontak"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Kontak
              </a>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
              >
                Buka Dasbor
              </button>
            ) : webCfg.showLoginButton ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
              >
                Masuk Pengurus
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Section 1: Institutional Hero + Proof Strip */}
        {(webCfg.showHeroSection || webCfg.showStatsStrip) && (
          <section id="beranda" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-12">
            {webCfg.showHeroSection && (
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-8">
                  <div>
                    <div className="flex items-center gap-3.5 mb-4">
                      <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="md" />
                      <div>
                        <p className="text-xs font-medium text-emerald-900">
                          {foundation.heroGreeting || "Assalamu'alaikum Warahmatullahi Wabarakatuh"}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {foundation.legalNumber} · Berdiri {foundation.establishedYear}
                        </p>
                      </div>
                    </div>
                    <h1
                      className="text-3xl sm:text-4xl lg:text-[2.6rem] font-semibold text-slate-900 leading-[1.15]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {foundation.heroTitle ||
                        'Pendidikan Islam Terpadu: Formal, Non Formal, Extrakurikuler, dan Organisasi.'}
                    </h1>
                    <p className="text-base text-slate-600 leading-relaxed mt-4 max-w-xl">
                      {foundation.tagline}
                    </p>
                  </div>

                  {(webCfg.showHeroPpdbButton || webCfg.showUnitsSection) && (
                    <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-stone-200">
                      {webCfg.showHeroPpdbButton && (
                        <button
                          type="button"
                          onClick={() => openPpdbPopup()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-950 transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>Pendaftaran Siswa/Santri Baru</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                      {webCfg.showUnitsSection && (
                        <a
                          href="#unit-kerja"
                          className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                        >
                          Jelajahi Unit Kerja
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 min-h-[260px] lg:min-h-[420px] bg-stone-100 border-t lg:border-t-0 lg:border-l border-stone-200">
                  <ResilientImage
                    src={foundation.heroImage}
                    alt={`Kompleks ${foundation.name}`}
                    fallbackTitle={foundation.name}
                    fallbackSubtitle={foundation.headquarters}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}

            {/* Quantified Proof Strip */}
            {webCfg.showStatsStrip && (
              <dl
                className={`grid grid-cols-2 ${
                  webCfg.showBudgetStat ? 'lg:grid-cols-4' : 'sm:grid-cols-3'
                } gap-4 ${webCfg.showHeroSection ? 'mt-5' : ''}`}
              >
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <dt className="text-xs text-slate-500">Unit Operasional</dt>
                  <dd className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                    {units.length} Unit Aktif
                  </dd>
                  <p className="text-xs text-slate-500 mt-1">SD/MI, SMP/MTs, SMA/MA, TPQ &amp; Madin</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <dt className="text-xs text-slate-500">Penerima Manfaat</dt>
                  <dd className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                    {formatNumberID(totalBeneficiaries)}+ Jiwa
                  </dd>
                  <p className="text-xs text-slate-500 mt-1">Terlayani sepanjang tahun 2026</p>
                </div>
                {webCfg.showBudgetStat && (
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <dt className="text-xs text-slate-500">Kelolaan Program</dt>
                    <dd className="text-2xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
                      {formatCompactIDR(totalBudget)}
                    </dd>
                    <p className="text-xs text-slate-500 mt-1">Total pagu tahunan seluruh unit</p>
                  </div>
                )}
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <dt className="text-xs text-slate-500">Pengabdian Lembaga</dt>
                  <dd className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                    {activeYears} Tahun
                  </dd>
                  <p className="text-xs text-slate-500 mt-1">Berdiri sejak {foundation.establishedYear}</p>
                </div>
              </dl>
            )}
          </section>
        )}

        {/* Section 2: Tentang, Mandat & Struktur Organisasi */}
        {webCfg.showAboutSection && (
          <section id="tentang" className="bg-white border-y border-slate-200 py-14">
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-5">
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Visi &amp; Mandat Yayasan
                  </p>
                  <blockquote
                    className="text-2xl sm:text-[1.75rem] italic text-slate-900 mt-3 leading-snug"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    “{foundation.vision}”
                  </blockquote>
                  <p className="text-xs text-slate-500 mt-6 pt-4 border-t border-slate-200">
                    {foundation.chairperson} · Ketua Umum {foundation.name}
                  </p>
                </div>

                <div className="lg:col-span-7">
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-4">
                    Pilar Pengabdian Yayasan
                  </p>
                  <ol className="divide-y divide-slate-200 border-y border-slate-200">
                    {foundation.mission.map((item, idx) => (
                      <li key={idx} className="py-4 flex items-baseline gap-4">
                        <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums shrink-0">
                          0{idx + 1}.
                        </span>
                        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{item}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Struktur Organisasi Yayasan & Struktur Unit */}
              {webCfg.showOrgStructure && (
                <div className="pt-10 border-t border-slate-200 space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                        Tata Kelola Lembaga
                      </p>
                      <h2
                        className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Struktur Yayasan &amp; Struktur Unit Kerja
                      </h2>
                    </div>

                    <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setActiveStructureScope('YAYASAN')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          activeStructureScope === 'YAYASAN'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Struktur Yayasan
                      </button>
                      {visibleDirectoryUnits.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setActiveStructureScope(u.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            activeStructureScope === u.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {u.unitType ? u.unitType.split(' (')[0] : u.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeStructureScope === 'YAYASAN' ? (
                    <YayasanStructureChart
                      foundationName={foundation.name}
                      logoUrl={foundation.logoUrl}
                      members={centralBoard}
                      units={visibleDirectoryUnits}
                      onSelectUnit={(unitId) => setActiveStructureScope(unitId)}
                    />
                  ) : (
                    (() => {
                      const selectedUnit = unitMap.get(activeStructureScope);
                      if (!selectedUnit) return null;
                      return (
                        <UnitStructureChart
                          unit={selectedUnit}
                          members={unitBoard.filter((m) => m.unitId === selectedUnit.id)}
                        />
                      );
                    })()
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Section 3: Direktori Unit Kerja di Bawah Naungan */}
        {webCfg.showUnitsSection && (
          <section id="unit-kerja" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                  Struktur Pelaksana
                </p>
                <h2
                  className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Unit Kerja di Bawah Yayasan
                </h2>
              </div>

              {/* Interactive Segmented Category Filter */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedCategory === 'ALL'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Unit
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selectedCategory === cat
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredUnits.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                Belum ada unit kerja yang ditampilkan untuk kategori ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredUnits.map((unit) => {
                  const unitProgramCount = programs.filter((p) => p.unitId === unit.id).length;
                  return (
                    <article
                      key={unit.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[16/9] w-full bg-slate-100 border-b border-slate-200 overflow-hidden">
                        <ResilientImage
                          src={unit.imageUrl}
                          alt={unit.name}
                          fallbackTitle={unit.name}
                          fallbackSubtitle={`${unit.code} · ${unit.category}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                        <div>
                          <p className="text-xs font-mono text-slate-500 tabular-nums">
                            {unit.code} · {unit.category}
                            {unit.unitType ? ` · ${unit.unitType}` : ''}
                          </p>
                          <h3
                            className="text-xl font-semibold text-slate-900 mt-1.5"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            {unit.name}
                          </h3>
                          <p className="text-xs text-slate-500 mt-1">{unit.location}</p>
                          <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                            {unit.description}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-slate-500 tabular-nums">
                            Kepala: <span className="font-medium text-slate-800">{unit.headName}</span> ·{' '}
                            {formatNumberID(unit.beneficiariesCount)} penerima · {unitProgramCount} program
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveUnitDetail(unit)}
                            className="text-xs font-medium text-emerald-800 hover:text-emerald-950 whitespace-nowrap"
                          >
                            Detail Program →
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Section 4: Program Berjalan & Transparansi */}
        {webCfg.showProgramsSection && (
          <section id="program" className="bg-white border-y border-slate-200 py-14">
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
                <div>
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Transparansi Kinerja
                  </p>
                  <h2
                    className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Program Berjalan di Setiap Unit
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Diperbarui langsung dari laporan unit pelaksana
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                {programs.slice(0, 6).map((prog) => {
                  const unit = unitMap.get(prog.unitId);
                  return (
                    <div
                      key={prog.id}
                      className="p-5 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="max-w-2xl">
                        <div className="flex flex-wrap items-center gap-3">
                          <ProgramStatusText status={prog.status} />
                          <span className="text-xs text-slate-500">
                            {unit ? unit.name : 'Unit Yayasan'} · Target{' '}
                            <span className="font-mono tabular-nums">
                              {formatNumberID(prog.targetBeneficiaries)}
                            </span>{' '}
                            jiwa
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 mt-1">{prog.title}</h3>
                        {prog.summary && (
                          <p className="text-sm text-slate-600 mt-1 leading-relaxed">{prog.summary}</p>
                        )}
                      </div>

                      {webCfg.showProgramProgress && (
                        <div className="w-full md:w-52 shrink-0">
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="text-slate-500">Realisasi Lapangan</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {prog.progress}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-800 rounded-full"
                              style={{ width: `${prog.progress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Section 5: Pendaftaran Siswa / Santri Baru (PPDB) */}
        {webCfg.showPpdbSection && (
          <section id="ppdb" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 space-y-5">
                <div>
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Penerimaan Peserta Didik Baru
                  </p>
                  <h2
                    className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Pendaftaran Siswa &amp; Santri Baru (PPDB)
                  </h2>
                  <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                    Calon siswa atau santri dapat mendaftar melalui formulir popup dan bebas memilih
                    satu atau beberapa lembaga sekaligus di bawah naungan {foundation.name} (Formal,
                    Non Formal, Extrakurikuler, maupun Organisasi), atau mengosongkan kategori yang
                    tidak diikuti.
                  </p>
                </div>

                {/* Global PPDB Activation Status & Popup Trigger Card */}
                <div
                  className={`border rounded-xl p-5 space-y-4 ${
                    hasAnyOpenPpdb
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-amber-50/80 border-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {hasAnyOpenPpdb ? (
                      <ClipboardCheck className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
                    ) : (
                      <Lock className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-semibold ${
                          hasAnyOpenPpdb ? 'text-emerald-950' : 'text-amber-950'
                        }`}
                      >
                        {hasAnyOpenPpdb
                          ? `PPDB Aktif (${openPpdbUnits.length} Lembaga Membuka Pendaftaran)`
                          : 'PPDB Saat Ini Belum Dibuka'}
                      </p>
                      <p
                        className={`text-xs mt-1 leading-relaxed ${
                          hasAnyOpenPpdb ? 'text-emerald-900' : 'text-amber-900'
                        }`}
                      >
                        {hasAnyOpenPpdb
                          ? 'Klik tombol di bawah untuk membuka formulir pendaftaran popup. Anda dapat mencentang kombinasi lembaga Formal, Non Formal, Ekstrakurikuler, maupun Organisasi.'
                          : 'Belum ada unit lembaga yang mengaktifkan PPDB. Anda tetap dapat membuka formulir pendaftaran untuk melihat daftar unit, namun tombol Daftar akan aktif setelah ada unit yang membuka PPDB.'}
                      </p>
                    </div>
                  </div>

                  {hasAnyOpenPpdb && (
                    <div className="pt-3 border-t border-emerald-200/80 space-y-2">
                      <p className="text-[11px] uppercase tracking-wider font-medium text-emerald-900">
                        Lembaga yang Membuka PPDB (Klik untuk Lihat Info Panitia)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {openPpdbUnits.map((item) => {
                          const unitObj = unitMap.get(item.unitId);
                          if (!unitObj) return null;
                          const active = previewPpdbUnitId === unitObj.id;
                          return (
                            <button
                              key={unitObj.id}
                              type="button"
                              onClick={() => setPreviewPpdbUnitId(unitObj.id)}
                              className={`px-2.5 py-1 text-xs rounded-lg border transition-colors text-left ${
                                active
                                  ? 'bg-emerald-800 text-white border-emerald-800 font-medium'
                                  : 'bg-white text-emerald-950 border-emerald-200 hover:bg-emerald-100/60'
                              }`}
                            >
                              {unitObj.name} · {unitObj.category}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openPpdbPopup(previewPpdbUnitId)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      <span>Buka Formulir Pendaftaran (PPDB)</span>
                    </button>
                    <span className="text-xs text-slate-600">
                      {hasAnyOpenPpdb
                        ? 'Tombol Daftar di dalam formulir sudah aktif.'
                        : 'Tombol Daftar nonaktif hingga ada unit membuka PPDB.'}
                    </span>
                  </div>
                </div>

                {ppdbReceipt && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-start justify-between gap-3 text-sm text-emerald-950">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-800" />
                      <div className="space-y-1">
                        <p className="font-semibold">Bukti Pendaftaran PPDB Terkirim</p>
                        <p className="text-xs text-emerald-900">
                          Nomor Pendaftaran:{' '}
                          <span className="font-mono font-semibold">
                            {ppdbReceipt.registrationNumber}
                          </span>
                        </p>
                        <p className="text-xs text-emerald-900">
                          Lembaga Pilihan:{' '}
                          <span className="font-medium">{ppdbReceipt.unitNames.join(', ')}</span>
                        </p>
                        <p className="text-xs text-emerald-800">
                          Status saat ini: <span className="font-medium">{ppdbReceipt.status}</span>.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={savingDirectPdf}
                        onClick={() => void handleSaveReceiptPdfDirect(ppdbReceipt.slip)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{savingDirectPdf ? 'Menyimpan...' : 'Simpan PDF'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintSlip(ppdbReceipt.slip)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Pratinjau &amp; Cetak</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Selected Unit PPDB Info, Multi-Category Guide & Panitia PPDB */}
              <div className="lg:col-span-6 space-y-5">
                {previewPpdbUnit && previewPpdbConfig && (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                          Informasi Lembaga &amp; Jadwal PPDB
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                          {previewPpdbUnit.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Kategori: {previewPpdbUnit.category}
                          {previewPpdbUnit.unitType ? ` · ${previewPpdbUnit.unitType}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {units.length > 1 && (
                          <select
                            aria-label="Pilih unit untuk melihat info panitia PPDB"
                            value={previewPpdbUnitId}
                            onChange={(e) => setPreviewPpdbUnitId(e.target.value)}
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
                          >
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <span
                          className={`text-xs font-medium shrink-0 ${
                            previewPpdbConfig.isOpen ? 'text-emerald-800' : 'text-slate-500'
                          }`}
                        >
                          {previewPpdbConfig.isOpen ? 'PPDB Dibuka' : 'PPDB Ditutup'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200 text-xs">
                      <div>
                        <span className="text-slate-500 block">Tahun Ajaran</span>
                        <span className="font-medium text-slate-900 mt-0.5 block">
                          {previewPpdbConfig.academicYearLabel || '2026/2027'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Kuota Penerimaan</span>
                        <span className="font-medium text-slate-900 mt-0.5 block tabular-nums">
                          {formatNumberID(previewPpdbConfig.quota)} Siswa/Santri
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500 flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-emerald-800" />
                          Gelombang / Jadwal
                        </span>
                        <span className="font-medium text-slate-900 mt-0.5 block">
                          {previewPpdbConfig.periodLabel || 'Menunggu pengumuman unit'}
                        </span>
                      </div>
                    </div>

                    {previewPpdbConfig.requirementsNote && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-3 border-t border-slate-200">
                        {previewPpdbConfig.requirementsNote}
                      </p>
                    )}

                    {webCfg.showPpdbCommittee && (
                      <div className="pt-3 border-t border-slate-200">
                        <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium flex items-center gap-1.5 mb-2">
                          <Users className="w-3.5 h-3.5 text-emerald-800" />
                          Panitia PPDB Unit ({previewPpdbConfig.committee.length})
                        </p>
                        {previewPpdbConfig.committee.length > 0 ? (
                          <div className="divide-y divide-slate-200">
                            {previewPpdbConfig.committee.map((member) => {
                              const roleText =
                                member.ppdbRoles && member.ppdbRoles.length > 0
                                  ? member.ppdbRoles.join(' · ')
                                  : member.ppdbRole || 'Panitia PPDB';
                              return (
                                <div
                                  key={member.id}
                                  className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="font-medium text-slate-900 truncate">
                                      {member.fullName}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {member.roleLabel}
                                    </p>
                                  </div>
                                  <span className="shrink-0 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-medium text-right">
                                    {roleText}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Panitia PPDB belum ditetapkan oleh Pengurus Unit.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-900">
                    Pendaftaran Lintas Program untuk Satu Siswa / Santri
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Satu calon siswa dapat memilih beberapa lembaga secara bersamaan maupun
                    melewatkan kategori tertentu, misalnya bersekolah Formal di SMP/MTs sekaligus
                    mengikuti pendidikan Non Formal (TPQ/Madin Ula), kegiatan Ekstrakurikuler, dan
                    Organisasi santri.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Section 6: Form Hubungi Yayasan / Unit & Dewan Pengurus */}
        {webCfg.showContactSection && (
          <section id="kontak" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className={`${webCfg.showContactForm ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-6`}>
                <div>
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Kolaborasi &amp; Layanan Publik
                  </p>
                  <h2
                    className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Hubungi Sekretariat atau Unit Kerja
                  </h2>
                  <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                    Sampaikan pertanyaan pendaftaran satuan pendidikan formal, kursus non formal,
                    pembinaan ekstrakurikuler, maupun kemitraan organisasi langsung kepada unit terkait.
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-sm">
                  <div className="flex items-start gap-3 text-slate-700">
                    <MapPin className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                    <span>{foundation.headquarters}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-700">
                    <Mail className="w-4 h-4 text-emerald-800 shrink-0" />
                    <span>{foundation.email}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-700">
                    <Phone className="w-4 h-4 text-emerald-800 shrink-0" />
                    <span className="font-mono">{foundation.phone}</span>
                  </div>
                </div>

                {webCfg.showCentralBoard && (
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-3">
                      Dewan Pengurus Pusat
                    </p>
                    <div className="divide-y divide-slate-200">
                      {centralBoard.map((m) => (
                        <div key={m.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-900">{m.fullName}</span>
                          <span className="text-slate-500">{m.role}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {webCfg.showContactForm && (
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
                  <h3 className="text-lg font-semibold text-slate-900">Kirim Pesan atau Pertanyaan</h3>
                  <p className="text-xs text-slate-500 mt-1 mb-5">
                    Pesan Anda diteruskan langsung ke dasbor Pengurus Yayasan dan Pengurus Unit tujuan.
                  </p>

                  {submitSuccess && (
                    <div className="mb-5 p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3 text-sm text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-800" />
                      <div>
                        <p className="font-medium">Pesan berhasil dikirim.</p>
                        <p className="text-xs text-emerald-800 mt-0.5">
                          Tim sekretariat atau pengurus unit tujuan akan menindaklanjuti melalui kontak Anda.
                        </p>
                      </div>
                    </div>
                  )}

                  {submitError && (
                    <div className="mb-5 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                      {submitError}
                    </div>
                  )}

                  <form onSubmit={handleInquirySubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Nama Lengkap
                        </label>
                        <input
                          type="text"
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                          placeholder="Nama Anda atau Instansi"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Email atau No. WhatsApp
                        </label>
                        <input
                          type="text"
                          value={senderContact}
                          onChange={(e) => setSenderContact(e.target.value)}
                          placeholder="email@contoh.id / 0812..."
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Unit Tujuan
                      </label>
                      <select
                        value={targetUnitId}
                        onChange={(e) => setTargetUnitId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      >
                        <option value="YAYASAN">Sekretariat Pusat — {foundation.name}</option>
                        {visibleDirectoryUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Isi Pesan / Keperluan
                      </label>
                      <textarea
                        rows={4}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Tuliskan keperluan Anda secara singkat dan jelas..."
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                        required
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
                      >
                        {submitting ? 'Mengirim Pesan...' : 'Kirim Pesan ke Yayasan'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="bg-white border-t border-stone-200 py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="xs" />
            <div>
              <p className="font-semibold text-slate-900">{foundation.name}</p>
              <p className="mt-0.5">
                {foundation.legalNumber} · {foundation.headquarters}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            {webCfg.showUnitsSection && (
              <a href="#unit-kerja" className="hover:text-slate-900">
                Unit Kerja
              </a>
            )}
            {webCfg.showProgramsSection && (
              <a href="#program" className="hover:text-slate-900">
                Program
              </a>
            )}
            {(currentUser || webCfg.showLoginButton) && (
              <button
                type="button"
                onClick={currentUser ? onOpenDashboard : onOpenLogin}
                className="font-medium text-emerald-900 hover:text-emerald-950"
              >
                {currentUser ? 'Masuk Dasbor' : 'Login Pengurus'}
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Unit Program Detail Modal */}
      {activeUnitDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {activeUnitDetail.code} · {activeUnitDetail.category}
                  {activeUnitDetail.unitType ? ` · ${activeUnitDetail.unitType}` : ''}
                </p>
                <h3
                  className="text-xl font-semibold text-slate-900 mt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {activeUnitDetail.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveUnitDetail(null)}
                className="p-2 -mr-2 text-slate-400 hover:text-slate-800 rounded-lg"
                aria-label="Tutup detail unit"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <p className="text-sm text-slate-600 leading-relaxed">{activeUnitDetail.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 border-y border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block">Kepala Unit</span>
                  <span className="font-medium text-slate-900 mt-0.5 block">
                    {activeUnitDetail.headName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Lokasi</span>
                  <span className="font-medium text-slate-900 mt-0.5 block">
                    {activeUnitDetail.location}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Penerima Manfaat</span>
                  <span className="font-medium text-slate-900 mt-0.5 block tabular-nums">
                    {formatNumberID(activeUnitDetail.beneficiariesCount)} Jiwa
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-3">
                  Struktur Pengurus Unit
                </h4>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg mb-5">
                  {unitBoard
                    .filter((m) => m.unitId === activeUnitDetail.id)
                    .map((m) => (
                      <div key={m.id} className="p-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <p className="font-medium text-slate-900">{m.fullName}</p>
                          <p className="text-slate-500">{m.role}</p>
                        </div>
                        <span className="text-slate-500 text-right">{m.structureLevel || m.division}</span>
                      </div>
                    ))}
                  {unitBoard.filter((m) => m.unitId === activeUnitDetail.id).length === 0 && (
                    <p className="p-3 text-xs text-slate-500 text-center">
                      Struktur pengurus unit belum dipublikasikan.
                    </p>
                  )}
                </div>

                <h4 className="text-sm font-semibold text-slate-900 mb-3">
                  Daftar Program di Unit Ini
                </h4>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {programs
                    .filter((p) => p.unitId === activeUnitDetail.id)
                    .map((p) => (
                      <div key={p.id} className="p-3.5 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-slate-900">{p.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{p.summary}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <ProgramStatusText status={p.status} />
                          <p className="text-xs font-mono text-slate-600 mt-1 tabular-nums">
                            {p.progress}%
                          </p>
                        </div>
                      </div>
                    ))}
                  {programs.filter((p) => p.unitId === activeUnitDetail.id).length === 0 && (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      Belum ada program yang dipublikasikan untuk unit ini.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                {webCfg.showContactSection && webCfg.showContactForm && (
                  <a
                    href="#kontak"
                    onClick={() => {
                      setTargetUnitId(activeUnitDetail.id);
                      setActiveUnitDetail(null);
                    }}
                    className="text-xs font-medium text-emerald-800 hover:underline"
                  >
                    Hubungi Unit Ini →
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const id = activeUnitDetail.id;
                    setActiveUnitDetail(null);
                    openPpdbPopup(id);
                  }}
                  className="text-xs font-medium text-emerald-900 hover:underline"
                >
                  Daftar PPDB →
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveUnitDetail(null)}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Modal: Formulir 4-Tahap Pendaftaran Siswa / Santri Baru (PPDB) */}
      {ppdbModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ppdb-modal-title"
        >
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-[#fbf9f4] flex items-start justify-between gap-4 shrink-0">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-emerald-800 font-semibold">
                  Penerimaan Peserta Didik &amp; Santri Baru
                </p>
                <h3
                  id="ppdb-modal-title"
                  className="text-xl font-semibold text-slate-900 mt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Formulir Pendaftaran Calon Siswa / Santri Baru
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lengkapi 4 tahapan pendaftaran berikut secara berurutan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPpdbModalOpen(false)}
                className="p-2 -mr-2 text-slate-400 hover:text-slate-800 rounded-lg"
                aria-label="Tutup formulir PPDB"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4-Stage Stepper Bar */}
            <div className="px-6 py-3 border-b border-slate-200 bg-white shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { step: 1 as const, label: 'Pemilihan Lembaga' },
                    { step: 2 as const, label: 'Pengisian Identitas' },
                    { step: 3 as const, label: 'Identitas Orang Tua/Wali' },
                    { step: 4 as const, label: 'Upload Dokumen' },
                  ] as const
                ).map((item) => {
                  const isCurrent = ppdbStep === item.step;
                  const isCompleted = ppdbStep > item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => {
                        if (item.step < ppdbStep) {
                          setPpdbError('');
                          setPpdbStep(item.step);
                        }
                      }}
                      disabled={item.step > ppdbStep}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs transition-colors ${
                        isCurrent
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                          : isCompleted
                            ? 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50/40 cursor-pointer'
                            : 'bg-slate-50 border-slate-200 text-slate-400 cursor-default'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono shrink-0 ${
                          isCurrent
                            ? 'bg-emerald-800 text-white'
                            : isCompleted
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {item.step}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Body */}
            <div ref={ppdbModalBodyRef} className="p-6 overflow-y-auto space-y-5 flex-1">
              {!hasAnyOpenPpdb && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3 text-xs text-amber-950">
                  <Lock className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">PPDB Belum Dibuka oleh Unit Mana Pun</p>
                    <p className="text-amber-900 mt-0.5">
                      Saat ini belum ada unit lembaga yang mengaktifkan PPDB. Tombol{' '}
                      <strong>Daftar Sekarang</strong> dinonaktifkan otomatis hingga ada minimal
                      satu unit yang membuka PPDB.
                    </p>
                  </div>
                </div>
              )}

              {ppdbReceipt && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-start justify-between gap-3 text-sm text-emerald-950">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-800" />
                    <div className="space-y-1">
                      <p className="font-semibold">Pendaftaran PPDB Berhasil Dikirim</p>
                      <p className="text-xs text-emerald-900">
                        Nomor Pendaftaran:{' '}
                        <span className="font-mono font-semibold">
                          {ppdbReceipt.registrationNumber}
                        </span>
                      </p>
                      <p className="text-xs text-emerald-900">
                        Lembaga Pilihan:{' '}
                        <span className="font-medium">{ppdbReceipt.unitNames.join(', ')}</span>
                      </p>
                      <p className="text-xs text-emerald-800">
                        Status saat ini: <span className="font-medium">{ppdbReceipt.status}</span>.
                        Simpan PDF atau cetak bukti pendaftaran untuk verifikasi Bendahara &amp; Tim
                        Verifikasi PPDB unit.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={savingDirectPdf}
                      onClick={() => void handleSaveReceiptPdfDirect(ppdbReceipt.slip)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{savingDirectPdf ? 'Menyimpan...' : 'Simpan PDF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintSlip(ppdbReceipt.slip)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Pratinjau &amp; Cetak</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPpdbReceipt(null)}
                      className="text-xs font-medium text-emerald-800 hover:underline px-2 py-1"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              {ppdbError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                  {ppdbError}
                </div>
              )}

              <form id="ppdb-popup-form" onSubmit={handlePpdbSubmit} className="space-y-5">
                {/* Tahap 1: Pemilihan Lembaga (List hanya unit yang mengaktifkan PPDB) */}
                {ppdbStep === 1 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Tahap 1 — Pilih Lembaga / Unit yang Dibuka <span className="text-rose-600">*</span>
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Daftar di bawah hanya menampilkan lembaga yang sedang mengaktifkan PPDB.
                          Anda dapat memilih satu atau beberapa lembaga sekaligus.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-900 tabular-nums">
                        {selectedPpdbUnitIds.length} lembaga dipilih
                      </span>
                    </div>

                    {activePpdbUnits.length === 0 ? (
                      <div className="p-6 text-center bg-stone-50 border border-stone-200 rounded-xl text-xs text-slate-500">
                        Belum ada unit lembaga yang mengaktifkan PPDB saat ini.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden bg-white">
                        {activePpdbUnits.map((u) => {
                          const cfg = ppdbByUnitId.get(u.id);
                          const checked = selectedPpdbUnitIds.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              className={`flex items-start gap-3 p-4 cursor-pointer transition-colors ${
                                checked ? 'bg-emerald-50/70' : 'hover:bg-stone-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePpdbUnit(u.id)}
                                className="mt-1 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-semibold text-slate-900">{u.name}</p>
                                  <span className="text-[11px] font-medium text-emerald-800">
                                    {u.category}
                                    {u.unitType ? ` · ${u.unitType.split(' (')[0]}` : ''}
                                  </span>
                                </div>
                                {cfg && (
                                  <p className="text-xs text-slate-500 mt-1">
                                    TA {cfg.academicYearLabel || '2026/2027'} ·{' '}
                                    {cfg.periodLabel || 'PPDB Aktif'} · Kuota{' '}
                                    {formatNumberID(cfg.quota)} siswa/santri
                                  </p>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Jenjang / Kelas / Program yang Dituju (Opsional)
                      </label>
                      <input
                        type="text"
                        value={targetProgram}
                        onChange={(e) => setTargetProgram(e.target.value)}
                        placeholder="Contoh: Kelas 1 SD/MI + TPQ Sore & Madin Ula"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      />
                    </div>
                  </div>
                )}

                {/* Tahap 2: Pengisian Identitas & Alamat Bertingkat (Provinsi -> Kab -> Kec -> Desa) */}
                {ppdbStep === 2 && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Tahap 2 — Identitas Calon Siswa / Santri &amp; Alamat Wilayah
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Lengkapi biodata calon peserta didik beserta pemilihan Provinsi,
                        Kabupaten/Kota, Kecamatan, dan Desa/Kelurahan.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Nama Lengkap Calon Siswa / Santri <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={studentFullName}
                          onChange={(e) => setStudentFullName(e.target.value)}
                          placeholder="Contoh: Ahmad Zayd Al-Farisi"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Jenis Kelamin <span className="text-rose-600">*</span>
                        </label>
                        <select
                          value={studentGender}
                          onChange={(e) =>
                            setStudentGender(
                              e.target.value === 'Perempuan' ? 'Perempuan' : 'Laki-laki'
                            )
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                        >
                          <option value="Laki-laki">Laki-laki</option>
                          <option value="Perempuan">Perempuan</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Tempat Lahir <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={birthPlace}
                          onChange={(e) => setBirthPlace(e.target.value)}
                          placeholder="Contoh: Jakarta"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Tanggal Lahir <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="date"
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Asal Sekolah / TK / TPQ Sebelumnya
                      </label>
                      <input
                        type="text"
                        value={previousSchool}
                        onChange={(e) => setPreviousSchool(e.target.value)}
                        placeholder="Contoh: TK Islam Al-Falah"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      />
                    </div>

                    <div className="border border-slate-200 rounded-xl p-4 bg-stone-50/60 space-y-3">
                      <p className="text-xs font-semibold text-slate-900">
                        Alamat Domisili (Provinsi, Kabupaten/Kota, Kecamatan, Desa/Kelurahan){' '}
                        <span className="text-rose-600">*</span>
                      </p>
                      <RegionSelector
                        value={regionAddress}
                        onChange={setRegionAddress}
                        maxLevel="village"
                        showAddressDetail
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Catatan Tambahan / Hafalan / Kebutuhan Khusus (Opsional)
                      </label>
                      <input
                        type="text"
                        value={ppdbNotes}
                        onChange={(e) => setPpdbNotes(e.target.value)}
                        placeholder="Contoh: Sudah hafal Juz 30 atau prestasi akademik"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                      />
                    </div>
                  </div>
                )}

                {/* Tahap 3: Identitas Orang Tua (Ayah, Ibu) & Wali dalam Satu Form */}
                {ppdbStep === 3 && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Tahap 3 — Identitas Orang Tua (Ayah &amp; Ibu) serta Wali
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Lengkapi identitas Ayah dan Ibu dalam satu formulir. Pada bagian Wali,
                        gunakan tombol cepat jika Wali sama dengan Ayah atau Ibu, atau isi manual
                        jika Wali berbeda.
                      </p>
                    </div>

                    {renderParentSectionFields('Ayah Kandung', fatherData, setFatherData, true)}

                    {renderParentSectionFields('Ibu Kandung', motherData, setMotherData, true)}

                    {/* Bagian Wali dengan Tombol Wali sama dengan Ayah / Ibu */}
                    <div className="border border-emerald-200 rounded-xl p-4 bg-emerald-50/40 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h5 className="text-xs font-semibold uppercase tracking-wider text-emerald-950">
                            Identitas Wali Penanggung Jawab
                          </h5>
                          <p className="text-[11px] text-slate-600">
                            Pilih sumber data wali di bawah ini atau isi manual apabila wali bukan
                            Ayah/Ibu kandung.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={fatherData.lifeStatus === 'Sudah Meninggal'}
                            onClick={() => setGuardianSource('SAMA_AYAH')}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                              guardianSource === 'SAMA_AYAH'
                                ? 'bg-emerald-800 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed'
                            }`}
                          >
                            Wali sama dengan Ayah
                          </button>
                          <button
                            type="button"
                            disabled={motherData.lifeStatus === 'Sudah Meninggal'}
                            onClick={() => setGuardianSource('SAMA_IBU')}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                              guardianSource === 'SAMA_IBU'
                                ? 'bg-emerald-800 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed'
                            }`}
                          >
                            Wali sama dengan Ibu
                          </button>
                          <button
                            type="button"
                            onClick={() => setGuardianSource('LAINNYA')}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                              guardianSource === 'LAINNYA'
                                ? 'bg-emerald-800 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-stone-50'
                            }`}
                          >
                            Wali Lainnya (Isi Kolom Wali)
                          </button>
                        </div>
                      </div>

                      {guardianSource === 'LAINNYA' ? (
                        renderParentSectionFields(
                          'Wali Calon Siswa',
                          manualGuardianData,
                          setManualGuardianData,
                          false
                        )
                      ) : (
                        <div className="p-3.5 bg-white border border-emerald-200 rounded-lg text-xs space-y-1">
                          <p className="font-semibold text-emerald-900">
                            Data Wali disamakan dengan{' '}
                            {guardianSource === 'SAMA_AYAH' ? 'Ayah Kandung' : 'Ibu Kandung'}:
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-700 pt-1">
                            <p>
                              Nama:{' '}
                              <strong className="text-slate-900">
                                {effectiveGuardian.fullName || '(belum diisi di atas)'}
                              </strong>
                            </p>
                            <p>
                              NIK:{' '}
                              <span className="font-mono">
                                {effectiveGuardian.nik || '(belum diisi)'}
                              </span>
                            </p>
                            <p>
                              TTL: {effectiveGuardian.birthPlace || '-'},{' '}
                              {effectiveGuardian.birthDate || '-'}
                            </p>
                            <p>
                              Pekerjaan &amp; Penghasilan:{' '}
                              {effectiveGuardian.occupation || '-'} (
                              {effectiveGuardian.monthlyIncome || '-'})
                            </p>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          No. WhatsApp / Telepon Aktif Orang Tua / Wali{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={guardianPhone}
                          onChange={(e) => setGuardianPhone(e.target.value)}
                          placeholder="0812-xxxx-xxxx"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Tahap 4: Upload Dokumen */}
                {ppdbStep === 4 && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Tahap 4 — Upload Dokumen Persyaratan &amp; Konfirmasi
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Unggah berkas pendukung dalam format PDF, JPG, PNG, atau WEBP (maksimal 2 MB
                        per file).
                      </p>
                    </div>

                    {ppdbError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                        {ppdbError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {PPDB_DOC_SLOTS.map((slot) => {
                        const uploaded = uploadedDocs[slot.docType];
                        const isImage = Boolean(uploaded?.mimeType.startsWith('image/'));
                        return (
                          <div
                            key={slot.docType}
                            className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2.5"
                          >
                            <input
                              ref={(el) => {
                                fileInputRefs.current[slot.docType] = el;
                              }}
                              type="file"
                              accept=".pdf,application/pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                              className="sr-only"
                              tabIndex={-1}
                              aria-label={`Unggah berkas ${slot.docType}`}
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                handleSelectPpdbFile(slot.docType, f, e.currentTarget);
                              }}
                            />

                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-xs font-semibold text-slate-900">
                                  {slot.docType}
                                </p>
                                <p className="text-[11px] text-slate-500">{slot.hint}</p>
                              </div>
                              {uploaded && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectPpdbFile(
                                      slot.docType,
                                      null,
                                      fileInputRefs.current[slot.docType]
                                    )
                                  }
                                  className="text-[11px] text-rose-700 hover:underline shrink-0"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>

                            {uploaded ? (
                              <div className="space-y-2">
                                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2.5 text-xs text-emerald-950">
                                  {isImage ? (
                                    <img
                                      src={`data:${uploaded.mimeType};base64,${uploaded.dataBase64}`}
                                      alt={uploaded.fileName}
                                      className="w-9 h-9 rounded object-cover border border-emerald-200 bg-white shrink-0"
                                    />
                                  ) : (
                                    <FileText className="w-5 h-5 text-emerald-800 shrink-0" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="font-medium truncate">{uploaded.fileName}</p>
                                    <p className="text-[11px] text-emerald-800 tabular-nums">
                                      {Math.max(1, Math.round(uploaded.sizeBytes / 1024))} KB
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewUploadedDoc(uploaded)}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 transition-colors"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Pratinjau</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      pickingFileRef.current = true;
                                      const input = fileInputRefs.current[slot.docType];
                                      if (input) {
                                        input.value = '';
                                        input.click();
                                      }
                                    }}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-stone-50 border border-slate-300 rounded-lg hover:bg-stone-100 transition-colors"
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>Ganti File</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  pickingFileRef.current = true;
                                  const input = fileInputRefs.current[slot.docType];
                                  if (input) {
                                    input.value = '';
                                    input.click();
                                  }
                                }}
                                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-stone-50 cursor-pointer transition-colors"
                              >
                                <Upload className="w-3.5 h-3.5 text-emerald-800" />
                                <span>Pilih File</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Ringkasan Pendaftaran */}
                    <div className="border border-slate-200 rounded-xl p-4 bg-stone-50/70 space-y-1.5 text-xs">
                      <p className="font-semibold text-slate-900">Ringkasan Data Pendaftar</p>
                      <p className="text-slate-600">
                        Lembaga:{' '}
                        <span className="font-medium text-slate-900">
                          {selectedPpdbUnitIds
                            .map((id) => unitMap.get(id)?.name || id)
                            .join(', ') || '-'}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Calon Siswa:{' '}
                        <span className="font-medium text-slate-900">{studentFullName || '-'}</span>{' '}
                        ({studentGender})
                      </p>
                      <p className="text-slate-600">
                        Wilayah Alamat:{' '}
                        <span className="font-medium text-slate-900">
                          {regionAddress.villageName
                            ? `Desa/Kel. ${regionAddress.villageName}, Kec. ${regionAddress.districtName}, ${regionAddress.regencyName}, ${regionAddress.provinceName}`
                            : '-'}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Ayah / Ibu:{' '}
                        <span className="font-medium text-slate-900">
                          {fatherData.fullName || '-'} &amp; {motherData.fullName || '-'}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Wali Penanggung Jawab:{' '}
                        <span className="font-medium text-slate-900">
                          {effectiveGuardian.fullName || '-'} ({effectiveGuardianRelation}) ·{' '}
                          {guardianPhone || '-'}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Dokumen Terlampir:{' '}
                        <span className="font-medium text-slate-900 tabular-nums">
                          {Object.values(uploadedDocs).filter(Boolean).length} berkas
                        </span>
                      </p>
                    </div>
                  </div>
                )}
              </form>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                {ppdbStep > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPpdbError('');
                      setPpdbStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev));
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPpdbModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
                >
                  Tutup
                </button>
              </div>

              <div className="flex items-center gap-3">
                {ppdbStep < 4 ? (
                  <button
                    type="button"
                    onClick={handleNextPpdbStep}
                    disabled={ppdbStep === 1 && (!hasAnyOpenPpdb || selectedPpdbUnitIds.length === 0)}
                    className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors"
                  >
                    <span>
                      {ppdbStep === 1 && !hasAnyOpenPpdb
                        ? 'Lanjut (PPDB Belum Dibuka)'
                        : 'Lanjut ke Tahap Berikutnya'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="ppdb-popup-form"
                    disabled={!hasAnyOpenPpdb || selectedPpdbUnitIds.length === 0 || submittingPpdb}
                    className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors"
                  >
                    {!hasAnyOpenPpdb
                      ? 'Daftar (PPDB Belum Dibuka)'
                      : selectedPpdbUnitIds.length === 0
                        ? 'Daftar (Pilih Minimal 1 Unit)'
                        : submittingPpdb
                          ? 'Mengirim Pendaftaran...'
                          : 'Daftar Sekarang'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

    {previewUploadedDoc && (
      <div
        className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Pratinjau ${previewUploadedDoc.docType}`}
      >
        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-[#fbf9f4]">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-800">
                {previewUploadedDoc.docType}
              </p>
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {previewUploadedDoc.fileName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setPreviewUploadedDoc(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tutup Pratinjau</span>
            </button>
          </div>
          <div className="p-4 bg-stone-100 flex-1 overflow-auto flex items-center justify-center">
            {previewUploadedDoc.mimeType.startsWith('image/') ? (
              <img
                src={`data:${previewUploadedDoc.mimeType};base64,${previewUploadedDoc.dataBase64}`}
                alt={previewUploadedDoc.fileName}
                className="max-h-[70vh] w-auto object-contain rounded-lg border border-slate-200 bg-white shadow-xs"
              />
            ) : (
              <PdfBlobViewer
                dataBase64={previewUploadedDoc.dataBase64}
                fileName={previewUploadedDoc.fileName}
              />
            )}
          </div>
        </div>
      </div>
    )}

    {printSlip && (
      <>
        <PpdbRegistrationSlipModal
          foundation={foundation}
          data={{ kind: 'public', slip: printSlip }}
          onClose={() => setPrintSlip(null)}
        />
        <div className="hidden print:block">
          <PpdbRegistrationSlipSheet
            foundation={foundation}
            data={{ kind: 'public', slip: printSlip }}
          />
        </div>
      </>
    )}
    </>
  );
}
