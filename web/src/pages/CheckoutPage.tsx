import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, brl, dateTime, EventItem } from '../api';
import { Alert, Button, Field, Spinner } from '../ui';

const MAX_PER_ORDER = 10;

/** Máscara 000.000.000-00 enquanto digita. */
function maskCpf(v: string) {
  return v
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export default function CheckoutPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [cpf, setCpf] = useState('');
  const [cpfError, setCpfError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.event(id!).then(setEvent).catch((e) => setError(e.message));
  }, [id]);

  if (error && !event) return <Alert>{error}</Alert>;
  if (!event) return <Spinner />;

  const max = Math.min(MAX_PER_ORDER, event.ticketsAvailable);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setCpfError('');
    if (cpf.replace(/\D/g, '').length !== 11) return setCpfError('Informe os 11 dígitos do CPF');

    setLoading(true);
    try {
      const order = await api.createOrder({ eventId: event!.id, quantity, cpf });
      navigate(`/pedidos/${order.id}`);
    } catch (err) {
      const msg = (err as Error).message;
      if (/cpf/i.test(msg)) setCpfError(msg);
      else setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_380px]">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">{dateTime(event.startsAt)}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{event.title}</h1>
        <p className="mt-1 text-stone-600">{event.venue}</p>
        <p className="mt-6 text-stone-700">{event.description}</p>
      </div>

      <form onSubmit={submit} className="ticket h-fit space-y-5 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <div>
          <span className="mb-1 block text-sm font-medium text-stone-700">Quantidade</span>
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Diminuir" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="h-10 w-10 rounded-lg border border-stone-300 text-lg">
              −
            </button>
            <span className="w-8 text-center text-lg font-semibold">{quantity}</span>
            <button type="button" aria-label="Aumentar" onClick={() => setQuantity((q) => Math.min(max, q + 1))} className="h-10 w-10 rounded-lg border border-stone-300 text-lg">
              +
            </button>
            <span className="text-sm text-stone-500">máx. {max}</span>
          </div>
        </div>

        <Field
          label="CPF do comprador"
          inputMode="numeric"
          placeholder="000.000.000-00"
          value={cpf}
          onChange={(e) => setCpf(maskCpf(e.target.value))}
          error={cpfError}
          required
        />

        <div className="flex items-baseline justify-between border-t border-dashed border-stone-300 pt-4">
          <span className="text-stone-600">Total</span>
          <span className="text-2xl font-bold">{brl(event.priceCents * quantity)}</span>
        </div>

        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={loading} className="w-full" disabled={max === 0}>
          {max === 0 ? 'Esgotado' : 'Gerar Pix'}
        </Button>
        <p className="text-center text-xs text-stone-500">Ambiente de testes: nenhum valor real é cobrado.</p>
      </form>
    </div>
  );
}
