import React, { useState } from 'react';
import { Check, Plus, Trash2, ListChecks } from 'lucide-react';

function parseCriteria(description) {
  // Keep each original line ending so a checkbox edit only changes its marker.
  const lines = description.match(/[^\r\n]*(?:\r\n?|\n)|[^\r\n]+$/g) || [];
  const items = [];
  let fence = null;
  let header = -1;
  for (const [index, raw] of lines.entries()) {
    const line = raw.trimEnd();
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1].startsWith(fence.marker) && !marker[2]) fence = null;
      continue;
    }
    if (marker && !(marker[1][0] === '`' && marker[2].includes('`'))) {
      fence = { marker: marker[1], index };
      continue;
    }
    if (header === -1) {
      if (/^ {0,3}#{1,6}\s+acceptance criteria:?(?:\s+#+)?$/i.test(line)) header = index;
      if (/^ {0,3}acceptance criteria:?$/i.test(line) && /^ {0,3}(?:=+|-+)\s*$/.test(lines[index + 1])) header = index + 1;
    }
    const task = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (task) items.push({ index, checked: task[1] !== ' ', text: task[2] });
  }
  return { lines, items, header, fence };
}

export function AcceptanceCriteriaList({ description = '', onChange, disabled = false }) {
  const [isAdding, setIsAdding] = useState(false);
  const [newCriteriaText, setNewCriteriaText] = useState('');
  const { lines, items, header, fence } = parseCriteria(description ?? '');

  const handleToggle = ({ index, checked }) => {
    const next = [...lines];
    next[index] = lines[index].replace(/\[[ xX]\]/, checked ? '[ ]' : '[x]');
    onChange(next.join(''));
  };

  const handleDelete = (index) => {
    onChange(lines.filter((_, i) => i !== index).join(''));
  };

  const handleAddCriteria = async (event) => {
    event.preventDefault();
    const trimmed = newCriteriaText.trim();
    if (disabled || !trimmed) return;

    const newline = description?.match(/\r\n?|\n/)?.[0] || '\n';
    const task = '- [ ] ' + trimmed;
    let updated;
    if (header >= 0) {
      let end = header;
      for (const item of items) {
        if (item.index <= header) continue;
        if (lines.slice(end + 1, item.index).some((line) => line.trim())) break;
        end = item.index;
      }
      const next = [...lines];
      next[end] = lines[end].replace(/(\r\n?|\n)?$/, (ending) => newline + task + ending);
      updated = next.join('');
    } else {
      // Never append a new section inside an unfinished code example.
      const start = fence?.index ?? lines.length;
      const before = lines.slice(0, start).join('');
      const after = lines.slice(start).join('');
      const section = '### Acceptance Criteria' + newline + task;
      const separator = before && !before.endsWith(newline) ? newline + newline : '';
      updated = before + separator + section + (after ? newline + newline + after : '');
    }
    if (await onChange(updated) === false) return;
    setNewCriteriaText('');
    setIsAdding(false);
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-accent" />
          <h4 className="text-xs font-medium text-text-primary">Acceptance criteria</h4>
          {items.length > 0 && (
            <span className="text-xs text-text-muted font-mono tabular-nums">
              ({items.filter((item) => item.checked).length}/{items.length})
            </span>
          )}
        </div>
        {!isAdding && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsAdding(true)}
            className="flex h-8 items-center gap-1 rounded px-2 text-xs font-medium text-accent transition-colors duration-150 ease-out hover:bg-surface-hover disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add criteria
          </button>
        )}
      </div>

      {items.length > 0 ? (
        <div className="space-y-1">
          {items.map((item) => (
            <div key={item.index} className="group flex min-h-10 items-center gap-2 rounded-md px-2 transition-colors duration-150 ease-out hover:bg-surface-hover">
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleToggle(item)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs disabled:opacity-50"
                title={item.checked ? 'Mark uncompleted' : 'Mark completed'}
                aria-label={item.checked ? 'Mark uncompleted' : 'Mark completed'}
                aria-pressed={item.checked}
              >
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${item.checked ? 'bg-accent text-background' : 'border border-border bg-background'}`}>
                  {item.checked && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className={`break-words ${item.checked ? 'line-through text-text-muted' : 'text-text-primary'}`}>
                  {item.text}
                </span>
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleDelete(item.index)}
                className="rounded p-1 text-text-muted opacity-0 transition-opacity duration-150 ease-out hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
                title="Remove criterion"
                aria-label="Remove criterion"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : !isAdding && (
        <p className="py-1 text-xs text-text-muted">No acceptance criteria defined yet.</p>
      )}

      {isAdding && (
        <form onSubmit={handleAddCriteria} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            autoFocus
            disabled={disabled}
            value={newCriteriaText}
            onChange={(event) => setNewCriteriaText(event.target.value)}
            placeholder="Type acceptance criterion..."
            aria-label="Acceptance criterion"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={disabled || !newCriteriaText.trim()}
            className="h-8 rounded-md bg-accent px-3 text-xs font-medium text-background transition-colors duration-150 ease-out hover:bg-accent-hover disabled:opacity-50"
          >
            Add
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setIsAdding(false);
              setNewCriteriaText('');
            }}
            className="h-8 rounded-md px-3 text-xs text-text-muted transition-colors duration-150 ease-out hover:bg-surface-hover hover:text-text-primary"
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}

export default AcceptanceCriteriaList;
