import { useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import type { FoundationUnit, UnitMember } from '../types/foundation';

interface MembersViewProps {
  units: FoundationUnit[];
  members: UnitMember[];
  isYayasanAdmin: boolean;
  onAddMember: () => void;
  onEditMember: (member: UnitMember) => void;
  onDeleteMember: (id: string) => void;
  onSelectUnit: (unitId: string) => void;
}

export function MembersView({
  units,
  members,
  isYayasanAdmin,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onSelectUnit,
}: MembersViewProps) {
  const [scopeFilter, setScopeFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (scopeFilter === 'ALL') return;
    if (scopeFilter === 'YAYASAN' && !isYayasanAdmin) {
      setScopeFilter('ALL');
      return;
    }
    if (scopeFilter !== 'YAYASAN' && !units.some((u) => u.id === scopeFilter)) {
      setScopeFilter('ALL');
    }
  }, [isYayasanAdmin, units, scopeFilter]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (scopeFilter !== 'ALL' && m.unitId !== scopeFilter) return false;
      if (q) {
        const unitName =
          m.unitId === 'YAYASAN'
            ? 'pejabat pengurus pusat yayasan'
            : unitMap.get(m.unitId)?.name.toLowerCase() || '';
        const match =
          m.fullName.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q) ||
          m.division.toLowerCase().includes(q) ||
          (m.officialIdNumber || '').toLowerCase().includes(q) ||
          unitName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [members, scopeFilter, query, unitMap]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-semibold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Data Pejabat & Pengurus
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Daftar pejabat struktural yayasan pusat, nomor SK pengangkatan, masa bakti, dan kepala
            beserta pengurus unit pelaksana.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddMember}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pejabat / Pengurus</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, jabatan, atau nomor SK..."
            className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 w-72"
          />
        </div>

        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          aria-label="Filter penempatan pejabat"
          className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
        >
          <option value="ALL">Seluruh Struktur ({members.length})</option>
          {isYayasanAdmin && <option value="YAYASAN">Pejabat & Pengurus Pusat Yayasan</option>}
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code} — {u.name}
            </option>
          ))}
        </select>
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              Tidak ada data pejabat / pengurus ditemukan
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Tambahkan pejabat struktural yayasan atau pengurus unit kerja yang baru.
            </p>
            <button
              type="button"
              onClick={onAddMember}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
            >
              Tambah Pejabat / Pengurus
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">Nama Pejabat & No. SK</th>
                  <th className="py-3 px-4">Unit / Lembaga</th>
                  <th className="py-3 px-4">Jabatan & Bidang</th>
                  <th className="py-3 px-4">Masa Bakti</th>
                  <th className="py-3 px-4">Kontak</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((m) => {
                  const unit = m.unitId === 'YAYASAN' ? null : unitMap.get(m.unitId);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{m.fullName}</p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          {m.officialIdNumber || `Reg-${m.joinedYear}`}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {m.unitId === 'YAYASAN' ? (
                          <span className="font-medium text-slate-800">Pengurus Pusat Yayasan</span>
                        ) : unit ? (
                          <button
                            type="button"
                            onClick={() => onSelectUnit(unit.id)}
                            className="font-medium text-emerald-800 hover:underline text-left"
                          >
                            {unit.name}
                          </button>
                        ) : (
                          <span className="text-slate-500">Unit Terhapus</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-sm text-slate-900">{m.role}</p>
                        <p className="text-xs text-slate-500">
                          {m.structureLevel ? `${m.structureLevel} · ` : ''}
                          {m.division}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {m.termPeriod || `Sejak ${m.joinedYear}`}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <p>{m.email || '-'}</p>
                        <p className="font-mono text-slate-500 mt-0.5">{m.phone || '-'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {!isYayasanAdmin &&
                        (m.structureLevel === 'Kepala Unit' ||
                          m.structureLevel === 'Pengurus Unit' ||
                          m.structureLevel === 'Wakil / Sekretaris') ? (
                          <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded">
                            Ditetapkan Yayasan
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditMember(m)}
                              className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors"
                              aria-label={`Ubah data ${m.fullName}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMember(m.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                              aria-label={`Hapus data ${m.fullName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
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
