import { useMemo, useState } from 'react';
import { ArrowRight, Building2, Edit3, Plus, Search } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { UnitStatusText } from '../components/StatusText';
import { formatCompactIDR, formatNumberID } from '../lib/format';
import type {
  FoundationUnit,
  StudentRecord,
  UnitCategory,
  UnitProgram,
  UnitTransaction,
} from '../types/foundation';

const FOUR_CATEGORIES: UnitCategory[] = [
  'Formal',
  'Non Formal',
  'Extrakurikuler',
  'Organisasi',
];

const CATEGORY_DESCRIPTIONS: Record<UnitCategory, string> = {
  Formal: 'Satuan pendidikan berjenjang resmi (SD/MI, SMP/MTs, SMA/MA)',
  'Non Formal': 'Pendidikan diniyah, Al-Qur’an, tahfidz, dan kursus keterampilan (TPQ, Madin Ula, Madin Wustha, PKBM)',
  Extrakurikuler: 'Pembinaan minat, bakat, seni Islami, dan kepemimpinan santri',
  Organisasi: 'Organisasi pelajar, santri, alumni, dan wadah pengabdian sosial',
};

interface UnitsViewProps {
  units: FoundationUnit[];
  programs: UnitProgram[];
  transactions: UnitTransaction[];
  students: StudentRecord[];
  canManageUnits: boolean;
  onSelectUnit: (unitId: string) => void;
  onAddUnit: () => void;
  onEditUnit: (unit: FoundationUnit) => void;
}

export function UnitsView({
  units,
  programs,
  transactions,
  students,
  canManageUnits,
  onSelectUnit,
  onAddUnit,
  onEditUnit,
}: UnitsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | UnitCategory>('ALL');
  const [search, setSearch] = useState('');

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      if (categoryFilter !== 'ALL' && u.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q) ||
        (u.unitType || '').toLowerCase().includes(q) ||
        u.headName.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q)
      );
    });
  }, [units, categoryFilter, search]);

  const categoriesToRender = useMemo(() => {
    if (categoryFilter !== 'ALL') return [categoryFilter];
    return FOUR_CATEGORIES;
  }, [categoryFilter]);

  const getUnitStats = (unitId: string) => {
    const unitPrograms = programs.filter((p) => p.unitId === unitId);
    const unitTx = transactions.filter((t) => t.unitId === unitId);
    const unitStudents = students.filter((s) =>
      (Array.isArray(s.unitIds) && s.unitIds.length > 0 ? s.unitIds : [s.unitId]).includes(unitId)
    );
    const income = unitTx
      .filter((t) => t.type === 'Pemasukan')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = unitTx
      .filter((t) => t.type === 'Pengeluaran')
      .reduce((sum, t) => sum + t.amount, 0);
    return {
      programCount: unitPrograms.length,
      runningCount: unitPrograms.filter((p) => p.status === 'Berjalan').length,
      studentCount: unitStudents.length,
      balance: income - expense,
    };
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Direktori Satuan Pelaksana
          </p>
          <h1
            className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Unit / Lembaga di Bawah Yayasan
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh unit Formal, Non Formal, Extrakurikuler, dan Organisasi terhimpun dalam satu menu.
          </p>
        </div>

        {canManageUnits && (
          <button
            type="button"
            onClick={onAddUnit}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Unit / Lembaga</span>
          </button>
        )}
      </div>

      {/* Category Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {FOUR_CATEGORIES.map((cat) => {
          const count = units.filter((u) => u.category === cat).length;
          const isSelected = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(isSelected ? 'ALL' : cat)}
              className={`text-left rounded-xl p-4 border transition-colors ${
                isSelected
                  ? 'bg-emerald-50/70 border-emerald-700'
                  : 'bg-white border-stone-200 hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{cat}</span>
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? 'text-emerald-800' : 'text-slate-400'
                  }`}
                />
              </div>
              <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
                {count} Unit
              </p>
            </button>
          );
        })}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryFilter === 'ALL'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua ({units.length})
          </button>
          {FOUR_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama unit, SD/MI, TPQ, kepala..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
          />
        </div>
      </div>

      {/* Grouped Category Sections */}
      {filteredUnits.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">
            Tidak ada unit/lembaga yang sesuai filter
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Ubah kata kunci pencarian atau pilih kategori lain.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {categoriesToRender.map((category, idx) => {
            const catUnits = filteredUnits.filter((u) => u.category === category);
            if (catUnits.length === 0) return null;

            return (
              <section key={category} className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-stone-200">
                  <div>
                    <h2
                      className="text-lg font-semibold text-slate-900"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {categoryFilter === 'ALL' ? `${idx + 1}. ` : ''}
                      Kategori {category}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {CATEGORY_DESCRIPTIONS[category]}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {catUnits.length} unit
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {catUnits.map((unit) => {
                    const stats = getUnitStats(unit.id);
                    return (
                      <article
                        key={unit.id}
                        className="bg-white border border-stone-200 hover:border-emerald-700/60 rounded-xl overflow-hidden transition-colors flex flex-col justify-between"
                      >
                        <div className="flex flex-col sm:flex-row">
                          <div className="sm:w-40 h-36 sm:h-auto shrink-0 bg-stone-100 border-b sm:border-b-0 sm:border-r border-stone-200 overflow-hidden">
                            <ResilientImage
                              src={unit.imageUrl}
                              alt={unit.name}
                              fallbackTitle={unit.name}
                              fallbackSubtitle={unit.code}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="p-4 flex-1 min-w-0 flex flex-col justify-between gap-3">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono text-slate-500 truncate">
                                  {unit.code} · {unit.category}
                                </span>
                                <UnitStatusText status={unit.status} />
                              </div>

                              <h3 className="text-base font-semibold text-slate-900 mt-1 leading-snug">
                                {unit.name}
                              </h3>

                              {unit.unitType && (
                                <p className="text-xs font-medium text-emerald-900 mt-0.5">
                                  {unit.unitType}
                                </p>
                              )}

                              <p className="text-xs text-slate-500 mt-1.5 truncate">
                                Kepala: <span className="text-slate-700">{unit.headName}</span> ·{' '}
                                {unit.location}
                              </p>
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-stone-200 text-xs">
                              <div>
                                <span className="text-slate-400 block">Siswa/Penerima</span>
                                <span className="font-semibold text-slate-900 tabular-nums">
                                  {formatNumberID(
                                    stats.studentCount > 0
                                      ? stats.studentCount
                                      : unit.beneficiariesCount
                                  )}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Program</span>
                                <span className="font-semibold text-slate-900 tabular-nums">
                                  {stats.programCount} ({stats.runningCount} aktif)
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Saldo Kas</span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {formatCompactIDR(stats.balance)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="px-4 py-2.5 bg-[#fbf9f4] border-t border-stone-200 flex items-center justify-between gap-3">
                          {canManageUnits ? (
                            <button
                              type="button"
                              onClick={() => onEditUnit(unit)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Ubah Data</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-500">
                              Berdiri {unit.establishedYear}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectUnit(unit.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 transition-colors whitespace-nowrap"
                          >
                            <span>Buka Ruang Kerja Unit</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
