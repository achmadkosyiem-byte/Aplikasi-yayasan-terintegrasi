import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Layers,
  Mail,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { FoundationLogo } from '../components/FoundationLogo';
import { YayasanStructureChart } from '../components/OrgStructureChart';
import { ResilientImage } from '../components/ResilientImage';
import { api } from '../lib/api';
import { formatCompactIDR, formatDateID, formatNumberID } from '../lib/format';
import { DEFAULT_WEBSITE_DISPLAY_CONFIG, resolveWebsiteDisplayConfig } from '../lib/websiteDefaults';
import type {
  FoundationDatabase,
  FoundationInfo,
  PublicInquiry,
  WebsiteDisplayConfig,
} from '../types/foundation';

interface PublicPortalViewProps {
  db: FoundationDatabase;
  saving?: boolean;
  onSelectUnit: (unitId: string) => void;
  onEditFoundation: () => void;
  onSaveFoundation: (payload: Partial<FoundationInfo>) => Promise<boolean>;
  onOpenWebsite: () => void;
}

type PortalTab = 'tampilan' | 'profil' | 'pesan' | 'pratinjau';

type BooleanConfigKey = Exclude<keyof WebsiteDisplayConfig, 'hiddenUnitIds'>;

interface ToggleItemDef {
  key: BooleanConfigKey;
  label: string;
  description: string;
}

const HERO_NAV_TOGGLES: ToggleItemDef[] = [
  {
    key: 'showLoginButton',
    label: 'Tombol Masuk Pengurus / Login di Header & Footer',
    description: 'Menampilkan akses masuk pengurus dan guru di bilah atas dan kaki halaman website.',
  },
  {
    key: 'showHeroSection',
    label: 'Bagian Hero / Banner Utama Website',
    description: 'Menampilkan kotak sambutan utama, logo yayasan, judul hero, gambar utama, dan tagline.',
  },
  {
    key: 'showHeroPpdbButton',
    label: 'Tombol Pendaftaran PPDB di Banner Hero',
    description: 'Menampilkan tombol pintasan popup PPDB tepat di bawah judul banner utama.',
  },
  {
    key: 'showStatsStrip',
    label: 'Strip Ringkasan Statistik Yayasan',
    description: 'Menampilkan baris angka ringkas: unit aktif, penerima manfaat, anggaran, dan masa pengabdian.',
  },
  {
    key: 'showBudgetStat',
    label: 'Tampilkan Angka Kelolaan Anggaran pada Statistik',
    description: 'Menyembunyikan/menampilkan kotak nominal pagu anggaran tahunan pada halaman publik.',
  },
];

const CONTENT_SECTION_TOGGLES: ToggleItemDef[] = [
  {
    key: 'showAboutSection',
    label: 'Bagian Tentang, Visi & Pilar Misi Yayasan',
    description: 'Menampilkan visi, nama ketua umum, serta daftar poin misi kelembagaan.',
  },
  {
    key: 'showOrgStructure',
    label: 'Bagan Struktur Organisasi Yayasan & Unit',
    description: 'Menampilkan bagan interaktif struktur pengurus pusat dan struktur masing-masing unit.',
  },
  {
    key: 'showUnitsSection',
    label: 'Direktori Unit Kerja di Bawah Naungan',
    description: 'Menampilkan kartu profil sekolah/madrasah, non formal, ekstrakurikuler, dan organisasi.',
  },
  {
    key: 'showProgramsSection',
    label: 'Bagian Program Kerja Berjalan',
    description: 'Menampilkan daftar program kerja lintas unit beserta status dan target penerima manfaat.',
  },
  {
    key: 'showProgramProgress',
    label: 'Persentase & Batang Progres Realisasi Program',
    description: 'Menampilkan angka persentase (%) capaian lapangan di setiap kartu program.',
  },
  {
    key: 'showPpdbSection',
    label: 'Bagian Pendaftaran Siswa / Santri Baru (PPDB)',
    description: 'Menampilkan informasi PPDB, status buka/tutup unit, serta tombol popup formulir daftar.',
  },
  {
    key: 'showPpdbCommittee',
    label: 'Daftar Susunan Panitia PPDB Unit',
    description: 'Menampilkan nama dan jabatan panitia PPDB (Penanggung Jawab s/d Anggota) di halaman depan.',
  },
  {
    key: 'showContactSection',
    label: 'Bagian Kontak & Layanan Publik',
    description: 'Menampilkan alamat sekretariat pusat, email, dan nomor telepon yayasan.',
  },
  {
    key: 'showCentralBoard',
    label: 'Daftar Dewan Pengurus Pusat di Bagian Kontak',
    description: 'Menampilkan ringkasan nama pengurus harian yayasan di samping informasi kontak.',
  },
  {
    key: 'showContactForm',
    label: 'Formulir Kirim Pesan / Pertanyaan Publik',
    description: 'Menampilkan formulir pengisian pesan pengunjung yang masuk ke dasbor pengurus.',
  },
];

