import { useMemo, useState } from 'react';
import { CheckCircle2, Download, Info, Printer, X } from 'lucide-react';
import { FoundationLogo } from './FoundationLogo';
import { downloadAcademicCalendarPdf } from '../lib/pdfExport';
import { triggerPrintWithFeedback } from '../lib/printHelper';
import type {
  AcademicCalendarEvent,
  AcademicEventType,
  AcademicYearRecord,
  FoundationInfo,
  FoundationUnit,
} from '../types/foundation';

interface AcademicCalendarPrintSheetProps {
  foundation: FoundationInfo;
  unit: FoundationUnit;
  academicYear: AcademicYearRecord | null;
  events: AcademicCalendarEvent[];
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_DAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const EVENT_PRIORITY: Record<AcademicEventType, number> = {
  'Hari Libur': 5,
  'Pembagian Rapor': 4,
  'Ujian & Asesmen': 3,
  'Kegiatan Diniyah': 2,
  'KBM Efektif': 1,
};

const EVENT_CELL_STYLE: Record<AcademicEventType, string> = {
  'Hari Libur': 'bg-rose-100 text-rose-900 border-rose-300 font-semibold',
  'Pembagian Rapor': 'bg-sky-100 text-sky-900 border-sky-300 font-semibold',
  'Ujian & Asesmen': 'bg-amber-100 text-amber-950 border-amber-300 font-semibold',
  'Kegiatan Diniyah': 'bg-indigo-100 text-indigo-900 border-indigo-300 font-semibold',
  'KBM Efektif': 'bg-emerald-100 text-emerald-900 border-emerald-300 font-semibold',
};

const EVENT_BADGE_STYLE: Record<AcademicEventType, string> = {
  'Hari Libur': 'bg-rose-50 text-rose-800 border-rose-200',
  'Pembagian Rapor': 'bg-sky-50 text-sky-800 border-sky-200',
  'Ujian & Asesmen': 'bg-amber-50 text-amber-900 border-amber-200',
  'Kegiatan Diniyah': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'KBM Efektif': 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const LEGEND_ITEMS: Array<{ type: AcademicEventType; label: string; swatchClass: string }> = [
  { type: 'KBM Efektif', label: 'KBM Efektif / Awal Masuk', swatchClass: 'bg-emerald-200 border-emerald-400' },
  { type: 'Ujian & Asesmen', label: 'Ujian & Asesmen (PTS/PAS)', swatchClass: 'bg-amber-200 border-amber-400' },
  { type: 'Pembagian Rapor', label: 'Pembagian Rapor', swatchClass: 'bg-sky-200 border-sky-400' },
  { type: 'Kegiatan Diniyah', label: 'Kegiatan Diniyah / Madrasah', swatchClass: 'bg-indigo-200 border-indigo-400' },
  { type: 'Hari Libur', label: 'Hari Libur / Ahad', swatchClass: 'bg-rose-200 border-rose-400' },
];

function parseIsoDate(dateStr: string): Date | null {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatTanggalIndo(dateStr: string): string {
  const dt = parseIsoDate(dateStr);
  if (!dt) return dateStr;
  return `${dt.getDate()} ${MONTH_NAMES_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

interface MonthSpec {
  year: number;
  monthIndex: number; // 0-11
  label: string;
}

function buildMonthsList(
  academicYear: AcademicYearRecord | null,
  events: AcademicCalendarEvent[]
): MonthSpec[] {
  let start: Date | null = academicYear ? parseIsoDate(academicYear.startDate) : null;
  let end: Date | null = academicYear ? parseIsoDate(academicYear.endDate) : null;

  if ((!start || !end) && events.length > 0) {
    const sortedStarts = events.map((e) => e.startDate).sort();
    const sortedEnds = events.map((e) => e.endDate || e.startDate).sort();
    start = parseIsoDate(sortedStarts[0]);
    end = parseIsoDate(sortedEnds[sortedEnds.length - 1]);
  }

  if (!start || !end) {
    const now = new Date();
    const y = now.getFullYear();
    // Default semester Ganjil Jul-Dec if Jul+, else Jan-Jun
    if (now.getMonth() >= 6) {
      start = new Date(y, 6, 1);
      end = new Date(y, 11, 31);
    } else {
      start = new Date(y, 0, 1);
      end = new Date(y, 5, 30);
    }
  }

  // Ensure events outside year bounds are still visible if there are events in nearby months
  for (const ev of events) {
    const evStart = parseIsoDate(ev.startDate);
    const evEnd = parseIsoDate(ev.endDate || ev.startDate);
    if (evStart && evStart < start) start = evStart;
    if (evEnd && evEnd > end) end = evEnd;
  }

  const list: MonthSpec[] = [];
  let cursorYear = start.getFullYear();
  let cursorMonth = start.getMonth();
  const endYear = end.getFullYear();
  const endMonth = end.getMonth();

  let guard = 0;
  while ((cursorYear < endYear || (cursorYear === endYear && cursorMonth <= endMonth)) && guard < 12) {
    list.push({
      year: cursorYear,
      monthIndex: cursorMonth,
      label: `${MONTH_NAMES_ID[cursorMonth]} ${cursorYear}`,
    });
    cursorMonth += 1;
    if (cursorMonth > 11) {
      cursorMonth = 0;
      cursorYear += 1;
    }
    guard += 1;
  }

  return list;
}

export function AcademicCalendarPrintSheet({
  foundation,
  unit,
  academicYear,
  events,
}: AcademicCalendarPrintSheetProps) {
  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [events]
  );

  const months = useMemo(
    () => buildMonthsList(academicYear, sortedEvents),
    [academicYear, sortedEvents]
  );

  const dateEventMap = useMemo(() => {
    const map = new Map<string, AcademicCalendarEvent[]>();
    for (const ev of sortedEvents) {
      const start = parseIsoDate(ev.startDate);
      const end = parseIsoDate(ev.endDate || ev.startDate) || start;
      if (!start || !end) continue;
      const cur = new Date(start.getTime());
      let guard = 0;
      while (cur <= end && guard < 366) {
        const key = toIsoDate(cur.getFullYear(), cur.getMonth(), cur.getDate());
        const existing = map.get(key) || [];
        existing.push(ev);
        map.set(key, existing);
        cur.setDate(cur.getDate() + 1);
        guard += 1;
      }
    }
    return map;
  }, [sortedEvents]);

  const examCount = sortedEvents.filter((e) => e.eventType === 'Ujian & Asesmen').length;
  const holidayCount = sortedEvents.filter((e) => e.eventType === 'Hari Libur').length;
  const printedDateLabel = formatTanggalIndo(new Date().toISOString().slice(0, 10));

  return (
    <div id="kaldik-print-sheet" className="bg-white text-slate-900 p-6 sm:p-8 print:p-0">
      {/* Kop Surat Resmi Yayasan & Satuan Pendidikan */}
      <header className="border-b-[3px] border-double border-emerald-900 pb-4 mb-5 flex items-center gap-4">
        <FoundationLogo src={foundation.logoUrl} alt={foundation.name} size="lg" />
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
            {foundation.name}
          </p>
          <h1
            className="text-xl font-bold text-slate-900 leading-tight mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {unit.name}
          </h1>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {unit.unitType || unit.category} · {unit.location}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Sekretariat: {foundation.headquarters} · Telp: {foundation.phone} · Email: {foundation.email}
          </p>
        </div>
        <div className="hidden sm:block text-right shrink-0">
          <span className="inline-block px-2.5 py-1 text-[10px] font-mono font-semibold border border-emerald-800 text-emerald-900 rounded">
            {unit.code}
          </span>
        </div>
      </header>

      {/* Judul Dokumen Kalender Pendidikan */}
      <div className="text-center mb-5">
        <h2
          className="text-lg font-bold uppercase tracking-wider text-slate-900"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          KALENDER PENDIDIKAN
        </h2>
        <p className="text-xs font-medium text-slate-700 mt-0.5">
          {academicYear
            ? `Tahun Ajaran ${academicYear.yearLabel} · Semester ${academicYear.semester} (${academicYear.curriculumFramework})`
            : 'Seluruh Periode Tahun Ajaran Tercatat'}
        </p>
        {academicYear && (
          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
            Masa Efektif: {formatTanggalIndo(academicYear.startDate)} s.d.{' '}
            {formatTanggalIndo(academicYear.endDate)}
          </p>
        )}
      </div>

      {/* Ringkasan Singkat */}
      <div className="grid grid-cols-4 gap-2.5 mb-5 text-center">
        <div className="border border-stone-300 rounded-lg py-2 px-2 bg-[#fbf9f4]">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">Cakupan Bulan</p>
          <p className="text-sm font-bold font-mono text-slate-900 mt-0.5">{months.length} Bulan</p>
        </div>
        <div className="border border-stone-300 rounded-lg py-2 px-2 bg-[#fbf9f4]">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">Total Agenda</p>
          <p className="text-sm font-bold font-mono text-slate-900 mt-0.5">
            {sortedEvents.length} Kegiatan
          </p>
        </div>
        <div className="border border-stone-300 rounded-lg py-2 px-2 bg-[#fbf9f4]">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">Agenda Ujian</p>
          <p className="text-sm font-bold font-mono text-amber-800 mt-0.5">{examCount} Periode</p>
        </div>
        <div className="border border-stone-300 rounded-lg py-2 px-2 bg-[#fbf9f4]">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">Hari Libur</p>
          <p className="text-sm font-bold font-mono text-rose-700 mt-0.5">{holidayCount} Agenda</p>
        </div>
      </div>

      {/* Matriks Kalender Bulanan */}
      <section className="mb-5">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 gap-3">
          {months.map((m) => {
            const daysInMonth = new Date(m.year, m.monthIndex + 1, 0).getDate();
            // Convert JS getDay() (0=Sun..6=Sat) to Monday-first (0=Mon..6=Sun)
            const firstWeekdayJs = new Date(m.year, m.monthIndex, 1).getDay();
            const leadingEmpty = (firstWeekdayJs + 6) % 7;

            const cells: Array<{ day: number | null; weekdayIdx: number }> = [];
            for (let i = 0; i < leadingEmpty; i += 1) {
              cells.push({ day: null, weekdayIdx: i });
            }
            for (let d = 1; d <= daysInMonth; d += 1) {
              cells.push({ day: d, weekdayIdx: (leadingEmpty + d - 1) % 7 });
            }
            while (cells.length % 7 !== 0) {
              cells.push({ day: null, weekdayIdx: cells.length % 7 });
            }

            return (
              <div
                key={`${m.year}-${m.monthIndex}`}
                className="kaldik-avoid-break border border-stone-300 rounded-lg overflow-hidden bg-white"
              >
                <div className="bg-emerald-900 text-white px-2.5 py-1.5 text-center">
                  <p className="text-xs font-semibold tracking-wide">{m.label}</p>
                </div>
                <table className="w-full border-collapse text-center table-fixed">
                  <thead>
                    <tr className="bg-stone-100 border-b border-stone-200 text-[10px] font-semibold">
                      {SHORT_DAYS_ID.map((dayName, idx) => (
                        <th
                          key={dayName}
                          className={`py-1 ${idx === 6 ? 'text-rose-700' : 'text-slate-600'}`}
                        >
                          {dayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-[11px] font-mono tabular-nums">
                    {Array.from({ length: cells.length / 7 }).map((_, rowIdx) => (
                      <tr key={rowIdx} className="border-b last:border-b-0 border-stone-100">
                        {cells.slice(rowIdx * 7, rowIdx * 7 + 7).map((cell, colIdx) => {
                          if (!cell.day) {
                            return <td key={colIdx} className="py-1 bg-stone-50/40" />;
                          }
                          const iso = toIsoDate(m.year, m.monthIndex, cell.day);
                          const dayEvents = dateEventMap.get(iso) || [];
                          const topEvent =
                            dayEvents.length > 0
                              ? [...dayEvents].sort(
                                  (a, b) =>
                                    EVENT_PRIORITY[b.eventType] - EVENT_PRIORITY[a.eventType]
                                )[0]
                              : null;
                          const isSunday = cell.weekdayIdx === 6;

                          return (
                            <td
                              key={colIdx}
                              title={
                                dayEvents.length > 0
                                  ? dayEvents.map((e) => `${e.eventType}: ${e.title}`).join('\n')
                                  : undefined
                              }
                              className={`py-1 border-r last:border-r-0 border-stone-100 ${
                                topEvent
                                  ? EVENT_CELL_STYLE[topEvent.eventType]
                                  : isSunday
                                    ? 'text-rose-600 bg-rose-50/40 font-medium'
                                    : 'text-slate-700'
                              }`}
                            >
                              {cell.day}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </section>

      {/* Legenda Keterangan Warna */}
      <section className="kaldik-avoid-break border border-stone-300 rounded-lg p-3 mb-5 bg-[#fbf9f4]">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 mb-2">
          Keterangan Warna Kalender Pendidikan
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.type} className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
              <span className={`w-3.5 h-3.5 rounded border ${item.swatchClass}`} />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Daftar Agenda & Uraian Kegiatan */}
      <section className="mb-6">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">
          Rincian Agenda Kalender Pendidikan
        </h3>
        {sortedEvents.length === 0 ? (
          <p className="text-xs text-slate-500 border border-stone-200 rounded-lg p-4 text-center">
            Belum ada agenda akademik yang dicatat pada periode ini.
          </p>
        ) : (
          <table className="w-full text-left border-collapse border border-stone-300 text-xs">
            <thead>
              <tr className="bg-stone-100 border-b border-stone-300 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-2 px-2.5 border-r border-stone-300 w-9 text-center">No</th>
                <th className="py-2 px-2.5 border-r border-stone-300 w-44">Tanggal Pelaksanaan</th>
                <th className="py-2 px-2.5 border-r border-stone-300">Uraian Kegiatan</th>
                <th className="py-2 px-2.5 border-r border-stone-300 w-36">Kategori</th>
                <th className="py-2 px-2.5">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {sortedEvents.map((ev, index) => (
                <tr key={ev.id} className="kaldik-avoid-break">
                  <td className="py-2 px-2.5 border-r border-stone-200 text-center font-mono text-slate-600">
                    {index + 1}
                  </td>
                  <td className="py-2 px-2.5 border-r border-stone-200 font-mono text-[11px] text-slate-800 whitespace-nowrap">
                    {ev.startDate === ev.endDate
                      ? formatTanggalIndo(ev.startDate)
                      : `${formatTanggalIndo(ev.startDate)} – ${formatTanggalIndo(ev.endDate)}`}
                  </td>
                  <td className="py-2 px-2.5 border-r border-stone-200 font-semibold text-slate-900">
                    {ev.title}
                  </td>
                  <td className="py-2 px-2.5 border-r border-stone-200 whitespace-nowrap">
                    <span
                      className={`inline-block px-1.5 py-0.5 text-[10px] font-medium rounded border ${
                        EVENT_BADGE_STYLE[ev.eventType]
                      }`}
                    >
                      {ev.eventType}
                    </span>
                  </td>
                  <td className="py-2 px-2.5 text-slate-600">{ev.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Blok Pengesahan / Tanda Tangan */}
      <footer className="kaldik-avoid-break grid grid-cols-2 gap-8 pt-4 text-xs text-slate-800">
        <div>
          <p className="text-slate-500">Mengetahui,</p>
          <p className="font-semibold">Ketua {foundation.name}</p>
          <div className="h-16" />
          <p className="font-semibold underline underline-offset-4">{foundation.chairperson}</p>
        </div>
        <div className="text-right">
          <p className="text-slate-500">Ditetapkan pada {printedDateLabel}</p>
          <p className="font-semibold">Kepala {unit.name}</p>
          <div className="h-16" />
          <p className="font-semibold underline underline-offset-4">{unit.headName}</p>
        </div>
      </footer>
    </div>
  );
}

interface AcademicCalendarPrintModalProps extends AcademicCalendarPrintSheetProps {
  onClose: () => void;
}

export function AcademicCalendarPrintModal({
  foundation,
  unit,
  academicYear,
  events,
  onClose,
}: AcademicCalendarPrintModalProps) {
  const [savingPdf, setSavingPdf] = useState(false);
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);

  const handleSavePdf = async () => {
    setSavingPdf(true);
    setSavedFileName(null);
    setSaveError(null);
    try {
      const fileName = await downloadAcademicCalendarPdf(foundation, unit, academicYear, events);
      setSavedFileName(fileName);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Gagal membuat atau mengunduh PDF kalender akademik.'
      );
    } finally {
      setSavingPdf(false);
    }
  };

  const handlePrint = async () => {
    setPrintBlockedHint(false);
    const ok = await triggerPrintWithFeedback();
    if (!ok) {
      setPrintBlockedHint(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Cetak Kalender Pendidikan"
    >
      <div className="bg-white border border-stone-300 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Preview Modal Action Bar */}
        <div className="px-5 py-3.5 bg-[#fbf9f4] border-b border-stone-200 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Pratinjau Cetak &amp; Simpan Kalender Pendidikan
              </h3>
              <p className="text-xs text-slate-500">
                Format dokumen resmi siap cetak atau simpan langsung sebagai PDF (A4).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingPdf}
                onClick={() => void handleSavePdf()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{savingPdf ? 'Menyimpan PDF...' : 'Simpan PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handlePrint()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          {savedFileName && (
            <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>
                Kalender PDF berhasil disimpan/diunduh: <strong>{savedFileName}</strong>
              </span>
            </div>
          )}

          {saveError && (
            <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {saveError}
            </div>
          )}

          {printBlockedHint && (
            <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-xs text-amber-950">
              <Info className="w-4 h-4 text-amber-800 shrink-0" />
              <span>
                Dialog cetak browser diblokir oleh mode pratinjau/iframe. Gunakan tombol{' '}
                <strong>Simpan PDF</strong> di atas untuk mengunduh file PDF.
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Sheet Preview */}
        <div className="flex-1 overflow-y-auto bg-stone-100 p-4 sm:p-6">
          <div className="max-w-4xl mx-auto border border-stone-300 shadow-sm bg-white rounded-lg overflow-hidden">
            <AcademicCalendarPrintSheet
              foundation={foundation}
              unit={unit}
              academicYear={academicYear}
              events={events}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
