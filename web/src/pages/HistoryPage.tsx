import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, brl, dateTime, Order } from '../api';
import { Alert, Spinner, StatusBadge } from '../ui';

export default function HistoryPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.orders().then(setOrders).catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!orders) return <Spinner />;

  return (
    <section>
      <h1 className="text-3xl font-bold tracking-tight">Meus pedidos</h1>
      {orders.length === 0 ? (
        <p className="mt-6 text-stone-500">
          Você ainda não comprou nada. <Link to="/" className="font-semibold text-brand">Ver eventos</Link>
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={`/pedidos/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-stone-50">
                <div>
                  <p className="font-semibold">{o.event.title}</p>
                  <p className="text-sm text-stone-500">
                    {dateTime(o.createdAt)} · {o.quantity} ingresso(s) · {brl(o.amountCents)}
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
