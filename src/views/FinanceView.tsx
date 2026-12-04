import { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { TransactionTypeText } from '../components/StatusText';
import { formatDateID, formatIDR } from '../lib/format';
import type { FoundationUnit, TransactionType, UnitTransaction } from '../types/foundation';

interface FinanceViewProps {
  units: FoundationUnit[];
  transactions: UnitTransaction[];
  onAddTransaction: () => void;
  onDeleteTransaction: (id: string) => void;
  onSelectUnit: (unitId: string) => void;
}

export function FinanceView({
  units,
  transactions,
  onAddTransaction,
  onDeleteTransaction,
  onSelectUnit,
}: FinanceViewProps) {
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TransactionType>('ALL');
  const [query, setQuery] = useState('');

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const filteredTx = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((t) => {
      if (unitFilter !== 'ALL' && t.unitId !== unitFilter) return false;
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (q) {
        const unitName = unitMap.get(t.unitId)?.name.toLowerCase() || '';
        const match =
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.referenceCode.toLowerCase().includes(q) ||
          unitName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, unitFilter, typeFilter, query, unitMap]);

  const totals = useMemo(() => {
    const income = filteredTx
      .filter((t) => t.type === 'Pemasukan')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = filteredTx
      .filter((t) => t.type === 'Pengeluaran')
      .reduce((sum, t) => sum + t.amount, 0);
    return { income, expense, net: income - expense };
  }, [filteredTx]);

  const unitBreakdown = useMemo(() => {
    return units.map((unit) => {
      const unitTx = transactions.filter((t) => t.unitId === unit.id);
      const income = unitTx
        .filter((t) => t.type === 'Pemasukan')
        .reduce((s, t) => s + t.amount, 0);
      const expense = unitTx
        .filter((t) => t.type === 'Pengeluaran')
        .reduce((s, t) => s + t.amount, 0);
      const absorption =
        unit.annualBudget > 0 ? Math.min(100, Math.round((expense / unit.annualBudget) * 100)) : 0;
      return {
        unit,
        income,
        expense,
        balance: income - expense,
        absorption,
      };
    });
  }, [units, transactions]);

  const handleExportCSV = () => {
    const headers = ['Tanggal', 'Referensi', 'Kode Unit', 'Nama Unit', 'Jenis', 'Kategori', 'Uraian', 'Nominal (IDR)'];
    const rows = filteredTx.map((tx) => {
      const u = unitMap.get(tx.unitId);
      return [
        tx.date,
        tx.referenceCode,
        u?.code ?? '-',
        u?.name ?? 'Unit Terhapus',
        tx.type,
        tx.category,
        `"${tx.description.replace(/"/g, '""')}"`,
        String(tx.amount),
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-keuangan-yayasan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-semibold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Laporan Keuangan Konsolidasi
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Rekapitulasi pagu anggaran, realisasi pengeluaran, dan buku kas terintegrasi seluruh unit kerja.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh CSV</span>
          </button>
          <button
            type="button"
            onClick={onAddTransaction}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Transaksi</span>
          </button>
        </div>
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Pemasukan (Filter Aktif)</p>
          <p className="text-xl font-semibold text-emerald-800 mt-1.5 font-mono tabular-nums">
            {formatIDR(totals.income)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Pengeluaran (Filter Aktif)</p>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {formatIDR(totals.expense)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Surplus / Saldo Kas</p>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {formatIDR(totals.net)}
          </p>
        </div>
      </div>

      {/* Budget vs Realization per Unit */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Ringkasan Kas & Serapan Anggaran per Unit</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                <th className="py-3 px-4">Unit Kerja</th>
                <th className="py-3 px-4 text-right">Pagu Anggaran</th>
                <th className="py-3 px-4 text-right">Pemasukan</th>
                <th className="py-3 px-4 text-right">Pengeluaran</th>
                <th className="py-3 px-4 text-right">Saldo Kas</th>
                <th className="py-3 px-4 text-right">Serapan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {unitBreakdown.map(({ unit, income, expense, balance, absorption }) => (
                <tr key={unit.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onSelectUnit(unit.id)}
                      className="text-sm font-medium text-emerald-800 hover:underline text-left"
                    >
                      {unit.name}
                    </button>
                    <p className="text-xs text-slate-500 font-mono">{unit.code}</p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatIDR(unit.annualBudget)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-emerald-800 tabular-nums whitespace-nowrap">
                    {formatIDR(income)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                    {formatIDR(expense)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatIDR(balance)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {absorption}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filter Bar + Full Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari uraian, pos, atau kode ref..."
                className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 w-64"
              />
            </div>

            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              aria-label="Filter transaksi menurut unit"
              className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="ALL">Semua Unit</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'Pemasukan', 'Pengeluaran'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  typeFilter === t
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'ALL' ? 'Semua Jenis' : t}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                <th className="py-3 px-4">Tanggal & Referensi</th>
                <th className="py-3 px-4">Unit Kerja</th>
                <th className="py-3 px-4">Uraian & Pos</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4 text-right">Nominal</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredTx.map((tx) => {
                const u = unitMap.get(tx.unitId);
                return (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-xs font-medium text-slate-900 font-mono tabular-nums">
                        {formatDateID(tx.date)}
                      </p>
                      <p className="text-xs text-slate-400 font-mono">{tx.referenceCode}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {u ? (
                        <button
                          type="button"
                          onClick={() => onSelectUnit(u.id)}
                          className="font-medium text-emerald-800 hover:underline"
                        >
                          {u.name}
                        </button>
                      ) : (
                        'Unit Terhapus'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-sm font-medium text-slate-900">{tx.description}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{tx.category}</p>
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
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                        aria-label={`Hapus transaksi ${tx.description}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredTx.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    Tidak ada catatan transaksi sesuai filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
