import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import { AuthProvider, RequireAuth, useAuth } from './auth';
import './index.css';
import AuthPage from './pages/AuthPage';
import CheckoutPage from './pages/CheckoutPage';
import EventsPage from './pages/EventsPage';
import HistoryPage from './pages/HistoryPage';
import OrderPage from './pages/OrderPage';

function Header() {
  const { user, signOut } = useAuth();
  const link = ({ isActive }: { isActive: boolean }) => (isActive ? 'text-brand font-semibold' : 'hover:text-brand');
  return (
    <header className="border-b border-stone-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
        <Link to="/" className="text-lg font-bold tracking-tight">
          Ingresso <span className="text-brand">Rápido</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <NavLink to="/" end className={link}>
            Eventos
          </NavLink>
          {user ? (
            <>
              <NavLink to="/meus-pedidos" className={link}>
                Meus pedidos
              </NavLink>
              <button onClick={signOut} className="text-stone-500 hover:text-ink">
                Sair
              </button>
            </>
          ) : (
            <NavLink to="/entrar" className={link}>
              Entrar
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Header />
        <main className="mx-auto max-w-5xl px-4 py-8">
          <Routes>
            <Route path="/" element={<EventsPage />} />
            <Route path="/entrar" element={<AuthPage />} />
            <Route path="/eventos/:id" element={<RequireAuth><CheckoutPage /></RequireAuth>} />
            <Route path="/pedidos/:id" element={<RequireAuth><OrderPage /></RequireAuth>} />
            <Route path="/meus-pedidos" element={<RequireAuth><HistoryPage /></RequireAuth>} />
            <Route path="*" element={<p className="text-center text-stone-500">Página não encontrada.</p>} />
          </Routes>
        </main>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);
