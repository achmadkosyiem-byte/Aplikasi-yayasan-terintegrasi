import { useState } from 'react';
import { ArrowLeft, Edit3, Plus, Trash2 } from 'lucide-react';
import { UnitStructureChart } from '../components/OrgStructureChart';
import { ResilientImage } from '../components/ResilientImage';
import { ProgramStatusText, TransactionTypeText, UnitStatusText } from '../components/StatusText';
import { formatDateID, formatIDR, formatNumberID } from '../lib/format';
import type {
  FoundationUnit,
  ProgramStatus,
  StructureLevel,
  TeacherRecord,
  UnitMember,
  UnitProgram,
  UnitTransaction,
} from '../types/foundation';

interface UnitWorkspaceViewProps {
  unit: FoundationUnit;
  programs: UnitProgram[];
  transactions: UnitTransaction[];
  members: UnitMember[];
  teachers: TeacherRecord[];
  isYayasanAdmin: boolean;
  readOnly?: boolean;
  backLabel?: string;
  showBackButton?: boolean;
  canDeleteUnit?: boolean;
  onBack: () => void;
  onEditUnit: () => void;
  onDeleteUnit: () => void;
  onAddProgram: () => void;
  onUpdateProgram: (id: string, patch: Partial<UnitProgram>) => Promise<void>;
  onDeleteProgram: (id: string) => void;
  onAddTransaction: () => void;
  onDeleteTransaction: (id: string) => void;
  onAddMember: (defaultLevel?: StructureLevel) => void;
  onEditMember: (member: UnitMember) => void;
  onDeleteMember: (id: string) => void;
  onAddTeacher: () => void;
  onEditTeacher: (teacher: TeacherRecord) => void;
  onDeleteTeacher: (id: string) => void;
  onAssignTeacherRole: (teacher: TeacherRecord) => void;
}

type UnitSubTab = 'programs' | 'structure' | 'teachers' | 'finance' | 'members';

