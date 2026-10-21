import React from 'react';
import {
  Users,
  FolderKanban,
  ListTodo,
  Shield,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

export function WorkspaceOverviewView({ onNavigate }) {
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth();

  return (
    <div className="max-w-5xl space-y-8">
      {/* Welcome Banner */}
      <div className="bg-surface border border-border rounded-lg p-6 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Workspace Active
              </span>
              <span className="text-border">•</span>
              <span className="text-xs text-text-muted capitalize">Role: {currentWorkspace?.role}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              {currentWorkspace?.name}
            </h1>
            <p className="text-xs text-text-secondary">
              Logged in as <span className="text-text-primary font-medium">{user?.name}</span> ({user?.email})
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('members')}
              className="h-8 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Invite members</span>
            </button>
            <button
              onClick={() => onNavigate('settings')}
              className="h-8 px-3 rounded-md bg-surface-hover hover:bg-surface-active border border-border text-xs text-text-secondary hover:text-text-primary transition-colors"
            >
              Settings
            </button>
          </div>
        </div>
      </div>

      {/* Feature Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('issues')}
          className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <ListTodo className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Issue Tracking
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Linear-style fast issue creation, customizable statuses, and keyboard shortcuts.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Core Workflow</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('projects')}
          className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <FolderKanban className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Projects
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Track project initiatives, owners, and progress calculated from associated issues.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Initiatives</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('members')}
          className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
              <Shield className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors">
              Access & Roles
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Multi-tenant security boundaries isolating workspace members and permissions.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
            <span>Members & Permissions</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>

      {/* Workspace Details Card */}
      <div className="bg-surface border border-border rounded-lg p-5">
        <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
          Workspace Details
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="bg-background/50 border border-border rounded p-3">
            <div className="text-text-muted">Slug Identifier</div>
            <div className="font-mono text-text-primary font-medium mt-1">
              {currentWorkspace?.slug}
            </div>
          </div>
          <div className="bg-background/50 border border-border rounded p-3">
            <div className="text-text-muted">Membership Role</div>
            <div className="text-text-primary capitalize font-medium mt-1">
              {currentWorkspace?.role}
            </div>
          </div>
          <div className="bg-background/50 border border-border rounded p-3">
            <div className="text-text-muted">Data Isolation</div>
            <div className="text-success font-medium mt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
              Enforced by Server
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WorkspaceOverviewView;
