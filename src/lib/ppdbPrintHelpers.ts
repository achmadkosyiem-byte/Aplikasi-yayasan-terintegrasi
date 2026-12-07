import type { FoundationUnit, PpdbRegistration, PublicPpdbSlipSummary } from '../types/foundation';

export type PrintableRegistrationData =
  | { kind: 'full'; registration: PpdbRegistration; units: FoundationUnit[] }
  | { kind: 'public'; slip: PublicPpdbSlipSummary };

export function formatTanggalIndo(isoOrDate: string): string {
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return isoOrDate || '-';
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function terbilangSatuan(n: number): string {
  const kata = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  if (n < 12) return kata[n];
  if (n < 20) return `${kata[n - 10]} Belas`;
  if (n < 100) {
    const puluhan = Math.floor(n / 10);
    const sisa = n % 10;
    return `${kata[puluhan]} Puluh${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
  }
  if (n < 200) {
    const sisa = n - 100;
    return `Seratus${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
  }
  if (n < 1000) {
    const ratusan = Math.floor(n / 100);
    const sisa = n % 100;
    return `${kata[ratusan]} Ratus${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
  }
  if (n < 2000) {
    const sisa = n - 1000;
    return `Seribu${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
  }
  if (n < 1000000) {
    const ribuan = Math.floor(n / 1000);
    const sisa = n % 1000;
    return `${terbilangSatuan(ribuan)} Ribu${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
  }
  if (n < 1000000000) {
    const jutaan = Math.floor(n / 1000000);
    const sisa = n % 1000000;
    return `${terbilangSatuan(jutaan)} Juta${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
  }
  const milyar = Math.floor(n / 1000000000);
  const sisa = n % 1000000000;
  return `${terbilangSatuan(milyar)} Miliar${sisa > 0 ? ' ' + terbilangSatuan(sisa) : ''}`;
}

export function terbilangIDR(amount: number): string {
  const clean = Math.max(0, Math.floor(Number(amount) || 0));
  if (clean === 0) return 'Nol Rupiah (Bebas Biaya / Beasiswa)';
  return `${terbilangSatuan(clean).trim()} Rupiah`;
}
