import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  AcademicCalendarEvent,
  AcademicEventType,
  AcademicYearRecord,
  AcademicYearStatus,
  ClassGroupRecord,
  CurriculumStandardRecord,
  DayOfWeek,
  FoundationInfo,
  FoundationUnit,
  PersonnelCategory,
  ProgramStatus,
  ScheduleEntry,
  ScholarshipStatus,
  SemesterType,
  StructureLevel,
  StudentRecord,
  StudentStatus,
  SubjectGroup,
  SubjectRecord,
  SyllabusStatus,
  TeacherLoginSummary,
  TeacherRecord,
  TeacherStatus,
  TransactionType,
  UnitCategory,
  UnitMember,
  UnitProgram,
  UnitStatus,
  UnitTransaction,
  UserRole,
} from '../types/foundation';

const UNIT_CATEGORIES: UnitCategory[] = [
  'Formal',
  'Non Formal',
  'Extrakurikuler',
  'Organisasi',
];

const YAYASAN_STRUCTURE_LEVELS: StructureLevel[] = [
  'Pembina',
  'Pengawas',
  'Pengurus Harian',
];

const UNIT_LEADERSHIP_LEVELS: StructureLevel[] = [
  'Kepala Unit',
  'Pengurus Unit',
  'Koordinator / Bidang',
  'Pelaksana / Anggota',
];

const UNIT_TEACHER_STRUCTURE_LEVELS: StructureLevel[] = [
  'Koordinator / Bidang',
  'Pelaksana / Anggota',
];

const UNIT_STATUSES: UnitStatus[] = ['Aktif', 'Persiapan', 'Nonaktif'];
const PROGRAM_STATUSES: ProgramStatus[] = ['Perencanaan', 'Berjalan', 'Selesai'];

const PRESET_UNIT_IMAGES = [
  { label: 'Kompleks Pesantren & Madrasah', url: '/src/assets/images/hero_yayasan_islami_1796390805196.jpg' },
  { label: 'Unit Formal / Sekolah Islam', url: '/src/assets/images/unit_pendidikan_sekolah_1796386942448.jpg' },
  { label: 'Unit Non Formal / TPQ & Madin', url: '/src/assets/images/unit_sosial_kemanusiaan_1796386942890.jpg' },
  { label: 'Unit Vokasi & Keterampilan', url: '/src/assets/images/unit_ekonomi_umkm_1796386943594.jpg' },
  { label: 'Unit Ekstrakurikuler / Gelanggang', url: '/src/assets/images/unit_kesehatan_klinik_1796386943568.jpg' },
  { label: 'Tanpa Foto (Kartu Tipografis)', url: '' },
];

const UNIT_TYPE_PRESETS: Record<UnitCategory, string[]> = {
  Formal: [
    'SD / MI (Madrasah Ibtidaiyah)',
    'SMP / MTs (Madrasah Tsanawiyah)',
    'SMA / MA (Madrasah Aliyah)',
    'SMK Islam Terpadu',
  ],
  'Non Formal': [
    'TPQ & Madin Ula (Diniyah Awaliyah)',
    'Madin Wustha & Tahfidz Al-Qur\'an',
    'Madin Ulya & Kajian Kitab',
    'PKBM (Paket A/B/C) & Kursus Vokasi',
  ],
  Extrakurikuler: [
    'Pramuka Santri, Hadroh, Kaligrafi & Robotik',
    'Seni Budaya Islam & Olahraga Sunnah',
  ],
  Organisasi: [
    'OSIS, Organisasi Santri, Alumni & Lazis',
    'Ikatan Alumni & Relawan Dakwah Sosial',
  ],
};

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 transition-colors';
const labelCls = 'block text-xs font-medium text-slate-700 mb-1.5';

