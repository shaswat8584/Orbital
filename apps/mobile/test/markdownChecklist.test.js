import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCriteria,
  toggleCriteria,
  addCriteria,
  deleteCriteria,
} from '../src/lib/markdownChecklist.js';

test('parseCriteria handles mixed CRLF/LF line endings and preserves raw lines', () => {
  const input = 'Intro\r\n### Acceptance Criteria\r\n- [ ] First\r\n- [x] Second\n- [X] Third';
  const parsed = parseCriteria(input);

  assert.equal(parsed.header, 1);
  assert.equal(parsed.fence, null);
  assert.equal(parsed.items.length, 3);
  assert.deepEqual(
    parsed.items.map((item) => ({ index: item.index, checked: item.checked, text: item.text })),
    [
      { index: 2, checked: false, text: 'First' },
      { index: 3, checked: true, text: 'Second' },
      { index: 4, checked: true, text: 'Third' },
    ]
  );
});

test('parseCriteria ignores tasks inside backtick and tilde fenced code blocks', () => {
  const input = [
    '### Acceptance Criteria',
    '- [ ] Real task',
    '```markdown',
    '- [ ] Fake backtick task',
    '### Acceptance Criteria',
    '```',
    '~~~md',
    '- [x] Fake tilde task',
    '~~~',
    '- [x] Second real task',
  ].join('\n');

  const parsed = parseCriteria(input);
  assert.equal(parsed.header, 0);
  assert.equal(parsed.fence, null);
  assert.deepEqual(
    parsed.items.map((item) => item.text),
    ['Real task', 'Second real task']
  );
});

test('toggleCriteria and deleteCriteria use original lineIndex for duplicate tasks', () => {
  const input = '### Acceptance Criteria\r\n- [ ] Same text\r\n- [ ] Same text\n- [ ] Last';

  const toggledSecond = toggleCriteria(input, 2);
  assert.equal(
    toggledSecond,
    '### Acceptance Criteria\r\n- [ ] Same text\r\n- [x] Same text\n- [ ] Last'
  );

  const deletedFirst = deleteCriteria(toggledSecond, 1);
  assert.equal(deletedFirst, '### Acceptance Criteria\r\n- [x] Same text\n- [ ] Last');
});

test('detects ATX and setext Acceptance Criteria headings case-insensitively', () => {
  const atx = '##   acceptance criteria:   ##\n- [ ] One';
  assert.equal(parseCriteria(atx).header, 0);

  const setext = 'Acceptance Criteria:\n====================\n- [ ] One';
  assert.equal(parseCriteria(setext).header, 1);

  const setextDash = 'acceptance criteria\n---\n- [ ] One';
  assert.equal(parseCriteria(setextDash).header, 1);
});

test('addCriteria appends under existing heading and preserves detected newline', () => {
  const input = 'Overview\r\n\r\n### Acceptance Criteria\r\n- [ ] First\r\n\r\nNotes\r\n';
  const updated = addCriteria(input, '  Second  ');

  assert.equal(
    updated,
    'Overview\r\n\r\n### Acceptance Criteria\r\n- [ ] First\r\n- [ ] Second\r\n\r\nNotes\r\n'
  );
});

test('addCriteria inserts new section before an unfinished code fence', () => {
  const input = 'Summary\n```js\nconst x = 1;\n- [ ] not a task';
  const updated = addCriteria(input, 'Handle edge case');

  assert.equal(
    updated,
    'Summary\n### Acceptance Criteria\n- [ ] Handle edge case\n\n```js\nconst x = 1;\n- [ ] not a task'
  );
});

test('addCriteria handles empty description and ignores blank text', () => {
  assert.equal(addCriteria('', '   '), '');
  assert.equal(addCriteria('', 'First criterion'), '### Acceptance Criteria\n- [ ] First criterion');
});

test('toggleCriteria and deleteCriteria are no-ops for invalid line indexes', () => {
  const input = 'Plain text\n- [ ] Item';
  assert.equal(toggleCriteria(input, 0), input);
  assert.equal(toggleCriteria(input, 99), input);
  assert.equal(deleteCriteria(input, 0), input);
  assert.equal(deleteCriteria(input, -1), input);
});
