import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { User, Settings, Users, Bot, Plug } from 'lucide-react';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { UserProfileSettingsView } from '../profile/UserProfileSettingsView.jsx';
import { WorkspaceSettingsView } from '../workspace/WorkspaceSettingsView.jsx';
import { WorkspaceMembersView } from '../workspace/WorkspaceMembersView.jsx';
import { ApiKeysSettingsView } from './ApiKeysSettingsView.jsx';
import { GithubIntegrationsSettings } from './GithubIntegrationsSettings.jsx';
import { Pill } from '../../components/kibo-ui/index.js';

export function SettingsMainView({ initialTab }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { tab: routeTab, workspaceSlug } = useParams();
  const { currentWorkspace } = useWorkspace();
  const [activeTabOverride, setActiveTabOverride] = useState(null);

  const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';

  const getTabFromPath = () => {
    // 1. Direct param from route like /:workspaceSlug/settings/:tab or /settings/:tab
    if (routeTab && ['profile', 'workspace', 'members', 'api-keys', 'integrations'].includes(routeTab)) {
      return routeTab;
    }
    // 2. Check path segments (supporting both scoped /:slug/settings/... and flat legacy /settings/...)
    // Skip the workspace slug, which may itself contain a word such as "members".
    const p = workspaceSlug ? location.pathname.slice(workspaceSlug.length + 1) : location.pathname;
    if (p.endsWith('/members') || p.includes('/members') || p.includes('/settings/members')) return 'members';
    if (p.endsWith('/integrations') || p.includes('/settings/integrations')) return 'integrations';
    if (p.endsWith('/api-keys') || p.includes('/api-keys') || p.includes('/settings/api-keys')) return 'api-keys';
    if (p.endsWith('/profile') || p.includes('/profile') || p.includes('/settings/profile')) return 'profile';
    if (p.endsWith('/settings/workspace') || p.includes('/workspace')) return 'workspace';
    if (p.endsWith('/settings')) return 'workspace';
    return initialTab || 'workspace';
  };

  const activeTab = activeTabOverride || getTabFromPath();

  useEffect(() => {
    setActiveTabOverride(null);
  }, [location.pathname, initialTab, routeTab]);

  const handleTabClick = (tabId) => {
    setActiveTabOverride(tabId);
    if (tabId === 'workspace') {
      navigate(`/${wsSlug}/settings`);
    } else {
      navigate(`/${wsSlug}/settings/${tabId}`);
    }
  };

  const tabs = [
    { id: 'workspace', label: 'Workspace Details', icon: Settings },
    { id: 'members', label: 'Members & Access', icon: Users },
    { id: 'api-keys', label: 'API Keys & MCP', icon: Bot },
    { id: 'integrations', label: 'Integrations', icon: Plug },
    { id: 'profile', label: 'My Profile', icon: User },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top Navigation Tabs */}
      <div className="border-b border-border flex items-center justify-between gap-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap rounded-t-md ${
                  isActive
                    ? 'border-accent text-text-primary bg-surface-active'
                    : 'border-transparent text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-accent' : 'text-text-muted'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        {currentWorkspace?.role && (
          <Pill className="hidden sm:inline-flex capitalize font-mono tabular-nums shrink-0 mb-1">
            {currentWorkspace.role}
          </Pill>
        )}
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === 'profile' && <UserProfileSettingsView />}
        {activeTab === 'workspace' && <WorkspaceSettingsView />}
        {activeTab === 'members' && <WorkspaceMembersView />}
        {activeTab === 'api-keys' && <ApiKeysSettingsView />}
        {activeTab === 'integrations' && (
          !currentWorkspace?.id || (workspaceSlug && currentWorkspace.slug !== workspaceSlug) ? (
            <div className="py-12 text-center text-xs text-text-muted">Loading workspace</div>
          ) : (
            <GithubIntegrationsSettings key={currentWorkspace.id} />
          )
        )}
      </div>
    </div>
  );
}

export default SettingsMainView;
