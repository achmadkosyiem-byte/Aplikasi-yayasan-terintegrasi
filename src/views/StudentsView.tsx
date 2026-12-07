import { useEffect, useMemo, useState } from 'react';
import { CreditCard, Download, Edit3, GraduationCap, Plus, Search, Trash2, Users } from 'lucide-react';
import { formatNumberID } from '../lib/format';
import type {
  FoundationUnit,
  ScholarshipStatus,
  StudentRecord,
  StudentStatus,
} from '../types/foundation';

interface StudentsViewProps {
  units: FoundationUnit[];
  allUnitLabels?: FoundationUnit[];
  students: StudentRecord[];
  readOnly?: boolean;
  onAddStudent: () => void;
  onEditStudent: (student: StudentRecord) => void;
  onDeleteStudent: (id: string) => void;
  onSelectUnit: (unitId: string) => void;
  onPrintCards?: (students: StudentRecord[]) => void;
}

function getStudentUnitIds(student: StudentRecord): string[] {
  const list =
    Array.isArray(student.unitIds) && student.unitIds.length > 0
      ? student.unitIds
      : [student.unitId];
  return Array.from(new Set(list.filter(Boolean)));
}

export function StudentsView({
  units,
  allUnitLabels,
  students,
  readOnly = false,
  onAddStudent,
  onEditStudent,
  onDeleteStudent,
  onSelectUnit,
  onPrintCards,
}: StudentsViewProps) {
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [scholarshipFilter, setScholarshipFilter] = useState<'ALL' | ScholarshipStatus>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StudentStatus>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (unitFilter !== 'ALL' && !units.some((u) => u.id === unitFilter)) {
      setUnitFilter('ALL');
    }
  }, [units, unitFilter]);

  const accessibleUnitSet = useMemo(() => new Set(units.map((u) => u.id)), [units]);
  const unitMap = useMemo(() => {
    const source = allUnitLabels && allUnitLabels.length > 0 ? allUnitLabels : units;
    return new Map(source.map((u) => [u.id, u]));
  }, [allUnitLabels, units]);

  const accessibleStudents = useMemo(() => {
    return students.filter((s) =>
      getStudentUnitIds(s).some((uid) => accessibleUnitSet.has(uid))
    );
  }, [students, accessibleUnitSet]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accessibleStudents.filter((s) => {
      const stuUnitIds = getStudentUnitIds(s);
      if (unitFilter !== 'ALL' && !stuUnitIds.includes(unitFilter)) return false;
      if (scholarshipFilter !== 'ALL' && s.scholarshipStatus !== scholarshipFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        const unitNames = stuUnitIds
          .map((uid) => unitMap.get(uid)?.name.toLowerCase() || '')
          .join(' ');
        const match =
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.gradeLevel.toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q) ||
          unitNames.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [accessibleStudents, unitFilter, scholarshipFilter, statusFilter, query, unitMap]);

  const activeCount = accessibleStudents.filter((s) => s.status === 'Aktif').length;
  const fullScholarshipCount = accessibleStudents.filter(
    (s) => s.scholarshipStatus === 'Beasiswa Penuh'
  ).length;
  const partialScholarshipCount = accessibleStudents.filter(
    (s) => s.scholarshipStatus === 'Subsidi Sebagian'
  ).length;
  const regularCount = accessibleStudents.filter(
    (s) => s.scholarshipStatus === 'Reguler'
  ).length;

  const handleExportCSV = () => {
    const headers = [
      'NIS',
      'Nama Lengkap',
      'Unit Kerja',
      'Jenjang / Kelas',
      'Orang Tua / Wali',
      'No. Kontak Wali',
      'Status Beasiswa',
      'Status Siswa',
      'Tahun Masuk',
    ];
    const rows = filtered.map((s) => {
      const unitNames = getStudentUnitIds(s)
        .map((uid) => unitMap.get(uid)?.name ?? uid)
        .join('; ');
      return [
        s.nis,
        `"${s.fullName.replace(/"/g, '""')}"`,
        `"${unitNames.replace(/"/g, '""')}"`,
        `"${s.gradeLevel.replace(/"/g, '""')}"`,
        `"${s.guardianName.replace(/"/g, '""')}"`,
        s.guardianPhone,
        s.scholarshipStatus,
        s.status,
        String(s.enrollmentYear),
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-siswa-yayasan-${new Date().toISOString().slice(0, 10)}.csv`;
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
            Data Siswa & Peserta Didik
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {units.length === 1
              ? `Buku induk siswa terdaftar khusus pada unit ${units[0].name}.`
              : 'Buku induk siswa terdaftar, jenjang pendidikan, data wali, dan status beasiswa per unit.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onPrintCards && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => onPrintCards(filtered)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Cetak Kartu Barcode ({filtered.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh CSV</span>
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={onAddStudent}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Siswa</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Summary KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Siswa Terdaftar</span>
            <GraduationCap className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatNumberID(accessibleStudents.length)} Siswa
          </p>
          <p className="text-xs text-slate-500 mt-1">{activeCount} berstatus aktif belajar</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Penerima Beasiswa Penuh</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xl font-semibold text-emerald-800 mt-1.5 tabular-nums">
            {formatNumberID(fullScholarshipCount)} Siswa
          </p>
          <p className="text-xs text-slate-500 mt-1">Pembebasan penuh biaya sekolah</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500 block">Subsidi Sebagian</span>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatNumberID(partialScholarshipCount)} Siswa
          </p>
          <p className="text-xs text-slate-500 mt-1">Keringanan SPP & seragam</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500 block">Siswa Reguler</span>
          <p className="text-xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatNumberID(regularCount)} Siswa
          </p>
          <p className="text-xs text-slate-500 mt-1">Pembiayaan mandiri keluarga</p>
        </div>
      </section>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari NIS, nama siswa, kelas, atau wali..."
              className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 w-72"
            />
          </div>

          {units.length > 1 && (
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              aria-label="Filter unit siswa"
              className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="ALL">Semua Unit ({units.length})</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={scholarshipFilter}
            onChange={(e) =>
              setScholarshipFilter(e.target.value as 'ALL' | ScholarshipStatus)
            }
            aria-label="Filter beasiswa"
            className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700"
          >
            <option value="ALL">Semua Kategori Biaya</option>
            <option value="Beasiswa Penuh">Beasiswa Penuh</option>
            <option value="Subsidi Sebagian">Subsidi Sebagian</option>
            <option value="Reguler">Reguler</option>
          </select>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['ALL', 'Aktif', 'Lulus', 'Cuti'] as const).map((status) => (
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

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">Tidak ada data siswa ditemukan</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Ubah filter pencarian atau tambahkan data siswa baru ke dalam buku induk.
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={onAddStudent}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors"
              >
                Tambah Siswa Baru
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 font-medium">
                  <th className="py-3 px-4">NIS & Nama Siswa</th>
                  <th className="py-3 px-4">Unit & Jenjang</th>
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  <th className="py-3 px-4">Kategori Biaya</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Angkatan</th>
                  {(!readOnly || onPrintCards) && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((stu) => {
                  const stuUnitIds = getStudentUnitIds(stu);
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{stu.fullName}</p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                          NIS {stu.nis}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-sm text-slate-900">{stu.gradeLevel}</p>
                        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs">
                          {stuUnitIds.map((uid) => {
                            const unitObj = unitMap.get(uid);
                            const label = unitObj ? unitObj.name : uid;
                            const canOpen = accessibleUnitSet.has(uid);
                            return canOpen ? (
                              <button
                                key={uid}
                                type="button"
                                onClick={() => onSelectUnit(uid)}
                                className="text-emerald-800 hover:underline font-medium text-left"
                              >
                                {label}
                              </button>
                            ) : (
                              <span key={uid} className="text-slate-500">
                                {label}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="text-slate-900 font-medium">{stu.guardianName}</p>
                        <p className="font-mono text-slate-500 mt-0.5">{stu.guardianPhone}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span
                          className={`font-medium ${
                            stu.scholarshipStatus === 'Beasiswa Penuh'
                              ? 'text-emerald-800'
                              : stu.scholarshipStatus === 'Subsidi Sebagian'
                              ? 'text-sky-800'
                              : 'text-slate-600'
                          }`}
                        >
                          {stu.scholarshipStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span
                          className={`font-medium ${
                            stu.status === 'Aktif'
                              ? 'text-emerald-800'
                              : stu.status === 'Lulus'
                              ? 'text-slate-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {stu.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {stu.enrollmentYear}
                      </td>
                      {(!readOnly || onPrintCards) && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {onPrintCards && (
                            <button
                              type="button"
                              onClick={() => onPrintCards([stu])}
                              className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors"
                              aria-label={`Kartu barcode ${stu.fullName}`}
                              title="Kartu Identitas Barcode"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                          )}
                          {!readOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditStudent(stu)}
                                className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg transition-colors"
                                aria-label={`Ubah data ${stu.fullName}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteStudent(stu.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg transition-colors"
                                aria-label={`Hapus data ${stu.fullName}`}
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
    </div>
  );
}
