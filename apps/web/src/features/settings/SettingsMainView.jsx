import React, { useState } from 'react';
import { User, Settings, Users, Bot } from 'lucide-react';
import { UserProfileSettingsView } from '../profile/UserProfileSettingsView.jsx';
import { WorkspaceSettingsView } from '../workspace/WorkspaceSettingsView.jsx';
import { WorkspaceMembersView } from '../workspace/WorkspaceMembersView.jsx';
import { ApiKeysSettingsView } from './ApiKeysSettingsView.jsx';

export function SettingsMainView({ initialTab = 'profile' }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  const tabs = [
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'workspace', label: 'Workspace Details', icon: Settings },
    { id: 'members', label: 'Members & Access', icon: Users },
    { id: 'api-keys', label: 'API Keys & MCP', icon: Bot },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top Navigation Tabs */}
      <div className="border-b border-border">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? 'border-accent text-text-primary bg-accent/5'
                    : 'border-transparent text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-accent' : 'text-text-muted'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === 'profile' && <UserProfileSettingsView />}
        {activeTab === 'workspace' && <WorkspaceSettingsView />}
        {activeTab === 'members' && <WorkspaceMembersView />}
        {activeTab === 'api-keys' && <ApiKeysSettingsView />}
      </div>
    </div>
  );
}

export default SettingsMainView;