export function UnitModal({
  initialUnit,
  teachers = [],
  allUnits = [],
  canEditLeadership = true,
  onClose,
  onSubmit,
  saving,
}: {
  initialUnit?: FoundationUnit | null;
  teachers?: TeacherRecord[];
  allUnits?: FoundationUnit[];
  canEditLeadership?: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<FoundationUnit, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const activeTeachers = teachers.filter((t) => t.status !== 'Nonaktif');
  const initialMatchedTeacher =
    (initialUnit?.headTeacherId
      ? teachers.find((t) => t.id === initialUnit.headTeacherId)
      : undefined) ||
    (initialUnit?.headName
      ? teachers.find(
          (t) => t.fullName.trim().toLowerCase() === initialUnit.headName.trim().toLowerCase()
        )
      : undefined);

  const [name, setName] = useState(initialUnit?.name ?? '');
  const [code, setCode] = useState(initialUnit?.code ?? 'YCN-FRM-04');
  const [category, setCategory] = useState<UnitCategory>(initialUnit?.category ?? 'Formal');
  const [unitType, setUnitType] = useState(
    initialUnit?.unitType ?? 'SD / MI (Madrasah Ibtidaiyah)'
  );
  const [headTeacherId, setHeadTeacherId] = useState(initialMatchedTeacher?.id ?? '');
  const [headName, setHeadName] = useState(
    initialMatchedTeacher?.fullName ?? initialUnit?.headName ?? ''
  );
  const [location, setLocation] = useState(initialUnit?.location ?? '');
  const [establishedYear, setEstablishedYear] = useState(
    String(initialUnit?.establishedYear ?? new Date().getFullYear())
  );
  const [status, setStatus] = useState<UnitStatus>(initialUnit?.status ?? 'Aktif');
  const [annualBudget, setAnnualBudget] = useState(String(initialUnit?.annualBudget ?? 250000000));
  const [beneficiariesCount, setBeneficiariesCount] = useState(
    String(initialUnit?.beneficiariesCount ?? 100)
  );
  const [description, setDescription] = useState(initialUnit?.description ?? '');
  const [imageUrl, setImageUrl] = useState(initialUnit?.imageUrl ?? '');
  const [error, setError] = useState('');

  const unitLabelMap = new Map(allUnits.map((u) => [u.id, u.name]));
  const sameUnitTeachers = initialUnit
    ? activeTeachers.filter((t) => t.unitId === initialUnit.id)
    : [];
  const otherUnitTeachers = initialUnit
    ? activeTeachers.filter((t) => t.unitId !== initialUnit.id)
    : activeTeachers;

  const handleCategoryChange = (nextCategory: UnitCategory) => {
    setCategory(nextCategory);
    if (!initialUnit) {
      setUnitType(UNIT_TYPE_PRESETS[nextCategory][0] || '');
    }
  };

  const handleHeadTeacherChange = (nextTeacherId: string) => {
    setHeadTeacherId(nextTeacherId);
    const selected = teachers.find((t) => t.id === nextTeacherId);
    if (selected) {
      setHeadName(selected.fullName);
    } else {
      setHeadName('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedTeacher = teachers.find((t) => t.id === headTeacherId);
    if (canEditLeadership && !selectedTeacher) {
      setError('Pejabat Kepala Unit wajib dipilih dari daftar Data Guru Yayasan.');
      return;
    }
    const resolvedHeadName = selectedTeacher?.fullName || headName.trim();
    if (!name.trim() || !code.trim() || !resolvedHeadName) {
      setError('Nama unit, kode unit, dan kepala unit wajib diisi.');
      return;
    }
    setError('');
    await onSubmit({
      code: code.trim(),
      name: name.trim(),
      category,
      unitType: unitType.trim() || undefined,
      headTeacherId: selectedTeacher?.id || initialUnit?.headTeacherId,
      headName: resolvedHeadName,
      location: location.trim() || 'Kantor Pusat Yayasan',
      establishedYear: Number(establishedYear) || new Date().getFullYear(),
      status,
      annualBudget: Math.max(0, Number(annualBudget) || 0),
      beneficiariesCount: Math.max(0, Number(beneficiariesCount) || 0),
      description: description.trim(),
      imageUrl,
    });
  };

  return (
    <ModalShell
      title={initialUnit ? 'Ubah Data Unit Kerja' : 'Tambah Unit Kerja Baru'}
      subtitle="Daftarkan atau perbarui unit pelaksana di bawah naungan yayasan."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
            {error}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelCls}>Nama Unit</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Pesantren & Pusat Tahfidz"
              className={inputCls}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Kode Unit</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="YCN-EDU-05"
              className={`${inputCls} font-mono`}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Kategori Unit</label>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as UnitCategory)}
              className={inputCls}
            >
              {UNIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Status Operasional</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as UnitStatus)}
              className={inputCls}
            >
              {UNIT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>
            Bentuk / Jenis Satuan (Contoh: SD/MI, SMP/MTs, TPQ/Madin Ula, Madin Wustha)
          </label>
          <input
            type="text"
            list="unit-type-presets"
            value={unitType}
            onChange={(e) => setUnitType(e.target.value)}
            placeholder="Contoh: SD / MI (Madrasah Ibtidaiyah) atau TPQ & Madin Ula"
            className={inputCls}
          />
          <datalist id="unit-type-presets">
            {UNIT_TYPE_PRESETS[category].map((preset) => (
              <option key={preset} value={preset} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>
              Kepala Unit {!canEditLeadership ? '(Ditetapkan Yayasan)' : '(Pilih dari Data Guru Yayasan)'}
            </label>
            {canEditLeadership ? (
              activeTeachers.length === 0 ? (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  Belum ada data PTK aktif di yayasan. Tambahkan terlebih dahulu pada menu Data
                  Pendidik &amp; Tendik.
                </div>
              ) : (
                <select
                  value={headTeacherId}
                  onChange={(e) => handleHeadTeacherChange(e.target.value)}
                  className={inputCls}
                  required
                >
                  <option value="">— Pilih Kepala Unit dari Data Guru Yayasan —</option>
                  {sameUnitTeachers.length > 0 && (
                    <optgroup label="Guru di Unit Ini">
                      {sameUnitTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName} ({t.nip}) — {t.subject}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherUnitTeachers.length > 0 && (
                    <optgroup
                      label={
                        initialUnit ? 'Guru Yayasan dari Unit Lain' : 'Seluruh Guru Aktif Yayasan'
                      }
                    >
                      {otherUnitTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName} ({t.nip}) — {unitLabelMap.get(t.unitId) || t.subject}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              )
            ) : (
              <input
                type="text"
                value={headName}
                disabled
                className={`${inputCls} bg-slate-100 text-slate-500 cursor-not-allowed`}
              />
            )}
          </div>
          <div>
            <label className={labelCls}>Lokasi Operasional</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: Gedung Barat, Bogor"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Anggaran Tahunan (Rp)</label>
            <input
              type="number"
              min={0}
              step={100000}
              value={annualBudget}
              onChange={(e) => setAnnualBudget(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Penerima Manfaat</label>
            <input
              type="number"
              min={0}
              value={beneficiariesCount}
              onChange={(e) => setBeneficiariesCount(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Tahun Berdiri</label>
            <input
              type="number"
              min={1950}
              max={2050}
              value={establishedYear}
              onChange={(e) => setEstablishedYear(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Visual / Dokumentasi Unit</label>
          <select
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className={inputCls}
          >
            {PRESET_UNIT_IMAGES.map((img) => (
              <option key={img.label} value={img.url}>
                {img.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Mandat & Ruang Lingkup Unit</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan layanan utama dan sasaran kerja unit ini..."
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || (canEditLeadership && !headTeacherId)}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {saving ? 'Menyimpan...' : initialUnit ? 'Simpan Perubahan' : 'Simpan Unit'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ProgramModal({
  units,
  defaultUnitId,
  onClose,
  onSubmit,
  saving,
}: {
  units: FoundationUnit[];
  defaultUnitId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<UnitProgram, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const [unitId, setUnitId] = useState(defaultUnitId || units[0]?.id || '');
  const [title, setTitle] = useState('');
  const [coordinator, setCoordinator] = useState('');
  const [status, setStatus] = useState<ProgramStatus>('Berjalan');
  const [progress, setProgress] = useState('25');
  const [targetBeneficiaries, setTargetBeneficiaries] = useState('100');
  const [budgetAllocated, setBudgetAllocated] = useState('100000000');
  const [budgetUsed, setBudgetUsed] = useState('0');
  const [deadline, setDeadline] = useState('2026-12-31');
  const [summary, setSummary] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitId || !title.trim()) return;
    await onSubmit({
      unitId,
      title: title.trim(),
      coordinator: coordinator.trim() || 'Koordinator Unit',
      status,
      progress: status === 'Selesai' ? 100 : Math.min(100, Math.max(0, Number(progress) || 0)),
      targetBeneficiaries: Math.max(0, Number(targetBeneficiaries) || 0),
      budgetAllocated: Math.max(0, Number(budgetAllocated) || 0),
      budgetUsed: Math.max(0, Number(budgetUsed) || 0),
      deadline,
      summary: summary.trim(),
    });
  };

  return (
    <ModalShell
      title="Tambah Program Kerja Unit"
      subtitle="Tetapkan target, anggaran, dan penanggung jawab program di bawah unit."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>Unit Pelaksana</label>
          <select
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className={inputCls}
            required
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Nama Program Kerja</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Beasiswa Santri & Pelajar Yatim"
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Penanggung Jawab</label>
            <input
              type="text"
              value={coordinator}
              onChange={(e) => setCoordinator(e.target.value)}
              placeholder="Nama koordinator"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Status Program</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProgramStatus)}
              className={inputCls}
            >
              {PROGRAM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Progres (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Target Penerima</label>
            <input
              type="number"
              min={0}
              value={targetBeneficiaries}
              onChange={(e) => setTargetBeneficiaries(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Target Selesai</label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Alokasi Anggaran (Rp)</label>
            <input
              type="number"
              min={0}
              step={100000}
              value={budgetAllocated}
              onChange={(e) => setBudgetAllocated(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Realisasi Terpakai (Rp)</label>
            <input
              type="number"
              min={0}
              step={100000}
              value={budgetUsed}
              onChange={(e) => setBudgetUsed(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Ringkasan Kegiatan</label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Uraian singkat sasaran dan metode pelaksanaan..."
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : 'Simpan Program'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function TransactionModal({
  units,
  defaultUnitId,
  onClose,
  onSubmit,
  saving,
}: {
  units: FoundationUnit[];
  defaultUnitId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<UnitTransaction, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const [unitId, setUnitId] = useState(defaultUnitId || units[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [type, setType] = useState<TransactionType>('Pemasukan');
  const [category, setCategory] = useState('Donasi & Hibah');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [referenceCode, setReferenceCode] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitId || !description.trim() || !Number(amount)) return;
    await onSubmit({
      unitId,
      date,
      type,
      category: category.trim() || 'Operasional',
      description: description.trim(),
      amount: Math.max(0, Number(amount)),
      referenceCode: referenceCode.trim(),
    });
  };

  return (
    <ModalShell
      title="Catat Transaksi Keuangan Unit"
      subtitle="Pembukuan pemasukan dan pengeluaran tercatat per unit untuk laporan konsolidasi."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Unit Terkait</label>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className={inputCls}
              required
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Jenis Transaksi</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              {(['Pemasukan', 'Pengeluaran'] as TransactionType[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setType(item);
                    setCategory(item === 'Pemasukan' ? 'Donasi & Hibah' : 'Operasional Unit');
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    type === item
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nominal (Rp)</label>
            <input
              type="number"
              min={1000}
              step={1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000000"
              className={`${inputCls} font-mono tabular-nums`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Tanggal Transaksi</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Pos / Kategori Anggaran</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Contoh: Donasi Tetap, Pengadaan Obat"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>No. Referensi (Opsional)</label>
            <input
              type="text"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="Otomatis jika dikosongkan"
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Uraian Transaksi</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Penerimaan donasi program beasiswa semester genap"
            className={inputCls}
            required
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Mencatat...' : 'Catat Transaksi'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function MemberModal({
  units,
  teachers,
  existingMembers = [],
  initialMember,
  defaultUnitId,
  defaultTeacherId,
  defaultStructureLevel,
  allowYayasanOption = true,
  canManageLeadership = true,
  onClose,
  onSubmit,
  saving,
}: {
  units: FoundationUnit[];
  teachers: TeacherRecord[];
  existingMembers?: UnitMember[];
  initialMember?: UnitMember | null;
  defaultUnitId?: string;
  defaultTeacherId?: string;
  defaultStructureLevel?: StructureLevel;
  allowYayasanOption?: boolean;
  canManageLeadership?: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<UnitMember, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const startingUnitId =
    initialMember?.unitId || defaultUnitId || (allowYayasanOption ? 'YAYASAN' : units[0]?.id || '');
  const allowedUnitLevels = canManageLeadership
    ? UNIT_LEADERSHIP_LEVELS
    : UNIT_TEACHER_STRUCTURE_LEVELS;

  const initialLevelCandidate =
    initialMember?.structureLevel === 'Wakil / Sekretaris'
      ? 'Pengurus Unit'
      : initialMember?.structureLevel ||
        defaultStructureLevel ||
        (startingUnitId === 'YAYASAN' ? 'Pengurus Harian' : 'Koordinator / Bidang');

  const startingLevel: StructureLevel =
    startingUnitId === 'YAYASAN'
      ? YAYASAN_STRUCTURE_LEVELS.includes(initialLevelCandidate)
        ? initialLevelCandidate
        : 'Pengurus Harian'
      : allowedUnitLevels.includes(initialLevelCandidate)
        ? initialLevelCandidate
        : 'Koordinator / Bidang';

  const unitTeachers = teachers.filter((t) => t.unitId === startingUnitId);
  const initialMatchedTeacher =
    initialMember?.teacherId ||
    defaultTeacherId ||
    (!canManageLeadership && startingUnitId !== 'YAYASAN' ? unitTeachers[0]?.id || '' : '');

  const startingTeacherObj = teachers.find((t) => t.id === initialMatchedTeacher);

  const [unitId, setUnitId] = useState(startingUnitId);
  const [teacherId, setTeacherId] = useState(initialMatchedTeacher);
  const [structureLevel, setStructureLevel] = useState<StructureLevel>(startingLevel);
  const [fullName, setFullName] = useState(
    initialMember?.fullName ?? startingTeacherObj?.fullName ?? ''
  );
  const [role, setRole] = useState(initialMember?.role ?? '');
  const [division, setDivision] = useState(initialMember?.division ?? '');
  const [officialIdNumber, setOfficialIdNumber] = useState(initialMember?.officialIdNumber ?? '');
  const [termPeriod, setTermPeriod] = useState(initialMember?.termPeriod ?? '2024–2029');
  const [email, setEmail] = useState(initialMember?.email ?? startingTeacherObj?.email ?? '');
  const [phone, setPhone] = useState(initialMember?.phone ?? startingTeacherObj?.phone ?? '');
  const [joinedYear, setJoinedYear] = useState(
    String(initialMember?.joinedYear ?? startingTeacherObj?.joinedYear ?? new Date().getFullYear())
  );
  const [formError, setFormError] = useState('');

  const isKepalaUnit = unitId !== 'YAYASAN' && structureLevel === 'Kepala Unit';
  const mustPickTeacherFromList =
    isKepalaUnit || (!canManageLeadership && unitId !== 'YAYASAN');

  const availableLevels =
    unitId === 'YAYASAN'
      ? YAYASAN_STRUCTURE_LEVELS
      : canManageLeadership
        ? UNIT_LEADERSHIP_LEVELS
        : UNIT_TEACHER_STRUCTURE_LEVELS;

  const activeFoundationTeachers = teachers.filter((t) => t.status !== 'Nonaktif');
  const currentUnitTeachers = activeFoundationTeachers.filter((t) => t.unitId === unitId);
  const otherUnitTeachers = activeFoundationTeachers.filter((t) => t.unitId !== unitId);
  const unitLabelMap = new Map(units.map((u) => [u.id, u.name]));
  const selectableTeachers = isKepalaUnit ? activeFoundationTeachers : currentUnitTeachers;

  const selectedTeacher = selectableTeachers.find((t) => t.id === teacherId) || null;
  const selectedTeacherExistingRoles = selectedTeacher
    ? existingMembers.filter(
        (m) =>
          m.unitId === unitId &&
          m.id !== initialMember?.id &&
          (m.teacherId === selectedTeacher.id ||
            m.fullName.trim().toLowerCase() === selectedTeacher.fullName.trim().toLowerCase())
      )
    : [];

  const handleUnitChange = (nextUnitId: string) => {
    setUnitId(nextUnitId);
    setFormError('');
    const nextLevels =
      nextUnitId === 'YAYASAN'
        ? YAYASAN_STRUCTURE_LEVELS
        : canManageLeadership
          ? UNIT_LEADERSHIP_LEVELS
          : UNIT_TEACHER_STRUCTURE_LEVELS;
    if (!nextLevels.includes(structureLevel)) {
      setStructureLevel(nextUnitId === 'YAYASAN' ? 'Pengurus Harian' : 'Koordinator / Bidang');
    }
    const nextUnitTeachers = activeFoundationTeachers.filter((t) => t.unitId === nextUnitId);
    if (!canManageLeadership && nextUnitId !== 'YAYASAN') {
      const firstTeacher = nextUnitTeachers[0];
      setTeacherId(firstTeacher?.id || '');
      setFullName(firstTeacher?.fullName || '');
      setEmail(firstTeacher?.email || '');
      setPhone(firstTeacher?.phone || '');
    } else {
      setTeacherId('');
      if (structureLevel === 'Kepala Unit') {
        setFullName('');
      }
    }
  };

  const handleStructureLevelChange = (nextLevel: StructureLevel) => {
    setStructureLevel(nextLevel);
    setFormError('');
    if (nextLevel === 'Kepala Unit') {
      const matched = activeFoundationTeachers.find((t) => t.id === teacherId);
      if (!matched) {
        setTeacherId('');
        setFullName('');
      }
    }
  };

  const handleTeacherSelect = (nextTeacherId: string) => {
    setTeacherId(nextTeacherId);
    setFormError('');
    const found = selectableTeachers.find((t) => t.id === nextTeacherId);
    if (found) {
      setFullName(found.fullName);
      setEmail(found.email || '');
      setPhone(found.phone || '');
      setJoinedYear(String(found.joinedYear));
      if (!division.trim()) {
        setDivision(found.subject);
      }
    } else if (isKepalaUnit) {
      setFullName('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (isKepalaUnit && !teacherId) {
      setFormError('Pejabat Kepala Unit wajib dipilih dari daftar Data Guru Yayasan.');
      return;
    }
    if (!canManageLeadership && unitId !== 'YAYASAN' && !teacherId) {
      setFormError('Pilih guru yang terdaftar pada unit ini untuk menyusun struktur atau menambah jabatan.');
      return;
    }
    const finalName = selectedTeacher?.fullName || fullName.trim();
    if (!finalName || !role.trim()) {
      setFormError('Nama personel/guru dan jabatan struktural wajib diisi.');
      return;
    }
    await onSubmit({
      unitId,
      teacherId: teacherId || undefined,
      structureLevel,
      fullName: finalName,
      role: role.trim(),
      division: division.trim() || (unitId === 'YAYASAN' ? 'Pengurus Pusat' : 'Pelaksana Unit'),
      officialIdNumber: officialIdNumber.trim(),
      termPeriod: termPeriod.trim(),
      email: email.trim(),
      phone: phone.trim(),
      joinedYear: Number(joinedYear) || new Date().getFullYear(),
    });
  };

  return (
    <ModalShell
      title={
        initialMember
          ? 'Ubah Jabatan / Struktur'
          : !canManageLeadership
            ? 'Tambah Jabatan Struktur dari Data Guru'
            : 'Tambah Pejabat / Pengurus'
      }
      subtitle={
        !canManageLeadership
          ? 'Susun struktur atau berikan jabatan tambahan kepada guru yang berada di unit Anda (kecuali Kepala & Pengurus Unit).'
          : 'Tetapkan pejabat yayasan pusat, Kepala Unit (wajib dari Data Guru Yayasan), Pengurus Unit, atau pelaksana unit.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
            {formError}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Penempatan Struktur</label>
            <select
              value={unitId}
              onChange={(e) => handleUnitChange(e.target.value)}
              className={inputCls}
            >
              {allowYayasanOption && (
                <option value="YAYASAN">Struktur Pusat Yayasan</option>
              )}
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name} ({u.category})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Tingkat Struktur</label>
            <select
              value={structureLevel}
              onChange={(e) => handleStructureLevelChange(e.target.value as StructureLevel)}
              className={inputCls}
            >
              {availableLevels.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {unitId !== 'YAYASAN' && (
          <div>
            <label className={labelCls}>
              {isKepalaUnit
                ? 'Pilih Pejabat Kepala Unit dari Data Guru Yayasan (Wajib)'
                : canManageLeadership
                  ? 'Pilih dari Data Guru Unit (Opsional)'
                  : 'Pilih Guru dari Data Unit (Wajib)'}
            </label>
            {selectableTeachers.length === 0 && mustPickTeacherFromList ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                Belum ada data PTK aktif yang tersedia. Tambahkan terlebih dahulu di menu Data
                Pendidik &amp; Tendik.
              </div>
            ) : (
              <select
                value={teacherId}
                onChange={(e) => handleTeacherSelect(e.target.value)}
                className={inputCls}
                required={mustPickTeacherFromList}
              >
                {!mustPickTeacherFromList && (
                  <option value="">— Input Manual (Khusus Non-Kepala Unit) —</option>
                )}
                {mustPickTeacherFromList && selectableTeachers.length > 0 && (
                  <option value="">
                    {isKepalaUnit
                      ? '— Pilih Kepala Unit dari Data Guru Yayasan —'
                      : 'Pilih guru di unit ini...'}
                  </option>
                )}
                {isKepalaUnit ? (
                  <>
                    {currentUnitTeachers.length > 0 && (
                      <optgroup label="Guru di Unit Ini">
                        {currentUnitTeachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.fullName} ({t.nip}) — {t.subject}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otherUnitTeachers.length > 0 && (
                      <optgroup label="Guru Yayasan dari Unit Lain">
                        {otherUnitTeachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.fullName} ({t.nip}) — {unitLabelMap.get(t.unitId) || t.subject}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                ) : (
                  currentUnitTeachers.map((t) => {
                    const roleCount = existingMembers.filter(
                      (m) =>
                        m.unitId === unitId &&
                        (m.teacherId === t.id ||
                          m.fullName.trim().toLowerCase() === t.fullName.trim().toLowerCase())
                    ).length;
                    return (
                      <option key={t.id} value={t.id}>
                        {t.fullName} — {t.subject} ({roleCount} jabatan)
                      </option>
                    );
                  })
                )}
              </select>
            )}
            {selectedTeacherExistingRoles.length > 0 && (
              <p className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-2">
                Jabatan saat ini:{' '}
                <span className="font-medium">
                  {selectedTeacherExistingRoles.map((r) => r.role).join(', ')}
                </span>
                . Anda dapat menambahkan jabatan lain untuk guru ini.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nama Lengkap &amp; Gelar</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={
                isKepalaUnit
                  ? 'Otomatis terisi dari Data Guru Yayasan'
                  : 'Contoh: Dr. Nabila Putri, M.Pd.'
              }
              readOnly={isKepalaUnit || (!canManageLeadership && Boolean(selectedTeacher))}
              className={`${inputCls} ${
                isKepalaUnit || (!canManageLeadership && selectedTeacher)
                  ? 'bg-slate-50 text-slate-700 cursor-not-allowed'
                  : ''
              }`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Jabatan Struktural / Tugas Tambahan</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder={
                unitId === 'YAYASAN'
                  ? 'Contoh: Sekretaris Umum / Ketua Pembina'
                  : structureLevel === 'Kepala Unit'
                    ? 'Contoh: Kepala SD Islam / MI'
                    : structureLevel === 'Pengurus Unit'
                      ? 'Contoh: Sekretaris / Bendahara Unit'
                      : 'Contoh: Wali Kelas 5A / Koordinator Tahfidz'
              }
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>No. SK / NIP</label>
            <input
              type="text"
              value={officialIdNumber}
              onChange={(e) => setOfficialIdNumber(e.target.value)}
              placeholder="SK-YCN/010/2026"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Masa Bakti</label>
            <input
              type="text"
              value={termPeriod}
              onChange={(e) => setTermPeriod(e.target.value)}
              placeholder="2024–2029"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Tahun Masuk</label>
            <input
              type="number"
              min={1980}
              max={2050}
              value={joinedYear}
              onChange={(e) => setJoinedYear(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Divisi / Bidang</label>
          <input
            type="text"
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            placeholder="Contoh: Kurikulum / Kesiswaan / Pembina Tahfidz"
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@cendekianusantara.or.id"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>No. Telepon</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || (mustPickTeacherFromList && !teacherId)}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialMember ? 'Simpan Perubahan' : 'Simpan Jabatan'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function TeacherModal({
  units,
  initialTeacher,
  defaultUnitId,
  canAssignRole = false,
  onClose,
  onSubmit,
  saving,
}: {
  units: FoundationUnit[];
  initialTeacher?: TeacherRecord | null;
  defaultUnitId?: string;
  canAssignRole?: boolean;
  onClose: () => void;
  onSubmit: (
    data: Omit<TeacherRecord, 'id'> & {
      loginPassword?: string;
      loginRole?: UserRole;
      loginUnitIds?: string[];
    }
  ) => Promise<void>;
  saving: boolean;
}) {
  const [unitId, setUnitId] = useState(
    initialTeacher?.unitId || defaultUnitId || units[0]?.id || ''
  );
  const [personnelCategory, setPersonnelCategory] = useState<PersonnelCategory>(
    initialTeacher?.personnelCategory || 'Pendidik (Guru)'
  );
  const [nip, setNip] = useState(initialTeacher?.nip ?? `PTK-${new Date().getFullYear()}-01`);
  const [fullName, setFullName] = useState(initialTeacher?.fullName ?? '');
  const [subject, setSubject] = useState(initialTeacher?.subject ?? '');
  const [education, setEducation] = useState(initialTeacher?.education ?? '');
  const [email, setEmail] = useState(initialTeacher?.email ?? '');
  const [phone, setPhone] = useState(initialTeacher?.phone ?? '');
  const [status, setStatus] = useState<TeacherStatus>(initialTeacher?.status ?? 'Aktif');
  const [joinedYear, setJoinedYear] = useState(
    String(initialTeacher?.joinedYear ?? new Date().getFullYear())
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [loginRole, setLoginRole] = useState<UserRole>('GURU');
  const [loginUnitIds, setLoginUnitIds] = useState<string[]>(() =>
    [initialTeacher?.unitId || defaultUnitId || units[0]?.id || ''].filter(Boolean)
  );
  const [formError, setFormError] = useState('');

  const toggleLoginUnit = (id: string) => {
    setLoginUnitIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!unitId || !nip.trim() || !fullName.trim()) {
      setFormError('Unit induk, NIP/NIY, dan nama lengkap wajib diisi.');
      return;
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Email login yang valid wajib diisi agar pendidik/tendik dapat masuk ke aplikasi.');
      return;
    }
    if (!initialTeacher && loginPassword && loginPassword.length < 6) {
      setFormError('Kata sandi login awal minimal 6 karakter.');
      return;
    }
    if (!initialTeacher && loginPassword && canAssignRole && loginRole === 'PENGURUS_UNIT' && loginUnitIds.length === 0) {
      setFormError('Pilih minimal 1 unit kelolaan untuk akun Pengurus Unit / TU.');
      return;
    }
    await onSubmit({
      unitId,
      personnelCategory,
      nip: nip.trim(),
      fullName: fullName.trim(),
      subject:
        subject.trim() ||
        (personnelCategory === 'Tenaga Kependidikan (TU / Staf)'
          ? 'Tata Usaha & Administrasi'
          : 'Guru Kelas / Mapel'),
      education: education.trim() || undefined,
      email: trimmedEmail,
      phone: phone.trim(),
      status,
      joinedYear: Number(joinedYear) || new Date().getFullYear(),
      ...(loginPassword
        ? {
            loginPassword,
            ...(canAssignRole ? { loginRole, loginUnitIds } : {}),
          }
        : {}),
    });
  };

  return (
    <ModalShell
      title={
        initialTeacher
          ? 'Ubah Data Pendidik & Tendik'
          : 'Tambah Pendidik & Tenaga Kependidikan'
      }
      subtitle="Daftarkan guru/ustadz maupun tenaga kependidikan (TU, operator, bendahara, staf). Email digunakan untuk akses login."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
            {formError}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Kategori PTK</label>
            <select
              value={personnelCategory}
              onChange={(e) => setPersonnelCategory(e.target.value as PersonnelCategory)}
              className={inputCls}
            >
              <option value="Pendidik (Guru)">Pendidik (Guru / Ustadz)</option>
              <option value="Tenaga Kependidikan (TU / Staf)">Tenaga Kependidikan (TU / Staf)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>NIP / NIY / Kode PTK</label>
            <input
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              placeholder="PTK-MI-004"
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Nama Lengkap &amp; Gelar</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Ahmad Syafi'i, S.Pd."
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Unit Induk Penempatan</label>
            <select
              value={unitId}
              onChange={(e) => {
                const nextUid = e.target.value;
                setUnitId(nextUid);
                setLoginUnitIds((prev) => (prev.length <= 1 ? [nextUid] : prev));
              }}
              className={inputCls}
              required
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>
              {personnelCategory === 'Tenaga Kependidikan (TU / Staf)'
                ? 'Bidang Tugas / Bagian'
                : 'Mata Pelajaran / Bidang Ajar'}
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={
                personnelCategory === 'Tenaga Kependidikan (TU / Staf)'
                  ? 'Contoh: Tata Usaha / Operator / Bendahara'
                  : 'Contoh: Tahfidz & Bahasa Arab'
              }
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Pendidikan Terakhir</label>
            <input
              type="text"
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              placeholder="S1 / SMA / D3"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TeacherStatus)}
              className={inputCls}
            >
              <option value="Aktif">Aktif</option>
              <option value="Cuti">Cuti</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Tahun Bergabung</label>
            <input
              type="number"
              min={1980}
              max={2050}
              value={joinedYear}
              onChange={(e) => setJoinedYear(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Email Login PTK (Wajib)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@cendekianusantara.or.id"
              className={inputCls}
              required
            />
          </div>
          <div>
            <label className={labelCls}>No. Telepon</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>

        {!initialTeacher && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div>
              <label className={labelCls}>Kata Sandi Login Awal (Opsional, min. 6 karakter)</label>
              <input
                type="password"
                minLength={6}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Kosongkan untuk aktivasi mandiri memakai Email + NIP"
                className={inputCls}
              />
            </div>

            {canAssignRole && loginPassword.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <div>
                  <label className={labelCls}>Peran Akses Login</label>
                  <select
                    value={loginRole}
                    onChange={(e) => setLoginRole(e.target.value as UserRole)}
                    className={inputCls}
                  >
                    <option value="GURU">Pendidik / Staf (Portal PTK &amp; Absensi Unit)</option>
                    <option value="PENGURUS_UNIT">
                      Pengurus Unit / TU / Operator (Kelola Unit)
                    </option>
                    <option value="PENGURUS_YAYASAN">
                      Pengurus Yayasan (Akses Pusat &amp; Semua Unit)
                    </option>
                  </select>
                </div>

                {loginRole === 'PENGURUS_UNIT' && units.length > 1 && (
                  <div>
                    <label className={labelCls}>Penempatan Unit yang Dikelola</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1">
                      {units.map((u) => {
                        const checked = loginUnitIds.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-slate-900'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleLoginUnit(u.id)}
                              className="accent-emerald-800"
                            />
                            <span className="truncate">
                              {u.code} — {u.name}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-slate-500">
              Jika kata sandi dikosongkan, yang bersangkutan tetap dapat membuat sandinya sendiri
              melalui menu Aktivasi Login menggunakan Email &amp; NIP terdaftar.
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialTeacher ? 'Simpan Perubahan' : 'Simpan Data PTK'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function StudentModal({
  units,
  initialStudent,
  defaultUnitId,
  onClose,
  onSubmit,
  saving,
}: {
  units: FoundationUnit[];
  initialStudent?: StudentRecord | null;
  defaultUnitId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<StudentRecord, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const initialIds = initialStudent
    ? Array.from(
        new Set(
          (Array.isArray(initialStudent.unitIds) && initialStudent.unitIds.length > 0
            ? initialStudent.unitIds
            : [initialStudent.unitId]
          ).filter(Boolean)
        )
      )
    : [defaultUnitId || units[0]?.id || ''].filter(Boolean);

  const visibleUnitIdSet = new Set(units.map((u) => u.id));
  const preservedOutsideUnitIds = initialIds.filter((uid) => !visibleUnitIdSet.has(uid));

  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(() =>
    initialIds.filter((uid) => visibleUnitIdSet.has(uid))
  );
  const [nis, setNis] = useState(initialStudent?.nis ?? '2026-0107');
  const [fullName, setFullName] = useState(initialStudent?.fullName ?? '');
  const [gradeLevel, setGradeLevel] = useState(initialStudent?.gradeLevel ?? 'SD Kelas 1');
  const [guardianName, setGuardianName] = useState(initialStudent?.guardianName ?? '');
  const [guardianPhone, setGuardianPhone] = useState(initialStudent?.guardianPhone ?? '');
  const [scholarshipStatus, setScholarshipStatus] = useState<ScholarshipStatus>(
    initialStudent?.scholarshipStatus ?? 'Beasiswa Penuh'
  );
  const [status, setStatus] = useState<StudentStatus>(initialStudent?.status ?? 'Aktif');
  const [enrollmentYear, setEnrollmentYear] = useState(
    String(initialStudent?.enrollmentYear ?? new Date().getFullYear())
  );

  const toggleUnit = (uid: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const combinedUnitIds = Array.from(new Set([...preservedOutsideUnitIds, ...selectedUnitIds]));
    if (combinedUnitIds.length === 0 || !nis.trim() || !fullName.trim()) return;
    await onSubmit({
      unitId: combinedUnitIds[0],
      unitIds: combinedUnitIds,
      nis: nis.trim(),
      fullName: fullName.trim(),
      gradeLevel: gradeLevel.trim() || 'Umum',
      guardianName: guardianName.trim() || '-',
      guardianPhone: guardianPhone.trim() || '-',
      scholarshipStatus,
      status,
      enrollmentYear: Number(enrollmentYear) || new Date().getFullYear(),
    });
  };

  const categoryOrder: Array<FoundationUnit['category']> = [
    'Formal',
    'Non Formal',
    'Extrakurikuler',
    'Organisasi',
  ];

  return (
    <ModalShell
      title={initialStudent ? 'Ubah Data Siswa' : 'Tambah Data Siswa Baru'}
      subtitle="Satu siswa dapat tercatat di lebih dari satu unit (mis. Formal + Madin/TPQ + Ekstrakurikuler + Organisasi)."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>NIS</label>
            <input
              type="text"
              value={nis}
              onChange={(e) => setNis(e.target.value)}
              placeholder="2026-0107"
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Nama Lengkap Siswa</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nama lengkap sesuai akta"
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg p-3.5 bg-stone-50/70 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-700">
              Unit Penyelenggara / Lembaga yang Diikuti ({selectedUnitIds.length} dipilih)
            </label>
            {preservedOutsideUnitIds.length > 0 && (
              <span className="text-[11px] text-slate-500">
                +{preservedOutsideUnitIds.length} unit lain tetap tersimpan
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto pr-1">
            {categoryOrder.map((cat) => {
              const catUnits = units.filter((u) => u.category === cat);
              if (catUnits.length === 0) return null;
              return (
                <div key={cat} className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-700">{cat}</p>
                  {catUnits.map((u) => (
                    <label
                      key={u.id}
                      className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedUnitIds.includes(u.id)}
                        onChange={() => toggleUnit(u.id)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                      />
                      <span className="leading-snug">{u.name}</span>
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <label className={labelCls}>Jenjang / Kelas / Program</label>
          <input
            type="text"
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            placeholder="Contoh: MTs Kelas 7A + Madin Ula"
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nama Orang Tua / Wali</label>
            <input
              type="text"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder="Nama orang tua atau wali"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>No. Kontak Wali</label>
            <input
              type="text"
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Kategori Biaya</label>
            <select
              value={scholarshipStatus}
              onChange={(e) => setScholarshipStatus(e.target.value as ScholarshipStatus)}
              className={inputCls}
            >
              <option value="Beasiswa Penuh">Beasiswa Penuh</option>
              <option value="Subsidi Sebagian">Subsidi Sebagian</option>
              <option value="Reguler">Reguler</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Status Siswa</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StudentStatus)}
              className={inputCls}
            >
              <option value="Aktif">Aktif</option>
              <option value="Lulus">Lulus</option>
              <option value="Cuti">Cuti</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Tahun Masuk</label>
            <input
              type="number"
              min={2000}
              max={2050}
              value={enrollmentYear}
              onChange={(e) => setEnrollmentYear(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialStudent ? 'Simpan Perubahan' : 'Simpan Siswa'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function FoundationProfileModal({
  foundation,
  onClose,
  onSubmit,
  saving,
}: {
  foundation: FoundationInfo;
  onClose: () => void;
  onSubmit: (data: Partial<FoundationInfo>) => Promise<boolean | void>;
  saving: boolean;
}) {
  const [name, setName] = useState(foundation.name);
  const [tagline, setTagline] = useState(foundation.tagline);
  const [legalNumber, setLegalNumber] = useState(foundation.legalNumber);
  const [establishedYear, setEstablishedYear] = useState(String(foundation.establishedYear));
  const [chairperson, setChairperson] = useState(foundation.chairperson);
  const [headquarters, setHeadquarters] = useState(foundation.headquarters);
  const [email, setEmail] = useState(foundation.email);
  const [phone, setPhone] = useState(foundation.phone);
  const [heroGreeting, setHeroGreeting] = useState(
    foundation.heroGreeting || "Assalamu'alaikum Warahmatullahi Wabarakatuh"
  );
  const [heroTitle, setHeroTitle] = useState(
    foundation.heroTitle ||
      'Pendidikan Islam Terpadu: Formal, Non Formal, Extrakurikuler, dan Organisasi.'
  );
  const [vision, setVision] = useState(foundation.vision);
  const [missionText, setMissionText] = useState(foundation.mission.join('\n'));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedYear = Number(establishedYear);
    await onSubmit({
      name: name.trim(),
      tagline: tagline.trim(),
      legalNumber: legalNumber.trim(),
      establishedYear:
        Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100
          ? Math.round(parsedYear)
          : foundation.establishedYear,
      chairperson: chairperson.trim(),
      headquarters: headquarters.trim(),
      email: email.trim(),
      phone: phone.trim(),
      heroGreeting: heroGreeting.trim(),
      heroTitle: heroTitle.trim(),
      vision: vision.trim(),
      mission: missionText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  return (
    <ModalShell
      title="Ubah Profil & Legalitas Yayasan"
      subtitle="Perbarui identitas lembaga induk yang membawahi seluruh unit kerja."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nama Resmi Yayasan</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Ketua Umum</label>
            <input
              type="text"
              value={chairperson}
              onChange={(e) => setChairperson(e.target.value)}
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className={labelCls}>Nomor Akta / SK Kemenkumham</label>
            <input
              type="text"
              value={legalNumber}
              onChange={(e) => setLegalNumber(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Tahun Berdiri</label>
            <input
              type="number"
              min={1900}
              max={2100}
              value={establishedYear}
              onChange={(e) => setEstablishedYear(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Alamat Sekretariat Pusat</label>
          <input
            type="text"
            value={headquarters}
            onChange={(e) => setHeadquarters(e.target.value)}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Email Resmi</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Telepon</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Salam Pembuka Banner Hero</label>
            <input
              type="text"
              value={heroGreeting}
              onChange={(e) => setHeroGreeting(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Judul Utama Banner Hero</label>
            <input
              type="text"
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Tagline / Ringkasan Mandat</label>
          <textarea
            rows={2}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Visi Yayasan</label>
          <textarea
            rows={2}
            value={vision}
            onChange={(e) => setVision(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Misi Yayasan (satu poin per baris)</label>
          <textarea
            rows={4}
            value={missionText}
            onChange={(e) => setMissionText(e.target.value)}
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ConfirmModal({
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
  saving,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  saving: boolean;
}) {
  return (
    <ModalShell title={title} onClose={onClose}>
      <p className="text-sm text-slate-600 leading-relaxed mb-6">{message}</p>
      <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void onConfirm()}
          className="px-4 py-2 text-sm font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800 disabled:opacity-60 transition-colors"
        >
          {saving ? 'Memproses...' : confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

export function AcademicYearModal({
  unit,
  initialAcademicYear,
  onClose,
  onSubmit,
  saving,
}: {
  unit: FoundationUnit;
  initialAcademicYear?: AcademicYearRecord | null;
  onClose: () => void;
  onSubmit: (data: Omit<AcademicYearRecord, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const [yearLabel, setYearLabel] = useState(initialAcademicYear?.yearLabel ?? '2026/2027');
  const [semester, setSemester] = useState<SemesterType>(initialAcademicYear?.semester ?? 'Ganjil');
  const [curriculumFramework, setCurriculumFramework] = useState(
    initialAcademicYear?.curriculumFramework ?? 'Kurikulum Merdeka & Kemenag Terpadu'
  );
  const [startDate, setStartDate] = useState(initialAcademicYear?.startDate ?? '2026-07-13');
  const [endDate, setEndDate] = useState(initialAcademicYear?.endDate ?? '2026-12-19');
  const [status, setStatus] = useState<AcademicYearStatus>(
    initialAcademicYear?.status ?? 'Direncanakan'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearLabel.trim()) return;
    await onSubmit({
      unitId: unit.id,
      yearLabel: yearLabel.trim(),
      semester,
      curriculumFramework: curriculumFramework.trim() || 'Kurikulum Merdeka & Kemenag Terpadu',
      startDate,
      endDate,
      status,
    });
  };

  return (
    <ModalShell
      title={initialAcademicYear ? 'Ubah Tahun Ajaran' : 'Tambah Tahun Ajaran Baru'}
      subtitle={`Pengaturan periode belajar & kurikulum acuan untuk ${unit.name}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <input
              type="text"
              value={yearLabel}
              onChange={(e) => setYearLabel(e.target.value)}
              placeholder="2026/2027"
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              className={inputCls}
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>Kerangka / Acuan Kurikulum</label>
          <input
            type="text"
            value={curriculumFramework}
            onChange={(e) => setCurriculumFramework(e.target.value)}
            placeholder="Kurikulum Merdeka & Kemenag Terpadu"
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Tanggal Mulai</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Tanggal Selesai</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Status Periode</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AcademicYearStatus)}
              className={inputCls}
            >
              <option value="Aktif">Aktif</option>
              <option value="Direncanakan">Direncanakan</option>
              <option value="Arsip">Arsip</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialAcademicYear ? 'Simpan Perubahan' : 'Simpan Tahun Ajaran'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function SubjectModal({
  unit,
  academicYears,
  teachers,
  initialSubject,
  defaultAcademicYearId,
  onClose,
  onSubmit,
  saving,
}: {
  unit: FoundationUnit;
  academicYears: AcademicYearRecord[];
  teachers: TeacherRecord[];
  initialSubject?: SubjectRecord | null;
  defaultAcademicYearId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<SubjectRecord, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const activeAy = academicYears.find((ay) => ay.status === 'Aktif') || academicYears[0];
  const [academicYearId, setAcademicYearId] = useState(
    initialSubject?.academicYearId || defaultAcademicYearId || activeAy?.id || ''
  );
  const [code, setCode] = useState(initialSubject?.code ?? '');
  const [name, setName] = useState(initialSubject?.name ?? '');
  const [subjectGroup, setSubjectGroup] = useState<SubjectGroup>(
    initialSubject?.subjectGroup ?? 'Pendidikan Agama & Diniyah'
  );
  const [gradeScope, setGradeScope] = useState(initialSubject?.gradeScope ?? 'Semua Tingkat');
  const [weeklyHours, setWeeklyHours] = useState(String(initialSubject?.weeklyHours ?? 4));
  const [teacherId, setTeacherId] = useState(initialSubject?.teacherId ?? teachers[0]?.id ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicYearId || !code.trim() || !name.trim()) return;
    const selectedTeacher = teachers.find((t) => t.id === teacherId);
    await onSubmit({
      unitId: unit.id,
      academicYearId,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      subjectGroup,
      gradeScope: gradeScope.trim() || 'Semua Tingkat',
      weeklyHours: Math.max(1, Number(weeklyHours) || 2),
      teacherId: selectedTeacher?.id,
      teacherName: selectedTeacher?.fullName,
    });
  };

  return (
    <ModalShell
      title={initialSubject ? 'Ubah Matapelajaran' : 'Tambah Matapelajaran'}
      subtitle={`Daftarkan matapelajaran dan guru pengampu untuk ${unit.name}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <select
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
              className={inputCls}
              required
            >
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.yearLabel} · Semester {ay.semester}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Kode Matapelajaran</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Contoh: MI-PAI-01"
              className={`${inputCls} font-mono uppercase`}
              required
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Nama Matapelajaran</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Fiqih & Ibadah Amaliyah"
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Kelompok Mapel</label>
            <select
              value={subjectGroup}
              onChange={(e) => setSubjectGroup(e.target.value as SubjectGroup)}
              className={inputCls}
            >
              <option value="Pendidikan Agama & Diniyah">Pendidikan Agama &amp; Diniyah</option>
              <option value="Umum Nasional">Umum Nasional</option>
              <option value="Muatan Lokal & Bahasa">Muatan Lokal &amp; Bahasa</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Cakupan Tingkat / Kelas</label>
            <input
              type="text"
              value={gradeScope}
              onChange={(e) => setGradeScope(e.target.value)}
              placeholder="Contoh: Kelas 1–6"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Beban (JP/Minggu)</label>
            <input
              type="number"
              min={1}
              max={24}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
              required
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Guru Pengampu (dari Data Guru Unit)</label>
          <select
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            className={inputCls}
          >
            <option value="">— Belum ditentukan —</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} — {t.subject}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialSubject ? 'Simpan Perubahan' : 'Simpan Matapelajaran'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ScheduleModal({
  unit,
  academicYears,
  subjects,
  teachers,
  classGroups = [],
  activeDays,
  prefill,
  initialSchedule,
  defaultAcademicYearId,
  onClose,
  onSubmit,
  saving,
}: {
  unit: FoundationUnit;
  academicYears: AcademicYearRecord[];
  subjects: SubjectRecord[];
  teachers: TeacherRecord[];
  classGroups?: ClassGroupRecord[];
  activeDays?: DayOfWeek[];
  prefill?: {
    day?: DayOfWeek;
    startTime?: string;
    endTime?: string;
    className?: string;
  };
  initialSchedule?: ScheduleEntry | null;
  defaultAcademicYearId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<ScheduleEntry, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const allDays: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const enabledDays =
    activeDays && activeDays.length > 0
      ? activeDays
      : unit.activeScheduleDays && unit.activeScheduleDays.length > 0
        ? unit.activeScheduleDays
        : (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as DayOfWeek[]);

  const activeAy = academicYears.find((ay) => ay.status === 'Aktif') || academicYears[0];
  const [academicYearId, setAcademicYearId] = useState(
    initialSchedule?.academicYearId || defaultAcademicYearId || activeAy?.id || ''
  );

  const yearSubjects = subjects.filter((s) => !academicYearId || s.academicYearId === academicYearId);
  const yearClassGroups = classGroups.filter(
    (cg) => !academicYearId || cg.academicYearId === academicYearId
  );
  const firstSubject = yearSubjects[0] || subjects[0];

  const [subjectId, setSubjectId] = useState(initialSchedule?.subjectId || firstSubject?.id || '');
  const [teacherId, setTeacherId] = useState(
    initialSchedule?.teacherId || firstSubject?.teacherId || ''
  );
  const [className, setClassName] = useState(
    initialSchedule?.className ?? prefill?.className ?? yearClassGroups[0]?.name ?? 'Kelas 5A'
  );
  const [day, setDay] = useState<DayOfWeek>(
    initialSchedule?.day ?? prefill?.day ?? enabledDays[0] ?? 'Senin'
  );
  const [startTime, setStartTime] = useState(
    initialSchedule?.startTime ?? prefill?.startTime ?? '07:30'
  );
  const [endTime, setEndTime] = useState(
    initialSchedule?.endTime ?? prefill?.endTime ?? '09:00'
  );
  const [room, setRoom] = useState(initialSchedule?.room ?? yearClassGroups[0]?.room ?? 'Ruang Kelas');

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    const chosen = subjects.find((s) => s.id === nextSubjectId);
    if (chosen?.teacherId) {
      setTeacherId(chosen.teacherId);
    }
  };

  const handleYearChange = (nextYearId: string) => {
    setAcademicYearId(nextYearId);
    const nextList = subjects.filter((s) => s.academicYearId === nextYearId);
    if (nextList.length > 0 && !nextList.some((s) => s.id === subjectId)) {
      setSubjectId(nextList[0].id);
      if (nextList[0].teacherId) {
        setTeacherId(nextList[0].teacherId);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicYearId || !subjectId || !className.trim()) return;
    await onSubmit({
      unitId: unit.id,
      academicYearId,
      subjectId,
      teacherId: teacherId || undefined,
      className: className.trim(),
      day,
      startTime,
      endTime,
      room: room.trim() || 'Ruang Kelas',
    });
  };

  return (
    <ModalShell
      title={initialSchedule ? 'Ubah Jadwal Pelajaran' : 'Tambah Jadwal Pelajaran'}
      subtitle={`Atur hari, jam pelajaran, dan ruang belajar untuk ${unit.name}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <select
              value={academicYearId}
              onChange={(e) => handleYearChange(e.target.value)}
              className={inputCls}
              required
            >
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.yearLabel} · Semester {ay.semester}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Kelas / Rombel</label>
            <input
              type="text"
              list="schedule-class-groups"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Contoh: Kelas 5A / Kelas VIII A"
              className={inputCls}
              required
            />
            {yearClassGroups.length > 0 && (
              <datalist id="schedule-class-groups">
                {yearClassGroups.map((cg) => (
                  <option key={cg.id} value={cg.name} />
                ))}
              </datalist>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Matapelajaran</label>
            <select
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className={inputCls}
              required
            >
              {(yearSubjects.length > 0 ? yearSubjects : subjects).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Guru Pengampu</label>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className={inputCls}
            >
              <option value="">— Sesuai Pengampu Mapel —</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>Hari</label>
            <select
              value={day}
              onChange={(e) => setDay(e.target.value as DayOfWeek)}
              className={inputCls}
            >
              {allDays.map((d) => {
                const isEnabled = enabledDays.includes(d);
                return (
                  <option key={d} value={d} disabled={!isEnabled && d !== day}>
                    {d}
                    {!isEnabled ? ' (Nonaktif)' : ''}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className={labelCls}>Jam Mulai</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Jam Selesai</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Ruang Belajar</label>
            <input
              type="text"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="Ruang 5A"
              className={inputCls}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || !subjectId}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialSchedule ? 'Simpan Perubahan' : 'Simpan Jadwal'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ClassGroupModal({
  unit,
  academicYears,
  teachers,
  initialClassGroup,
  defaultAcademicYearId,
  onClose,
  onSubmit,
  saving,
}: {
  unit: FoundationUnit;
  academicYears: AcademicYearRecord[];
  teachers: TeacherRecord[];
  initialClassGroup?: ClassGroupRecord | null;
  defaultAcademicYearId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<ClassGroupRecord, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const activeAy = academicYears.find((ay) => ay.status === 'Aktif') || academicYears[0];
  const [academicYearId, setAcademicYearId] = useState(
    initialClassGroup?.academicYearId || defaultAcademicYearId || activeAy?.id || ''
  );
  const [name, setName] = useState(initialClassGroup?.name ?? '');
  const [gradeLevel, setGradeLevel] = useState(initialClassGroup?.gradeLevel ?? 'Kelas 5');
  const [programTrack, setProgramTrack] = useState(initialClassGroup?.programTrack ?? 'Reguler');
  const [homeroomTeacherId, setHomeroomTeacherId] = useState(
    initialClassGroup?.homeroomTeacherId ?? teachers[0]?.id ?? ''
  );
  const [room, setRoom] = useState(initialClassGroup?.room ?? 'Ruang Kelas');
  const [capacity, setCapacity] = useState(String(initialClassGroup?.capacity ?? 30));
  const [studentCount, setStudentCount] = useState(String(initialClassGroup?.studentCount ?? 25));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicYearId || !name.trim()) return;
    const teacher = teachers.find((t) => t.id === homeroomTeacherId);
    await onSubmit({
      unitId: unit.id,
      academicYearId,
      name: name.trim(),
      gradeLevel: gradeLevel.trim() || 'Kelas 1',
      programTrack: programTrack.trim() || 'Reguler',
      homeroomTeacherId: teacher?.id,
      homeroomTeacherName: teacher?.fullName,
      room: room.trim() || 'Ruang Kelas',
      capacity: Math.max(1, Number(capacity) || 30),
      studentCount: Math.max(0, Number(studentCount) || 0),
    });
  };

  return (
    <ModalShell
      title={initialClassGroup ? 'Ubah Rombel & Wali Kelas' : 'Tambah Rombongan Belajar'}
      subtitle={`Atur kelas, jurusan/program, serta wali kelas untuk ${unit.name}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <select
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
              className={inputCls}
              required
            >
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.yearLabel} · Semester {ay.semester}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Nama Rombel / Kelas</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kelas 5A / Kelas XI IPA 1"
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tingkat</label>
            <input
              type="text"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              placeholder="Contoh: Kelas 5 / Kelas VIII / Kelas XI"
              className={inputCls}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Program / Peminatan</label>
            <input
              type="text"
              value={programTrack}
              onChange={(e) => setProgramTrack(e.target.value)}
              placeholder="Reguler / Tahfidz / IPA / Keagamaan"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Wali Kelas (dari Data Guru Unit)</label>
          <select
            value={homeroomTeacherId}
            onChange={(e) => setHomeroomTeacherId(e.target.value)}
            className={inputCls}
          >
            <option value="">— Belum ditentukan —</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} — {t.subject}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Ruang Kelas</label>
            <input
              type="text"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="Ruang 5A"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Jumlah Siswa</label>
            <input
              type="number"
              min={0}
              max={100}
              value={studentCount}
              onChange={(e) => setStudentCount(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Kapasitas Maks.</label>
            <input
              type="number"
              min={1}
              max={100}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialClassGroup ? 'Simpan Perubahan' : 'Simpan Rombel'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function CurriculumStandardModal({
  unit,
  academicYears,
  subjects,
  initialStandard,
  defaultAcademicYearId,
  onClose,
  onSubmit,
  saving,
}: {
  unit: FoundationUnit;
  academicYears: AcademicYearRecord[];
  subjects: SubjectRecord[];
  initialStandard?: CurriculumStandardRecord | null;
  defaultAcademicYearId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<CurriculumStandardRecord, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const activeAy = academicYears.find((ay) => ay.status === 'Aktif') || academicYears[0];
  const [academicYearId, setAcademicYearId] = useState(
    initialStandard?.academicYearId || defaultAcademicYearId || activeAy?.id || ''
  );
  const yearSubjects = subjects.filter((s) => !academicYearId || s.academicYearId === academicYearId);
  const [subjectId, setSubjectId] = useState(
    initialStandard?.subjectId || yearSubjects[0]?.id || subjects[0]?.id || ''
  );
  const [kkmScore, setKkmScore] = useState(String(initialStandard?.kkmScore ?? 75));
  const [formativeWeight, setFormativeWeight] = useState(
    String(initialStandard?.formativeWeight ?? 40)
  );
  const [midtermWeight, setMidtermWeight] = useState(String(initialStandard?.midtermWeight ?? 25));
  const [finalWeight, setFinalWeight] = useState(String(initialStandard?.finalWeight ?? 35));
  const [syllabusStatus, setSyllabusStatus] = useState<SyllabusStatus>(
    initialStandard?.syllabusStatus ?? 'Tersusun'
  );
  const [competencyFocus, setCompetencyFocus] = useState(
    initialStandard?.competencyFocus ?? ''
  );

  const handleYearChange = (nextYearId: string) => {
    setAcademicYearId(nextYearId);
    const nextList = subjects.filter((s) => !nextYearId || s.academicYearId === nextYearId);
    if (nextList.length > 0 && !nextList.some((s) => s.id === subjectId)) {
      setSubjectId(nextList[0].id);
    }
  };

  const parseNumericClamped = (raw: string, fallback: number): number => {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    const num = Number(trimmed);
    return Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : fallback;
  };

  const totalWeight =
    (Number(formativeWeight) || 0) + (Number(midtermWeight) || 0) + (Number(finalWeight) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicYearId || !subjectId) return;
    await onSubmit({
      unitId: unit.id,
      academicYearId,
      subjectId,
      kkmScore: parseNumericClamped(kkmScore, 75),
      formativeWeight: parseNumericClamped(formativeWeight, 40),
      midtermWeight: parseNumericClamped(midtermWeight, 25),
      finalWeight: parseNumericClamped(finalWeight, 35),
      competencyFocus: competencyFocus.trim(),
      syllabusStatus,
    });
  };

  return (
    <ModalShell
      title={initialStandard ? 'Ubah KKM & Silabus' : 'Tambah KKM / KKTP & Silabus'}
      subtitle={`Standar ketuntasan belajar, bobot nilai rapor, dan capaian pembelajaran untuk ${unit.name}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <select
              value={academicYearId}
              onChange={(e) => handleYearChange(e.target.value)}
              className={inputCls}
              required
            >
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.yearLabel} · Semester {ay.semester}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Matapelajaran</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className={inputCls}
              required
            >
              {(yearSubjects.length > 0 ? yearSubjects : subjects).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nilai KKM / KKTP (0–100)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={kkmScore}
              onChange={(e) => setKkmScore(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Status Silabus / Modul Ajar</label>
            <select
              value={syllabusStatus}
              onChange={(e) => setSyllabusStatus(e.target.value as SyllabusStatus)}
              className={inputCls}
            >
              <option value="Tersusun">Tersusun</option>
              <option value="Revisi">Revisi</option>
              <option value="Belum Tersusun">Belum Tersusun</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Bobot Formatif (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={formativeWeight}
              onChange={(e) => setFormativeWeight(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Bobot PTS (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={midtermWeight}
              onChange={(e) => setMidtermWeight(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>Bobot PAS / PAT (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={finalWeight}
              onChange={(e) => setFinalWeight(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>
        <p
          className={`text-[11px] font-mono ${
            totalWeight === 100 ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          Total bobot penilaian: {totalWeight}% {totalWeight === 100 ? '(Sesuai 100%)' : '(Disarankan total 100%)'}
        </p>

        <div>
          <label className={labelCls}>Fokus Capaian Pembelajaran (ATP / Silabus Ringkas)</label>
          <textarea
            rows={3}
            value={competencyFocus}
            onChange={(e) => setCompetencyFocus(e.target.value)}
            placeholder="Contoh: Hafalan Juz 30, praktik ibadah wajib, dan materi inti semester ganjil..."
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || !subjectId}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialStandard ? 'Simpan Perubahan' : 'Simpan KKM & Silabus'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function CalendarEventModal({
  unit,
  academicYears,
  initialEvent,
  defaultAcademicYearId,
  onClose,
  onSubmit,
  saving,
}: {
  unit: FoundationUnit;
  academicYears: AcademicYearRecord[];
  initialEvent?: AcademicCalendarEvent | null;
  defaultAcademicYearId?: string;
  onClose: () => void;
  onSubmit: (data: Omit<AcademicCalendarEvent, 'id'>) => Promise<void>;
  saving: boolean;
}) {
  const activeAy = academicYears.find((ay) => ay.status === 'Aktif') || academicYears[0];
  const [academicYearId, setAcademicYearId] = useState(
    initialEvent?.academicYearId || defaultAcademicYearId || activeAy?.id || ''
  );
  const [title, setTitle] = useState(initialEvent?.title ?? '');
  const [eventType, setEventType] = useState<AcademicEventType>(
    initialEvent?.eventType ?? 'Ujian & Asesmen'
  );
  const [startDate, setStartDate] = useState(
    initialEvent?.startDate ?? new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    initialEvent?.endDate ?? new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState(initialEvent?.notes ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicYearId || !title.trim() || !startDate) return;
    await onSubmit({
      unitId: unit.id,
      academicYearId,
      title: title.trim(),
      eventType,
      startDate,
      endDate: endDate || startDate,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <ModalShell
      title={initialEvent ? 'Ubah Agenda Kalender Akademik' : 'Tambah Agenda Kalender Akademik'}
      subtitle={`Jadwal kegiatan kurikulum, ujian, dan rapor untuk ${unit.name}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <select
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
              className={inputCls}
              required
            >
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.yearLabel} · Semester {ay.semester}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Kategori Agenda</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value as AcademicEventType)}
              className={inputCls}
            >
              <option value="KBM Efektif">KBM Efektif</option>
              <option value="Ujian & Asesmen">Ujian &amp; Asesmen (PTS/PAS)</option>
              <option value="Pembagian Rapor">Pembagian Rapor</option>
              <option value="Kegiatan Diniyah">Kegiatan Diniyah / Madrasah</option>
              <option value="Hari Libur">Hari Libur</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>Nama Agenda Akademik</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Penilaian Akhir Semester (PAS) Ganjil"
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Tanggal Mulai</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (!endDate || endDate < e.target.value) {
                  setEndDate(e.target.value);
                }
              }}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>Tanggal Selesai</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`${inputCls} font-mono`}
              required
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Keterangan / Catatan Pelaksanaan</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan teknis atau sasaran tingkat kelas..."
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : initialEvent ? 'Simpan Perubahan' : 'Simpan Agenda'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function TeacherPasswordModal({
  teacher,
  loginSummary,
  canChangeRole,
  units = [],
  onClose,
  onSubmit,
  saving,
}: {
  teacher: TeacherRecord;
  loginSummary?: TeacherLoginSummary | null;
  canChangeRole: boolean;
  units?: FoundationUnit[];
  onClose: () => void;
  onSubmit: (payload: {
    teacherId: string;
    password?: string;
    role?: UserRole;
    unitIds?: string[];
  }) => Promise<void>;
  saving: boolean;
}) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>(loginSummary?.accountRole || 'GURU');
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(() => {
    const existing = loginSummary?.accountUnitIds;
    if (Array.isArray(existing) && existing.length > 0) return existing;
    return teacher.unitId ? [teacher.unitId] : [];
  });
  const [formError, setFormError] = useState('');

  const canSkipPassword = Boolean(loginSummary?.hasAccount && canChangeRole);

  const toggleUnit = (uid: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!canSkipPassword && password.length < 6) {
      setFormError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password.length > 0 && password.length < 6) {
      setFormError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    if (canChangeRole && role === 'PENGURUS_UNIT' && selectedUnitIds.length === 0) {
      setFormError('Pilih minimal 1 unit penempatan untuk peran Pengurus Unit / TU.');
      return;
    }
    await onSubmit({
      teacherId: teacher.id,
      ...(password ? { password } : {}),
      ...(canChangeRole
        ? {
            role,
            ...(role === 'PENGURUS_UNIT' ? { unitIds: selectedUnitIds } : {}),
          }
        : {}),
    });
  };

  return (
    <ModalShell
      title="Atur Akses Login, Peran & Penempatan Unit"
      subtitle="Tetapkan kata sandi, peran akses (Guru / TU Pengurus Unit / Pengurus Yayasan), dan unit penempatan."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
            {formError}
          </p>
        )}

        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
          <p className="font-semibold text-slate-900">{teacher.fullName}</p>
          <p className="text-slate-600 font-mono">
            NIP/NIY: {teacher.nip} · Email: {teacher.email || '(Belum diisi)'}
          </p>
          <p className="text-slate-500">
            Status Akun:{' '}
            <span className="font-medium text-slate-800">
              {loginSummary?.hasAccount
                ? `Sudah Aktif (${
                    loginSummary.accountRole === 'PENGURUS_UNIT'
                      ? 'Pengurus Unit / TU'
                      : loginSummary.accountRole === 'PENGURUS_YAYASAN'
                        ? 'Pengurus Yayasan'
                        : 'Pendidik / Staf'
                  })`
                : 'Belum Diaktivasi'}
            </span>
          </p>
        </div>

        {!teacher.email?.includes('@') && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
            Lengkapi alamat email pada tombol Ubah Data terlebih dahulu sebelum mengatur akses login.
          </p>
        )}

        {canChangeRole && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Peran Akses Login</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className={inputCls}
              >
                <option value="GURU">
                  Pendidik / Staf (Portal PTK, Absensi &amp; Panitia PPDB)
                </option>
                <option value="PENGURUS_UNIT">
                  Pengurus Unit / TU / Operator (Manajemen Operasional Unit)
                </option>
                <option value="PENGURUS_YAYASAN">
                  Pengurus Yayasan (Akses Pusat &amp; Seluruh Unit)
                </option>
              </select>
            </div>

            {role === 'PENGURUS_UNIT' && units.length > 0 && (
              <div>
                <label className={labelCls}>Penempatan Unit yang Dikelola (Pilih 1 atau lebih)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1 max-h-44 overflow-y-auto">
                  {units.map((u) => {
                    const checked = selectedUnitIds.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleUnit(u.id)}
                          className="accent-emerald-800"
                        />
                        <span className="truncate font-medium">
                          {u.code} — {u.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div>
          <label className={labelCls}>
            {canSkipPassword
              ? 'Kata Sandi Baru (Opsional — kosongkan jika hanya mengubah peran/unit)'
              : 'Kata Sandi Baru (minimal 6 karakter)'}
          </label>
          <input
            type="password"
            minLength={canSkipPassword ? undefined : 6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={inputCls}
            required={!canSkipPassword}
          />
        </div>

        {(password.length > 0 || !canSkipPassword) && (
          <div>
            <label className={labelCls}>Ulangi Kata Sandi Baru</label>
            <input
              type="password"
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className={inputCls}
              required={password.length > 0 || !canSkipPassword}
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || !teacher.email?.includes('@')}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Akses'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ChangePasswordModal({
  userFullName,
  onClose,
  onSubmit,
  saving,
}: {
  userFullName: string;
  onClose: () => void;
  onSubmit: (payload: { currentPassword: string; newPassword: string }) => Promise<void>;
  saving: boolean;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!currentPassword || newPassword.length < 6) {
      setFormError('Kata sandi saat ini dan kata sandi baru (minimal 6 karakter) wajib diisi.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    await onSubmit({ currentPassword, newPassword });
  };

  return (
    <ModalShell
      title="Ubah Kata Sandi Akun"
      subtitle={`Perbarui kata sandi masuk untuk ${userFullName}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
            {formError}
          </p>
        )}

        <div>
          <label className={labelCls}>Kata Sandi Saat Ini</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Masukkan kata sandi saat ini"
            className={inputCls}
            required
          />
        </div>

        <div>
          <label className={labelCls}>Kata Sandi Baru (minimal 6 karakter)</label>
          <input
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="••••••••"
            className={inputCls}
            required
          />
        </div>

        <div>
          <label className={labelCls}>Ulangi Kata Sandi Baru</label>
          <input
            type="password"
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            className={inputCls}
            required
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

