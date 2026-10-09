import React, { useState, useEffect } from 'react';
import { 
  Orbit, 
  Database, 
  Server, 
  AlertCircle, 
  Sun, 
  Moon, 
  Terminal, 
  Command,
  Layers,
  ShieldCheck,
  Check
} from 'lucide-react';

export function App() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('orbital-theme') || 'dark';
  });

  const [healthData, setHealthData] = useState(null);
  const [healthStatus, setHealthStatus] = useState('checking'); // checking | connected | error

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('orbital-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const checkHealth = async () => {
    setHealthStatus('checking');
    try {
      const response = await fetch('/api/v1/health');
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();
      setHealthData(data);
      setHealthStatus('connected');
    } catch (err) {
      console.warn('API health check error:', err);
      // Fallback direct check if proxy is initializing
      try {
        const directRes = await fetch('http://localhost:5000/api/v1/health');
        if (directRes.ok) {
          const directData = await directRes.json();
          setHealthData(directData);
          setHealthStatus('connected');
          return;
        }
      } catch {
        // Ignored
      }
      setHealthStatus('error');
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col font-sans transition-colors duration-150">
      {/* Top Navigation Bar */}
      <header className="h-14 border-b border-border bg-surface px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
            <Orbit className="w-5 h-5 animate-[spin_12s_linear_infinite]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-base tracking-tight text-text-primary">Orbital</span>
            <span className="px-2 py-0.5 text-[11px] font-medium bg-surface-active text-text-muted border border-border rounded">
              v1.0 • Phase 0
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-text-secondary bg-surface-hover px-2.5 py-1 rounded border border-border">
            <Command className="w-3.5 h-3.5 text-text-muted" />
            <span>Quick shortcut:</span>
            <kbd className="px-1.5 py-0.5 bg-surface text-text-primary font-mono text-[10px] rounded border border-border">
              C
            </kbd>
          </div>

          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-8 h-8 rounded-md bg-surface-hover hover:bg-surface-active border border-border flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Hero */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-10 flex flex-col gap-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-text-primary">
            Orbital Foundation
          </h1>
          <p className="text-text-secondary mt-1 text-sm md:text-base">
            Modern, keyboard-first issue tracking and project management for software teams.
          </p>
        </div>

        {/* System & Architecture Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* API Status */}
          <div className="bg-surface border border-border rounded-lg p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
                <Server className="w-4 h-4 text-accent" />
                <span>Express API</span>
              </div>
              {healthStatus === 'connected' ? (
                <span className="flex items-center gap-1.5 text-xs text-success font-medium bg-success/10 px-2 py-0.5 rounded border border-success/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
                  Online
                </span>
              ) : healthStatus === 'checking' ? (
                <span className="text-xs text-text-muted">Connecting...</span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-danger font-medium bg-danger/10 px-2 py-0.5 rounded border border-danger/20">
                  <AlertCircle className="w-3 h-3" />
                  Offline
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted">
              REST endpoint: <code className="text-text-secondary font-mono">/api/v1</code>
            </p>
            {healthData && (
              <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
                <span>Uptime:</span>
                <span className="font-mono">{healthData.uptime}s</span>
              </div>
            )}
          </div>

          {/* Database Status */}
          <div className="bg-surface border border-border rounded-lg p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
                <Database className="w-4 h-4 text-accent" />
                <span>MongoDB</span>
              </div>
              {healthData?.database?.status === 'connected' ? (
                <span className="flex items-center gap-1.5 text-xs text-success font-medium bg-success/10 px-2 py-0.5 rounded border border-success/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
                  Connected
                </span>
              ) : (
                <span className="text-xs text-text-muted font-mono">
                  {healthData?.database?.status || 'Standing by'}
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted">
              ODM: <span className="text-text-secondary font-medium">Mongoose 8</span>
            </p>
            <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
              <span>Port:</span>
              <span className="font-mono">27017</span>
            </div>
          </div>

          {/* Monorepo Architecture */}
          <div className="bg-surface border border-border rounded-lg p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
                <Layers className="w-4 h-4 text-accent" />
                <span>Monorepo</span>
              </div>
              <span className="text-xs text-accent font-medium bg-accent/10 px-2 py-0.5 rounded border border-accent/20">
                Workspaces
              </span>
            </div>
            <p className="text-xs text-text-muted">
              Structure: <code className="text-text-secondary font-mono">apps/web</code> & <code className="text-text-secondary font-mono">apps/api</code>
            </p>
            <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
              <span>Tooling:</span>
              <span>Vite + React 18</span>
            </div>
          </div>
        </div>

        {/* Phase Checklist */}
        <div className="bg-surface border border-border rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-accent" />
              <h2 className="text-base font-semibold text-text-primary">Phase 0 Checklist Completed</h2>
            </div>
            <button
              onClick={checkHealth}
              className="text-xs text-text-secondary hover:text-text-primary px-2.5 py-1 rounded bg-surface-hover border border-border hover:bg-surface-active transition-colors"
            >
              Refresh Status
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {[
              'npm workspaces established (apps/web & apps/api)',
              'React 18 + Vite development environment initialized',
              'Express REST API configured with Zod environment validation',
              'MongoDB connection and state reporting active',
              'Tailwind CSS tokens and dark/light theme configured',
              'Centralized error handling and standardized response format',
              'Vitest test runner configured for both frontend and backend',
              'Strict JavaScript & JSX only (zero TypeScript tooling)',
            ].map((item, index) => (
              <div key={index} className="flex items-start gap-2.5 py-1.5 text-text-secondary">
                <div className="w-4 h-4 rounded-full bg-success/15 text-success flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-2.5 h-2.5" />
                </div>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Next Step / Roadmap Banner */}
        <div className="bg-surface border border-border rounded-lg p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-accent mb-1">
              Ready for Phase 1
            </div>
            <h3 className="text-sm md:text-base font-medium text-text-primary">
              Authentication and Workspace Foundation
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              User models, secure sessions, multi-tenant workspace isolation, and member roles.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-text-secondary bg-surface-hover px-3 py-1.5 rounded border border-border">
              <Terminal className="w-3.5 h-3.5 text-text-muted" />
              <code>npm run dev</code>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-4 px-6 text-center text-xs text-text-muted bg-surface">
        Orbital Architecture • Modular Monolith • Strictly JavaScript
      </footer>
    </div>
  );
}

export default App;
