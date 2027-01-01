import { Orbit } from 'lucide-react';
import { LEGAL_INFO } from './legalInfo.js';

// Shared frame for the public pages. They work signed in or out, so they link with plain anchors.
export function LegalPage({ title, children }) {
  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-12 max-w-3xl items-center justify-between px-4">
          <a href="/" className="flex items-center gap-2 text-sm font-medium text-text-primary">
            <Orbit className="h-4 w-4 text-accent" aria-hidden="true" />
            {LEGAL_INFO.appName}
          </a>
          <nav className="flex items-center gap-4 text-xs text-text-secondary">
            <a href="/privacy-policy" className="transition-colors hover:text-text-primary">
              Privacy policy
            </a>
            <a href="/delete-account" className="transition-colors hover:text-text-primary">
              Delete account
            </a>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-2xl font-semibold text-text-primary">{title}</h1>
        <p className="mt-2 text-xs text-text-muted">
          Last updated <span className="font-mono tabular-nums">{LEGAL_INFO.lastUpdated}</span>
        </p>
        <div className="legal-body mt-8 space-y-8 text-sm leading-6 text-text-secondary">{children}</div>
      </main>
    </div>
  );
}

export function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-medium text-text-primary">{title}</h2>
      {children}
    </section>
  );
}

export function List({ items }) {
  return (
    <ul className="list-disc space-y-2 pl-6">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function ContactLink() {
  return (
    <a href={`mailto:${LEGAL_INFO.contactEmail}`} className="text-accent underline underline-offset-4">
      {LEGAL_INFO.contactEmail}
    </a>
  );
}
