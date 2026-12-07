import { useEffect, useMemo, useState } from 'react';
import { Building2, Network, Plus } from 'lucide-react';
import { UnitStructureChart, YayasanStructureChart } from '../components/OrgStructureChart';
import type {
  FoundationInfo,
  FoundationUnit,
  StructureLevel,
  UnitMember,
} from '../types/foundation';

interface StructureViewProps {
  foundation: FoundationInfo;
  units: FoundationUnit[];
  members: UnitMember[];
  isYayasanAdmin: boolean;
  defaultUnitId?: string;
  onAddPosition: (unitId: string, level?: StructureLevel) => void;
  onEditMember: (member: UnitMember) => void;
  onDeleteMember: (id: string) => void;
  onOpenUnitWorkspace: (unitId: string) => void;
}

export function StructureView({
  foundation,
  units,
  members,
  isYayasanAdmin,
  defaultUnitId,
  onAddPosition,
  onEditMember,
  onDeleteMember,
  onOpenUnitWorkspace,
}: StructureViewProps) {
  const [selectedScope, setSelectedScope] = useState<string>(
    isYayasanAdmin ? 'YAYASAN' : defaultUnitId || units[0]?.id || ''
  );

  useEffect(() => {
    if (selectedScope === 'YAYASAN') {
      if (!isYayasanAdmin) {
        setSelectedScope(defaultUnitId || units[0]?.id || '');
      }
      return;
    }
    if (!units.some((u) => u.id === selectedScope)) {
      setSelectedScope(isYayasanAdmin ? 'YAYASAN' : defaultUnitId || units[0]?.id || '');
    }
  }, [isYayasanAdmin, units, defaultUnitId, selectedScope]);

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const selectedUnit = useMemo(
    () => units.find((u) => u.id === selectedScope) || null,
    [units, selectedScope]
  );

  const yayasanMembers = useMemo(
    () => members.filter((m) => m.unitId === 'YAYASAN'),
    [members]
  );

  const unitMembers = useMemo(
    () => members.filter((m) => m.unitId === selectedScope),
    [members, selectedScope]
  );

  const handleEditById = (id: string) => {
    const found = memberMap.get(id);
    if (found) onEditMember(found);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-semibold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Struktur Yayasan & Unit Kerja
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isYayasanAdmin
              ? 'Pengurus Yayasan menetapkan Pembina, Pengawas, Pengurus Harian, Kepala Unit, dan Pengurus Unit, serta memantau struktur guru di setiap unit.'
              : 'Susun struktur bidang dan pelaksana unit dari data guru unit Anda. Kepala Unit dan Pengurus Unit ditetapkan oleh Pengurus Yayasan.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onAddPosition(selectedScope, isYayasanAdmin ? undefined : 'Koordinator / Bidang')
          }
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{isYayasanAdmin ? 'Tambah Posisi Struktur' : 'Tambah Jabatan dari Guru'}</span>
        </button>
      </div>

      {/* Scope Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {isYayasanAdmin && (
            <button
              type="button"
              onClick={() => setSelectedScope('YAYASAN')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                selectedScope === 'YAYASAN'
                  ? 'bg-emerald-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>Struktur Yayasan (Pusat)</span>
            </button>
          )}
          {units.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => setSelectedScope(u.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                selectedScope === u.id
                  ? 'bg-emerald-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>
                {u.category} · {u.unitType ? u.unitType.split(' (')[0] : u.name}
              </span>
            </button>
          ))}
        </div>

        {selectedUnit && (
          <button
            type="button"
            onClick={() => onOpenUnitWorkspace(selectedUnit.id)}
            className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap px-2"
          >
            Buka Ruang Kerja Unit →
          </button>
        )}
      </div>

      {/* Bagan Struktur */}
      {selectedScope === 'YAYASAN' && isYayasanAdmin ? (
        <YayasanStructureChart
          foundationName={foundation.name}
          logoUrl={foundation.logoUrl}
          members={yayasanMembers}
          units={units}
          editable
          onSelectUnit={(unitId) => setSelectedScope(unitId)}
          onAddPosition={(level) => onAddPosition('YAYASAN', level)}
          onEditMember={handleEditById}
          onDeleteMember={onDeleteMember}
        />
      ) : selectedUnit ? (
        <UnitStructureChart
          unit={selectedUnit}
          members={unitMembers}
          editable
          canManageLeadership={isYayasanAdmin}
          onAddPosition={(level) => onAddPosition(selectedUnit.id, level)}
          onEditMember={handleEditById}
          onDeleteMember={onDeleteMember}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Pilih struktur yayasan atau salah satu unit untuk menampilkan bagan organisasi.
        </div>
      )}
    </div>
  );
}
