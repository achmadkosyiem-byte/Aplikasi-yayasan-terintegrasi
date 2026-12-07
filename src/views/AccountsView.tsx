import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateID } from '../lib/format';
import type { FoundationUnit, PublicInquiry } from '../types/foundation';

interface AccountsViewProps {
  units: FoundationUnit[];
}

export function AccountsView({ units }: AccountsViewProps) {
  const [inquiries, setInquiries] = useState<PublicInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const inqData = await api.getInquiries();
      setInquiries(inqData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pesan masuk website.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleInquiry = async (item: PublicInquiry) => {
    const nextStatus = item.status === 'Baru' ? 'Ditindaklanjuti' : 'Baru';
    try {
      const updated = await api.updateInquiryStatus(item.id, nextStatus);
      setInquiries((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pesan.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
          Layanan Informasi Publik Unit
        </p>
        <h1
          className="text-2xl font-semibold text-slate-900 mt-1"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Pesan Masuk Website
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Pantau dan tindak lanjuti pesan masyarakat atau wali murid yang ditujukan ke unit Anda
          melalui formulir kontak website resmi.
        </p>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          {error}
        </div>
      )}

      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
          <Mail className="w-4 h-4 text-emerald-800" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Daftar Pesan Masuk Unit</h2>
            <p className="text-xs text-slate-500">
              Tandai pesan sebagai ditindaklanjuti setelah dihubungi oleh petugas unit atau TU.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Memuat pesan masuk...</div>
        ) : inquiries.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">Belum ada pesan masuk</p>
            <p className="text-xs text-slate-500 mt-1">
              Pesan yang dikirim pengunjung melalui halaman kontak website akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {inquiries.map((item) => {
              const targetUnit =
                item.targetUnitId === 'YAYASAN' ? null : unitMap.get(item.targetUnitId);
              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span
                        className={`font-medium ${
                          item.status === 'Ditindaklanjuti' ? 'text-emerald-800' : 'text-amber-700'
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 font-medium">
                        Tujuan: {targetUnit ? targetUnit.name : 'Sekretariat Pusat Yayasan'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {formatDateID(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.senderName}{' '}
                      <span className="font-normal text-slate-500">({item.senderContact})</span>
                    </p>
                    <p className="text-sm text-slate-700 leading-relaxed">{item.message}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleInquiry(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" />
                      <span>
                        {item.status === 'Baru' ? 'Tandai Ditindaklanjuti' : 'Buka Kembali'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
