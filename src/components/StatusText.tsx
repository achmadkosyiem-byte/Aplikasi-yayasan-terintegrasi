import { CheckCircle2, Clock, AlertCircle, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import type { ProgramStatus, TransactionType, UnitStatus } from '../types/foundation';

export function UnitStatusText({ status }: { status: UnitStatus }) {
  if (status === 'Aktif') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Aktif</span>
      </span>
    );
  }
  if (status === 'Persiapan') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Persiapan</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Nonaktif</span>
    </span>
  );
}

export function ProgramStatusText({ status }: { status: ProgramStatus }) {
  if (status === 'Selesai') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Selesai</span>
      </span>
    );
  }
  if (status === 'Berjalan') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-800 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Berjalan</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Perencanaan</span>
    </span>
  );
}

export function TransactionTypeText({ type }: { type: TransactionType }) {
  if (type === 'Pemasukan') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 whitespace-nowrap">
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
        <span>Pemasukan</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 whitespace-nowrap">
      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
      <span>Pengeluaran</span>
    </span>
  );
}
