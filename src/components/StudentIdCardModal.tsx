import { useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import { CreditCard, Download, Info, Printer, X } from 'lucide-react';
import { triggerPrintWithFeedback } from '../lib/printHelper';
import type { FoundationInfo, FoundationUnit, StudentRecord } from '../types/foundation';
import { FoundationLogo } from './FoundationLogo';

interface StudentBarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
}

export function StudentBarcodeSvg({ value, height = 42, width = 1.65 }: StudentBarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    const code = (value || '').trim();
    if (!el || !code) return;
    try {
      JsBarcode(el, code, {
        format: 'CODE128',
        lineColor: '#0f172a',
        background: '#ffffff',
        width,
        height,
        displayValue: false,
        margin: 4,
      });
    } catch {
      // Fallback safely if unexpected characters exist in NIS
      try {
        JsBarcode(el, code.replace(/[^\x20-\x7E]/g, '') || '000000', {
          format: 'CODE128',
          lineColor: '#0f172a',
          background: '#ffffff',
          width,
          height,
          displayValue: false,
          margin: 4,
        });
      } catch {
        // ignore
      }
    }
  }, [value, height, width]);

  return <svg ref={svgRef} className="max-w-full h-auto mx-auto block" aria-label={`Barcode ${value}`} />;
}

function getStudentUnitNames(student: StudentRecord, unitMap: Map<string, FoundationUnit>): string {
  const ids =
    Array.isArray(student.unitIds) && student.unitIds.length > 0
      ? student.unitIds
      : [student.unitId];
  return Array.from(new Set(ids.filter(Boolean)))
    .map((uid) => unitMap.get(uid)?.name || uid)
    .join(' · ');
}

