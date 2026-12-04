import { ArrowRight, Edit3 } from 'lucide-react';
import { FoundationLogo } from '../components/FoundationLogo';
import { YayasanStructureChart } from '../components/OrgStructureChart';
import { ResilientImage } from '../components/ResilientImage';
import { formatCompactIDR, formatNumberID } from '../lib/format';
import type { FoundationDatabase } from '../types/foundation';

interface PublicPortalViewProps {
  db: FoundationDatabase;
  onSelectUnit: (unitId: string) => void;
  onEditFoundation: () => void;
}

export function PublicPortalView({
  db,
  onSelectUnit,
  onEditFoundation,
}: PublicPortalViewProps) {
  const { foundation, units, programs, members } = db;
  const centralBoard = members.filter((m) => m.unitId === 'YAYASAN');
  const totalBeneficiaries = units.reduce((acc, u) => acc + u.beneficiariesCount, 0);
  const totalAnnualBudget = units.reduce((acc, u) => acc + u.annualBudget, 0);

  return (
    <div className="max-w-5xl mx-auto space-y-12 pb-12">
      {/* Editorial Institutional Masthead */}
      <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 sm:p-10 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
              Profil Resmi Lembaga · {foundation.legalNumber} · Berdiri {foundation.establishedYear}
            </p>
            <button
              type="button"
              onClick={onEditFoundation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Ubah Profil Yayasan</span>
            </button>
          </div>

          <div className="flex items-start gap-4 mt-4">
            <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="lg" />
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

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-6 mt-8 pt-6 border-t border-slate-200">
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
            <div>
              <dt className="text-xs text-slate-500">Kelolaan Anggaran</dt>
              <dd className="text-xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {formatCompactIDR(totalAnnualBudget)}
              </dd>
            </div>
          </dl>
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
            Fig. 1 — Kompleks Sekretariat & Pusat Koordinasi Unit {foundation.name}, {foundation.headquarters}.
          </figcaption>
        </figure>
      </article>

      {/* Vision & Mission Editorial Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Mandat & Visi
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
              <li key={idx} className="py-3.5 first:pt-0 last:pb-0 flex items-baseline gap-4">
                <span className="font-mono text-xs text-emerald-800 font-semibold tabular-nums shrink-0">
                  0{idx + 1}.
                </span>
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{item}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Curated Directory of Subordinate Units */}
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
              Unit-Unit di Bawah Naungan Yayasan
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Klik unit untuk masuk ke ruang kerja operasional unit
          </p>
        </div>

        <div className="space-y-6">
          {units.map((unit, idx) => {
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
                        Kepala: <strong className="font-medium text-slate-900">{unit.headName}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatNumberID(unit.beneficiariesCount)} penerima manfaat</span>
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
      </section>

      {/* Struktur Organisasi Yayasan */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-4">
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Tata Kelola Lembaga
          </p>
          <h2
            className="text-2xl sm:text-3xl font-medium text-slate-900 mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Struktur Organisasi Yayasan & 4 Kategori Unit
          </h2>
        </div>
        <YayasanStructureChart
          foundationName={foundation.name}
          logoUrl={foundation.logoUrl}
          members={centralBoard}
          units={units}
          onSelectUnit={onSelectUnit}
        />
      </section>

      {/* Contact Footer */}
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
                <dt className="text-slate-400">Email & Telepon</dt>
                <dd className="text-slate-800 mt-0.5">
                  {foundation.email} · {foundation.phone}
                </dd>
              </div>
            </dl>
          </div>

          <div className="md:col-span-7">
            <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-3">
              Ringkasan Pejabat Pusat
            </p>
            <div className="divide-y divide-slate-200">
              {centralBoard.map((member) => (
                <div key={member.id} className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-sm font-medium text-slate-900">{member.fullName}</span>
                  <span className="text-xs text-slate-500">
                    {member.role}
                    {member.structureLevel ? ` · ${member.structureLevel}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
