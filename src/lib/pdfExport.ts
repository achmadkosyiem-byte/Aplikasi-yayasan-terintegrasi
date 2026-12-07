import { jsPDF } from 'jspdf';
import { formatIDR } from './format';
import {
  formatTanggalIndo,
  terbilangIDR,
  type PrintableRegistrationData,
} from './ppdbPrintHelpers';
import type {
  AcademicCalendarEvent,
  AcademicYearRecord,
  FoundationInfo,
  FoundationUnit,
  PpdbRegistration,
} from '../types/foundation';

function sanitizeFileSegment(raw: string): string {
  return (raw || 'dokumen')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

async function loadLogoPngDataUrl(logoUrl?: string): Promise<string | null> {
  if (!logoUrl) return null;
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 1200);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const ratio = Math.min(size / (img.width || size), size / (img.height || size));
        const w = (img.width || size) * ratio;
        const h = (img.height || size) * ratio;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = logoUrl;
  });
}

function drawKeyValueRow(
  doc: jsPDF,
  label: string,
  value: string,
  x: number,
  y: number,
  labelWidth: number,
  maxValueWidth: number
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text(label, x, y);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  const lines = doc.splitTextToSize(`: ${value || '-'}`, maxValueWidth) as string[];
  doc.text(lines, x + labelWidth, y);
  return y + Math.max(1, lines.length) * 4.7 + 1.2;
}

