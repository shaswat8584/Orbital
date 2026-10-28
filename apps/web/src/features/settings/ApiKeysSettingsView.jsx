import React, { useState, useEffect, useCallback } from 'react';
import { Key, Plus, Trash2, Copy, Check, AlertCircle, Bot, Terminal, Cloud, Shield, Loader2, X } from 'lucide-react';
import { api } from '../../lib/apiClient.js';

export function ApiKeysSettingsView() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Creation modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('30');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState(null);

  // New key dialog (shown once upon creation)
  const [generatedKey, setGeneratedKey] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Guide tab
  const [guideTab, setGuideTab] = useState('claude');
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const fetchKeys = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/api-keys');
      setKeys(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load API keys');
      setKeys([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!keyName.trim()) return;

    setCreateLoading(true);
    setCreateError(null);
    try {
      const res = await api.post('/api-keys', {
        name: keyName.trim(),
        expiresInDays: expiresInDays ? parseInt(expiresInDays, 10) : undefined,
      });

      setGeneratedKey(res.rawKey);
      setKeyName('');
      setIsCreateModalOpen(false);
      await fetchKeys();
    } catch (err) {
      setCreateError(err.message || 'Failed to create API key');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleRevoke = async (id, name) => {
    if (!window.confirm(`Are you sure you want to revoke the API key "${name}"? AI clients using this key will immediately lose access.`)) {
      return;
    }

    try {
      await api.delete(`/api-keys/${id}`);
      setKeys((prev) => prev.filter((k) => k.id !== id));
    } catch (err) {
      window.alert(err.message || 'Failed to revoke API key');
    }
  };

  const handleCopy = (text, type = 'key') => {
    if (window.navigator?.clipboard) {
      window.navigator.clipboard.writeText(text);
    }
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2000);
    }
  };

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        orbital: {
          command: 'node',
          args: ['d:/Orbital/apps/mcp/bin/orbital-mcp.js'],
          env: {
            ORBITAL_API_KEY: generatedKey || 'orb_your_api_key_here',
            ORBITAL_API_URL: window.location.origin.includes('localhost')
              ? 'http://localhost:5000/api/v1'
              : `${window.location.origin}/api/v1`,
          },
        },
      },
    },
    null,
    2
  );

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        orbital: {
          command: 'node',
          args: ['d:/Orbital/apps/mcp/bin/orbital-mcp.js'],
          env: {
            ORBITAL_API_KEY: generatedKey || 'orb_your_api_key_here',
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      {/* Header & Create Action */}
      <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent shrink-0">
              <Bot className="w-5 h-5 text-accent" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Personal API Keys & MCP Integration</h2>
              <p className="text-xs text-text-muted mt-0.5">
                Manage API keys to connect Claude Desktop, Cursor, Antigravity, and cloud agents to your Orbital workspace.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setKeyName('');
              setCreateError(null);
              setIsCreateModalOpen(true);
            }}
            className="h-8 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create new key</span>
          </button>
        </div>
      </div>

      {/* One-time Key Generation Alert */}
      {generatedKey && (
        <div className="bg-success/5 border border-success/30 rounded-xl p-5 space-y-3 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-success">
              <Shield className="w-4 h-4" />
              <span>Personal API Key Created</span>
            </div>
            <button
              type="button"
              onClick={() => setGeneratedKey(null)}
              className="text-text-muted hover:text-text-primary p-1 rounded-md"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-text-secondary">
            Make sure to copy your API key now. For your security,{' '}
            <strong className="text-text-primary">it will never be displayed again.</strong>
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 bg-background border border-border rounded-md font-mono text-xs text-text-primary select-all overflow-x-auto">
              {generatedKey}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(generatedKey, 'key')}
              className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0 shadow-sm"
            >
              {copiedKey ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Keys List */}
      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider">Active API Keys</h3>
          <span className="text-xs text-text-muted">{Array.isArray(keys) ? keys.length : 0} key{Array.isArray(keys) && keys.length === 1 ? '' : 's'}</span>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center text-xs text-text-muted gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Loading API keys...</span>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-xs text-danger flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        ) : (!Array.isArray(keys) || keys.length === 0) ? (
          <div className="p-10 text-center space-y-2">
            <Key className="w-8 h-8 text-text-muted mx-auto opacity-50" />
            <p className="text-xs font-medium text-text-secondary">No API keys yet</p>
            <p className="text-xs text-text-muted max-w-sm mx-auto">
              Generate an API key to allow AI assistants and command-line scripts to interact with your Orbital workspaces.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-hover/50 text-text-muted font-medium">
                <tr>
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Key Token</th>
                  <th className="py-2.5 px-4">Created</th>
                  <th className="py-2.5 px-4">Last Used</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.map((k) => (
                  <tr key={k.id} className="hover:bg-surface-hover/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-text-primary">{k.name}</td>
                    <td className="py-3 px-4 font-mono text-text-secondary">{k.keyPrefix}</td>
                    <td className="py-3 px-4 text-text-muted">
                      {new Date(k.createdAt).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4 text-text-muted">
                      {k.lastUsedAt
                        ? new Date(k.lastUsedAt).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Never'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleRevoke(k.id, k.name)}
                        className="text-text-muted hover:text-danger p-1 rounded hover:bg-danger/10 transition-colors"
                        title="Revoke API key"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* AI Assistant Setup Guide */}
      <div className="bg-surface border border-border rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-accent" />
          <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider">AI Client Configuration</h3>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 border-b border-border pb-2 text-xs">
          <button
            type="button"
            onClick={() => setGuideTab('claude')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              guideTab === 'claude'
                ? 'bg-accent/10 text-accent border border-accent/20'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            Claude Desktop
          </button>
          <button
            type="button"
            onClick={() => setGuideTab('cursor')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              guideTab === 'cursor'
                ? 'bg-accent/10 text-accent border border-accent/20'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            Cursor IDE
          </button>
          <button
            type="button"
            onClick={() => setGuideTab('cloud')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              guideTab === 'cloud'
                ? 'bg-accent/10 text-accent border border-accent/20'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            Remote SSE / Cloud Agents
          </button>
        </div>

        {/* Guide content */}
        {guideTab === 'claude' && (
          <div className="space-y-2">
            <p className="text-xs text-text-muted">
              Add the following to your <code className="text-text-primary font-mono">claude_desktop_config.json</code>:
            </p>
            <div className="relative">
              <pre className="p-3 rounded-lg bg-background border border-border font-mono text-xs text-text-primary overflow-x-auto">
                {claudeConfig}
              </pre>
              <button
                type="button"
                onClick={() => handleCopy(claudeConfig, 'snippet')}
                className="absolute top-2 right-2 h-7 px-2.5 rounded-md bg-surface border border-border hover:bg-surface-hover text-xs font-medium text-text-secondary hover:text-text-primary flex items-center gap-1 shadow-sm transition-colors"
              >
                {copiedSnippet ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSnippet ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {guideTab === 'cursor' && (
          <div className="space-y-2">
            <p className="text-xs text-text-muted">
              Add the following to your project&apos;s <code className="text-text-primary font-mono">.cursor/mcp.json</code> or global Cursor settings:
            </p>
            <div className="relative">
              <pre className="p-3 rounded-lg bg-background border border-border font-mono text-xs text-text-primary overflow-x-auto">
                {cursorConfig}
              </pre>
              <button
                type="button"
                onClick={() => handleCopy(cursorConfig, 'snippet')}
                className="absolute top-2 right-2 h-7 px-2.5 rounded-md bg-surface border border-border hover:bg-surface-hover text-xs font-medium text-text-secondary hover:text-text-primary flex items-center gap-1 shadow-sm transition-colors"
              >
                {copiedSnippet ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSnippet ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {guideTab === 'cloud' && (
          <div className="space-y-3 text-xs text-text-secondary">
            <div className="p-3 rounded-lg bg-accent/5 border border-accent/20 flex items-start gap-2.5">
              <Cloud className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-text-primary">Direct Server-Sent Events (SSE) Endpoint</p>
                <p className="text-text-muted mt-0.5">
                  Remote cloud AI assistants can connect directly to your hosted Orbital server using standard MCP SSE.
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-text-muted font-medium">SSE Stream URL</label>
              <div className="flex items-center gap-2">
                <code className="flex-1 p-2 bg-background border border-border rounded font-mono text-xs select-all">
                  {window.location.origin.includes('localhost')
                    ? 'http://localhost:5000/api/v1/mcp/sse'
                    : `${window.location.origin}/api/v1/mcp/sse`}
                </code>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-text-muted font-medium">Required HTTP Headers</label>
              <code className="block p-2 bg-background border border-border rounded font-mono text-xs select-all">
                Authorization: Bearer orb_your_api_key_here
              </code>
            </div>
          </div>
        )}
      </div>

      {/* Create Key Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6 shadow-xl relative animate-in zoom-in-95 duration-150">
            <button
              onClick={() => setIsCreateModalOpen(false)}
              className="absolute top-4 right-4 text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-hover transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-text-primary">Create Personal API Key</h2>
                <p className="text-xs text-text-muted">Use this key to authenticate MCP servers and scripts.</p>
              </div>
            </div>

            {createError && (
              <div className="mb-4 p-2.5 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="api-key-name">
                  Key Name
                </label>
                <input
                  id="api-key-name"
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="e.g. Claude Desktop or Cursor"
                  className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="api-key-expiration">
                  Expiration
                </label>
                <select
                  id="api-key-expiration"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(e.target.value)}
                  className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
                >
                  <option value="30">30 days</option>
                  <option value="60">60 days</option>
                  <option value="90">90 days</option>
                  <option value="0">Never expires</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="h-8 px-3 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-border transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading || !keyName.trim()}
                  className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover active:bg-accent text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {createLoading ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <span>Generate key</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ApiKeysSettingsView;
