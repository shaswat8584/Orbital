import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../../lib/apiClient.js';

export function DeleteAccountSection() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const [blocking, setBlocking] = useState([]);

  const accountEmail = user?.email || '';
  const matches = accountEmail !== '' && email.trim().toLowerCase() === accountEmail.toLowerCase();

  const handleDelete = async (event) => {
    event.preventDefault();
    if (!matches || deleting) return;
    setDeleting(true);
    setError(null);
    setBlocking([]);
    try {
      await api.delete('/auth/me', { body: { email: email.trim() } });
    } catch (err) {
      if (err?.code === 'OWNS_SHARED_WORKSPACES' && Array.isArray(err.details)) {
        setBlocking(err.details);
      }
      setError(err?.message || 'Could not delete your account. Check your connection and try again.');
      setDeleting(false);
      return;
    }
    // The account is gone. Clear this browser and show the confirmation page.
    await logout().catch(() => {});
    window.location.assign('/delete-account?done=1');
  };

  return (
    <div className="bg-surface border border-border rounded-lg p-6 space-y-4">
      <div className="flex items-center gap-2 pb-3 border-b border-border">
        <Trash2 className="w-4 h-4 text-danger" />
        <h2 className="text-sm font-medium text-text-primary">Delete account</h2>
      </div>

      <p className="text-xs leading-5 text-text-secondary">
        Permanently deletes your account, your sign-in, API keys and notifications, and workspaces
        where you are the only member. Issues and comments you added to shared workspaces stay,
        shown as written by &quot;Deleted user&quot;.{' '}
        <a href="/delete-account" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
          What is deleted
        </a>
      </p>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-8 px-3 rounded-md border border-border bg-background hover:bg-surface-hover text-xs font-medium text-danger inline-flex items-center gap-2 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete account</span>
        </button>
      ) : (
        <form onSubmit={handleDelete} className="space-y-3">
          <label htmlFor="delete-account-email" className="block text-xs text-text-secondary">
            Type <span className="font-medium text-text-primary">{accountEmail}</span> to confirm.
            This can&apos;t be undone.
          </label>
          <input
            id="delete-account-email"
            type="email"
            autoComplete="off"
            value={email}
            disabled={deleting}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
            }}
            placeholder={accountEmail}
            className="w-full h-8 px-3 rounded-md bg-background border border-border focus:border-accent focus:outline-none text-xs text-text-primary placeholder:text-text-muted transition-colors"
          />

          {error && (
            <div role="alert" className="space-y-1 text-xs text-danger">
              <p>{error}</p>
              {blocking.length > 0 && (
                <ul className="list-disc pl-6">
                  {blocking.map((ws) => (
                    <li key={ws.id}>{ws.name}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!matches || deleting}
              className="h-8 px-3 rounded-md bg-danger text-white text-xs font-medium inline-flex items-center gap-2 transition-opacity disabled:opacity-50"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{deleting ? 'Deleting account...' : 'Delete my account'}</span>
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setOpen(false);
                setEmail('');
                setError(null);
                setBlocking([]);
              }}
              className="h-8 px-3 rounded-md border border-border text-xs text-text-secondary hover:bg-surface-hover transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default DeleteAccountSection;