export function UnitWorkspaceView({
  unit,
  programs,
  transactions,
  members,
  teachers,
  isYayasanAdmin,
  readOnly = false,
  backLabel = 'Kembali ke Ikhtisar Yayasan',
  showBackButton = true,
  canDeleteUnit = true,
  onBack,
  onEditUnit,
  onDeleteUnit,
  onAddProgram,
  onUpdateProgram,
  onDeleteProgram,
  onAddTransaction,
  onDeleteTransaction,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onAddTeacher,
  onEditTeacher,
  onDeleteTeacher,
  onAssignTeacherRole,
}: UnitWorkspaceViewProps) {
  const [subTab, setSubTab] = useState<UnitSubTab>('programs');

  const totalIncome = transactions
    .filter((t) => t.type === 'Pemasukan')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'Pengeluaran')
    .reduce((sum, t) => sum + t.amount, 0);
  const netBalance = totalIncome - totalExpense;
  const activePrograms = programs.filter((p) => p.status === 'Berjalan').length;

  return (
    <div className="space-y-6">
      {/* Back navigation */}
      <div className="flex items-center justify-between gap-4">
        {showBackButton ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>
        ) : (
          <div />
        )}

        {!readOnly && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onEditUnit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Ubah Profil Unit</span>
            </button>
            {canDeleteUnit && (
              <button
                type="button"
                onClick={onDeleteUnit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Unit</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Unit Header Banner */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-4 min-h-[200px] bg-slate-100 border-b lg:border-b-0 lg:border-r border-slate-200">
            <ResilientImage
              src={unit.imageUrl}
              alt={unit.name}
              fallbackTitle={unit.name}
              fallbackSubtitle={unit.code}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {unit.code} · {unit.category}
                  {unit.unitType ? ` · ${unit.unitType}` : ''} · Berdiri {unit.establishedYear}
                </p>
                <UnitStatusText status={unit.status} />
              </div>

              <h1
                className="text-2xl font-semibold text-slate-900 mt-2"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {unit.name}
              </h1>

              <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-3xl">
                {unit.description || 'Unit operasional di bawah naungan Yayasan Cendekia Nusantara.'}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Kepala Unit</span>
                <span className="text-slate-900 font-medium mt-0.5 block">{unit.headName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Lokasi Operasional</span>
                <span className="text-slate-900 font-medium mt-0.5 block">{unit.location}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Pagu Anggaran Tahunan</span>
                <span className="text-slate-900 font-mono font-semibold mt-0.5 block tabular-nums">
                  {formatIDR(unit.annualBudget)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Unit Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Saldo Kas Unit</p>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {formatIDR(netBalance)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Selisih pemasukan & pengeluaran</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Pemasukan</p>
          <p className="text-xl font-semibold text-emerald-800 mt-1.5 font-mono tabular-nums">
            {formatIDR(totalIncome)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Donasi, hibah & layanan unit</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Pengeluaran</p>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {formatIDR(totalExpense)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Realisasi program & operasional</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Program & Penerima Manfaat</p>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {activePrograms} Aktif · {formatNumberID(unit.beneficiariesCount)} Jiwa
          </p>
          <p className="text-xs text-slate-500 mt-1">{members.length} SDM bertugas di unit ini</p>
        </div>
      </section>

      {/* Segmented Sub-Tab Controls + Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('programs')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'programs'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Program Kerja ({programs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('structure')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'structure'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Struktur Unit ({members.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('teachers')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'teachers'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pendidik &amp; Tendik ({teachers.length})
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setSubTab('finance')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'finance'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kas &amp; Transaksi ({transactions.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'members'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Pejabat &amp; SDM ({members.length})
          </button>
        </div>

        {!readOnly && subTab === 'programs' && (
          <button
            type="button"
            onClick={onAddProgram}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Program Unit</span>
          </button>
        )}
        {!readOnly && subTab === 'teachers' && (
          <button
            type="button"
            onClick={onAddTeacher}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah PTK Unit</span>
          </button>
        )}
        {!readOnly && subTab === 'finance' && (
          <button
            type="button"
            onClick={onAddTransaction}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Catat Transaksi Unit</span>
          </button>
        )}
        {!readOnly && (subTab === 'members' || subTab === 'structure') && (
          <button
            type="button"
            onClick={() => onAddMember(isYayasanAdmin ? undefined : 'Koordinator / Bidang')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isYayasanAdmin ? 'Tambah Posisi / SDM Unit' : 'Tambah Jabatan dari Guru'}</span>
          </button>
        )}
      </div>

      {/* Sub-tab Content */}
      {subTab === 'programs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {programs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">Belum ada program pada unit ini</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Mulai tambahkan rencana atau program kerja berjalan untuk {unit.name}.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={onAddProgram}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
                >
                  Buat Program Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {programs.map((prog) => (
                <div key={prog.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-3">
                      <ProgramStatusText status={prog.status} />
                      <span className="text-xs text-slate-500">
                        Koordinator: {prog.coordinator} · Tenggat {formatDateID(prog.deadline)}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{prog.title}</h3>
                    {prog.summary && (
                      <p className="text-sm text-slate-600 leading-relaxed">{prog.summary}</p>
                    )}
                    <p className="text-xs text-slate-500 font-mono tabular-nums pt-1">
                      Target: {formatNumberID(prog.targetBeneficiaries)} jiwa · Anggaran:{' '}
                      {formatIDR(prog.budgetUsed)} / {formatIDR(prog.budgetAllocated)}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                    <div className="w-48">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-500">Progres</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {prog.progress}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={prog.progress}
                        disabled={readOnly}
                        aria-label={`Ubah progres ${prog.title}`}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const nextStatus: ProgramStatus =
                            val === 100 ? 'Selesai' : val === 0 ? 'Perencanaan' : 'Berjalan';
                          void onUpdateProgram(prog.id, { progress: val, status: nextStatus });
                        }}
                        className="w-full accent-emerald-800 cursor-pointer disabled:cursor-default"
                      />
                    </div>

                    {!readOnly && (
                      <>
                        <select
                          value={prog.status}
                          aria-label={`Ubah status ${prog.title}`}
                          onChange={(e) => {
                            const status = e.target.value as ProgramStatus;
                            const progress = status === 'Selesai' ? 100 : prog.progress;
                            void onUpdateProgram(prog.id, { status, progress });
                          }}
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
                        >
                          <option value="Perencanaan">Perencanaan</option>
                          <option value="Berjalan">Berjalan</option>
                          <option value="Selesai">Selesai</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => onDeleteProgram(prog.id)}
                          className="p-2 text-slate-400 hover:text-rose-700 rounded-lg transition-colors self-start sm:self-center"
                          aria-label={`Hapus program ${prog.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!readOnly && subTab === 'finance' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {transactions.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">Belum ada transaksi keuangan unit</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Catat pemasukan donasi atau pengeluaran operasional untuk {unit.name}.
              </p>
              <button
                type="button"
                onClick={onAddTransaction}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
              >
                Catat Transaksi Pertama
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                    <th className="py-3 px-4">Tanggal & Ref</th>
                    <th className="py-3 px-4">Pos Anggaran & Keterangan</th>
                    <th className="py-3 px-4">Jenis</th>
                    <th className="py-3 px-4 text-right">Nominal</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-900 font-mono tabular-nums">
                          {formatDateID(tx.date)}
                        </p>
                        <p className="text-xs text-slate-400 font-mono">{tx.referenceCode}</p>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'structure' && (
        <UnitStructureChart
          unit={unit}
          members={members}
          editable={!readOnly}
          canManageLeadership={isYayasanAdmin && !readOnly}
          onAddPosition={(level) => onAddMember(level)}
          onEditMember={(id) => {
            const target = members.find((m) => m.id === id);
            if (target) onEditMember(target);
          }}
          onDeleteMember={onDeleteMember}
        />
      )}

      {subTab === 'teachers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {teachers.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                Belum ada data pendidik &amp; tendik di unit ini
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Tambahkan pendidik (guru/ustadz) atau tenaga kependidikan (TU/staf) di {unit.name}{' '}
                agar dapat disusun menjadi struktur unit atau diberi jabatan tambahan.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={onAddTeacher}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
                >
                  Tambah PTK Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                    <th className="py-3 px-4">Nama PTK &amp; NIP</th>
                    <th className="py-3 px-4">Bidang Ajar / Tugas</th>
                    <th className="py-3 px-4">Jabatan di Struktur Unit</th>
                    {!readOnly && <th className="py-3 px-4 text-right">Penugasan &amp; Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {teachers.map((teacher) => {
                    const positions = members.filter(
                      (m) =>
                        m.teacherId === teacher.id ||
                        m.fullName.trim().toLowerCase() === teacher.fullName.trim().toLowerCase()
                    );
                    return (
                      <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors align-top">
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{teacher.fullName}</p>
                          <p className="text-xs font-mono text-slate-500 mt-0.5">
                            {teacher.nip}
                            {teacher.education ? ` · ${teacher.education}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          <p className="font-medium text-slate-800">{teacher.subject}</p>
                          <p className="text-slate-500 font-mono mt-0.5">{teacher.phone || '-'}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {positions.length === 0 ? (
                            <span className="text-slate-400 italic">Belum ada jabatan struktural</span>
                          ) : (
                            <div className="space-y-1">
                              {positions.map((pos) => (
                                <p key={pos.id} className="text-slate-800">
                                  • <span className="font-medium">{pos.role}</span>{' '}
                                  <span className="text-slate-400">
                                    ({pos.structureLevel || 'Koordinator / Bidang'})
                                  </span>
                                </p>
                              ))}
                            </div>
                          )}
                        </td>
                        {!readOnly && (
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onAssignTeacherRole(teacher)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Tambah Jabatan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditTeacher(teacher)}
                                className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors"
                                aria-label={`Ubah guru ${teacher.fullName}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTeacher(teacher.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                                aria-label={`Hapus guru ${teacher.fullName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'members' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {members.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">Belum ada SDM terdaftar di unit ini</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Tambahkan pengurus, tenaga pendidik, pembina, atau pelaksana yang bertugas di unit ini.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onAddMember(isYayasanAdmin ? undefined : 'Koordinator / Bidang')}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
                >
                  Tambah SDM Unit
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                    <th className="py-3 px-4">Nama Lengkap</th>
                    <th className="py-3 px-4">Tingkat &amp; Jabatan</th>
                    <th className="py-3 px-4">Kontak</th>
                    <th className="py-3 px-4 text-right">Bergabung</th>
                    {!readOnly && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {members.map((m) => {
                    const isYayasanLevel =
                      m.structureLevel === 'Kepala Unit' ||
                      m.structureLevel === 'Pengurus Unit' ||
                      m.structureLevel === 'Wakil / Sekretaris';
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-medium text-slate-900">{m.fullName}</td>
                        <td className="py-3 px-4">
                          <p className="text-sm text-slate-800">{m.role}</p>
                          <p className="text-xs text-slate-500">
                            {m.structureLevel || 'Koordinator / Bidang'} · {m.division}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <p>{m.email || '-'}</p>
                          <p className="font-mono text-slate-500 mt-0.5">{m.phone || '-'}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {m.joinedYear}
                        </td>
                        {!readOnly && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {!isYayasanAdmin && isYayasanLevel ? (
                              <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded">
                                Ditetapkan Yayasan
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditMember(m)}
                                  className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors"
                                  aria-label={`Ubah SDM ${m.fullName}`}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteMember(m.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                                  aria-label={`Hapus SDM ${m.fullName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
