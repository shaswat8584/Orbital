import React, { useState, useEffect, useRef } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export function Snippet({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-surface',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function SnippetHeader({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 text-xs text-text-secondary',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function SnippetCopyButton({ value, className, label = 'Copy', onCopy }) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleCopy = async (e) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopied(true);
      onCopy?.(value);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? 'Copied' : label}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary',
        className
      )}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-success" />
          <span>Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function SnippetContent({ className, children, ...props }) {
  return (
    <pre
      className={cn(
        'overflow-x-auto bg-background p-3 font-mono text-xs leading-5 text-text-primary tabular-nums',
        className
      )}
      {...props}
    >
      <code>{children}</code>
    </pre>
  );
}
