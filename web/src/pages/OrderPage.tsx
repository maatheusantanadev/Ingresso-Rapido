import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, brl, dateTime, Order } from '../api';
import { Alert, Button, Spinner, StatusBadge } from '../ui';

const POLL_MS = 4000;

export default function OrderPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // Enquanto o pedido está pendente, pergunta à API a cada 4s.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active = true;

    const load = async () => {
      try {
        const o = await api.order(id!);
        if (!active) return;
        setOrder(o);
        setError('');
        if (o.status === 'PENDING') timer = setTimeout(load, POLL_MS);
      } catch (err) {
        if (!active) return;
        setError((err as Error).message);
        timer = setTimeout(load, POLL_MS * 2); // tenta de novo, com calma
      }
    };
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id]);

  if (!order) return error ? <Alert>{error}</Alert> : <Spinner />;

  async function copy() {
    await navigator.clipboard.writeText(order!.pixCode!);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="ticket rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{order.event.title}</h1>
            <p className="text-sm text-stone-600">{dateTime(order.event.startsAt)} · {order.event.venue}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        <div className="mt-4 flex justify-between border-t border-dashed border-stone-300 pt-4 text-sm">
          <span>{order.quantity} ingresso(s)</span>
          <span className="font-bold">{brl(order.amountCents)}</span>
        </div>

        {order.status === 'PENDING' && (
          <div className="mt-6 text-center">
            {order.pixCode ? (
              <>
                <div className="inline-block rounded-lg border border-stone-200 p-3">
                  <QRCodeSVG value={order.pixCode} size={200} />
                </div>
                <p className="mt-3 text-sm text-stone-600">Escaneie o QR Code ou copie o código Pix.</p>
                <Button onClick={copy} className="mt-4 w-full">
                  {copied ? 'Código copiado' : 'Copiar código Pix'}
                </Button>
                {order.payUrl && (
                  <a href={order.payUrl} target="_blank" rel="noreferrer" className="mt-3 block text-sm text-brand underline">
                    Abrir página de pagamento da Pagsmile
                  </a>
                )}
              </>
            ) : (
              <Alert kind="info">O gateway ainda não devolveu o código Pix. Aguarde alguns segundos.</Alert>
            )}
            <p className="mt-5 flex items-center justify-center gap-2 text-xs text-stone-500">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              Esperando a confirmação do pagamento
            </p>
          </div>
        )}

        {order.status === 'PAID' && (
          <div className="mt-6 rounded-lg bg-emerald-50 p-5 text-center">
            <p className="text-sm text-emerald-800">Pagamento confirmado. Apresente este código na entrada:</p>
            <p className="mt-2 font-mono text-2xl font-bold tracking-widest text-emerald-900">{order.ticketCode}</p>
          </div>
        )}

        {(order.status === 'EXPIRED' || order.status === 'FAILED') && (
          <div className="mt-6 space-y-3">
            <Alert>
              {order.status === 'EXPIRED' ? 'O prazo do Pix acabou e os ingressos voltaram para venda.' : 'O pagamento não foi concluído.'}
            </Alert>
            <Link to="/" className="block text-center text-sm font-semibold text-brand">
              Tentar novamente
            </Link>
          </div>
        )}

        {error && <div className="mt-4"><Alert>{error}</Alert></div>}
      </div>

      <Link to="/meus-pedidos" className="mt-4 block text-center text-sm text-stone-600 hover:text-brand">
        Ver todos os meus pedidos
      </Link>
    </div>
  );
}