function drawSectionHeader(doc: jsPDF, title: string, x: number, y: number, width: number): number {
  doc.setFillColor(245, 245, 244);
  doc.setDrawColor(203, 213, 225);
  doc.rect(x, y, width, 7, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(title.toUpperCase(), x + 3, y + 4.8);
  return y + 11;
}

export async function downloadPpdbRegistrationSlipPdf(
  foundation: FoundationInfo,
  data: PrintableRegistrationData
): Promise<string> {
  const reg = data.kind === 'full' ? data.registration : null;
  const fullUnits = data.kind === 'full' ? data.units : [];
  const slip = data.kind === 'public' ? data.slip : null;

  const registrationNumber = reg ? reg.registrationNumber : slip!.registrationNumber;
  const fullName = reg ? reg.fullName : slip!.fullName;
  const gender = reg ? reg.gender : slip!.gender;
  const birthPlace = reg ? reg.birthPlace : slip!.birthPlace;
  const birthDate = reg ? reg.birthDate : slip!.birthDate;
  const previousSchool = reg ? reg.previousSchool : slip!.previousSchool;
  const targetProgram = reg ? reg.targetProgram : slip!.targetProgram;
  const address = reg ? reg.address : slip!.address;
  const guardianName = reg ? reg.guardianName : slip!.guardianName;
  const guardianRelation = reg ? reg.guardianRelation || 'Wali' : slip!.guardianRelation;
  const guardianPhone = reg ? reg.guardianPhone : slip!.guardianPhone;
  const status = reg ? reg.status : slip!.status;
  const createdAt = reg ? reg.createdAt : slip!.createdAt;

  const unitNames = reg
    ? (Array.isArray(reg.unitIds) && reg.unitIds.length > 0 ? reg.unitIds : [reg.unitId]).map(
        (uid) => fullUnits.find((u) => u.id === uid)?.name || uid
      )
    : slip!.unitNames;

  const documentLabels = reg
    ? (reg.documents || []).map((d) => `${d.docType} (${d.fileName})`)
    : slip!.documentNames;

  const fatherSummary = reg?.father
    ? `${reg.father.fullName} · ${reg.father.lifeStatus} · ${reg.father.occupation} (NIK: ${reg.father.nik || '-'})`
    : slip?.fatherName || '-';
  const motherSummary = reg?.mother
    ? `${reg.mother.fullName} · ${reg.mother.lifeStatus} · ${reg.mother.occupation} (NIK: ${reg.mother.nik || '-'})`
    : slip?.motherName || '-';
  const guardianDetail = reg?.guardian
    ? `${reg.guardian.fullName} (${guardianRelation}) · ${reg.guardian.occupation} · ${reg.guardian.monthlyIncome}`
    : `${guardianName} (${guardianRelation})`;

  const treasurerDone = Boolean(reg?.treasurerVerification?.verified);
  const receiptPrinted = Boolean(reg?.treasurerVerification?.receiptPrintedAt);
  const teamDone = Boolean(reg?.teamVerification?.verified);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  // Header + Logo
  const logoPng = await loadLogoPngDataUrl(foundation.logoUrl);
  let textStartX = margin;
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', margin, y - 1, 15, 15);
    textStartX = margin + 18;
  }

  const boxW = 54;
  const boxX = pageWidth - margin - boxW;
  const headerMaxTextW = Math.max(40, boxX - textStartX - 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text('PANITIA PENERIMAAN PESERTA DIDIK & SANTRI BARU', textStartX, y + 2, {
    maxWidth: headerMaxTextW,
  });

  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  const nameLines = doc.splitTextToSize(foundation.name, headerMaxTextW) as string[];
  doc.text(nameLines.slice(0, 1), textStartX, y + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const subLine = `${foundation.headquarters} · Telp ${foundation.phone}`;
  const subLines = doc.splitTextToSize(subLine, headerMaxTextW) as string[];
  doc.text(subLines.slice(0, 2), textStartX, y + 12.2);

  // Reg Number Box
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(boxX, y - 1, boxW, 15, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('NO. PENDAFTARAN', boxX + boxW - 3, y + 4, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(registrationNumber, boxX + boxW - 3, y + 10.5, { align: 'right' });

  y += subLines.length > 1 ? 21 : 19;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineWidth(0.2);

  // Title
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('BUKTI PENDAFTARAN CALON SISWA / SANTRI BARU', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Tanggal Daftar: ${formatTanggalIndo(createdAt)}   ·   Status: ${status}`, pageWidth / 2, y, {
    align: 'center',
  });

  // Section I
  y += 7;
  y = drawSectionHeader(doc, 'I. Identitas Calon Siswa / Santri & Lembaga Tujuan', margin, y, contentWidth);
  y = drawKeyValueRow(doc, 'Nama Lengkap', fullName, margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'Jenis Kelamin', gender, margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(
    doc,
    'Tempat, Tanggal Lahir',
    `${birthPlace}, ${birthDate}`,
    margin + 2,
    y,
    42,
    contentWidth - 46
  );
  y = drawKeyValueRow(doc, 'Asal Sekolah / TPQ', previousSchool || '-', margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'Lembaga Pilihan', unitNames.join(' · '), margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'Program / Jenjang', targetProgram || '-', margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'Alamat Domisili', address, margin + 2, y, 42, contentWidth - 46);

  // Section II
  y += 3;
  y = drawSectionHeader(doc, 'II. Identitas Orang Tua & Wali Penanggung Jawab', margin, y, contentWidth);
  y = drawKeyValueRow(doc, 'Ayah Kandung', fatherSummary, margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'Ibu Kandung', motherSummary, margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'Wali Aktif', guardianDetail, margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(doc, 'No. WhatsApp / Telp', guardianPhone, margin + 2, y, 42, contentWidth - 46);

  // Section III & IV
  y += 3;
  y = drawSectionHeader(
    doc,
    `III. Lampiran Berkas (${documentLabels.length}) & Tahapan Verifikasi Unit`,
    margin,
    y,
    contentWidth
  );
  const docsText =
    documentLabels.length > 0
      ? documentLabels.map((item, i) => `${i + 1}. ${item}`).join('   |   ')
      : 'Belum ada berkas terunggah / diverifikasi langsung.';
  y = drawKeyValueRow(doc, 'Berkas Terlampir', docsText, margin + 2, y, 42, contentWidth - 46);
  y = drawKeyValueRow(
    doc,
    '1. Verifikasi Bendahara',
    treasurerDone ? 'Selesai' : 'Menunggu',
    margin + 2,
    y,
    42,
    contentWidth - 46
  );
  y = drawKeyValueRow(
    doc,
    '2. Kwitansi Pembayaran',
    receiptPrinted ? 'Sudah Dicetak' : 'Belum Dicetak',
    margin + 2,
    y,
    42,
    contentWidth - 46
  );
  y = drawKeyValueRow(
    doc,
    '3. Tim Verifikasi Unit',
    teamDone ? 'Selesai' : 'Menunggu',
    margin + 2,
    y,
    42,
    contentWidth - 46
  );

  // Signature Block
  if (y > 240) {
    doc.addPage();
    y = 20;
  } else {
    y += 10;
  }
  const leftCenterX = margin + contentWidth * 0.25;
  const rightCenterX = margin + contentWidth * 0.75;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Orang Tua / Wali Calon Siswa,', leftCenterX, y, { align: 'center' });
  doc.text(`Dicetak pada ${formatTanggalIndo(new Date().toISOString())}`, rightCenterX, y, {
    align: 'center',
  });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Panitia PPDB ${foundation.name}`, rightCenterX, y + 4.5, { align: 'center' });

  y += 22;
  doc.text(guardianName, leftCenterX, y, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('( ........................................... )', rightCenterX, y, { align: 'center' });

  const filename = `Bukti-Pendaftaran-${sanitizeFileSegment(registrationNumber)}.pdf`;
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}

export async function downloadPpdbPaymentReceiptPdf(
  foundation: FoundationInfo,
  registration: PpdbRegistration,
  units: FoundationUnit[]
): Promise<string> {
  const tv = registration.treasurerVerification;
  const unitObj =
    units.find((u) => u.id === (tv?.unitId || registration.unitId)) ||
    units.find((u) => u.id === registration.unitId);
  const selectedUnitNames = (
    Array.isArray(registration.unitIds) && registration.unitIds.length > 0
      ? registration.unitIds
      : [registration.unitId]
  ).map((uid) => units.find((u) => u.id === uid)?.name || uid);
  const amount = tv?.paymentAmount ?? 0;
  const receiptNumber = tv?.receiptNumber || 'KWT-PPDB-DRAFT';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const logoPng = await loadLogoPngDataUrl(foundation.logoUrl);
  let textStartX = margin;
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', margin, y - 1, 15, 15);
    textStartX = margin + 18;
  }

  const boxW = 56;
  const boxX = pageWidth - margin - boxW;
  const headerMaxTextW = Math.max(40, boxX - textStartX - 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  const roleHeaderLines = doc.splitTextToSize(
    `BENDAHARA PPDB · ${unitObj ? unitObj.name.toUpperCase() : foundation.name.toUpperCase()}`,
    headerMaxTextW
  ) as string[];
  doc.text(roleHeaderLines.slice(0, 1), textStartX, y + 2);

  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  const nameLines = doc.splitTextToSize(foundation.name, headerMaxTextW) as string[];
  doc.text(nameLines.slice(0, 1), textStartX, y + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const receiptSubLines = doc.splitTextToSize(
    `${foundation.headquarters} · Telp ${foundation.phone}`,
    headerMaxTextW
  ) as string[];
  doc.text(receiptSubLines.slice(0, 2), textStartX, y + 12.2);

  // Receipt Number Box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(6, 95, 70);
  doc.roundedRect(boxX, y - 1, boxW, 15, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('NO. KWITANSI RESMI', boxX + boxW - 3, y + 4, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(receiptNumber, boxX + boxW - 3, y + 10.5, { align: 'right' });

  y += receiptSubLines.length > 1 ? 21 : 19;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineWidth(0.2);

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('KWITANSI PEMBAYARAN PENDAFTARAN (PPDB)', margin, y);
  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.text(`No. Daftar: ${registration.registrationNumber}`, pageWidth - margin, y, {
    align: 'right',
  });

  y += 6;
  doc.setFillColor(251, 249, 244);
  doc.setDrawColor(203, 213, 225);
  const boxTop = y;
  y += 7;
  y = drawKeyValueRow(
    doc,
    'Telah Diterima Dari',
    `${registration.guardianName} (${registration.guardianRelation || 'Wali'}) — Wali dari ${registration.fullName}`,
    margin + 4,
    y,
    42,
    contentWidth - 50
  );
  y = drawKeyValueRow(
    doc,
    'Lembaga / Unit Tujuan',
    selectedUnitNames.join(', '),
    margin + 4,
    y,
    42,
    contentWidth - 50
  );
  y = drawKeyValueRow(
    doc,
    'Untuk Pembayaran',
    `${tv?.paymentDescription || 'Biaya Pendaftaran & Formulir PPDB'} (${tv?.paymentMethod || 'Tunai'})`,
    margin + 4,
    y,
    42,
    contentWidth - 50
  );
  y = drawKeyValueRow(
    doc,
    'Terbilang',
    `# ${terbilangIDR(amount)} #`,
    margin + 4,
    y,
    42,
    contentWidth - 50
  );
  if (tv?.notes) {
    y = drawKeyValueRow(doc, 'Catatan Bendahara', tv.notes, margin + 4, y, 42, contentWidth - 50);
  }
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, boxTop, contentWidth, y - boxTop + 3, 2, 2, 'S');

  y += 10;
  // Nominal box on left
  doc.setFillColor(245, 245, 244);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, 76, 18, 2, 2, 'FD');
  doc.setLineWidth(0.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('JUMLAH PEMBAYARAN SAH', margin + 4, y + 5.5);
  doc.setFont('courier', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatIDR(amount), margin + 4, y + 13);

  // Approval signature on right
  const sigX = pageWidth - margin - 32;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Diverifikasi ${tv?.verifiedAt ? formatTanggalIndo(tv.verifiedAt) : '-'}`, sigX, y + 3, {
    align: 'center',
  });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Bendahara PPDB ${unitObj ? unitObj.code : 'Unit'}`, sigX, y + 7.5, { align: 'center' });

  doc.setDrawColor(6, 95, 70);
  doc.roundedRect(sigX - 20, y + 11, 40, 6.5, 1, 1, 'S');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('LUNAS / TERVERIFIKASI', sigX, y + 15.4, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(tv?.verifiedBy || 'Bendahara PPDB Unit', sigX, y + 25, { align: 'center' });

  const filename = `Kwitansi-PPDB-${sanitizeFileSegment(receiptNumber)}.pdf`;
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}

export async function downloadAcademicCalendarPdf(
  foundation: FoundationInfo,
  unit: FoundationUnit,
  academicYear: AcademicYearRecord | null,
  events: AcademicCalendarEvent[]
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text(foundation.name.toUpperCase(), margin, y);
  y += 5.5;

  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`KALENDER PENDIDIKAN — ${unit.name}`, margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const yearDesc = academicYear
    ? `Tahun Ajaran ${academicYear.yearLabel} (${academicYear.semester})`
    : 'Semua Periode Akademik';
  doc.text(`${yearDesc} · Kepala Unit: ${unit.headName}`, margin, y);

  y += 4;
  doc.setDrawColor(15, 23, 42);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  const sorted = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (sorted.length === 0) {
    doc.setFontSize(9.5);
    doc.text('Belum ada agenda kalender akademik tercatat.', margin, y);
  } else {
    sorted.forEach((ev, idx) => {
      if (y > 268) {
        doc.addPage();
        y = 18;
      }
      const dateStr =
        ev.endDate && ev.endDate !== ev.startDate
          ? `${ev.startDate} s.d. ${ev.endDate}`
          : ev.startDate;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${idx + 1}. ${ev.title}`, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(6, 95, 70);
      doc.text(`${dateStr} · [${ev.eventType}]`, pageWidth - margin, y, { align: 'right' });
      y += 4.5;
      if (ev.notes) {
        doc.setTextColor(82, 82, 91);
        const descLines = doc.splitTextToSize(ev.notes, contentWidth - 4) as string[];
        doc.text(descLines, margin + 4, y);
        y += descLines.length * 4.2 + 2;
      } else {
        y += 2;
      }
    });
  }

  const filename = `Kalender-Pendidikan-${sanitizeFileSegment(unit.code)}-${sanitizeFileSegment(academicYear?.yearLabel || 'Semua')}.pdf`;
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}