function createBarcodePngDataUrl(code: string): string | null {
  const clean = (code || '').trim() || '000000';
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, clean, {
      format: 'CODE128',
      lineColor: '#0f172a',
      background: '#ffffff',
      width: 2.2,
      height: 54,
      displayValue: false,
      margin: 6,
    });
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function downloadStudentCardsPdf(
  foundation: FoundationInfo,
  students: StudentRecord[],
  units: FoundationUnit[]
): Promise<void> {
  const unitMap = new Map(units.map((u) => [u.id, u]));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cardW = 88;
  const cardH = 56;
  const marginX = 14;
  const marginY = 14;
  const gapX = 6;
  const gapY = 6;
  const cols = 2;
  const rowsPerPage = 4;
  const perPage = cols * rowsPerPage;

  students.forEach((student, index) => {
    if (index > 0 && index % perPage === 0) {
      doc.addPage();
    }
    const pageIndex = index % perPage;
    const col = pageIndex % cols;
    const row = Math.floor(pageIndex / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    // Outer card border
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    // Emerald header strip
    doc.setFillColor(6, 78, 59);
    doc.roundedRect(x, y, cardW, 11.5, 2.5, 2.5, 'F');
    doc.rect(x, y + 6, cardW, 5.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(foundation.name.slice(0, 38), x + 3.5, y + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text('KARTU IDENTITAS SISWA / SANTRI', x + 3.5, y + 9.2);

    // Student details
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(student.fullName.slice(0, 34), x + 3.5, y + 17.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(6, 95, 70);
    doc.text(`NIS ${student.nis}`, x + 3.5, y + 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    const unitNames = getStudentUnitNames(student, unitMap);
    doc.text(`Unit: ${unitNames}`.slice(0, 44), x + 3.5, y + 26.5);
    doc.text(`Kelas / Jenjang: ${student.gradeLevel || '-'}`.slice(0, 44), x + 3.5, y + 30.2);
    doc.text(`Wali: ${student.guardianName || '-'}`.slice(0, 44), x + 3.5, y + 33.9);

    // Barcode frame
    const barcodeUrl = createBarcodePngDataUrl(student.nis);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x + 3.5, y + 36.2, cardW - 7, 15.5, 1.5, 1.5, 'FD');

    if (barcodeUrl) {
      doc.addImage(barcodeUrl, 'PNG', x + 7, y + 37.2, cardW - 14, 10.5);
    }
    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(student.nis, x + cardW / 2, y + 50.6, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Scan kartu ini ke guru pengajar saat jam pelajaran berlangsung', x + cardW / 2, y + 54.4, {
      align: 'center',
    });
  });

  const fileName =
    students.length === 1
      ? `kartu-siswa-${students[0].nis}.pdf`
      : `kartu-identitas-siswa-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}

interface StudentIdCardSheetProps {
  foundation: FoundationInfo;
  students: StudentRecord[];
  units: FoundationUnit[];
}

export function StudentIdCardSheet({ foundation, students, units }: StudentIdCardSheetProps) {
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  return (
    <div className="bg-white p-4 sm:p-6">
      <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4">
        {students.map((student) => {
          const unitNames = getStudentUnitNames(student, unitMap);
          return (
            <article
              key={student.id}
              className="border border-slate-300 rounded-xl overflow-hidden bg-white break-inside-avoid flex flex-col justify-between"
            >
              {/* Header */}
              <div className="bg-emerald-900 text-white px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="bg-white rounded-md p-0.5 shrink-0">
                    <FoundationLogo
                      src={foundation.logoUrl}
                      alt={`Logo ${foundation.name}`}
                      size="xs"
                    />
                  </div>
                  <div className="min-w-0">
                    <p
                      className="text-xs font-bold leading-tight truncate"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {foundation.name}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-emerald-100 mt-0.5">
                      Kartu Identitas Siswa / Santri
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-emerald-100 tabular-nums shrink-0">
                  {student.enrollmentYear}
                </span>
              </div>

              {/* Body */}
              <div className="px-4 py-3 space-y-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {student.fullName}
                  </h3>
                  <p className="font-mono text-xs font-semibold text-emerald-800 tabular-nums mt-0.5">
                    NIS {student.nis}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  <div className="col-span-2">
                    <dt className="inline text-slate-400">Unit: </dt>
                    <dd className="inline font-medium text-slate-800">{unitNames || '-'}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Kelas: </dt>
                    <dd className="inline font-medium text-slate-800">{student.gradeLevel || '-'}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Wali: </dt>
                    <dd className="inline font-medium text-slate-800">{student.guardianName || '-'}</dd>
                  </div>
                </dl>

                {/* Barcode Zone */}
                <div className="border border-slate-200 rounded-lg px-3 py-2 bg-white text-center">
                  <StudentBarcodeSvg value={student.nis} height={42} width={1.65} />
                  <p className="font-mono text-[11px] font-bold tracking-widest text-slate-900 tabular-nums mt-1">
                    {student.nis}
                  </p>
                </div>
              </div>

              {/* Footer */}
              <div className="px-4 py-1.5 bg-stone-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                <span>Scan kartu ini saat jam pelajaran dimulai</span>
                <span className="font-mono">{student.status}</span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

interface StudentIdCardModalProps {
  foundation: FoundationInfo;
  students: StudentRecord[];
  units: FoundationUnit[];
  onClose: () => void;
}

export function StudentIdCardModal({
  foundation,
  students,
  units,
  onClose,
}: StudentIdCardModalProps) {
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handlePrint = async () => {
    setPrintNotice(null);
    const ok = await triggerPrintWithFeedback();
    if (!ok) {
      setPrintNotice(
        'Dialog cetak browser diblokir di tampilan ini. Gunakan tombol "Unduh PDF Kartu" di samping untuk menyimpan dan mencetak kartu.'
      );
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setPrintNotice(null);
    try {
      await downloadStudentCardsPdf(foundation, students, units);
    } catch {
      setPrintNotice('Gagal membuat file PDF kartu siswa. Silakan coba lagi.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Kartu Identitas Barcode Siswa"
    >
      <div className="bg-white border border-stone-200 rounded-2xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <header className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#fbf9f4]">
          <div className="flex items-center gap-2.5 min-w-0">
            <CreditCard className="w-5 h-5 text-emerald-800 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                {students.length === 1
                  ? `Kartu Identitas Barcode · ${students[0].fullName}`
                  : `Cetak Kartu Identitas Siswa (${students.length} Siswa)`}
              </h2>
              <p className="text-xs text-slate-500">
                Barcode Code 128 otomatis terbaca oleh scanner kamera maupun alat scan barcode USB.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={downloadingPdf || students.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF Kartu'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePrint()}
              disabled={students.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Kartu</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              aria-label="Tutup pratinjau kartu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {printNotice && (
          <div className="mx-5 mt-4 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>{printNotice}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-slate-100/70 p-4">
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
            <StudentIdCardSheet foundation={foundation} students={students} units={units} />
          </div>
        </div>
      </div>
    </div>
  );
}
