import fs from 'fs';
import path from 'path';
import type { RegionItem } from '../src/types/foundation';

const WILAYAH_API_BASE = 'https://wilayah.id/api';
const CACHE_FILE = path.resolve(process.cwd(), 'data', 'regions-cache.json');

interface RegionCacheStore {
  provinces?: RegionItem[];
  regencies: Record<string, RegionItem[]>;
  districts: Record<string, RegionItem[]>;
  villages: Record<string, RegionItem[]>;
}

const memoryCache: RegionCacheStore = {
  regencies: {},
  districts: {},
  villages: {},
};

let cacheLoaded = false;

// Offline fallback subset so dropdowns keep working even in air-gapped environments
const FALLBACK_PROVINCES: RegionItem[] = [
  { code: '31', name: 'DKI Jakarta' },
  { code: '32', name: 'Jawa Barat' },
  { code: '33', name: 'Jawa Tengah' },
  { code: '34', name: 'Daerah Istimewa Yogyakarta' },
  { code: '35', name: 'Jawa Timur' },
  { code: '36', name: 'Banten' },
  { code: '11', name: 'Aceh' },
  { code: '12', name: 'Sumatera Utara' },
  { code: '13', name: 'Sumatera Barat' },
  { code: '16', name: 'Sumatera Selatan' },
  { code: '18', name: 'Lampung' },
  { code: '51', name: 'Bali' },
  { code: '52', name: 'Nusa Tenggara Barat' },
  { code: '61', name: 'Kalimantan Barat' },
  { code: '63', name: 'Kalimantan Selatan' },
  { code: '64', name: 'Kalimantan Timur' },
  { code: '73', name: 'Sulawesi Selatan' },
];

const FALLBACK_REGENCIES: Record<string, RegionItem[]> = {
  '31': [
    { code: '31.71', name: 'Kota Administrasi Jakarta Pusat' },
    { code: '31.72', name: 'Kota Administrasi Jakarta Utara' },
    { code: '31.73', name: 'Kota Administrasi Jakarta Barat' },
    { code: '31.74', name: 'Kota Administrasi Jakarta Selatan' },
    { code: '31.75', name: 'Kota Administrasi Jakarta Timur' },
  ],
  '32': [
    { code: '32.01', name: 'Kabupaten Bogor' },
    { code: '32.04', name: 'Kabupaten Bandung' },
    { code: '32.16', name: 'Kabupaten Bekasi' },
    { code: '32.73', name: 'Kota Bandung' },
    { code: '32.76', name: 'Kota Depok' },
  ],
  '33': [
    { code: '33.01', name: 'Kabupaten Cilacap' },
    { code: '33.24', name: 'Kabupaten Kendal' },
    { code: '33.72', name: 'Kota Surakarta' },
    { code: '33.74', name: 'Kota Semarang' },
  ],
  '35': [
    { code: '35.07', name: 'Kabupaten Malang' },
    { code: '35.15', name: 'Kabupaten Sidoarjo' },
    { code: '35.17', name: 'Kabupaten Jombang' },
    { code: '35.25', name: 'Kabupaten Gresik' },
    { code: '35.78', name: 'Kota Surabaya' },
  ],
  '36': [
    { code: '36.03', name: 'Kabupaten Tangerang' },
    { code: '36.71', name: 'Kota Tangerang' },
    { code: '36.74', name: 'Kota Tangerang Selatan' },
  ],
};

const FALLBACK_DISTRICTS: Record<string, RegionItem[]> = {
  '31.74': [
    { code: '31.74.01', name: 'Tebet' },
    { code: '31.74.02', name: 'Setiabudi' },
    { code: '31.74.03', name: 'Mampang Prapatan' },
    { code: '31.74.04', name: 'Pasar Minggu' },
    { code: '31.74.05', name: 'Kebayoran Lama' },
    { code: '31.74.06', name: 'Cilandak' },
    { code: '31.74.07', name: 'Kebayoran Baru' },
    { code: '31.74.08', name: 'Pancoran' },
    { code: '31.74.09', name: 'Jagakarsa' },
    { code: '31.74.10', name: 'Pesanggrahan' },
  ],
  '32.76': [
    { code: '32.76.01', name: 'Pancoran Mas' },
    { code: '32.76.02', name: 'Cimanggis' },
    { code: '32.76.03', name: 'Sawangan' },
    { code: '32.76.04', name: 'Limo' },
    { code: '32.76.05', name: 'Sukmajaya' },
    { code: '32.76.06', name: 'Beji' },
  ],
  '35.17': [
    { code: '35.17.09', name: 'Jombang' },
    { code: '35.17.08', name: 'Diwek' },
    { code: '35.17.10', name: 'Peterongan' },
  ],
};

