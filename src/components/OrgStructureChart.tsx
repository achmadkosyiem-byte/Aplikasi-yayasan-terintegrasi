import { ArrowRight, Edit3, Plus, Trash2 } from 'lucide-react';
import { FoundationLogo } from './FoundationLogo';
import type { FoundationUnit, StructureLevel, UnitCategory, UnitMember } from '../types/foundation';

export interface StructureNodeMember {
  id: string;
  unitId?: string;
  fullName: string;
  role: string;
  division: string;
  structureLevel?: StructureLevel;
  officialIdNumber?: string;
  termPeriod?: string;
}

const FOUR_UNIT_CATEGORIES: UnitCategory[] = [
  'Formal',
  'Non Formal',
  'Extrakurikuler',
  'Organisasi',
];

function HierarchyConnector() {
  return (
    <div className="flex justify-center" aria-hidden="true">
      <div className="w-px h-6 bg-slate-300" />
    </div>
  );
}

function MemberNodeCard({
  member,
  accent,
  editable,
  onEdit,
  onDelete,
}: {
  member: StructureNodeMember;
  accent?: 'primary' | 'default';
  editable?: boolean;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}) {
  return (
    <div
      className={`rounded-xl border p-4 text-left transition-colors ${
        accent === 'primary'
          ? 'bg-emerald-50/60 border-emerald-300'
          : 'bg-white border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 truncate">
            {member.role}
          </p>
          <p className="text-sm font-semibold text-slate-900 mt-1">{member.fullName}</p>
          <p className="text-xs text-slate-600 mt-0.5">{member.division}</p>
        </div>
        {editable && (
          <div className="flex items-center gap-1 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(member.id)}
                className="p-1 text-slate-400 hover:text-emerald-800 rounded transition-colors"
                aria-label={`Ubah ${member.fullName}`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(member.id)}
                className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors"
                aria-label={`Hapus ${member.fullName}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {(member.officialIdNumber || member.termPeriod) && (
        <p className="text-[11px] font-mono text-slate-500 mt-2.5 pt-2 border-t border-slate-200/80 tabular-nums">
          {member.officialIdNumber || 'SK Terdaftar'}
          {member.termPeriod ? ` · ${member.termPeriod}` : ''}
        </p>
      )}
    </div>
  );
}

export function YayasanStructureChart({
  foundationName,
  logoUrl,
  members,
  units,
  editable = false,
  onSelectUnit,
  onAddPosition,
  onEditMember,
  onDeleteMember,
}: {
  foundationName: string;
  logoUrl?: string;
  members: StructureNodeMember[];
  units: FoundationUnit[];
  editable?: boolean;
  onSelectUnit?: (unitId: string) => void;
  onAddPosition?: (level: StructureLevel) => void;
  onEditMember?: (id: string) => void;
  onDeleteMember?: (id: string) => void;
}) {
  const pembina = members.filter((m) => m.structureLevel === 'Pembina');
  const pengawas = members.filter((m) => m.structureLevel === 'Pengawas');
  const pengurusHarian = members.filter(
    (m) => m.structureLevel !== 'Pembina' && m.structureLevel !== 'Pengawas'
  );

  const renderTier = (
    tierTitle: string,
    tierSubtitle: string,
    tierLevel: StructureLevel,
    items: StructureNodeMember[],
    accent: 'primary' | 'default' = 'default'
  ) => (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-800">
            {tierTitle}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{tierSubtitle}</p>
        </div>
        {editable && onAddPosition && (
          <button
            type="button"
            onClick={() => onAddPosition(tierLevel)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah {tierLevel}</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 py-3 border border-dashed border-slate-200 rounded-lg text-center">
          Belum ada pejabat tercatat pada tingkat {tierTitle}.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {items.map((m) => (
            <MemberNodeCard
              key={m.id}
              member={m}
              accent={accent}
              editable={editable}
              onEdit={onEditMember}
              onDelete={onDeleteMember}
            />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-0">
      {/* Yayasan Root Banner */}
      <div className="bg-white border border-amber-700/30 rounded-xl p-5 max-w-xl mx-auto flex items-center justify-center gap-4">
        <FoundationLogo src={logoUrl} alt={`Logo ${foundationName}`} size="md" />
        <div className="text-left">
          <p className="text-[11px] uppercase tracking-widest text-emerald-900 font-medium">
            Struktur Organisasi Induk
          </p>
          <h3
            className="text-lg font-semibold text-slate-900 mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {foundationName}
          </h3>
        </div>
      </div>

      <HierarchyConnector />
      {renderTier(
        '1. Dewan Pembina',
        'Organ tertinggi yayasan yang menetapkan kebijakan umum dan pengangkatan pengurus.',
        'Pembina',
        pembina
      )}

      <HierarchyConnector />
      {renderTier(
        '2. Dewan Pengawas',
        'Organ pengawasan tata kelola, kepatuhan anggaran, dan audit kinerja unit.',
        'Pengawas',
        pengawas
      )}

      <HierarchyConnector />
      {renderTier(
        '3. Pengurus Harian Yayasan',
        'Pelaksana kepemimpinan harian, administrasi pusat, dan pengendali keuangan konsolidasi.',
        'Pengurus Harian',
        pengurusHarian,
        'primary'
      )}

      <HierarchyConnector />

      {/* 4 Kategori Unit Pelaksana */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-800">
            4. Unit Pelaksana di Bawah Naungan (4 Kategori)
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Setiap unit di bawah yayasan dikelompokkan ke dalam kategori Formal, Non Formal,
            Extrakurikuler, dan Organisasi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {FOUR_UNIT_CATEGORIES.map((category, idx) => {
            const categoryUnits = units.filter((u) => u.category === category);
            return (
              <div
                key={category}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-[11px] font-mono text-slate-500">
                    0{idx + 1} · Kategori Unit
                  </p>
                  <h4 className="text-base font-semibold text-slate-900 mt-0.5">{category}</h4>

                  <div className="mt-3 space-y-2.5">
                    {categoryUnits.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">Belum ada unit pada kategori ini.</p>
                    ) : (
                      categoryUnits.map((u) => (
                        <div
                          key={u.id}
                          className="bg-white border border-slate-200 rounded-lg p-3 space-y-1"
                        >
                          <p className="text-[11px] font-mono text-slate-500">{u.code}</p>
                          <p className="text-xs font-semibold text-slate-900 leading-snug">
                            {u.name}
                          </p>
                          {u.unitType && (
                            <p className="text-[11px] font-medium text-emerald-900">{u.unitType}</p>
                          )}
                          <p className="text-[11px] text-slate-600">Kepala: {u.headName}</p>
                          {onSelectUnit && (
                            <button
                              type="button"
                              onClick={() => onSelectUnit(u.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline pt-1"
                            >
                              <span>Lihat Struktur Unit</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function UnitStructureChart({
  unit,
  members,
  editable = false,
  canManageLeadership = true,
  onAddPosition,
  onEditMember,
  onDeleteMember,
}: {
  unit: FoundationUnit;
  members: StructureNodeMember[];
  editable?: boolean;
  canManageLeadership?: boolean;
  onAddPosition?: (level: StructureLevel) => void;
  onEditMember?: (id: string) => void;
  onDeleteMember?: (id: string) => void;
}) {
  const kepala = members.filter((m) => m.structureLevel === 'Kepala Unit');
  const pengurusUnit = members.filter(
    (m) => m.structureLevel === 'Pengurus Unit' || m.structureLevel === 'Wakil / Sekretaris'
  );
  const koordinator = members.filter(
    (m) =>
      m.structureLevel === 'Koordinator / Bidang' ||
      (!m.structureLevel && m.unitId === unit.id)
  );
  const pelaksana = members.filter((m) => m.structureLevel === 'Pelaksana / Anggota');

  const tiers: Array<{
    title: string;
    subtitle: string;
    authorityLabel: string;
    level: StructureLevel;
    items: StructureNodeMember[];
    accent?: 'primary' | 'default';
    tierEditable: boolean;
  }> = [
    {
      title: '1. Kepala Unit',
      subtitle: 'Penanggung jawab utama operasional dan pelaporan unit kepada Pengurus Yayasan.',
      authorityLabel: 'Ditentukan oleh Pengurus Yayasan',
      level: 'Kepala Unit',
      items: kepala,
      accent: 'primary',
      tierEditable: editable && canManageLeadership,
    },
    {
      title: '2. Pengurus Unit',
      subtitle: 'Wakil kepala, sekretaris, dan tata usaha inti yang ditetapkan yayasan untuk mendampingi Kepala Unit.',
      authorityLabel: 'Ditentukan oleh Pengurus Yayasan',
      level: 'Pengurus Unit',
      items: pengurusUnit,
      tierEditable: editable && canManageLeadership,
    },
    {
      title: '3. Koordinator Bidang / Seksi (Dari Guru Unit)',
      subtitle: 'Koordinator kurikulum, tahfidz, wali kelas, atau pembinaan bidang yang disusun Pengurus Unit dari data guru.',
      authorityLabel: 'Disusun Pengurus Unit dari Data Guru',
      level: 'Koordinator / Bidang',
      items: koordinator,
      tierEditable: editable,
    },
    {
      title: '4. Guru, Pembina & Pelaksana Unit',
      subtitle: 'Tenaga pendidik, pelatih, pembina lapangan, atau jabatan tambahan guru di unit ini.',
      authorityLabel: 'Disusun Pengurus Unit dari Data Guru',
      level: 'Pelaksana / Anggota',
      items: pelaksana,
      tierEditable: editable,
    },
  ];

  return (
    <div className="space-y-0">
      <div className="bg-white border border-amber-700/30 rounded-xl p-5 text-center max-w-2xl mx-auto">
        <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
          {unit.code} · Kategori {unit.category}
          {unit.unitType ? ` · ${unit.unitType}` : ''} · {unit.location}
        </p>
        <h3
          className="text-lg font-semibold text-slate-900 mt-1"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Struktur Organisasi — {unit.name}
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Kepala Unit: <span className="font-medium text-slate-700">{unit.headName}</span>
        </p>
      </div>

      {tiers.map((tier) => (
        <div key={tier.level}>
          <HierarchyConnector />
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                    {tier.title}
                  </p>
                  <span className="text-[11px] text-slate-500">· {tier.authorityLabel}</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{tier.subtitle}</p>
              </div>
              {tier.tierEditable && onAddPosition ? (
                <button
                  type="button"
                  onClick={() => onAddPosition(tier.level)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah {tier.level}</span>
                </button>
              ) : editable ? (
                <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md whitespace-nowrap">
                  Khusus Pengurus Yayasan
                </span>
              ) : null}
            </div>

            {tier.items.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 border border-dashed border-slate-200 rounded-lg text-center">
                Belum ada personel pada tingkat {tier.level}.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {tier.items.map((m) => (
                  <MemberNodeCard
                    key={m.id}
                    member={m}
                    accent={tier.accent}
                    editable={tier.tierEditable}
                    onEdit={onEditMember}
                    onDelete={onDeleteMember}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export type { UnitMember };