function ConfigSwitchRow({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-1 ${
        disabled ? 'opacity-55' : ''
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
        <span
          className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
            checked
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-slate-100 text-slate-500 border-slate-200'
          }`}
        >
          {checked ? 'Ditampilkan' : 'Disembunyikan'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          disabled={disabled}
          onClick={onToggle}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 disabled:cursor-not-allowed ${
            checked ? 'bg-emerald-800' : 'bg-slate-300'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              checked ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
}

export function PublicPortalView({
  db,
  saving = false,
  onSelectUnit,
  onEditFoundation,
  onSaveFoundation,
  onOpenWebsite,
}: PublicPortalViewProps) {
  const { foundation, units, programs, members } = db;
  const centralBoard = members.filter((m) => m.unitId === 'YAYASAN');

  const [activeTab, setActiveTab] = useState<PortalTab>('tampilan');

  // Website visibility settings state
  const [websiteConfig, setWebsiteConfig] = useState<WebsiteDisplayConfig>(() =>
    resolveWebsiteDisplayConfig(foundation.websiteConfig)
  );
  const [configFeedback, setConfigFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Profile & front content editor state
  const [name, setName] = useState(foundation.name);
  const [chairperson, setChairperson] = useState(foundation.chairperson);
  const [legalNumber, setLegalNumber] = useState(foundation.legalNumber);
  const [establishedYear, setEstablishedYear] = useState(String(foundation.establishedYear));
  const [headquarters, setHeadquarters] = useState(foundation.headquarters);
  const [email, setEmail] = useState(foundation.email);
  const [phone, setPhone] = useState(foundation.phone);
  const [tagline, setTagline] = useState(foundation.tagline);
  const [vision, setVision] = useState(foundation.vision);
  const [missions, setMissions] = useState<string[]>(
    foundation.mission.length > 0 ? foundation.mission : ['']
  );
  const [heroGreeting, setHeroGreeting] = useState(
    foundation.heroGreeting || "Assalamu'alaikum Warahmatullahi Wabarakatuh"
  );
  const [heroTitle, setHeroTitle] = useState(
    foundation.heroTitle ||
      'Pendidikan Islam Terpadu: Formal, Non Formal, Extrakurikuler, dan Organisasi.'
  );
  const [logoUrl, setLogoUrl] = useState(foundation.logoUrl || '');
  const [heroImage, setHeroImage] = useState(foundation.heroImage);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);

  const [inquiries, setInquiries] = useState<PublicInquiry[]>([]);
  const [loadingInquiries, setLoadingInquiries] = useState(false);
  const [inquiryError, setInquiryError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingInquiries(true);
    api
      .getInquiries()
      .then((data) => {
        if (active) setInquiries(data);
      })
      .catch((err) => {
        if (active) {
          setInquiryError(err instanceof Error ? err.message : 'Gagal memuat pesan masuk website.');
        }
      })
      .finally(() => {
        if (active) setLoadingInquiries(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setWebsiteConfig(resolveWebsiteDisplayConfig(foundation.websiteConfig));
    setName(foundation.name);
    setChairperson(foundation.chairperson);
    setLegalNumber(foundation.legalNumber);
    setEstablishedYear(String(foundation.establishedYear));
    setHeadquarters(foundation.headquarters);
    setEmail(foundation.email);
    setPhone(foundation.phone);
    setTagline(foundation.tagline);
    setVision(foundation.vision);
    setMissions(foundation.mission.length > 0 ? foundation.mission : ['']);
    setHeroGreeting(foundation.heroGreeting || "Assalamu'alaikum Warahmatullahi Wabarakatuh");
    setHeroTitle(
      foundation.heroTitle ||
        'Pendidikan Islam Terpadu: Formal, Non Formal, Extrakurikuler, dan Organisasi.'
    );
    setLogoUrl(foundation.logoUrl || '');
    setHeroImage(foundation.heroImage);
  }, [foundation]);

  const hiddenUnitSet = useMemo(
    () => new Set(websiteConfig.hiddenUnitIds),
    [websiteConfig.hiddenUnitIds]
  );

  const toggleBooleanKey = (key: BooleanConfigKey) => {
    setConfigFeedback(null);
    setWebsiteConfig((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const toggleUnitVisibility = (unitId: string) => {
    setConfigFeedback(null);
    setWebsiteConfig((prev) => {
      const exists = prev.hiddenUnitIds.includes(unitId);
      return {
        ...prev,
        hiddenUnitIds: exists
          ? prev.hiddenUnitIds.filter((id) => id !== unitId)
          : [...prev.hiddenUnitIds, unitId],
      };
    });
  };

  const applyPresetShowAll = () => {
    setConfigFeedback(null);
    setWebsiteConfig({ ...DEFAULT_WEBSITE_DISPLAY_CONFIG, hiddenUnitIds: [] });
  };

  const applyPresetCompactProfile = () => {
    setConfigFeedback(null);
    setWebsiteConfig({
      ...DEFAULT_WEBSITE_DISPLAY_CONFIG,
      showProgramsSection: false,
      showProgramProgress: false,
      showBudgetStat: false,
      showOrgStructure: false,
      showPpdbCommittee: false,
      hiddenUnitIds: [],
    });
  };

  const handleSaveDisplayConfig = async () => {
    setConfigFeedback(null);
    const ok = await onSaveFoundation({ websiteConfig });
    if (ok) {
      setConfigFeedback({
        type: 'success',
        message: 'Pengaturan tampilan halaman website depan berhasil disimpan.',
      });
    } else {
      setConfigFeedback({
        type: 'error',
        message: 'Gagal menyimpan pengaturan tampilan website. Periksa koneksi atau ulangi kembali.',
      });
    }
  };

  const handleImageFileUpload = (
    file: File | null,
    maxKb: number,
    onLoaded: (dataUrl: string) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileFeedback({
        type: 'error',
        message: 'File gambar harus berformat JPG, PNG, atau WEBP.',
      });
      return;
    }
    if (file.size > maxKb * 1024) {
      setProfileFeedback({
        type: 'error',
        message: `Ukuran gambar maksimal ${maxKb} KB agar tetap ringan saat dimuat di website depan.`,
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
        setProfileFeedback(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleMissionChange = (idx: number, value: string) => {
    setMissions((prev) => prev.map((m, i) => (i === idx ? value : m)));
  };

  const handleAddMission = () => {
    setMissions((prev) => [...prev, '']);
  };

  const handleRemoveMission = (idx: number) => {
    setMissions((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)));
  };

  const handleSaveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);

    if (!name.trim() || !chairperson.trim()) {
      setProfileFeedback({
        type: 'error',
        message: 'Nama resmi yayasan dan Ketua Umum wajib diisi.',
      });
      return;
    }

    const cleanMissions = missions.map((m) => m.trim()).filter(Boolean);
    if (cleanMissions.length === 0) {
      setProfileFeedback({
        type: 'error',
        message: 'Isi minimal satu poin misi yayasan.',
      });
      return;
    }

    const parsedYear = Number(establishedYear);
    const validYear =
      Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100
        ? Math.round(parsedYear)
        : foundation.establishedYear;

    const ok = await onSaveFoundation({
      name: name.trim(),
      chairperson: chairperson.trim(),
      legalNumber: legalNumber.trim(),
      establishedYear: validYear,
      headquarters: headquarters.trim(),
      email: email.trim(),
      phone: phone.trim(),
      tagline: tagline.trim(),
      vision: vision.trim(),
      mission: cleanMissions,
      heroGreeting: heroGreeting.trim(),
      heroTitle: heroTitle.trim(),
      logoUrl: logoUrl.trim(),
      heroImage: heroImage.trim(),
    });

    if (ok) {
      setProfileFeedback({
        type: 'success',
        message: 'Profil yayasan, alamat, visi, misi, dan konten halaman depan berhasil diperbarui.',
      });
    } else {
      setProfileFeedback({
        type: 'error',
        message: 'Gagal memperbarui profil yayasan. Silakan coba lagi.',
      });
    }
  };

  const previewUnits = units.filter((u) => !hiddenUnitSet.has(u.id));
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const unreadInquiriesCount = inquiries.filter((i) => i.status === 'Baru').length;
  const totalBeneficiaries = units.reduce((acc, u) => acc + u.beneficiariesCount, 0);
  const totalAnnualBudget = units.reduce((acc, u) => acc + u.annualBudget, 0);
  const activeSectionsCount =
    HERO_NAV_TOGGLES.filter((item) => websiteConfig[item.key]).length +
    CONTENT_SECTION_TOGGLES.filter((item) => websiteConfig[item.key]).length;
  const totalToggleCount = HERO_NAV_TOGGLES.length + CONTENT_SECTION_TOGGLES.length;

  const handleToggleInquiry = async (item: PublicInquiry) => {
    setInquiryError('');
    const nextStatus = item.status === 'Baru' ? 'Ditindaklanjuti' : 'Baru';
    try {
      const updated = await api.updateInquiryStatus(item.id, nextStatus);
      setInquiries((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (err) {
      setInquiryError(err instanceof Error ? err.message : 'Gagal memperbarui status pesan.');
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    setInquiryError('');
    try {
      await api.deleteInquiry(id);
      setInquiries((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      setInquiryError(err instanceof Error ? err.message : 'Gagal menghapus pesan.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Top Header + Mode Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <FoundationLogo src={logoUrl || foundation.logoUrl} alt={`Logo ${foundation.name}`} size="sm" />
            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-800 font-semibold">
                Pengaturan Website &amp; Profil Yayasan
              </p>
              <h1
                className="text-2xl font-semibold text-slate-900 mt-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Kelola Halaman Website Depan &amp; Identitas Yayasan
              </h1>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                Atur bagian apa saja yang tampil atau disembunyikan di website publik serta sunting
                nama yayasan, alamat sekretariat, visi, misi, kontak, dan banner pembuka.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenWebsite}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Lihat Website Depan</span>
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-5 border-t border-slate-200 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <span className="text-slate-500 block">Elemen Halaman Aktif</span>
            <span className="text-base font-semibold text-slate-900 mt-0.5 block tabular-nums">
              {activeSectionsCount} dari {totalToggleCount} Elemen Ditampilkan
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <span className="text-slate-500 block">Unit Tampil di Direktori Depan</span>
            <span className="text-base font-semibold text-slate-900 mt-0.5 block tabular-nums">
              {previewUnits.length} dari {units.length} Unit Kerja
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            <span className="text-slate-500 block">Identitas Utama</span>
            <span className="text-base font-semibold text-slate-900 mt-0.5 block truncate">
              {name || foundation.name}
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('tampilan')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors ${
              activeTab === 'tampilan'
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Tampilan &amp; Seksi Website</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profil')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors ${
              activeTab === 'profil'
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Nama, Alamat, Visi &amp; Misi</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pesan')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pesan'
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              Pesan Masuk Website ({inquiries.length}
              {unreadInquiriesCount > 0 ? ` · ${unreadInquiriesCount} Baru` : ''})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pratinjau')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pratinjau'
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Pratinjau Halaman Lembaga</span>
          </button>
        </div>
      </div>

      {/* TAB 1: TAMPILAN & SEKSI WEBSITE */}
      {activeTab === 'tampilan' && (
        <div className="space-y-6">
          {configFeedback && (
            <div
              className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
                configFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{configFeedback.message}</span>
            </div>
          )}

          {/* Presets & Save Top Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applyPresetShowAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Tampilkan Semua Bagian</span>
              </button>
              <button
                type="button"
                onClick={applyPresetCompactProfile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Mode Ringkas (Profil &amp; PPDB)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfigFeedback(null);
                  setWebsiteConfig(resolveWebsiteDisplayConfig(foundation.websiteConfig));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Batalkan Perubahan</span>
              </button>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveDisplayConfig()}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Tampilan'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Group 1: Hero & Navigasi */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="border-b border-slate-200 pb-3 mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  1. Navigasi, Hero &amp; Statistik Yayasan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur elemen pembuka yang pertama kali dilihat pengunjung saat membuka situs.
                </p>
              </div>
              <div className="divide-y divide-slate-200">
                {HERO_NAV_TOGGLES.map((item) => {
                  const isDependentBudget =
                    item.key === 'showBudgetStat' && !websiteConfig.showStatsStrip;
                  const isDependentPpdbBtn =
                    item.key === 'showHeroPpdbButton' && !websiteConfig.showHeroSection;
                  return (
                    <ConfigSwitchRow
                      key={item.key}
                      label={item.label}
                      description={item.description}
                      checked={websiteConfig[item.key]}
                      disabled={isDependentBudget || isDependentPpdbBtn}
                      onToggle={() => toggleBooleanKey(item.key)}
                    />
                  );
                })}
              </div>
            </div>

            {/* Group 2: Seksi Konten Halaman Depan */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="border-b border-slate-200 pb-3 mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  2. Seksi Konten Halaman Website Depan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menu navigasi atas otomatis mengikuti seksi halaman yang diaktifkan.
                </p>
              </div>
              <div className="divide-y divide-slate-200">
                {CONTENT_SECTION_TOGGLES.map((item) => {
                  const disabled =
                    (item.key === 'showOrgStructure' && !websiteConfig.showAboutSection) ||
                    (item.key === 'showProgramProgress' && !websiteConfig.showProgramsSection) ||
                    (item.key === 'showPpdbCommittee' && !websiteConfig.showPpdbSection) ||
                    ((item.key === 'showCentralBoard' || item.key === 'showContactForm') &&
                      !websiteConfig.showContactSection);
                  return (
                    <ConfigSwitchRow
                      key={item.key}
                      label={item.label}
                      description={item.description}
                      checked={websiteConfig[item.key]}
                      disabled={disabled}
                      onToggle={() => toggleBooleanKey(item.key)}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Group 3: Visibilitas Per Unit Kerja */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-800" />
                  <span>3. Pilihan Unit yang Ditampilkan di Direktori Website Depan</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Menyembunyikan unit di sini hanya memengaruhi tampilan halaman depan dan bagan
                  struktur publik; operasional internal unit di dasbor tetap berjalan normal.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setWebsiteConfig((prev) => ({ ...prev, hiddenUnitIds: [] }))
                  }
                  className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
                >
                  Tampilkan Semua Unit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setWebsiteConfig((prev) => ({
                      ...prev,
                      hiddenUnitIds: units.map((u) => u.id),
                    }))
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  Sembunyikan Semua Unit
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {units.map((unit) => {
                const isShown = !hiddenUnitSet.has(unit.id);
                const isUnitInactive = unit.status === 'Nonaktif';
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => toggleUnitVisibility(unit.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors flex items-start justify-between gap-3 ${
                      isShown && !isUnitInactive
                        ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono text-slate-500">
                        {unit.code} · {unit.category}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                        {unit.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {isUnitInactive
                          ? 'Status Unit: Nonaktif (otomatis tersembunyi)'
                          : unit.unitType || unit.location}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium shrink-0 ${
                        isShown && !isUnitInactive
                          ? 'bg-emerald-800 text-white'
                          : 'bg-white border border-slate-300 text-slate-600'
                      }`}
                    >
                      {isShown && !isUnitInactive ? (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>Tampil</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Sembunyi</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveDisplayConfig()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Tampilan Website'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EDIT PROFIL & KONTEN YAYASAN */}
      {activeTab === 'profil' && (
        <form onSubmit={handleSaveProfileForm} className="space-y-6">
          {profileFeedback && (
            <div
              className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
                profileFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{profileFeedback.message}</span>
            </div>
          )}

          {/* Identitas & Alamat */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                1. Identitas, Legalitas, Alamat &amp; Kontak Yayasan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perubahan langsung memperbarui header situs, kartu kontak, surat/bukti PPDB, dan
                sidebar dasbor.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Resmi Yayasan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ketua Umum Yayasan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={chairperson}
                  onChange={(e) => setChairperson(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nomor Akta / SK Kemenkumham
                </label>
                <input
                  type="text"
                  value={legalNumber}
                  onChange={(e) => setLegalNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tahun Berdiri
                </label>
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={establishedYear}
                  onChange={(e) => setEstablishedYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Alamat Lengkap Sekretariat Yayasan
              </label>
              <textarea
                rows={2}
                value={headquarters}
                onChange={(e) => setHeadquarters(e.target.value)}
                placeholder="Jl. ..., Kecamatan ..., Kabupaten/Kota ..., Provinsi ..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Resmi Yayasan
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nomor Telepon / WhatsApp Resmi
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tagline / Ringkasan Mandat Yayasan
              </label>
              <textarea
                rows={2}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              />
            </div>
          </div>

          {/* Visi & Misi */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                2. Visi &amp; Pilar Misi Yayasan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ditampilkan pada bagian Tentang Yayasan di halaman depan dan profil resmi lembaga.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Visi Yayasan
              </label>
              <textarea
                rows={3}
                value={vision}
                onChange={(e) => setVision(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-slate-700">
                  Daftar Poin Misi Kelembagaan ({missions.filter((m) => m.trim()).length} Poin)
                </label>
                <button
                  type="button"
                  onClick={handleAddMission}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Poin Misi</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {missions.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2.5 w-7 text-xs font-mono font-semibold text-emerald-800 tabular-nums shrink-0">
                      0{idx + 1}.
                    </span>
                    <textarea
                      rows={2}
                      value={item}
                      onChange={(e) => handleMissionChange(idx, e.target.value)}
                      placeholder={`Tuliskan poin misi ke-${idx + 1}...`}
                      className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMission(idx)}
                      aria-label={`Hapus poin misi ${idx + 1}`}
                      className="mt-1.5 p-2 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Teks Hero & Gambar Visual */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                3. Teks Pembuka Hero, Logo &amp; Gambar Utama Website
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sesuaikan salam pembuka, judul besar di banner atas, logo resmi, serta foto kompleks
                yayasan.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Teks Salam / Pembuka di Banner Hero
                </label>
                <input
                  type="text"
                  value={heroGreeting}
                  onChange={(e) => setHeroGreeting(e.target.value)}
                  placeholder="Assalamu'alaikum Warahmatullahi Wabarakatuh"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Judul Utama Banner Hero
                </label>
                <input
                  type="text"
                  value={heroTitle}
                  onChange={(e) => setHeroTitle(e.target.value)}
                  placeholder="Pendidikan Islam Terpadu: Formal, Non Formal, Extrakurikuler, dan Organisasi."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Logo Yayasan</span>
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Unggah Logo (Maks 400 KB)</span>
                  </button>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      handleImageFileUpload(f, 400, (url) => setLogoUrl(url));
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <FoundationLogo src={logoUrl} alt="Pratinjau logo yayasan" size="md" />
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="URL atau path gambar logo..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Gambar Utama Hero</span>
                  <button
                    type="button"
                    onClick={() => heroInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Unggah Banner (Maks 600 KB)</span>
                  </button>
                  <input
                    ref={heroInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      handleImageFileUpload(f, 600, (url) => setHeroImage(url));
                      e.target.value = '';
                    }}
                  />
                </div>
                <input
                  type="text"
                  value={heroImage}
                  onChange={(e) => setHeroImage(e.target.value)}
                  placeholder="URL atau path gambar utama hero..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                />
                <div className="aspect-[16/6] w-full rounded-lg overflow-hidden border border-slate-200 bg-white">
                  <ResilientImage
                    src={heroImage}
                    alt="Pratinjau banner hero"
                    fallbackTitle={name || foundation.name}
                    fallbackSubtitle={headquarters}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Pastikan seluruh teks dan alamat sudah sesuai sebelum menyimpan.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Profil & Konten Yayasan'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: PESAN MASUK WEBSITE */}
      {activeTab === 'pesan' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-emerald-800" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Pesan Masuk dari Website Publik
                </h2>
                <p className="text-xs text-slate-500">
                  Pertanyaan masyarakat, orang tua calon siswa, dan permohonan kerja sama dari
                  formulir kontak website depan.
                </p>
              </div>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {inquiries.length} Total · {unreadInquiriesCount} Belum Ditindaklanjuti
            </span>
          </div>

          {inquiryError && (
            <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
              {inquiryError}
            </div>
          )}

          {loadingInquiries ? (
            <div className="p-8 text-center text-xs text-slate-500">Memuat pesan masuk...</div>
          ) : inquiries.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">Belum ada pesan masuk</p>
              <p className="text-xs text-slate-500 mt-1">
                Pesan yang dikirim pengunjung melalui halaman kontak website akan muncul di sini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {inquiries.map((item) => {
                const targetUnit =
                  item.targetUnitId === 'YAYASAN' ? null : unitMap.get(item.targetUnitId);
                return (
                  <div
                    key={item.id}
                    className="p-5 sm:px-6 flex flex-col md:flex-row md:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span
                          className={`font-medium ${
                            item.status === 'Ditindaklanjuti' ? 'text-emerald-800' : 'text-amber-700'
                          }`}
                        >
                          {item.status}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 font-medium">
                          Tujuan: {targetUnit ? targetUnit.name : 'Sekretariat Pusat Yayasan'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 font-mono tabular-nums">
                          {formatDateID(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.senderName}{' '}
                        <span className="font-normal text-slate-500">({item.senderContact})</span>
                      </p>
                      <p className="text-sm text-slate-700 leading-relaxed">{item.message}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleInquiry(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" />
                        <span>
                          {item.status === 'Baru' ? 'Tandai Ditindaklanjuti' : 'Buka Kembali'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteInquiry(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                        aria-label="Hapus pesan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: PRATINJAU HALAMAN LEMBAGA */}
      {activeTab === 'pratinjau' && (
        <div className="space-y-12">
          {/* Editorial Institutional Masthead */}
          {websiteConfig.showHeroSection && (
            <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-6 sm:p-10 border-b border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Profil Resmi Lembaga · {foundation.legalNumber} · Berdiri{' '}
                    {foundation.establishedYear}
                  </p>
                  <button
                    type="button"
                    onClick={onEditFoundation}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Ubah Cepat via Popup</span>
                  </button>
                </div>

                <div className="flex items-start gap-4 mt-4">
                  <FoundationLogo
                    src={foundation.logoUrl}
                    alt={`Logo ${foundation.name}`}
                    size="lg"
                  />
                  <div>
                    <h1
                      className="text-3xl sm:text-4xl lg:text-5xl font-medium text-slate-900 leading-tight max-w-3xl"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {foundation.name}
                    </h1>

                    <p className="text-base sm:text-lg text-slate-600 mt-3 leading-relaxed max-w-2xl">
                      {foundation.tagline}
                    </p>
                  </div>
                </div>

                {websiteConfig.showStatsStrip && (
                  <dl
                    className={`grid grid-cols-2 ${
                      websiteConfig.showBudgetStat ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
                    } gap-6 mt-8 pt-6 border-t border-slate-200`}
                  >
                    <div>
                      <dt className="text-xs text-slate-500">Unit Kerja Aktif</dt>
                      <dd className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                        {units.filter((u) => u.status === 'Aktif').length} Unit
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Penerima Manfaat</dt>
                      <dd className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                        {formatNumberID(totalBeneficiaries)} Jiwa
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Program Terdaftar</dt>
                      <dd className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                        {programs.length} Program
                      </dd>
                    </div>
                    {websiteConfig.showBudgetStat && (
                      <div>
                        <dt className="text-xs text-slate-500">Kelolaan Anggaran</dt>
                        <dd className="text-xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                          {formatCompactIDR(totalAnnualBudget)}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </div>

              <figure className="bg-slate-100">
                <div className="aspect-[16/7] w-full overflow-hidden">
                  <ResilientImage
                    src={foundation.heroImage}
                    alt={`Kompleks ${foundation.name}`}
                    fallbackTitle={foundation.name}
                    fallbackSubtitle={foundation.headquarters}
                    className="w-full h-full object-cover"
                  />
                </div>
                <figcaption className="px-6 sm:px-10 py-3 bg-white border-t border-slate-200 text-xs text-slate-500 italic">
                  Fig. 1 — Kompleks Sekretariat &amp; Pusat Koordinasi Unit {foundation.name},{' '}
                  {foundation.headquarters}.
                </figcaption>
              </figure>
            </article>
          )}

          {/* Vision & Mission Editorial Grid */}
          {websiteConfig.showAboutSection && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                  Mandat &amp; Visi
                </p>
                <blockquote
                  className="text-xl sm:text-2xl italic text-slate-900 mt-4 leading-snug"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  “{foundation.vision}”
                </blockquote>
                <p className="text-xs text-slate-500 mt-6 pt-4 border-t border-slate-200">
                  {foundation.chairperson} · Ketua Umum Yayasan
                </p>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-4">
                  Pilar Misi Kelembagaan
                </p>
                <ol className="divide-y divide-slate-200">
                  {foundation.mission.map((item, idx) => (
                    <li
                      key={idx}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-baseline gap-4"
                    >
                      <span className="font-mono text-xs text-emerald-800 font-semibold tabular-nums shrink-0">
                        0{idx + 1}.
                      </span>
                      <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{item}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}

          {/* Curated Directory of Subordinate Units */}
          {websiteConfig.showUnitsSection && (
            <section className="space-y-6">
              <div className="border-b border-slate-200 pb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Ekosistem Pelaksana
                  </p>
                  <h2
                    className="text-2xl sm:text-3xl font-medium text-slate-900 mt-1"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Unit-Unit yang Tampil di Website Depan ({previewUnits.length})
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Klik unit untuk masuk ke ruang kerja operasional unit
                </p>
              </div>

              {previewUnits.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                  Semua unit saat ini disembunyikan dari direktori website depan. Aktifkan kembali di
                  tab &ldquo;Tampilan &amp; Seksi Website&rdquo;.
                </div>
              ) : (
                <div className="space-y-6">
                  {previewUnits.map((unit, idx) => {
                    const unitPrograms = programs.filter((p) => p.unitId === unit.id);
                    return (
                      <article
                        key={unit.id}
                        className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch"
                      >
                        <div className="md:col-span-5 min-h-[210px] bg-slate-100 border-b md:border-b-0 md:border-r border-slate-200">
                          <ResilientImage
                            src={unit.imageUrl}
                            alt={unit.name}
                            fallbackTitle={unit.name}
                            fallbackSubtitle={unit.category}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-4">
                          <div>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              0{idx + 1} · {unit.code} · {unit.category}
                              {unit.unitType ? ` · ${unit.unitType}` : ''} · {unit.location}
                            </p>
                            <h3
                              className="text-xl sm:text-2xl font-medium text-slate-900 mt-2"
                              style={{ fontFamily: 'var(--font-display)' }}
                            >
                              {unit.name}
                            </h3>
                            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed max-w-prose">
                              {unit.description}
                            </p>
                          </div>

                          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                            <div className="text-xs text-slate-600 space-x-3 tabular-nums">
                              <span>
                                Kepala:{' '}
                                <strong className="font-medium text-slate-900">
                                  {unit.headName}
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {formatNumberID(unit.beneficiariesCount)} penerima manfaat
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{unitPrograms.length} program</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => onSelectUnit(unit.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:text-emerald-950 transition-colors whitespace-nowrap"
                            >
                              <span>Buka Ruang Kerja Unit</span>
                              <ArrowRight className="w-3.5 h-3.5" />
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

          {/* Struktur Organisasi Yayasan */}
          {websiteConfig.showAboutSection && websiteConfig.showOrgStructure && (
            <section className="space-y-4">
              <div className="border-b border-slate-200 pb-4">
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                  Tata Kelola Lembaga
                </p>
                <h2
                  className="text-2xl sm:text-3xl font-medium text-slate-900 mt-1"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Struktur Organisasi Yayasan &amp; Unit
                </h2>
              </div>
              <YayasanStructureChart
                foundationName={foundation.name}
                logoUrl={foundation.logoUrl}
                members={centralBoard}
                units={previewUnits}
                onSelectUnit={onSelectUnit}
              />
            </section>
          )}

          {/* Contact Footer */}
          {websiteConfig.showContactSection && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                <div className="md:col-span-5">
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                    Sekretariat Pusat
                  </p>
                  <h3
                    className="text-xl font-medium text-slate-900 mt-2"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {foundation.name}
                  </h3>
                  <dl className="mt-4 space-y-2 text-xs text-slate-600">
                    <div>
                      <dt className="text-slate-400">Alamat</dt>
                      <dd className="text-slate-800 mt-0.5">{foundation.headquarters}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Email &amp; Telepon</dt>
                      <dd className="text-slate-800 mt-0.5">
                        {foundation.email} · {foundation.phone}
                      </dd>
                    </div>
                  </dl>
                </div>

                {websiteConfig.showCentralBoard && (
                  <div className="md:col-span-7">
                    <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-3">
                      Ringkasan Pejabat Pusat
                    </p>
                    <div className="divide-y divide-slate-200">
                      {centralBoard.map((member) => (
                        <div
                          key={member.id}
                          className="py-2.5 flex items-center justify-between gap-4"
                        >
                          <span className="text-sm font-medium text-slate-900">
                            {member.fullName}
                          </span>
                          <span className="text-xs text-slate-500">
                            {member.role}
                            {member.structureLevel ? ` · ${member.structureLevel}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
