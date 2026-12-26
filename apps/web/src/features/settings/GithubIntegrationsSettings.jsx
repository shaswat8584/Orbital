import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Github,
  Loader2,
  Plus,
  Trash2,
  Download,
  Unlink,
  Link2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  Pill,
  Status,
  StatusIndicator,
  StatusLabel,
} from '../../components/kibo-ui/index.js';

const DEFAULT_SETTINGS = {
  publishPermission: 'admins',
  publishDefault: 'opt_in',
  deleteBehavior: 'unlink',
};

const CALLBACK_ERROR_MESSAGES = {
  invalid_state: 'GitHub connection request could not be verified. Start again.',
  expired_state: 'GitHub connection request expired. Start again.',
  approval_required: 'GitHub installation requires organization admin approval.',
  already_linked: 'This GitHub installation is already linked to another workspace.',
  forbidden: 'Only workspace owners and admins can connect a GitHub App.',
  oauth_cancelled: 'GitHub authorization was canceled. Start the connection again when ready.',
  oauth_redirect_mismatch: 'GitHub rejected the callback URL. Ask an administrator to check the GitHub App callback URL.',
  oauth_failed: 'GitHub authorization failed. Start the connection again.',
  github_error: 'GitHub returned an error during installation. Try again.',
};

function normalizeInstallations(res) {
  const list = res?.integrations ?? res?.data?.integrations;
  if (Array.isArray(list)) {
    return list;
  }
  const single = res?.integration ?? res?.data?.integration ?? null;
  return single ? [single] : [];
}

function upsertInstallation(prev, updated) {
  if (!updated) return prev;
  const exists = prev.some(
    (item) => String(item.installationId) === String(updated.installationId)
  );
  const next = exists
    ? prev.map((item) =>
        String(item.installationId) === String(updated.installationId) ? updated : item
      )
    : [...prev, updated];
  return [...next].sort((a, b) =>
    String(a.accountLogin || '').localeCompare(String(b.accountLogin || ''), undefined, {
      sensitivity: 'base',
    })
  );
}

