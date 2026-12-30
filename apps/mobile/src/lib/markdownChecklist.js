const LINE_REGEX = /[^\r\n]*(?:\r\n?|\n)|[^\r\n]+$/g;
const FENCE_REGEX = /^\s*(`{3,}|~{3,})(.*)$/;
const ATX_HEADER_REGEX = /^ {0,3}#{1,6}\s+acceptance criteria:?(?:\s+#+)?$/i;
const SETEXT_HEADER_REGEX = /^ {0,3}acceptance criteria:?$/i;
const SETEXT_UNDERLINE_REGEX = /^ {0,3}(?:=+|-+)\s*$/;
const TASK_REGEX = /^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/;

/**
 * Parse markdown acceptance criteria checklist items while preserving exact
 * line endings and ignoring fenced code blocks (backticks and tildes).
 */
export function parseCriteria(description = '') {
  const source = typeof description === 'string' ? description : '';
  const lines = source.match(LINE_REGEX) || [];
  const items = [];
  let fence = null;
  let header = -1;

  for (const [index, raw] of lines.entries()) {
    const line = raw.trimEnd();
    const marker = line.match(FENCE_REGEX);

    if (fence) {
      if (marker && marker[1].startsWith(fence.marker) && !marker[2]) {
        fence = null;
      }
      continue;
    }

    if (marker && !(marker[1][0] === '`' && marker[2].includes('`'))) {
      fence = { marker: marker[1], index };
      continue;
    }

    if (header === -1) {
      if (ATX_HEADER_REGEX.test(line)) {
        header = index;
      } else if (
        SETEXT_HEADER_REGEX.test(line) &&
        index + 1 < lines.length &&
        SETEXT_UNDERLINE_REGEX.test(lines[index + 1])
      ) {
        header = index + 1;
      }
    }

    const task = line.match(TASK_REGEX);
    if (task) {
      items.push({ index, checked: task[1] !== ' ', text: task[2] });
    }
  }

  return { lines, items, header, fence };
}

/**
 * Toggle the checkbox at an exact original lineIndex so duplicate task labels
 * always update the intended line and untouched line endings stay intact.
 */
export function toggleCriteria(description = '', lineIndex) {
  const source = typeof description === 'string' ? description : '';
  const { lines, items } = parseCriteria(source);
  const item = items.find((entry) => entry.index === lineIndex);
  if (!item) return source;

  const next = [...lines];
  next[lineIndex] = lines[lineIndex].replace(/\[[ xX]\]/, item.checked ? '[ ]' : '[x]');
  return next.join('');
}

/**
 * Append a new unchecked acceptance criterion under the first Acceptance Criteria
 * heading, or insert a new section before any unclosed code fence.
 */
export function addCriteria(description = '', text = '') {
  const source = typeof description === 'string' ? description : '';
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) return source;

  const { lines, items, header, fence } = parseCriteria(source);
  const newline = source.match(/\r\n?|\n/)?.[0] || '\n';
  const task = `- [ ] ${trimmed}`;

  if (header >= 0) {
    let end = header;
    for (const item of items) {
      if (item.index <= header) continue;
      if (lines.slice(end + 1, item.index).some((line) => line.trim())) break;
      end = item.index;
    }
    const next = [...lines];
    next[end] = lines[end].replace(/(\r\n?|\n)?$/, (ending) => `${newline}${task}${ending}`);
    return next.join('');
  }

  const start = fence?.index ?? lines.length;
  const before = lines.slice(0, start).join('');
  const after = lines.slice(start).join('');
  const section = `### Acceptance Criteria${newline}${task}`;
  const separator = before && !before.endsWith(newline) ? `${newline}${newline}` : '';
  return `${before}${separator}${section}${after ? `${newline}${newline}${after}` : ''}`;
}

/**
 * Remove the criterion at an exact original lineIndex without altering any
 * other line endings.
 */
export function deleteCriteria(description = '', lineIndex) {
  const source = typeof description === 'string' ? description : '';
  const { lines, items } = parseCriteria(source);
  if (!items.some((entry) => entry.index === lineIndex)) return source;

  return lines.filter((_, i) => i !== lineIndex).join('');
}