const FALLBACK_VILLAGES: Record<string, RegionItem[]> = {
  '31.74.03': [
    { code: '31.74.03.1001', name: 'Mampang Prapatan' },
    { code: '31.74.03.1002', name: 'Bangka' },
    { code: '31.74.03.1003', name: 'Pela Mampang' },
    { code: '31.74.03.1004', name: 'Tegal Parang' },
    { code: '31.74.03.1005', name: 'Kuningan Barat' },
  ],
  '31.74.04': [
    { code: '31.74.04.1001', name: 'Pasar Minggu' },
    { code: '31.74.04.1002', name: 'Jati Padang' },
    { code: '31.74.04.1003', name: 'Cilandak Timur' },
    { code: '31.74.04.1004', name: 'Ragunan' },
    { code: '31.74.04.1005', name: 'Pejaten Timur' },
    { code: '31.74.04.1006', name: 'Pejaten Barat' },
    { code: '31.74.04.1007', name: 'Kebagusan' },
  ],
  '32.76.06': [
    { code: '32.76.06.1001', name: 'Beji' },
    { code: '32.76.06.1002', name: 'Kemiri Muka' },
    { code: '32.76.06.1003', name: 'Pondok Cina' },
    { code: '32.76.06.1004', name: 'Kukusan' },
    { code: '32.76.06.1005', name: 'Tanah Baru' },
    { code: '32.76.06.1006', name: 'Beji Timur' },
  ],
};

function loadCacheFromDisk(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8')) as Partial<RegionCacheStore>;
    if (Array.isArray(raw.provinces) && raw.provinces.length > 0) {
      memoryCache.provinces = raw.provinces;
    }
    if (raw.regencies && typeof raw.regencies === 'object') {
      Object.assign(memoryCache.regencies, raw.regencies);
    }
    if (raw.districts && typeof raw.districts === 'object') {
      Object.assign(memoryCache.districts, raw.districts);
    }
    if (raw.villages && typeof raw.villages === 'object') {
      Object.assign(memoryCache.villages, raw.villages);
    }
  } catch {
    // ignore corrupt cache and rebuild lazily
  }
}

function persistCacheToDisk(): void {
  try {
    const dir = path.dirname(CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(memoryCache), 'utf-8');
  } catch {
    // non-fatal
  }
}

async function fetchWilayahEndpoint(relativePath: string): Promise<RegionItem[] | null> {
  try {
    const res = await fetch(`${WILAYAH_API_BASE}/${relativePath}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<{ code?: unknown; name?: unknown }> };
    if (!Array.isArray(json.data)) return null;
    const items = json.data
      .map((item) => ({
        code: String(item.code || '').trim(),
        name: String(item.name || '').trim(),
      }))
      .filter((item) => item.code.length > 0 && item.name.length > 0);
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

export function isValidProvinceCode(code: string): boolean {
  return /^\d{2}$/.test(code);
}

export function isValidRegencyCode(code: string): boolean {
  return /^\d{2}\.\d{2}$/.test(code);
}

export function isValidDistrictCode(code: string): boolean {
  return /^\d{2}\.\d{2}\.\d{2}$/.test(code);
}

export async function getProvinces(): Promise<RegionItem[]> {
  loadCacheFromDisk();
  if (memoryCache.provinces && memoryCache.provinces.length > 0) {
    return memoryCache.provinces;
  }
  const fetched = await fetchWilayahEndpoint('provinces.json');
  if (fetched) {
    memoryCache.provinces = fetched;
    persistCacheToDisk();
    return fetched;
  }
  return FALLBACK_PROVINCES;
}

export async function getRegencies(provinceCode: string): Promise<RegionItem[]> {
  if (!isValidProvinceCode(provinceCode)) return [];
  loadCacheFromDisk();
  if (memoryCache.regencies[provinceCode]?.length) {
    return memoryCache.regencies[provinceCode];
  }
  const fetched = await fetchWilayahEndpoint(`regencies/${provinceCode}.json`);
  if (fetched) {
    memoryCache.regencies[provinceCode] = fetched;
    persistCacheToDisk();
    return fetched;
  }
  return FALLBACK_REGENCIES[provinceCode] || [];
}

export async function getDistricts(regencyCode: string): Promise<RegionItem[]> {
  if (!isValidRegencyCode(regencyCode)) return [];
  loadCacheFromDisk();
  if (memoryCache.districts[regencyCode]?.length) {
    return memoryCache.districts[regencyCode];
  }
  const fetched = await fetchWilayahEndpoint(`districts/${regencyCode}.json`);
  if (fetched) {
    memoryCache.districts[regencyCode] = fetched;
    persistCacheToDisk();
    return fetched;
  }
  return FALLBACK_DISTRICTS[regencyCode] || [];
}

export async function getVillages(districtCode: string): Promise<RegionItem[]> {
  if (!isValidDistrictCode(districtCode)) return [];
  loadCacheFromDisk();
  if (memoryCache.villages[districtCode]?.length) {
    return memoryCache.villages[districtCode];
  }
  const fetched = await fetchWilayahEndpoint(`villages/${districtCode}.json`);
  if (fetched) {
    memoryCache.villages[districtCode] = fetched;
    persistCacheToDisk();
    return fetched;
  }
  return FALLBACK_VILLAGES[districtCode] || [];
}
