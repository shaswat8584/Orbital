import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AcceptanceCriteriaList } from './AcceptanceCriteriaList.jsx';

function addCriterion() {
  fireEvent.click(screen.getByText('Add criteria'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Ship' } });
  fireEvent.click(screen.getByText('Add'));
}

describe('AcceptanceCriteriaList', () => {
  it('edits only the actual task and preserves CRLF, whitespace and fenced examples', () => {
    const onChange = vi.fn();
    const example = '````md\r\n```\r\n- [ ] Sample\r\n````\r\n';
    const task = '  *  [X]  Release  \r\n';
    render(<AcceptanceCriteriaList description={example + task + 'More'} onChange={onChange} />);
    expect(screen.getByText('(1/1)')).toBeTruthy();
    fireEvent.click(screen.getByText('Release'));
    expect(onChange).toHaveBeenCalledWith(example + task.replace('[X]', '[ ]') + 'More');
    fireEvent.click(screen.getByTitle('Remove criterion'));
    expect(onChange).toHaveBeenLastCalledWith(example + 'More');
  });

  it.each([
    ['~~~md\n### Acceptance Criteria\n- [ ] Fake\n~~~\nSee acceptance criteria below.',
      '\n\n### Acceptance Criteria\n- [ ] Ship'],
    ['Acceptance criteria\n---\n\n- [x] Test', '\n- [ ] Ship'],
    ['## Acceptance criteria: ##', '\n- [ ] Ship'],
  ])('uses only a real heading in %s', async (description, suffix) => {
    const onChange = vi.fn();
    render(<AcceptanceCriteriaList description={description} onChange={onChange} />);
    expect(screen.queryByText('Fake')).toBeNull();
    addCriterion();
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(onChange).toHaveBeenCalledWith(description + suffix);
  });

  it('places new criteria before an unfinished code block', async () => {
    const onChange = vi.fn();
    render(<AcceptanceCriteriaList description="~~~" onChange={onChange} />);
    addCriterion();
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(onChange).toHaveBeenCalledWith('### Acceptance Criteria\n- [ ] Ship\n\n~~~');
  });

  it('keeps a failed addition editable and retries without duplicates', async () => {
    const onChange = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const description = '### Acceptance Criteria\r\n- [ ] Test\r\n\r\n## Next';
    render(<AcceptanceCriteriaList description={description} onChange={onChange} />);
    addCriterion();
    await waitFor(() => expect(screen.getByRole('textbox').value).toBe('Ship'));
    fireEvent.click(screen.getByText('Add'));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    const expected = description.replace('Test', 'Test\r\n- [ ] Ship');
    expect(onChange.mock.calls).toEqual([[expected], [expected]]);
  });

  it('disables all actions during a save', () => {
    const onChange = vi.fn();
    render(<AcceptanceCriteriaList disabled description="- [ ] Test" onChange={onChange} />);
    screen.getAllByRole('button').forEach((button) => expect(button.disabled).toBe(true));
    fireEvent.click(screen.getByText('Test'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
