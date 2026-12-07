import { useState } from 'react';
import { CheckCircle2, Download, Info, Printer, X } from 'lucide-react';
import { FoundationLogo } from './FoundationLogo';
import { formatIDR } from '../lib/format';
import { downloadPpdbPaymentReceiptPdf, downloadPpdbRegistrationSlipPdf } from '../lib/pdfExport';
import {
  formatTanggalIndo,
  terbilangIDR,
  type PrintableRegistrationData,
} from '../lib/ppdbPrintHelpers';
import { triggerPrintWithFeedback } from '../lib/printHelper';
import type {
  FoundationInfo,
  FoundationUnit,
  PpdbRegistration,
} from '../types/foundation';

export { terbilangIDR, type PrintableRegistrationData };



interface PpdbRegistrationSlipSheetProps {
  foundation: FoundationInfo;
  data: PrintableRegistrationData;
}

export function PpdbRegistrationSlipSheet({
  foundation,
  data,
}: PpdbRegistrationSlipSheetProps) {
  const isFull = data.kind === 'full';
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
    ? `${reg.father.fullName} · ${reg.father.lifeStatus} · ${reg.father.occupation}`
    : slip?.fatherName || '-';
  const motherSummary = reg?.mother
    ? `${reg.mother.fullName} · ${reg.mother.lifeStatus} · ${reg.mother.occupation}`
    : slip?.motherName || '-';
  const guardianDetail = reg?.guardian
    ? `${reg.guardian.fullName} (${guardianRelation}) · ${reg.guardian.occupation} · ${reg.guardian.monthlyIncome}`
    : `${guardianName} (${guardianRelation})`;

  const treasurerDone = Boolean(reg?.treasurerVerification?.verified);
  const receiptPrinted = Boolean(reg?.treasurerVerification?.receiptPrintedAt);
  const teamDone = Boolean(reg?.teamVerification?.verified);

  return (
    <div className="bg-white text-slate-900 p-6 sm:p-8 space-y-5 text-xs leading-relaxed">
      {/* Kop Yayasan */}
      <header className="pb-4 border-b-2 border-slate-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="sm" />
          <div>
            <p className="text-[10px] uppercase tracking-widest text-emerald-900 font-semibold">
              Panitia Penerimaan Peserta Didik &amp; Santri Baru
            </p>
            <h1
              className="text-lg font-bold text-slate-900 leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {foundation.name}
            </h1>
            <p className="text-[11px] text-slate-600">
              {foundation.headquarters} · Telp {foundation.phone} · {foundation.email}
            </p>
          </div>
        </div>
        <div className="text-right border border-slate-300 rounded-lg px-3 py-2 bg-stone-50 shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">No. Pendaftaran</p>
          <p className="font-mono text-sm font-bold text-slate-900">{registrationNumber}</p>
        </div>
      </header>

      <div className="text-center">
        <h2 className="text-base font-bold uppercase tracking-wider text-slate-900 underline underline-offset-4">
          Bukti Pendaftaran Calon Siswa / Santri Baru
        </h2>
        <p className="text-[11px] text-slate-500 mt-1">
          Tanggal Daftar: {formatTanggalIndo(createdAt)} · Status:{' '}
          <span className="font-semibold text-slate-900">{status}</span>
        </p>
      </div>

      {/* Data Calon Siswa */}
      <section className="border border-slate-300 rounded-lg overflow-hidden">
        <div className="px-4 py-2 bg-stone-100 border-b border-slate-300 font-semibold text-slate-900 uppercase tracking-wider text-[11px]">
          I. Identitas Calon Siswa / Santri &amp; Lembaga Tujuan
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
          <div>
            <span className="text-slate-500">Nama Lengkap:</span>{' '}
            <span className="font-semibold text-slate-900">{fullName}</span>
          </div>
          <div>
            <span className="text-slate-500">Jenis Kelamin:</span>{' '}
            <span className="font-medium text-slate-900">{gender}</span>
          </div>
          <div>
            <span className="text-slate-500">Tempat, Tanggal Lahir:</span>{' '}
            <span className="font-medium text-slate-900">
              {birthPlace}, {birthDate}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Asal Sekolah / TPQ:</span>{' '}
            <span className="font-medium text-slate-900">{previousSchool || '-'}</span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Lembaga Pilihan:</span>{' '}
            <span className="font-semibold text-emerald-950">{unitNames.join(' · ')}</span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Program / Jenjang:</span>{' '}
            <span className="font-medium text-slate-900">{targetProgram || '-'}</span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Alamat Domisili:</span>{' '}
            <span className="font-medium text-slate-900">{address}</span>
          </div>
        </div>
      </section>

      {/* Identitas Orang Tua & Wali */}
      <section className="border border-slate-300 rounded-lg overflow-hidden">
        <div className="px-4 py-2 bg-stone-100 border-b border-slate-300 font-semibold text-slate-900 uppercase tracking-wider text-[11px]">
          II. Identitas Orang Tua &amp; Wali Penanggung Jawab
        </div>
        <div className="p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            <div>
              <span className="text-slate-500 block">Ayah Kandung:</span>
              <span className="font-medium text-slate-900">{fatherSummary}</span>
              {reg?.father && (
                <span className="block text-[11px] text-slate-500">
                  NIK: {reg.father.nik || '-'} · TTL: {reg.father.birthPlace}, {reg.father.birthDate}{' '}
                  · Penghasilan: {reg.father.monthlyIncome}
                </span>
              )}
            </div>
            <div>
              <span className="text-slate-500 block">Ibu Kandung:</span>
              <span className="font-medium text-slate-900">{motherSummary}</span>
              {reg?.mother && (
                <span className="block text-[11px] text-slate-500">
                  NIK: {reg.mother.nik || '-'} · TTL: {reg.mother.birthPlace}, {reg.mother.birthDate}{' '}
                  · Penghasilan: {reg.mother.monthlyIncome}
                </span>
              )}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
            <div>
              <span className="text-slate-500">Wali Aktif:</span>{' '}
              <span className="font-semibold text-slate-900">{guardianDetail}</span>
            </div>
            <div>
              <span className="text-slate-500">No. WhatsApp / Telepon:</span>{' '}
              <span className="font-mono font-semibold text-slate-900">{guardianPhone}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Berkas & Alur Verifikasi */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="border border-slate-300 rounded-lg p-3.5 space-y-1.5">
          <p className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider">
            III. Lampiran Berkas ({documentLabels.length})
          </p>
          {documentLabels.length > 0 ? (
            <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
              {documentLabels.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Belum ada berkas terunggah / diverifikasi langsung.</p>
          )}
        </div>

        <div className="border border-slate-300 rounded-lg p-3.5 space-y-1.5">
          <p className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider">
            IV. Tahapan Verifikasi Unit PPDB
          </p>
          <ol className="space-y-1 text-[11px]">
            <li className="flex items-center justify-between gap-2">
              <span>1. Verifikasi Bendahara PPDB Unit</span>
              <span className="font-semibold">
                {treasurerDone ? '[ Selesai ]' : '[ Menunggu ]'}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>2. Cetak Kwitansi Pembayaran</span>
              <span className="font-semibold">
                {receiptPrinted ? '[ Dicetak ]' : '[ Belum ]'}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>3. Tim Verifikasi PPDB Unit</span>
              <span className="font-semibold">{teamDone ? '[ Selesai ]' : '[ Menunggu ]'}</span>
            </li>
          </ol>
        </div>
      </section>

      {/* Tanda Tangan */}
      <footer className="pt-4 grid grid-cols-2 gap-8 text-xs">
        <div className="text-center">
          <p className="text-slate-600">Orang Tua / Wali Calon Siswa,</p>
          <div className="h-14" />
          <p className="font-semibold underline underline-offset-4">{guardianName}</p>
        </div>
        <div className="text-center">
          <p className="text-slate-600">
            Dicetak pada {formatTanggalIndo(new Date().toISOString())}
          </p>
          <p className="font-semibold">Panitia PPDB {foundation.name}</p>
          <div className="h-12" />
          <p className="text-slate-500">( .................................................. )</p>
        </div>
      </footer>
    </div>
  );
}

interface PpdbRegistrationSlipModalProps extends PpdbRegistrationSlipSheetProps {
  onClose: () => void;
}

export function PpdbRegistrationSlipModal({
  foundation,
  data,
  onClose,
}: PpdbRegistrationSlipModalProps) {
  const [savingPdf, setSavingPdf] = useState(false);
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);

  const handleSavePdf = async () => {
    setSavingPdf(true);
    setSavedFileName(null);
    setSaveError(null);
    try {
      const fileName = await downloadPpdbRegistrationSlipPdf(foundation, data);
      setSavedFileName(fileName);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Gagal membuat atau mengunduh file PDF bukti pendaftaran.'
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
      aria-label="Cetak Bukti Pendaftaran PPDB"
    >
      <div className="bg-white border border-stone-300 rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-[#fbf9f4] border-b border-stone-200 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Pratinjau Cetak &amp; Simpan Bukti Pendaftaran PPDB
              </h3>
              <p className="text-xs text-slate-500">
                Simpan langsung sebagai file PDF atau cetak sebagai bukti pendaftaran resmi.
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
                File PDF berhasil disimpan/diunduh: <strong>{savedFileName}</strong>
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
                Dialog cetak browser diblokir oleh mode pratinjau/iframe. Silakan klik tombol{' '}
                <strong>Simpan PDF</strong> di atas untuk mengunduh dokumen resmi ke perangkat Anda.
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto bg-stone-100 p-4 sm:p-6">
          <div className="max-w-3xl mx-auto border border-stone-300 shadow-sm bg-white rounded-lg overflow-hidden">
            <PpdbRegistrationSlipSheet foundation={foundation} data={data} />
          </div>
        </div>
      </div>
    </div>
  );
}

interface PpdbPaymentReceiptSheetProps {
  foundation: FoundationInfo;
  registration: PpdbRegistration;
  units: FoundationUnit[];
}

export function PpdbPaymentReceiptSheet({
  foundation,
  registration,
  units,
}: PpdbPaymentReceiptSheetProps) {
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

  return (
    <div className="bg-white text-slate-900 p-6 sm:p-8 space-y-5 text-xs leading-relaxed">
      {/* Kop Kwitansi */}
      <header className="pb-4 border-b-2 border-slate-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <FoundationLogo src={foundation.logoUrl} alt={`Logo ${foundation.name}`} size="sm" />
          <div>
            <p className="text-[10px] uppercase tracking-widest text-emerald-900 font-semibold">
              Bendahara PPDB · {unitObj ? unitObj.name : foundation.name}
            </p>
            <h1
              className="text-lg font-bold text-slate-900 leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {foundation.name}
            </h1>
            <p className="text-[11px] text-slate-600">
              {foundation.headquarters} · Telp {foundation.phone}
            </p>
          </div>
        </div>
        <div className="text-right border border-emerald-800 rounded-lg px-3.5 py-2 bg-emerald-50/60 shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-emerald-900 font-semibold">
            No. Kwitansi Resmi
          </p>
          <p className="font-mono text-sm font-bold text-slate-900">
            {tv?.receiptNumber || 'KWT-PPDB-DRAFT'}
          </p>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <h2 className="text-base font-bold uppercase tracking-wider text-slate-900">
          Kwitansi Pembayaran Pendaftaran (PPDB)
        </h2>
        <span className="font-mono text-[11px] text-slate-600">
          No. Pendaftaran: <strong>{registration.registrationNumber}</strong>
        </span>
      </div>

      {/* Isi Kwitansi */}
      <div className="border border-slate-300 rounded-xl p-5 space-y-3 bg-[#fbf9f4]/60">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <span className="sm:col-span-4 text-slate-500">Telah Diterima Dari</span>
          <span className="sm:col-span-8 font-semibold text-slate-900">
            : {registration.guardianName} ({registration.guardianRelation || 'Wali'}) — Wali dari{' '}
            <strong>{registration.fullName}</strong>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <span className="sm:col-span-4 text-slate-500">Lembaga / Unit Tujuan</span>
          <span className="sm:col-span-8 font-medium text-slate-900">
            : {selectedUnitNames.join(', ')}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <span className="sm:col-span-4 text-slate-500">Untuk Pembayaran</span>
          <span className="sm:col-span-8 font-medium text-slate-900">
            : {tv?.paymentDescription || 'Biaya Pendaftaran & Formulir PPDB'} (
            {tv?.paymentMethod || 'Tunai'})
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <span className="sm:col-span-4 text-slate-500">Terbilang</span>
          <span className="sm:col-span-8 italic font-semibold text-emerald-950 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            # {terbilangIDR(amount)} #
          </span>
        </div>
        {tv?.notes && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <span className="sm:col-span-4 text-slate-500">Catatan Bendahara</span>
            <span className="sm:col-span-8 text-slate-700">: {tv.notes}</span>
          </div>
        )}
      </div>

      {/* Box Nominal & Pengesahan */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-block border-2 border-slate-900 bg-stone-100 px-5 py-3 rounded-lg">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
              Jumlah Pembayaran Sah
            </span>
            <span className="text-xl font-mono font-bold text-slate-900 tabular-nums">
              {formatIDR(amount)}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 max-w-md">
            Kwitansi ini diterbitkan setelah verifikasi pembayaran oleh Bendahara PPDB Unit dan
            menjadi dasar pemeriksaan berkas oleh Tim Verifikasi PPDB Unit.
          </p>
        </div>

        <div className="text-center shrink-0 min-w-[220px]">
          <p className="text-slate-600">
            Diverifikasi {tv?.verifiedAt ? formatTanggalIndo(tv.verifiedAt) : '-'}
          </p>
          <p className="font-semibold text-slate-900">
            Bendahara PPDB {unitObj ? unitObj.code : 'Unit'}
          </p>
          <div className="h-14 flex items-center justify-center">
            <span className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest border border-emerald-700 text-emerald-800 rounded">
              LUNAS / TERVERIFIKASI
            </span>
          </div>
          <p className="font-semibold underline underline-offset-4">
            {tv?.verifiedBy || 'Bendahara PPDB Unit'}
          </p>
        </div>
      </div>
    </div>
  );
}

interface PpdbPaymentReceiptModalProps extends PpdbPaymentReceiptSheetProps {
  onClose: () => void;
}

export function PpdbPaymentReceiptModal({
  foundation,
  registration,
  units,
  onClose,
}: PpdbPaymentReceiptModalProps) {
  const [savingPdf, setSavingPdf] = useState(false);
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [printBlockedHint, setPrintBlockedHint] = useState(false);

  const handleSavePdf = async () => {
    setSavingPdf(true);
    setSavedFileName(null);
    setSaveError(null);
    try {
      const fileName = await downloadPpdbPaymentReceiptPdf(foundation, registration, units);
      setSavedFileName(fileName);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Gagal membuat atau mengunduh file PDF kwitansi.'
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
      aria-label="Cetak Kwitansi Pembayaran PPDB"
    >
      <div className="bg-white border border-stone-300 rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-[#fbf9f4] border-b border-stone-200 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Kwitansi Pembayaran PPDB — {registration.treasurerVerification?.receiptNumber}
              </h3>
              <p className="text-xs text-slate-500">
                Status cetak kwitansi sudah tercatat. Setelah dicetak/disimpan, Tim Verifikasi PPDB
                unit dapat melanjutkan verifikasi berkas.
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
                Kwitansi PDF berhasil disimpan/diunduh: <strong>{savedFileName}</strong>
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
                Dialog cetak browser diblokir oleh mode pratinjau/iframe. Silakan klik tombol{' '}
                <strong>Simpan PDF</strong> di atas untuk mengunduh kwitansi resmi.
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto bg-stone-100 p-4 sm:p-6">
          <div className="max-w-3xl mx-auto border border-stone-300 shadow-sm bg-white rounded-lg overflow-hidden">
            <PpdbPaymentReceiptSheet
              foundation={foundation}
              registration={registration}
              units={units}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
