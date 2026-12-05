import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { RegionItem, RegionSelection } from '../types/foundation';

interface RegionSelectorProps {
  value: RegionSelection;
  onChange: (next: RegionSelection) => void;
  maxLevel?: 'district' | 'village';
  showAddressDetail?: boolean;
  required?: boolean;
  addressDetailPlaceholder?: string;
}

export function RegionSelector({
  value,
  onChange,
  maxLevel = 'village',
  showAddressDetail = true,
  required = false,
  addressDetailPlaceholder = 'Nama jalan, nomor rumah, dusun, RT/RW...',
}: RegionSelectorProps) {
  const [provinces, setProvinces] = useState<RegionItem[]>([]);
  const [regencies, setRegencies] = useState<RegionItem[]>([]);
  const [districts, setDistricts] = useState<RegionItem[]>([]);
  const [villages, setVillages] = useState<RegionItem[]>([]);

  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingRegencies, setLoadingRegencies] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingVillages, setLoadingVillages] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingProvinces(true);
    api
      .getProvinces()
      .then((items) => {
        if (active) setProvinces(items);
      })
      .catch(() => {
        if (active) setProvinces([]);
      })
      .finally(() => {
        if (active) setLoadingProvinces(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!value.provinceCode) {
      setRegencies([]);
      return;
    }
    let active = true;
    setLoadingRegencies(true);
    api
      .getRegencies(value.provinceCode)
      .then((items) => {
        if (active) setRegencies(items);
      })
      .catch(() => {
        if (active) setRegencies([]);
      })
      .finally(() => {
        if (active) setLoadingRegencies(false);
      });
    return () => {
      active = false;
    };
  }, [value.provinceCode]);

  useEffect(() => {
    if (!value.regencyCode) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingDistricts(true);
    api
      .getDistricts(value.regencyCode)
      .then((items) => {
        if (active) setDistricts(items);
      })
      .catch(() => {
        if (active) setDistricts([]);
      })
      .finally(() => {
        if (active) setLoadingDistricts(false);
      });
    return () => {
      active = false;
    };
  }, [value.regencyCode]);

  useEffect(() => {
    if (maxLevel !== 'village' || !value.districtCode) {
      setVillages([]);
      return;
    }
    let active = true;
    setLoadingVillages(true);
    api
      .getVillages(value.districtCode)
      .then((items) => {
        if (active) setVillages(items);
      })
      .catch(() => {
        if (active) setVillages([]);
      })
      .finally(() => {
        if (active) setLoadingVillages(false);
      });
    return () => {
      active = false;
    };
  }, [value.districtCode, maxLevel]);

  const selectCls =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 disabled:bg-slate-100 disabled:text-slate-400';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Provinsi {required && <span className="text-rose-600">*</span>}
          </label>
          <select
            value={value.provinceCode}
            disabled={loadingProvinces}
            onChange={(e) => {
              const code = e.target.value;
              const match = provinces.find((p) => p.code === code);
              onChange({
                provinceCode: code,
                provinceName: match?.name || '',
                regencyCode: '',
                regencyName: '',
                districtCode: '',
                districtName: '',
                villageCode: '',
                villageName: '',
                addressDetail: value.addressDetail,
              });
            }}
            className={selectCls}
            required={required}
          >
            <option value="">
              {loadingProvinces ? 'Memuat daftar provinsi...' : '-- Pilih Provinsi --'}
            </option>
            {provinces.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Kabupaten / Kota {required && <span className="text-rose-600">*</span>}
          </label>
          <select
            value={value.regencyCode}
            disabled={!value.provinceCode || loadingRegencies}
            onChange={(e) => {
              const code = e.target.value;
              const match = regencies.find((r) => r.code === code);
              onChange({
                ...value,
                regencyCode: code,
                regencyName: match?.name || '',
                districtCode: '',
                districtName: '',
                villageCode: '',
                villageName: '',
              });
            }}
            className={selectCls}
            required={required}
          >
            <option value="">
              {!value.provinceCode
                ? '-- Pilih Provinsi Dulu --'
                : loadingRegencies
                  ? 'Memuat kabupaten/kota...'
                  : '-- Pilih Kabupaten / Kota --'}
            </option>
            {regencies.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Kecamatan {required && <span className="text-rose-600">*</span>}
          </label>
          <select
            value={value.districtCode}
            disabled={!value.regencyCode || loadingDistricts}
            onChange={(e) => {
              const code = e.target.value;
              const match = districts.find((d) => d.code === code);
              onChange({
                ...value,
                districtCode: code,
                districtName: match?.name || '',
                villageCode: '',
                villageName: '',
              });
            }}
            className={selectCls}
            required={required}
          >
            <option value="">
              {!value.regencyCode
                ? '-- Pilih Kabupaten/Kota Dulu --'
                : loadingDistricts
                  ? 'Memuat kecamatan...'
                  : '-- Pilih Kecamatan --'}
            </option>
            {districts.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {maxLevel === 'village' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Desa / Kelurahan {required && <span className="text-rose-600">*</span>}
            </label>
            <select
              value={value.villageCode}
              disabled={!value.districtCode || loadingVillages}
              onChange={(e) => {
                const code = e.target.value;
                const match = villages.find((v) => v.code === code);
                onChange({
                  ...value,
                  villageCode: code,
                  villageName: match?.name || '',
                });
              }}
              className={selectCls}
              required={required}
            >
              <option value="">
                {!value.districtCode
                  ? '-- Pilih Kecamatan Dulu --'
                  : loadingVillages
                    ? 'Memuat desa/kelurahan...'
                    : '-- Pilih Desa / Kelurahan --'}
              </option>
              {villages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {showAddressDetail && (
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Detail Alamat (Jalan / Dusun / RT / RW) {required && <span className="text-rose-600">*</span>}
          </label>
          <textarea
            rows={2}
            value={value.addressDetail || ''}
            onChange={(e) =>
              onChange({
                ...value,
                addressDetail: e.target.value,
              })
            }
            placeholder={addressDetailPlaceholder}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
            required={required}
          />
        </div>
      )}
    </div>
  );
}
