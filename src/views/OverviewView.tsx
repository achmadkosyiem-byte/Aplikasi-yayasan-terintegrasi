import { useState } from 'react';
import { ArrowRight, Plus, Users, Wallet, FolderKanban, Building2 } from 'lucide-react';
import { FoundationLogo } from '../components/FoundationLogo';
import { ResilientImage } from '../components/ResilientImage';
import { TransactionTypeText, UnitStatusText } from '../components/StatusText';
import { formatCompactIDR, formatDateID, formatIDR, formatNumberID } from '../lib/format';
import type { FoundationDatabase, FoundationUnit, UnitCategory } from '../types/foundation';

const UNIT_CATEGORY_FILTERS: Array<'ALL' | UnitCategory> = [
  'ALL',
  'Formal',
  'Non Formal',
  'Extrakurikuler',
  'Organisasi',
];

interface OverviewViewProps {
  db: FoundationDatabase;
  onSelectUnit: (unitId: string) => void;
  onAddUnit: () => void;
  onAddProgram: () => void;
  onAddTransaction: () => void;
  onNavigateTab: (tab: 'structure' | 'programs' | 'finance' | 'members' | 'public') => void;
}

export function OverviewView({
  db,
  onSelectUnit,
  onAddUnit,
  onAddProgram,
  onAddTransaction,
  onNavigateTab,
}: OverviewViewProps) {
  const { foundation, units, programs, transactions } = db;
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | UnitCategory>('ALL');

  const filteredUnits =
    categoryFilter === 'ALL' ? units : units.filter((u) => u.category === categoryFilter);

  const activeUnitsCount = units.filter((u) => u.status === 'Aktif').length;
  const totalBeneficiaries = units.reduce((acc, u) => acc + u.beneficiariesCount, 0);
  const totalBudget = units.reduce((acc, u) => acc + u.annualBudget, 0);

  const totalIncome = transactions
    .filter((t) => t.type === 'Pemasukan')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'Pengeluaran')
    .reduce((acc, t) => acc + t.amount, 0);
  const consolidatedBalance = totalIncome - totalExpense;

  const activeProgramsCount = programs.filter((p) => p.status === 'Berjalan').length;

  const getUnitStats = (unit: FoundationUnit) => {
    const unitPrograms = programs.filter((p) => p.unitId === unit.id);
    const unitTx = transactions.filter((t) => t.unitId === unit.id);
    const income = unitTx
      .filter((t) => t.type === 'Pemasukan')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = unitTx
      .filter((t) => t.type === 'Pengeluaran')
      .reduce((sum, t) => sum + t.amount, 0);
    const absorption = unit.annualBudget > 0 ? Math.min(100, Math.round((expense / unit.annualBudget) * 100)) : 0;
    return {
      programCount: unitPrograms.length,
      runningCount: unitPrograms.filter((p) => p.status === 'Berjalan').length,
      balance: income - expense,
      expense,
      absorption,
    };
  };

  const unitMap = new Map(units.map((u) => [u.id, u]));

  return (
    <div className="space-y-8">
      {/* Institutional Hero Split */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-start gap-4">
                <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="md" />
                <div>
                  <p className="text-xs font-medium text-emerald-900 tracking-wide">
                    {foundation.legalNumber} · Berdiri {foundation.establishedYear} · {foundation.headquarters}
                  </p>
                  <h1
                    className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1.5 leading-tight"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {foundation.name}
                  </h1>
                </div>
              </div>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed mt-4 max-w-2xl">
                {foundation.tagline}
              </p>
            </div>

            <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onAddUnit}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Unit Baru</span>
              </button>
              <button
                type="button"
                onClick={onAddTransaction}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Catat Transaksi</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('structure')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-emerald-800 hover:text-emerald-950 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Struktur Yayasan & Unit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('public')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Profil Lembaga</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[220px] lg:min-h-[280px] border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-100">
            <ResilientImage
              src={foundation.heroImage}
              alt={`Kompleks ${foundation.name}`}
              fallbackTitle={foundation.name}
              fallbackSubtitle={foundation.headquarters}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 4-Column Consolidated KPI Strip */}
      <section aria-label="Ringkasan Konsolidasi Yayasan" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Unit di Bawah Naungan</span>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">
            {units.length} Unit
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {activeUnitsCount} unit beroperasi aktif tahun 2026
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Penerima Manfaat</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">
            {formatNumberID(totalBeneficiaries)} Jiwa
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Tercatat lintas {units.length} unit layanan
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Saldo Kas Konsolidasi</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-2 font-mono tabular-nums">
            {formatCompactIDR(consolidatedBalance)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Pagu anggaran tahunan {formatCompactIDR(totalBudget)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Program Berjalan</span>
            <FolderKanban className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">
            {activeProgramsCount} dari {programs.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Seluruh program terpantau per unit
          </p>
        </div>
      </section>

      {/* Subordinate Units Grid */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
          <div>
            <h2
              className="text-xl font-semibold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Unit Kerja di Bawah Yayasan
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Dikelompokkan dalam 4 kategori: Formal, Non Formal, Extrakurikuler, dan Organisasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {UNIT_CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat === 'ALL' ? `Semua (${units.length})` : cat}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onAddUnit}
              className="text-sm font-medium text-emerald-800 hover:text-emerald-950 transition-colors whitespace-nowrap shrink-0"
            >
              + Daftarkan Unit Baru
            </button>
          </div>
        </div>

        {filteredUnits.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              {units.length === 0
                ? 'Belum ada unit kerja terdaftar'
                : `Belum ada unit pada kategori ${categoryFilter}`}
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Tambahkan unit kategori Formal, Non Formal, Extrakurikuler, atau Organisasi di bawah naungan yayasan.
            </p>
            <button
              type="button"
              onClick={onAddUnit}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
            >
              Tambah Unit Kerja
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredUnits.map((unit) => {
              const stats = getUnitStats(unit);
              return (
                <article
                  key={unit.id}
                  onClick={() => onSelectUnit(unit.id)}
                  className="group bg-white border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-slate-300 transition-colors flex flex-col"
                >
                  <div className="aspect-[16/9] w-full bg-slate-100 border-b border-slate-200 overflow-hidden">
                    <ResilientImage
                      src={unit.imageUrl}
                      alt={unit.name}
                      fallbackTitle={unit.name}
                      fallbackSubtitle={`${unit.code} · ${unit.category}`}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-500 font-mono tabular-nums truncate">
                          {unit.code} · {unit.category}
                          {unit.unitType ? ` · ${unit.unitType}` : ''}
                        </span>
                        <UnitStatusText status={unit.status} />
                      </div>

                      <h3 className="text-lg font-semibold text-slate-900 mt-1.5 group-hover:text-emerald-800 transition-colors">
                        {unit.name}
                      </h3>

                      <p className="text-xs text-slate-500 mt-1">
                        Kepala Unit: <span className="text-slate-700 font-medium">{unit.headName}</span> · {unit.location}
                      </p>

                      <p className="text-sm text-slate-600 mt-2.5 line-clamp-2 leading-relaxed">
                        {unit.description || 'Unit pelaksana operasional di bawah naungan yayasan.'}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-200 grid grid-cols-3 gap-3 text-left">
                      <div>
                        <p className="text-xs text-slate-500">Program</p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {stats.programCount} ({stats.runningCount} aktif)
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Penerima</p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {formatNumberID(unit.beneficiariesCount)} jiwa
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Saldo Kas Unit</p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                          {formatCompactIDR(stats.balance)}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Consolidated Ledger & Programs Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Arus Kas Terbaru Lintas Unit</h3>
              <p className="text-xs text-slate-500 mt-0.5">5 mutasi keuangan terakhir di seluruh unit kerja</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('finance')}
              className="text-xs font-medium text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0"
            >
              Semua Transaksi →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-4">Unit & Uraian</th>
                  <th className="py-2.5 px-4">Jenis</th>
                  <th className="py-2.5 px-4 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {transactions.slice(0, 5).map((tx) => {
                  const unit = unitMap.get(tx.unitId);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        {formatDateID(tx.date)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-sm font-medium text-slate-900 line-clamp-1">
                          {tx.description}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {unit ? unit.name : 'Unit Terhapus'} · {tx.category}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <TransactionTypeText type={tx.type} />
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'Pemasukan' ? 'text-emerald-800' : 'text-slate-900'
                        }`}
                      >
                        {tx.type === 'Pemasukan' ? '+' : '-'} {formatIDR(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                      Belum ada transaksi tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Progres Program Prioritas</h3>
              <p className="text-xs text-slate-500 mt-0.5">Capaian pelaksanaan program unit berjalan</p>
            </div>
            <button
              type="button"
              onClick={onAddProgram}
              className="text-xs font-medium text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0"
            >
              + Program
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {programs.slice(0, 4).map((prog) => {
              const unit = unitMap.get(prog.unitId);
              return (
                <div key={prog.id} className="p-4 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{prog.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {unit ? unit.code : '-'} · {prog.coordinator}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                      {prog.progress}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-800 rounded-full transition-all duration-300"
                      style={{ width: `${prog.progress}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {programs.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada program aktif.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
