import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from '../components/common/ui.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(name, email, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-accent text-[12px] font-semibold text-white">
            RL
          </span>
          <span className="text-[16px] font-semibold">ReleaseLens</span>
        </div>

        <form onSubmit={onSubmit} className="surface p-4">
          <h1 className="text-[16px] font-semibold">Create an account</h1>
          <p className="mt-1 text-[13px] text-muted">
            Passwords are hashed and never stored or returned in plain text.
          </p>

          <label className="mt-4 block text-[12px] text-muted" htmlFor="name">
            Name
          </label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13px]"
          />

          <label className="mt-3 block text-[12px] text-muted" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13px]"
          />

          <label className="mt-3 block text-[12px] text-muted" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13px]"
          />
          <p className="mt-1 text-[12px] text-muted">At least 8 characters.</p>

          {error ? (
            <p role="alert" className="mt-3 text-[13px] text-removed">
              {error}
            </p>
          ) : null}

          <Button type="submit" variant="primary" className="mt-4 w-full" disabled={busy}>
            {busy ? 'Creating…' : 'Create account'}
          </Button>

          <p className="mt-3 text-[12px] text-muted">
            Already registered?{' '}
            <Link to="/login" className="text-accent underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
