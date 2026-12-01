import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, brl, dateTime, EventItem } from '../api';
import { Alert, Spinner } from '../ui';

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.events().then(setEvents).catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!events) return <Spinner />;

  return (
    <section>
      <h1 className="text-3xl font-bold tracking-tight">Próximos eventos</h1>
      <p className="mt-1 text-stone-600">Escolha, pague com Pix e receba seu ingresso na hora.</p>

      {events.length === 0 && <p className="mt-10 text-stone-500">Nenhum evento disponível no momento.</p>}

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((ev) => {
          const soldOut = ev.ticketsAvailable === 0;
          return (
            <article key={ev.id} className="ticket flex flex-col rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">{dateTime(ev.startsAt)}</p>
              <h2 className="mt-2 text-lg font-bold">{ev.title}</h2>
              <p className="mt-1 text-sm text-stone-600">{ev.venue}</p>
              <p className="mt-3 flex-1 text-sm text-stone-700">{ev.description}</p>
              <div className="mt-5 flex items-center justify-between border-t border-dashed border-stone-300 pt-4">
                <span className="text-xl font-bold">{brl(ev.priceCents)}</span>
                {soldOut ? (
                  <span className="text-sm font-semibold text-stone-400">Esgotado</span>
                ) : (
                  <Link to={`/eventos/${ev.id}`} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-brand">
                    Comprar
                  </Link>
                )}
              </div>
              {!soldOut && ev.ticketsAvailable <= 10 && (
                <p className="mt-2 text-xs font-medium text-amber-700">Restam {ev.ticketsAvailable} ingressos</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
