
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { Spinner } from '../components/ui.jsx';

export default function Login() {
  const { login } = useApp();
  const navigate = useNavigate();

  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();

    setBusy(true);
    setErr('');

    try {
      await login(u, p);

      // Login successful: go directly to Import Report
      navigate('/import', { replace: true });

    } catch (x) {
      setErr(x.message || 'Login failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-white p-4 dark:from-slate-950 dark:to-slate-900">

      <form
        onSubmit={submit}
        className="card w-full max-w-sm space-y-4 p-6"
      >

        <div className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt=""
            className="h-11 w-11"
          />

          <div>
            <h1 className="text-xl font-bold text-brand-900 dark:text-white">
              Smart Report Scanner
            </h1>
            <p className="text-xs text-slate-500">
              Sign in to continue
            </p>
          </div>
        </div>

        <div>
          <label className="label">
            Username
          </label>

          <input
            className="input"
            autoComplete="username"
            value={u}
            onChange={(e) => setU(e.target.value)}
            required
          />
        </div>

        <div>
          <label className="label">
            Password
          </label>

          <input
            type="password"
            className="input"
            autoComplete="current-password"
            value={p}
            onChange={(e) => setP(e.target.value)}
            required
          />
        </div>

        {err && (
          <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {err}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy}
        >
          {busy ? (
            <Spinner size={16} />
          ) : (
            <LogIn size={16} />
          )}

          Sign in
        </button>

      </form>
    </div>
  );
}
