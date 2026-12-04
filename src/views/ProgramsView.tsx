import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { ProgramStatusText } from '../components/StatusText';
import { formatDateID, formatIDR, formatNumberID } from '../lib/format';
import type { FoundationUnit, ProgramStatus, UnitProgram } from '../types/foundation';

interface ProgramsViewProps {
  units: FoundationUnit[];
  programs: UnitProgram[];
  onAddProgram: () => void;
  onUpdateProgram: (id: string, patch: Partial<UnitProgram>) => Promise<void>;
  onDeleteProgram: (id: string) => void;
  onSelectUnit: (unitId: string) => void;
}

export function ProgramsView({
  units,
  programs,
  onAddProgram,
  onUpdateProgram,
  onDeleteProgram,
  onSelectUnit,
}: ProgramsViewProps) {
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProgramStatus>('ALL');
  const [query, setQuery] = useState('');

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return programs.filter((p) => {
      if (unitFilter !== 'ALL' && p.unitId !== unitFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (q) {
        const unitName = unitMap.get(p.unitId)?.name.toLowerCase() || '';
        const match =
          p.title.toLowerCase().includes(q) ||
          p.coordinator.toLowerCase().includes(q) ||
          unitName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [programs, unitFilter, statusFilter, query, unitMap]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-semibold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Program Kerja Lintas Unit
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Pantau realisasi, progres capaian, dan alokasi anggaran seluruh unit di bawah yayasan.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddProgram}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Program</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari program atau koordinator..."
              className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 w-64"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            aria-label="Filter berdasarkan unit"
            className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
          >
            <option value="ALL">Semua Unit ({units.length})</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} — {u.name}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['ALL', 'Perencanaan', 'Berjalan', 'Selesai'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status === 'ALL' ? 'Semua Status' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Program Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">Tidak ada program sesuai filter</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Ubah kata kunci pencarian atau tambahkan program baru untuk unit kerja.
            </p>
            <button
              type="button"
              onClick={onAddProgram}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
            >
              Tambah Program Baru
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Program & Unit Pelaksana</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Progres</th>
                  <th className="py-3 px-4 text-right">Target</th>
                  <th className="py-3 px-4 text-right">Realisasi Anggaran</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((prog) => {
                  const unit = unitMap.get(prog.unitId);
                  return (
                    <tr key={prog.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="text-sm font-medium text-slate-900">{prog.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {unit ? (
                            <button
                              type="button"
                              onClick={() => onSelectUnit(unit.id)}
                              className="text-emerald-800 hover:underline font-medium"
                            >
                              {unit.name}
                            </button>
                          ) : (
                            'Unit Terhapus'
                          )}{' '}
                          · {prog.coordinator} · Tenggat {formatDateID(prog.deadline)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1.5">
                          <ProgramStatusText status={prog.status} />
                          <select
                            value={prog.status}
                            aria-label={`Ubah status ${prog.title}`}
                            onChange={(e) => {
                              const status = e.target.value as ProgramStatus;
                              void onUpdateProgram(prog.id, {
                                status,
                                progress: status === 'Selesai' ? 100 : prog.progress,
                              });
                            }}
                            className="text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 w-32"
                          >
                            <option value="Perencanaan">Perencanaan</option>
                            <option value="Berjalan">Berjalan</option>
                            <option value="Selesai">Selesai</option>
                          </select>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 w-44">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            {prog.progress}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-800 rounded-full transition-all"
                            style={{ width: `${prog.progress}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatNumberID(prog.targetBeneficiaries)} jiwa
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{formatIDR(prog.budgetUsed)}</p>
                        <p className="text-slate-400">dari {formatIDR(prog.budgetAllocated)}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteProgram(prog.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                          aria-label={`Hapus program ${prog.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