export function GithubIntegrationsSettings() {
  const { currentWorkspace } = useWorkspace();
  const { teams: workspaceTeams = [], teamsReady = true } = useTeam() || {};
  const teams = teamsReady ? workspaceTeams : [];
  const [searchParams, setSearchParams] = useSearchParams();
  const [installations, setInstallations] = useState([]);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [showManualConnect, setShowManualConnect] = useState(false);
  const [importingRepo, setImportingRepo] = useState(null);
  const [includeClosed, setIncludeClosed] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Available repos from GitHub App installation
  const [availableRepos, setAvailableRepos] = useState([]);
  const [reposLoading, setReposLoading] = useState(false);
  const [reposError, setReposError] = useState(null);
  const [repoLoadErrors, setRepoLoadErrors] = useState([]);

  // OAuth account picker (when ?github=pick&picker=<token> returns from GitHub)
  const [pickerToken, setPickerToken] = useState(null);
  const [pickerAccounts, setPickerAccounts] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [linkingId, setLinkingId] = useState(null);

  // Manual connect installation form (local dev fallback)
  const [installationIdInput, setInstallationIdInput] = useState('');
  const [accountLoginInput, setAccountLoginInput] = useState('');

  // Add repo mapping form
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoTeamId, setNewRepoTeamId] = useState('');

  const isAdmin =
    currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';

  const redirectRequest = useRef(null);
  const noticeTimerRef = useRef(null);
  const skipInitialLoadRef = useRef(searchParams.get('github') === 'connected');
  const configReqIdRef = useRef(0);
  const reposReqIdRef = useRef(0);
  const pickerReqIdRef = useRef(0);

  const showNotice = useCallback((message) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    setNotice(message);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      redirectRequest.current?.abort();
      configReqIdRef.current += 1;
      reposReqIdRef.current += 1;
      pickerReqIdRef.current += 1;
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const installation = installations[0] || null;
  const hasInstallations = installations.length > 0;
  // Refresh the repository list when an account is added or removed, even
  // when the workspace stays connected throughout the change.
  const installationIds = installations.map((item) => item.installationId).sort().join(',');

  const loadConfig = useCallback(async () => {
    const wsId = currentWorkspace?.id;
    if (!wsId) return;
    const reqId = ++configReqIdRef.current;
    reposReqIdRef.current += 1;
    setLoading(true);
    setError(null);
    setLoadedWorkspaceId(null);
    setInstallations([]);
    setAvailableRepos([]);
    setReposError(null);
    setRepoLoadErrors([]);
    try {
      const res = await api.get(
        `/workspaces/${wsId}/integrations/github`
      );
      if (reqId !== configReqIdRef.current) return;
      setInstallations(normalizeInstallations(res));
      setLoadedWorkspaceId(wsId);
    } catch (err) {
      if (reqId !== configReqIdRef.current) return;
      setError(err.message || 'Check your connection and try again.');
    } finally {
      if (reqId === configReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentWorkspace?.id]);

  const loadRepos = useCallback(async () => {
    const wsId = currentWorkspace?.id;
    if (!wsId) return;
    const reqId = ++reposReqIdRef.current;
    setReposLoading(true);
    setReposError(null);
    setRepoLoadErrors([]);
    try {
      const res = await api.get(
        `/workspaces/${wsId}/integrations/github/repos`
      );
      if (reqId !== reposReqIdRef.current) return;
      const repos = res?.repos ?? res?.data?.repos ?? [];
      const errors = res?.errors ?? res?.data?.errors ?? [];
      setAvailableRepos(Array.isArray(repos) ? repos : []);
      setRepoLoadErrors(Array.isArray(errors) ? errors : []);
    } catch (err) {
      if (reqId !== reposReqIdRef.current) return;
      setReposError(err.message || 'Failed to load repositories from GitHub.');
      setAvailableRepos([]);
      setRepoLoadErrors([]);
    } finally {
      if (reqId === reposReqIdRef.current) {
        setReposLoading(false);
      }
    }
  }, [currentWorkspace?.id]);

  useEffect(() => {
    if (skipInitialLoadRef.current) {
      skipInitialLoadRef.current = false;
      return;
    }
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    const isCurrentWsLoaded =
      Boolean(currentWorkspace?.id) && loadedWorkspaceId === currentWorkspace.id;
    if (isCurrentWsLoaded && installationIds && isAdmin) {
      loadRepos();
    } else {
      reposReqIdRef.current += 1;
      setAvailableRepos([]);
      setReposError(null);
      setRepoLoadErrors([]);
    }
  }, [currentWorkspace?.id, loadedWorkspaceId, installationIds, isAdmin, loadRepos]);

  const loadPickerAccounts = useCallback(
    async (token) => {
      const wsId = currentWorkspace?.id;
      if (!wsId || !token) return;
      const reqId = ++pickerReqIdRef.current;
      setPickerLoading(true);
      setError(null);
      try {
        const res = await api.get(
          `/workspaces/${wsId}/integrations/github/available-installations?picker=${encodeURIComponent(token)}`
        );
        if (reqId !== pickerReqIdRef.current) return;
        const list = res?.installations ?? res?.data?.installations ?? [];
        setPickerToken(token);
        setPickerAccounts(Array.isArray(list) ? list : []);
      } catch (err) {
        if (reqId !== pickerReqIdRef.current) return;
        setError(err.message || 'Failed to load verified GitHub accounts. Try again.');
        setPickerToken(null);
        setPickerAccounts([]);
      } finally {
        if (reqId === pickerReqIdRef.current) {
          setPickerLoading(false);
        }
      }
    },
    [currentWorkspace?.id]
  );

  useEffect(() => {
    const status = searchParams.get('github');
    if (!status) return;

    const reason = searchParams.get('reason');
    const picker = searchParams.get('picker');
    if (status === 'connected') {
      showNotice('GitHub App connected');
      loadConfig();
    } else if (status === 'pick' && picker) {
      loadPickerAccounts(picker);
    } else if (status === 'error') {
      setError(
        CALLBACK_ERROR_MESSAGES[reason] ||
          'Failed to complete GitHub App connection. Try again.'
      );
    }

    const next = new URLSearchParams(searchParams);
    next.delete('github');
    next.delete('reason');
    next.delete('picker');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, loadConfig, loadPickerAccounts, showNotice]);

  useEffect(() => {
    if (!newRepoTeamId && teams.length > 0) {
      setNewRepoTeamId(teams[0].id || teams[0]._id || '');
    }
  }, [teams, newRepoTeamId]);

  const startGithubRedirect = async (endpoint) => {
    if (!currentWorkspace?.id) return;
    redirectRequest.current?.abort();
    const request = new AbortController();
    redirectRequest.current = request;
    setConnecting(true);
    setError(null);
    try {
      const res = await api.get(
        `/workspaces/${currentWorkspace.id}/integrations/github/${endpoint}`,
        { signal: request.signal }
      );
      if (request.signal.aborted) return;
      const url = res?.url ?? res?.data?.url;
      if (!url) {
        setError('GitHub returned no connection URL. Try again or contact an administrator.');
        return;
      }
      window.location.assign(url);
    } catch (err) {
      if (request.signal.aborted) return;
      if (err.status === 503 || err.code === 'GITHUB_NOT_CONFIGURED') {
        setError('GitHub connection is unavailable. Ask an administrator to check the GitHub App configuration.');
      } else {
        setError(err.message || 'Could not start the GitHub connection. Try again.');
      }
    } finally {
      if (!request.signal.aborted) setConnecting(false);
    }
  };

  const handleConnectVerified = async (installationId) => {
    if (!currentWorkspace?.id || !pickerToken) return;
    setLinkingId(installationId);
    setError(null);
    try {
      const res = await api.post(
        `/workspaces/${currentWorkspace.id}/integrations/github/connect-verified`,
        { picker: pickerToken, installationId }
      );
      const updated = res?.integration ?? res?.data?.integration ?? null;
      if (updated) {
        setInstallations((prev) => upsertInstallation(prev, updated));
        setLoadedWorkspaceId(currentWorkspace.id);
        showNotice(`Connected @${updated.accountLogin}`);
      } else {
        await loadConfig();
      }
    } catch (err) {
      setError(err.message || 'Failed to link GitHub account.');
    } finally {
      setLinkingId(null);
    }
  };

  const handleConnect = async (e) => {
    e.preventDefault();
    if (!currentWorkspace?.id || !installationIdInput.trim() || !accountLoginInput.trim()) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(
        `/workspaces/${currentWorkspace.id}/integrations/github/connect`,
        {
          installationId: installationIdInput.trim(),
          accountLogin: accountLoginInput.trim(),
          defaultTeamId: newRepoTeamId || teams[0]?.id || null,
        }
      );
      const updated = res?.integration ?? res?.data?.integration ?? null;
      if (updated) {
        setInstallations((prev) => upsertInstallation(prev, updated));
        setLoadedWorkspaceId(currentWorkspace.id);
      } else {
        await loadConfig();
      }
      setInstallationIdInput('');
      setAccountLoginInput('');
      setShowManualConnect(false);
      showNotice('GitHub App connected.');
    } catch (err) {
      setError(err.message || 'Failed to connect GitHub App.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async (targetInstallationId) => {
    if (!currentWorkspace?.id) return;
    setSaving(true);
    setError(null);
    try {
      const query = targetInstallationId
        ? `?installationId=${encodeURIComponent(targetInstallationId)}`
        : '';
      await api.delete(`/workspaces/${currentWorkspace.id}/integrations/github${query}`);
      if (targetInstallationId) {
        setInstallations((prev) =>
          prev.filter((item) => String(item.installationId) !== String(targetInstallationId))
        );
      } else {
        setInstallations([]);
      }
      showNotice('GitHub App disconnected.');
    } catch (err) {
      setError(err.message || 'Failed to disconnect GitHub App.');
    } finally {
      setSaving(false);
    }
  };

  const patchInstallation = async (updates, message) => {
    if (!currentWorkspace?.id) return false;
    setSaving(true);
    setError(null);
    try {
      const res = await api.patch(
        `/workspaces/${currentWorkspace.id}/integrations/github`,
        updates
      );
      const updated = res?.integration ?? res?.data?.integration ?? null;
      if (updates.settings && !updates.installationId) {
        const mergedSettings = updated?.settings || updates.settings;
        setInstallations((prev) =>
          prev.map((item) => ({ ...item, settings: mergedSettings }))
        );
      } else if (updated) {
        setInstallations((prev) => upsertInstallation(prev, updated));
      }
      if (message) showNotice(message);
      return true;
    } catch (err) {
      setError(err.message || 'Failed to save GitHub settings.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const settings = {
    ...DEFAULT_SETTINGS,
    ...(installation?.settings || {}),
  };

  const repoMappings = useMemo(() => {
    const merged = {};
    for (const inst of installations) {
      Object.assign(merged, inst?.repoMappings || {});
    }
    return merged;
  }, [installations]);

  const findInstallationForRepo = useCallback(
    (repoFullName) => {
      const byMapping = installations.find(
        (inst) =>
          inst?.repoMappings &&
          Object.prototype.hasOwnProperty.call(inst.repoMappings, repoFullName)
      );
      if (byMapping) return byMapping;

      const repoMeta = availableRepos.find((r) => r.fullName === repoFullName);
      if (repoMeta?.installationId) {
        const byId = installations.find(
          (inst) => String(inst.installationId) === String(repoMeta.installationId)
        );
        if (byId) return byId;
      }

      const owner = repoFullName.split('/')[0]?.toLowerCase();
      if (owner) {
        const byOwner = installations.find(
          (inst) => String(inst.accountLogin || '').toLowerCase() === owner
        );
        if (byOwner) return byOwner;
      }

      return installations[0] || null;
    },
    [installations, availableRepos]
  );
  const mappedEntries = useMemo(
    () =>
      Object.entries(repoMappings).sort(([a], [b]) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      ),
    [repoMappings]
  );
  const unmappedRepos = useMemo(
    () =>
      availableRepos
        .filter((r) => !repoMappings[r.fullName])
        .sort((a, b) =>
          a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' })
        ),
    [availableRepos, repoMappings]
  );

  useEffect(() => {
    if (reposError || !installation || !isAdmin) return;
    if (unmappedRepos.length === 0) {
      if (newRepoName && repoMappings[newRepoName]) {
        setNewRepoName('');
      }
      return;
    }
    const stillUnmapped = unmappedRepos.some((r) => r.fullName === newRepoName);
    if (!stillUnmapped) {
      setNewRepoName(unmappedRepos[0].fullName);
    }
  }, [
    unmappedRepos,
    newRepoName,
    repoMappings,
    reposError,
    installation,
    isAdmin,
  ]);

  const handleSettingChange = (key, value) => {
    patchInstallation(
      { settings: { ...settings, [key]: value } },
      'Policy settings saved.'
    );
  };

  const handleAddRepo = async (e) => {
    e.preventDefault();
    const repo = newRepoName.trim();
    if (!repo || !repo.includes('/')) {
      setError('Enter a repository in owner/repo format.');
      return;
    }
    const targetInst = findInstallationForRepo(repo);
    const mapping = {
      teamId: newRepoTeamId || teams[0]?.id || '',
      syncMode: 'two_way',
      statusLabels: true,
    };
    const payload = {
      repoMappingPatch: {
        repoFullName: repo,
        mapping,
      },
    };
    if (targetInst?.installationId) {
      payload.installationId = targetInst.installationId;
    }
    const ok = await patchInstallation(payload, `Mapped ${repo}.`);
    if (ok) {
      setNewRepoName('');
    }
  };

  const handleUpdateRepo = (repoFullName, patch) => {
    const targetInst = findInstallationForRepo(repoFullName);
    const existing = targetInst?.repoMappings?.[repoFullName] || {};
    const payload = {
      repoMappingPatch: {
        repoFullName,
        mapping: {
          ...existing,
          ...patch,
        },
      },
    };
    if (targetInst?.installationId) {
      payload.installationId = targetInst.installationId;
    }
    patchInstallation(payload, `Updated ${repoFullName}.`);
  };

  const handleRemoveRepo = (repoFullName) => {
    const targetInst = findInstallationForRepo(repoFullName);
    const payload = {
      repoMappingPatch: {
        repoFullName,
        mapping: null,
      },
    };
    if (targetInst?.installationId) {
      payload.installationId = targetInst.installationId;
    }
    patchInstallation(payload, `Removed ${repoFullName}.`);
  };

  const handleImportIssues = async (repoFullName, teamId) => {
    if (!currentWorkspace?.id) return;
    setImportingRepo(repoFullName);
    setError(null);
    try {
      const res = await api.post(
        `/workspaces/${currentWorkspace.id}/integrations/github/import`,
        {
          repoFullName,
          teamId,
          includeClosed,
        }
      );
      const count = res?.importedCount ?? res?.imported ?? res?.count ?? 0;
      showNotice(`Imported ${count} issue${count === 1 ? '' : 's'} from ${repoFullName}.`);
    } catch (err) {
      setError(err.message || `Failed to import issues from ${repoFullName}.`);
    } finally {
      setImportingRepo(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-accent" />
        <span>Loading GitHub integration</span>
      </div>
    );
  }

  if (loadedWorkspaceId !== currentWorkspace?.id) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4 text-xs">
        <span>Could not load GitHub settings. {error}</span>
        <button
          type="button"
          onClick={loadConfig}
          className="h-8 rounded-md border border-border px-3 font-medium transition-colors duration-150 ease-out hover:bg-surface-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-medium tracking-tight text-text-primary">
          Integrations
        </h1>
        <p className="mt-1 text-xs text-text-secondary">
          Connect GitHub repositories for two-way issue and comment synchronization.
        </p>
      </div>

      {error && (
        <Status
          status="danger"
          className="w-full justify-start px-3 py-2 whitespace-normal"
        >
          <StatusIndicator />
          <StatusLabel>{error}</StatusLabel>
        </Status>
      )}

      {notice && (
        <Status
          status="online"
          className="w-full justify-start px-3 py-2 whitespace-normal"
        >
          <StatusIndicator />
          <StatusLabel>{notice}</StatusLabel>
        </Status>
      )}

      {(pickerLoading || pickerToken) && (
        <div className="rounded-lg border border-border bg-surface p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h2 className="text-sm font-medium text-text-primary">
                Select a GitHub account to link
              </h2>
              <p className="mt-1 text-xs text-text-secondary">
                Choose any account or organization where Orbital Sync is installed.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startGithubRedirect('install-url')}
                disabled={connecting}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Install on another account</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickerToken(null);
                  setPickerAccounts([]);
                }}
                className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              >
                Close
              </button>
            </div>
          </div>

          {pickerLoading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Loading verified GitHub accounts</span>
            </div>
          ) : pickerAccounts.length === 0 ? (
            <p className="py-2 text-xs text-text-secondary">
              No Orbital Sync installations were found on your GitHub account. Use Connect GitHub to install it first.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border bg-background">
              {pickerAccounts.map((acc) => {
                const alreadyLinked = installations.some(
                  (inst) => String(inst.installationId) === String(acc.installationId)
                );
                return (
                  <div
                    key={acc.installationId}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <Pill className="font-mono tabular-nums text-text-primary">
                        @{acc.accountLogin}
                      </Pill>
                      <span className="text-text-muted">{acc.accountType}</span>
                      <Pill className="font-mono tabular-nums text-text-muted">
                        {acc.installationId}
                      </Pill>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConnectVerified(acc.installationId)}
                      disabled={alreadyLinked || linkingId === acc.installationId}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                    >
                      {linkingId === acc.installationId && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>{alreadyLinked ? 'Connected' : 'Connect'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Connection card */}
      <div className="rounded-lg border border-border bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <Github className="h-4 w-4 text-text-primary" />
            <h2 className="text-sm font-medium text-text-primary">GitHub App</h2>
            {hasInstallations ? (
              <Status status="online">
                <StatusIndicator />
                <StatusLabel>
                  Connected
                  {installations.length > 1 ? ` (${installations.length})` : ''}
                </StatusLabel>
              </Status>
            ) : (
              <Status status="unstarted">
                <StatusIndicator />
                <StatusLabel>Not connected</StatusLabel>
              </Status>
            )}
          </div>

          {hasInstallations && isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => startGithubRedirect('install-url')}
                disabled={connecting || saving}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Install on new account</span>
              </button>
              <button
                type="button"
                onClick={() => startGithubRedirect('oauth-url')}
                disabled={connecting || saving}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {connecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>Connect another account</span>
              </button>
            </div>
          )}
        </div>

        {hasInstallations ? (
          <div className="space-y-3">
            <div className="divide-y divide-border rounded-md border border-border bg-background">
              {installations.map((inst) => (
                <div
                  key={inst.installationId}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-3 text-text-secondary">
                    <Pill className="font-mono tabular-nums text-text-primary">
                      @{inst.accountLogin}
                    </Pill>
                    <span className="text-text-muted">Installation ID</span>
                    <Pill className="font-mono tabular-nums text-text-muted">
                      {inst.installationId}
                    </Pill>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDisconnect(inst.installationId)}
                      disabled={saving}
                      aria-label={`Disconnect @${inst.accountLogin}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-danger transition-colors hover:bg-surface-hover disabled:opacity-50"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      <span>Disconnect</span>
                    </button>
                  )}
                </div>
              ))}
            </div>

            {isAdmin && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowManualConnect((prev) => !prev)}
                  aria-expanded={showManualConnect}
                  className="inline-flex items-center gap-1 text-xs text-text-muted transition-colors hover:text-text-primary"
                >
                  {showManualConnect ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>Manual connect</span>
                </button>

                {showManualConnect && (
                  <form
                    onSubmit={handleConnect}
                    className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
                  >
                    <div>
                      <label
                        htmlFor="gh-installation-id"
                        className="mb-1 block text-xs font-medium text-text-secondary"
                      >
                        Installation ID
                      </label>
                      <input
                        id="gh-installation-id"
                        type="text"
                        required
                        value={installationIdInput}
                        onChange={(e) => setInstallationIdInput(e.target.value)}
                        placeholder="12345678"
                        className="h-9 w-full rounded-md border border-border bg-background px-3 font-mono text-xs tabular-nums text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="gh-account-login"
                        className="mb-1 block text-xs font-medium text-text-secondary"
                      >
                        GitHub org or user
                      </label>
                      <input
                        id="gh-account-login"
                        type="text"
                        required
                        value={accountLoginInput}
                        onChange={(e) => setAccountLoginInput(e.target.value)}
                        placeholder="acme-org"
                        className="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-4 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50 sm:w-auto"
                      >
                        {saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                        <span>Save connection</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        ) : isAdmin ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-text-secondary">
                Install the Orbital GitHub App on an organization or account to sync issues and comments.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => startGithubRedirect('install-url')}
                  disabled={connecting || saving}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-background px-4 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Install on new account</span>
                </button>
                <button
                  type="button"
                  onClick={() => startGithubRedirect('oauth-url')}
                  disabled={connecting || saving}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  {connecting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Github className="h-3.5 w-3.5" />
                  )}
                  <span>Connect GitHub</span>
                </button>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setShowManualConnect((prev) => !prev)}
                aria-expanded={showManualConnect}
                className="inline-flex items-center gap-1 text-xs text-text-muted transition-colors hover:text-text-primary"
              >
                {showManualConnect ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <span>Manual connect</span>
              </button>

              {showManualConnect && (
                <form
                  onSubmit={handleConnect}
                  className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
                >
                  <div>
                    <label
                      htmlFor="gh-installation-id"
                      className="mb-1 block text-xs font-medium text-text-secondary"
                    >
                      Installation ID
                    </label>
                    <input
                      id="gh-installation-id"
                      type="text"
                      required
                      value={installationIdInput}
                      onChange={(e) => setInstallationIdInput(e.target.value)}
                      placeholder="12345678"
                      className="h-9 w-full rounded-md border border-border bg-background px-3 font-mono text-xs tabular-nums text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="gh-account-login"
                      className="mb-1 block text-xs font-medium text-text-secondary"
                    >
                      GitHub org or user
                    </label>
                    <input
                      id="gh-account-login"
                      type="text"
                      required
                      value={accountLoginInput}
                      onChange={(e) => setAccountLoginInput(e.target.value)}
                      placeholder="acme-org"
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-4 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50 sm:w-auto"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      <span>Save connection</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-text-muted">
            Ask a workspace owner or admin to connect a GitHub App installation.
          </p>
        )}
      </div>

      {/* Policy controls & repository mappings */}
      {installation && (
        <>
          <div className="rounded-lg border border-border bg-surface p-6 space-y-4">
            <h2 className="text-sm font-medium text-text-primary">Sync policies</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="gh-publish-permission"
                  className="mb-1.5 block text-xs font-medium text-text-secondary"
                >
                  Who can publish
                </label>
                <select
                  id="gh-publish-permission"
                  disabled={!isAdmin || saving}
                  value={settings.publishPermission}
                  onChange={(e) =>
                    handleSettingChange('publishPermission', e.target.value)
                  }
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
                >
                  <option value="admins">Admins only</option>
                  <option value="all_members">All members</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="gh-publish-default"
                  className="mb-1.5 block text-xs font-medium text-text-secondary"
                >
                  Publish default
                </label>
                <select
                  id="gh-publish-default"
                  disabled={!isAdmin || saving}
                  value={settings.publishDefault}
                  onChange={(e) =>
                    handleSettingChange('publishDefault', e.target.value)
                  }
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
                >
                  <option value="opt_in">Opt-in per issue</option>
                  <option value="opt_out">Publish by default</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="gh-delete-behavior"
                  className="mb-1.5 block text-xs font-medium text-text-secondary"
                >
                  On issue delete
                </label>
                <select
                  id="gh-delete-behavior"
                  disabled={!isAdmin || saving}
                  value={settings.deleteBehavior}
                  onChange={(e) =>
                    handleSettingChange('deleteBehavior', e.target.value)
                  }
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
                >
                  <option value="unlink">Unlink only</option>
                  <option value="close_not_planned">Close as not planned</option>
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium text-text-primary">
                  Repository mappings
                </h2>
                <p className="mt-0.5 text-xs text-text-muted">
                  Map GitHub repositories to Orbital teams and configure sync direction.
                </p>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
                <input
                  type="checkbox"
                  checked={includeClosed}
                  onChange={(e) => setIncludeClosed(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border bg-background accent-accent"
                />
                <span>Include closed</span>
              </label>
            </div>

            {isAdmin && (
              <div className="space-y-2">
                <form onSubmit={handleAddRepo} className="flex flex-col gap-2 sm:flex-row">
                  {reposError ? (
                    <input
                      type="text"
                      value={newRepoName}
                      onChange={(e) => setNewRepoName(e.target.value)}
                      placeholder="owner/repo"
                      aria-label="Repository name"
                      className="h-9 flex-1 rounded-md border border-border bg-background px-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                    />
                  ) : (
                    <div className="relative flex-1">
                      <select
                        value={newRepoName}
                        onChange={(e) => setNewRepoName(e.target.value)}
                        aria-label="Repository name"
                        disabled={reposLoading || unmappedRepos.length === 0}
                        className="h-9 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
                      >
                        {reposLoading ? (
                          <option value="">Loading repositories</option>
                        ) : unmappedRepos.length === 0 ? (
                          <option value="">
                            {availableRepos.length > 0
                              ? 'All accessible repositories are already mapped'
                              : 'No repositories granted to this installation'}
                          </option>
                        ) : (
                          unmappedRepos.map((repo) => (
                            <option key={repo.fullName} value={repo.fullName}>
                              {repo.fullName}
                              {repo.private ? ' (private)' : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={loadRepos}
                    disabled={reposLoading}
                    aria-label="Refresh repositories"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
                  >
                    {reposLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <select
                    value={newRepoTeamId}
                    onChange={(e) => setNewRepoTeamId(e.target.value)}
                    aria-label="Team for repository"
                    className="h-9 rounded-md border border-border bg-background px-3 text-xs text-text-primary focus:border-accent focus:outline-none"
                  >
                    {teams.map((t) => (
                      <option key={t.id || t._id} value={t.id || t._id}>
                        {t.name} ({t.key})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={
                      saving ||
                      !newRepoName.trim() ||
                      (!reposError && (reposLoading || unmappedRepos.length === 0))
                    }
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add repo</span>
                  </button>
                </form>

                {reposError && (
                  <p className="text-xs text-warning">
                    {reposError} Enter a repository manually in owner/repo format.
                  </p>
                )}

                {repoLoadErrors.length > 0 && (
                  <Status
                    status="warning"
                    className="w-full justify-start px-3 py-2 whitespace-normal"
                  >
                    <StatusIndicator />
                    <StatusLabel>
                      Could not load repositories for{' '}
                      <span className="font-mono">
                        {repoLoadErrors
                          .map((err) => `@${err.accountLogin || err.installationId}`)
                          .join(', ')}
                      </span>
                      . Other accounts loaded normally.
                    </StatusLabel>
                  </Status>
                )}
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Repository</TableHead>
                  <TableHead>Team</TableHead>
                  <TableHead>Sync mode</TableHead>
                  <TableHead>Status labels</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mappedEntries.length === 0 ? (
                  <TableEmpty colSpan={5}>
                    <span className="text-xs text-text-muted">
                      No repositories mapped yet.
                    </span>
                  </TableEmpty>
                ) : (
                  mappedEntries.map(([repoFullName, cfg]) => {
                    const team = teams.find(
                      (t) => (t.id || t._id) === cfg.teamId
                    );
                    const isImporting = importingRepo === repoFullName;

                    return (
                      <TableRow key={repoFullName}>
                        <TableCell>
                          <Pill className="font-mono text-[11px] text-text-primary">
                            {repoFullName}
                          </Pill>
                        </TableCell>
                        <TableCell>
                          <select
                            aria-label={`Team for ${repoFullName}`}
                            disabled={!isAdmin || saving}
                            value={cfg.teamId || ''}
                            onChange={(e) =>
                              handleUpdateRepo(repoFullName, {
                                teamId: e.target.value,
                              })
                            }
                            className="h-8 rounded-md border border-border bg-background px-2 text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
                          >
                            {teams.map((t) => (
                              <option key={t.id || t._id} value={t.id || t._id}>
                                {t.name} ({t.key})
                              </option>
                            ))}
                            {!team && cfg.teamId && (
                              <option value={cfg.teamId}>{cfg.teamId}</option>
                            )}
                          </select>
                        </TableCell>
                        <TableCell>
                          <select
                            aria-label={`Sync mode for ${repoFullName}`}
                            disabled={!isAdmin || saving}
                            value={cfg.syncMode || 'two_way'}
                            onChange={(e) =>
                              handleUpdateRepo(repoFullName, {
                                syncMode: e.target.value,
                              })
                            }
                            className="h-8 rounded-md border border-border bg-background px-2 text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
                          >
                            <option value="two_way">Two-way</option>
                            <option value="inbound">Inbound only</option>
                            <option value="off">Off</option>
                          </select>
                        </TableCell>
                        <TableCell>
                          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
                            <input
                              type="checkbox"
                              aria-label={`Status labels for ${repoFullName}`}
                              disabled={!isAdmin || saving}
                              checked={Boolean(cfg.statusLabels)}
                              onChange={(e) =>
                                handleUpdateRepo(repoFullName, {
                                  statusLabels: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-border bg-background accent-accent"
                            />
                            <span>{cfg.statusLabels ? 'On' : 'Off'}</span>
                          </label>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-2">
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleImportIssues(repoFullName, cfg.teamId)
                                }
                                disabled={isImporting}
                                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                              >
                                {isImporting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                                ) : (
                                  <Download className="h-3.5 w-3.5 text-text-muted" />
                                )}
                                <span>Import open issues</span>
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRepo(repoFullName)}
                                disabled={saving}
                                aria-label={`Remove ${repoFullName}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-text-muted transition-colors hover:bg-surface-hover hover:text-danger disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

export default GithubIntegrationsSettings;
