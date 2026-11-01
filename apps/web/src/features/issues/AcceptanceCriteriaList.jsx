import React, { useState } from 'react';
import { Check, Plus, Trash2, ListChecks } from 'lucide-react';

export function AcceptanceCriteriaList({ description = '', onChange }) {
  const [isAdding, setIsAdding] = useState(false);
  const [newCriteriaText, setNewCriteriaText] = useState('');

  // Parse all markdown task list items: "- [ ] text" or "- [x] text"
  const lines = description.split('\n');
  const criteriaItems = [];

  lines.forEach((line, index) => {
    const match = line.match(/^(\s*[-*]\s*\[([ xX])\]\s*)(.+)$/);
    if (match) {
      criteriaItems.push({
        lineIndex: index,
        checked: match[2].toLowerCase() === 'x',
        prefix: match[1],
        text: match[3].trim(),
      });
    }
  });

  const handleToggle = (item) => {
    const newLines = [...lines];
    const currentLine = newLines[item.lineIndex];
    if (item.checked) {
      // Uncheck: replace [x] with [ ]
      newLines[item.lineIndex] = currentLine.replace(/\[[xX]\]/, '[ ]');
    } else {
      // Check: replace [ ] with [x]
      newLines[item.lineIndex] = currentLine.replace(/\[ \]/, '[x]');
    }
    onChange(newLines.join('\n'));
  };

  const handleDelete = (item) => {
    const newLines = lines.filter((_, idx) => idx !== item.lineIndex);
    onChange(newLines.join('\n'));
  };

  const handleAddCriteria = (e) => {
    if (e) e.preventDefault();
    const trimmed = newCriteriaText.trim();
    if (!trimmed) {
      setIsAdding(false);
      return;
    }

    const newLines = [...lines];
    // Check if there's already an "Acceptance Criteria" header
    const headerIndex = newLines.findIndex((l) =>
      l.toLowerCase().includes('acceptance criteria')
    );

    const newItemLine = `- [ ] ${trimmed}`;

    if (headerIndex !== -1) {
      // Insert right after the header or at the end of the existing criteria block
      let insertIndex = headerIndex + 1;
      while (
        insertIndex < newLines.length &&
        newLines[insertIndex].match(/^\s*[-*]\s*\[([ xX])\]/)
      ) {
        insertIndex++;
      }
      newLines.splice(insertIndex, 0, newItemLine);
    } else {
      // Append section header if description doesn't have it
      if (newLines.length > 0 && newLines[newLines.length - 1].trim() !== '') {
        newLines.push('');
      }
      newLines.push('### Acceptance Criteria');
      newLines.push(newItemLine);
    }

    onChange(newLines.join('\n'));
    setNewCriteriaText('');
    setIsAdding(false);
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-accent" />
          <h4 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
            Acceptance Criteria
          </h4>
          {criteriaItems.length > 0 && (
            <span className="text-[11px] text-text-muted font-mono">
              ({criteriaItems.filter((i) => i.checked).length}/{criteriaItems.length})
            </span>
          )}
        </div>

        {!isAdding && (
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1 text-xs text-accent hover:text-accent-hover transition-colors font-medium px-2 py-0.5 rounded hover:bg-accent/10"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add criteria</span>
          </button>
        )}
      </div>

      {/* Criteria Checklist Items */}
      {criteriaItems.length > 0 ? (
        <div className="space-y-1.5">
          {criteriaItems.map((item, idx) => (
            <div
              key={`${item.lineIndex}-${idx}`}
              className="flex items-start gap-2.5 p-2 rounded-md hover:bg-surface-hover/70 transition-colors group select-none"
            >
              <button
                type="button"
                onClick={() => handleToggle(item)}
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 transition-all ${
                  item.checked
                    ? 'bg-accent text-white border border-accent shadow-sm'
                    : 'border border-border bg-background hover:border-accent/70'
                }`}
                title={item.checked ? 'Mark uncompleted' : 'Mark completed'}
                aria-label={item.checked ? 'Mark uncompleted' : 'Mark completed'}
              >
                {item.checked && <Check className="w-3 h-3 stroke-[3]" />}
              </button>

              <span
                onClick={() => handleToggle(item)}
                className={`flex-1 text-xs leading-relaxed cursor-pointer transition-colors ${
                  item.checked
                    ? 'line-through text-text-muted/70'
                    : 'text-text-primary'
                }`}
              >
                {item.text}
              </span>

              <button
                type="button"
                onClick={() => handleDelete(item)}
                className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-danger p-1 rounded hover:bg-danger/10 transition-all"
                title="Remove criterion"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        !isAdding && (
          <p className="text-xs text-text-muted italic py-1">
            No acceptance criteria defined yet. Click &quot;Add criteria&quot; to specify testable requirements.
          </p>
        )
      )}

      {/* Inline Add Input */}
      {isAdding && (
        <form onSubmit={handleAddCriteria} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            autoFocus
            value={newCriteriaText}
            onChange={(e) => setNewCriteriaText(e.target.value)}
            placeholder="Type acceptance criterion..."
            className="flex-1 text-xs px-3 py-1.5 rounded-md bg-background border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent-hover transition-colors shadow-sm"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAdding(false);
              setNewCriteriaText('');
            }}
            className="px-2.5 py-1.5 rounded-md text-xs text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}

export default AcceptanceCriteriaList;

