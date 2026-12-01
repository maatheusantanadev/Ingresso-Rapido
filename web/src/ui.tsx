import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { OrderStatus } from './api';

export function Button({ loading, children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 font-semibold text-white transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
      {children}
    </button>
  );
}

export function Field({ label, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>
      <input
        {...props}
        className={`w-full rounded-lg border bg-white px-3 py-2.5 outline-none transition focus:ring-2 focus:ring-brand/30 ${
          error ? 'border-red-400' : 'border-stone-300 focus:border-brand'
        }`}
      />
      {error && <span className="mt-1 block text-sm text-red-600">{error}</span>}
    </label>
  );
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'info'; children: ReactNode }) {
  const styles = kind === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-stone-200 bg-white text-stone-700';
  return (
    <div role="alert" className={`rounded-lg border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

const STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  PENDING: { label: 'Aguardando pagamento', cls: 'bg-amber-100 text-amber-800' },
  PAID: { label: 'Pago', cls: 'bg-emerald-100 text-emerald-800' },
  FAILED: { label: 'Falhou', cls: 'bg-red-100 text-red-800' },
  EXPIRED: { label: 'Expirado', cls: 'bg-stone-200 text-stone-700' },
  REFUNDED: { label: 'Estornado', cls: 'bg-sky-100 text-sky-800' },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const s = STATUS[status];
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-stone-300 border-t-brand" />
    </div>
  );
}
