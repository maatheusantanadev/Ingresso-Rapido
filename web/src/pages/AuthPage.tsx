import { FormEvent, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Alert, Button, Field } from '../ui';

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password.length < 8 && mode === 'register') return setError('A senha precisa ter pelo menos 8 caracteres');

    setLoading(true);
    try {
      const res = mode === 'login' ? await api.login({ email: form.email, password: form.password }) : await api.register(form);
      signIn(res);
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-6 flex rounded-lg bg-stone-200 p-1 text-sm font-semibold">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            onClick={() => { setMode(m); setError(''); }}
            className={`flex-1 rounded-md py-2 transition ${mode === m ? 'bg-white shadow-sm' : 'text-stone-600'}`}
          >
            {m === 'login' ? 'Entrar' : 'Criar conta'}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        {mode === 'register' && <Field label="Nome" value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" />}
        <Field label="E-mail" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        <Field
          label="Senha"
          type="password"
          value={form.password}
          onChange={set('password')}
          required
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={loading} className="w-full">
          {mode === 'login' ? 'Entrar' : 'Criar conta'}
        </Button>
      </form>
    </div>
  );
}
