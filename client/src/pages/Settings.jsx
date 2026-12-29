import { useState } from 'react';
import api from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from '../components/common/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Settings() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await api.put('/auth/me', { name });
      setUser(response.data.data);
      toast('Profile saved.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.put('/auth/me', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast('Password changed.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={saveProfile} className="surface p-3">
        <h2>Profile</h2>
        <p className="mt-1 text-[13px] text-muted">Signed in as {user?.email}</p>
        <label className="mt-3 block text-[12px] text-muted" htmlFor="settings-name">
          Name
        </label>
        <input
          id="settings-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
        />
        <Button type="submit" variant="primary" className="mt-3" disabled={busy}>
          Save profile
        </Button>
      </form>

      <form onSubmit={changePassword} className="surface p-3">
        <h2>Password</h2>
        <p className="mt-1 text-[13px] text-muted">At least 8 characters.</p>
        <label className="mt-3 block text-[12px] text-muted" htmlFor="current-password">
          Current password
        </label>
        <input
          id="current-password"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
        />
        <label className="mt-3 block text-[12px] text-muted" htmlFor="new-password">
          New password
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
        />
        <Button type="submit" variant="primary" className="mt-3" disabled={busy}>
          Change password
        </Button>
      </form>
    </div>
  );
}
