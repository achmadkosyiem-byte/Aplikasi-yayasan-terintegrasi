import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, MapPin, Phone, X } from 'lucide-react';
import { FoundationLogo } from '../components/FoundationLogo';
import { UnitStructureChart, YayasanStructureChart } from '../components/OrgStructureChart';
import { ResilientImage } from '../components/ResilientImage';
import { ProgramStatusText } from '../components/StatusText';
import { api } from '../lib/api';
import { formatCompactIDR, formatNumberID } from '../lib/format';
import type { AuthUser, FoundationUnit, PublicSiteData, UnitCategory } from '../types/foundation';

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
  const { foundation, units, programs, centralBoard, unitBoard = [] } = site;
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | UnitCategory>('ALL');
  const [activeStructureScope, setActiveStructureScope] = useState<string>('YAYASAN');
  const [activeUnitDetail, setActiveUnitDetail] = useState<FoundationUnit | null>(null);

  // Contact / Inquiry Form State
  const [senderName, setSenderName] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [targetUnitId, setTargetUnitId] = useState('YAYASAN');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const categories = FOUR_CATEGORIES;

  const filteredUnits = useMemo(() => {
    if (selectedCategory === 'ALL') return units;
    return units.filter((u) => u.category === selectedCategory);
  }, [units, selectedCategory]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const totalBeneficiaries = units.reduce((acc, u) => acc + u.beneficiariesCount, 0);
  const totalBudget = units.reduce((acc, u) => acc + u.annualBudget, 0);
  const activeYears = Math.max(1, new Date().getFullYear() - foundation.establishedYear);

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

  return (
    <div className="min-h-screen bg-[#fbf9f4] text-slate-900 flex flex-col">
      <div className="h-1.5 w-full islamic-lattice-strip" aria-hidden="true" />
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-stone-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark + Official Logo */}
          <a
            href="#beranda"
            className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="xs" />
            <span>{foundation.name}</span>
          </a>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav
            aria-label="Navigasi situs yayasan"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#beranda"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </a>
            <a
              href="#tentang"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tentang
            </a>
            <a
              href="#unit-kerja"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Unit Kerja
            </a>
            <a
              href="#program"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Program
            </a>
            <a
              href="#kontak"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Kontak
            </a>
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
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
              >
                Masuk Pengurus
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Section 1: Institutional Hero + Proof Strip */}
        <section id="beranda" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-12">
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-8">
              <div>
                <div className="flex items-center gap-3.5 mb-4">
                  <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="md" />
                  <div>
                    <p className="text-xs font-medium text-emerald-900">
                      Assalamu&apos;alaikum Warahmatullahi Wabarakatuh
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
                  Pendidikan Islam Terpadu: Formal, Non Formal, Extrakurikuler, dan Organisasi.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed mt-4 max-w-xl">
                  {foundation.tagline}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-stone-200">
                <a
                  href="#unit-kerja"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-950 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Jelajahi Unit Kerja</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={currentUser ? onOpenDashboard : onOpenLogin}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {currentUser ? 'Masuk Ruang Kerja' : 'Portal Pengurus Yayasan & Unit'}
                </button>
              </div>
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

          {/* 4-Column Quantified Proof Strip */}
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <dt className="text-xs text-slate-500">Unit Operasional</dt>
              <dd className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                {units.length} Unit Aktif
              </dd>
              <p className="text-xs text-slate-500 mt-1">SD/MI, SMP/MTs, SMA/MA, TPQ & Madin</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <dt className="text-xs text-slate-500">Penerima Manfaat</dt>
              <dd className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                {formatNumberID(totalBeneficiaries)}+ Jiwa
              </dd>
              <p className="text-xs text-slate-500 mt-1">Terlayani sepanjang tahun 2026</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <dt className="text-xs text-slate-500">Kelolaan Program</dt>
              <dd className="text-2xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
                {formatCompactIDR(totalBudget)}
              </dd>
              <p className="text-xs text-slate-500 mt-1">Total pagu tahunan seluruh unit</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <dt className="text-xs text-slate-500">Pengabdian Lembaga</dt>
              <dd className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                {activeYears} Tahun
              </dd>
              <p className="text-xs text-slate-500 mt-1">Berdiri sejak {foundation.establishedYear}</p>
            </div>
          </dl>
        </section>

        {/* Section 2: Tentang, Mandat & Struktur Organisasi */}
        <section id="tentang" className="bg-white border-y border-slate-200 py-14">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                  Visi & Mandat Yayasan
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
                  Empat Pilar Pengabdian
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
                    Struktur Yayasan & Struktur Unit Kerja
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
                  {units.map((u) => (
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
                  units={units}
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
          </div>
        </section>

        {/* Section 3: Direktori Unit Kerja di Bawah Naungan */}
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
        </section>

        {/* Section 4: Program Berjalan & Transparansi */}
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
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 5: Form Hubungi Yayasan / Unit & Dewan Pengurus */}
        <section id="kontak" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
                  Kolaborasi & Layanan Publik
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
            </div>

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
                    {units.map((u) => (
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
          </div>
        </section>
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
            <a href="#unit-kerja" className="hover:text-slate-900">
              Unit Kerja
            </a>
            <a href="#program" className="hover:text-slate-900">
              Program
            </a>
            <button
              type="button"
              onClick={currentUser ? onOpenDashboard : onOpenLogin}
              className="font-medium text-emerald-900 hover:text-emerald-950"
            >
              {currentUser ? 'Masuk Dasbor' : 'Login Pengurus'}
            </button>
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

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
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
    </div>
  );
}
