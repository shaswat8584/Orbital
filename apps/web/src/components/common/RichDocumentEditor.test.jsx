import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RichDocumentEditor } from './RichDocumentEditor.jsx';

describe('RichDocumentEditor Component', () => {
  it('renders initial markdown content', async () => {
    const { container } = render(
      <RichDocumentEditor content="# Project Overview&#10;&#10;Live rich text." />
    );

    await waitFor(() => {
      expect(container.querySelector('.ProseMirror')).toBeInTheDocument();
      expect(screen.getByText('Project Overview')).toBeInTheDocument();
      expect(screen.getByText('Live rich text.')).toBeInTheDocument();
    });
  });

  it('renders read-only document when editable is false', async () => {
    const { container } = render(
      <RichDocumentEditor
        content="- Bullet requirement 1&#10;- Bullet requirement 2"
        editable={false}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Bullet requirement 1')).toBeInTheDocument();
      expect(screen.getByText('Bullet requirement 2')).toBeInTheDocument();
    });

    const prosemirror = container.querySelector('.ProseMirror');
    expect(prosemirror.getAttribute('contenteditable')).toBe('false');
  });

  it('renders placeholder when content is empty', async () => {
    const { container } = render(
      <RichDocumentEditor content="" placeholder="Type your issue..." />
    );

    await waitFor(() => {
      const prosemirror = container.querySelector('.ProseMirror');
      expect(prosemirror).toBeInTheDocument();
    });
  });

  it('ignores untouched blur and external replacements, including while focused', async () => {
    const handlers = { onChange: vi.fn(), onBlur: vi.fn() };
    const { container, rerender } = render(<RichDocumentEditor content="**old**  " {...handlers} />);
    const field = container.querySelector('.ProseMirror');
    fireEvent.focus(field);
    rerender(<RichDocumentEditor content="new" {...handlers} />);
    expect(field).toHaveTextContent('new');
    fireEvent.blur(field);
    rerender(<RichDocumentEditor content="new" editable={false} {...handlers} />);
    expect(handlers.onChange).not.toHaveBeenCalled();
    expect(handlers.onBlur).not.toHaveBeenCalled();
  });

  it('saves a revert even when the first edit is still in flight', async () => {
    let finish;
    const onBlur = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue(true);
    render(<RichDocumentEditor content="- [ ] Original" onBlur={onBlur} />);
    const field = screen.getByLabelText('Markdown description');
    fireEvent.change(field, { target: { value: '- [ ] Changed' } });
    fireEvent.blur(field);
    fireEvent.change(field, { target: { value: '- [ ] Original' } });
    fireEvent.blur(field);
    await act(async () => finish(true));
    expect(onBlur.mock.calls).toEqual([['- [ ] Changed'], ['- [ ] Original']]);
  });

  it.each([
    '![diagram](https://example.org/file.png)',
    '| Name | Status |\n| --- | --- |\n| A | OK |',
    '- [x] Done\n- [ ] Pending',
  ])('preserves Markdown while editing %s and retries failed saves', async content => {
    const onBlur = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const onChange = vi.fn();
    render(<RichDocumentEditor {...{ content, onChange, onBlur }} />);
    const field = screen.getByRole('textbox');
    expect(field).toHaveValue(content);
    fireEvent.blur(field);
    expect(onBlur).not.toHaveBeenCalled();
    const value = content + '\nNew line';
    fireEvent.change(field, { target: { value } });
    expect(onChange).toHaveBeenCalledWith(value);
    await act(async () => fireEvent.blur(field));
    await act(async () => fireEvent.blur(field));
    fireEvent.blur(field);
    expect(onBlur).toHaveBeenCalledTimes(2);
    expect(onBlur).toHaveBeenCalledWith(value);
  });

  it('reflects a checklist rollback while focused without writing it back', () => {
    const handlers = { onChange: vi.fn(), onBlur: vi.fn() };
    const { rerender } = render(<RichDocumentEditor content="- [x] Done" {...handlers} />);
    const field = screen.getByRole('textbox');
    fireEvent.focus(field);
    rerender(<RichDocumentEditor content="- [ ] Done" {...handlers} />);
    expect(field).toHaveValue('- [ ] Done');
    fireEvent.blur(field);
    expect(handlers.onBlur).not.toHaveBeenCalled();
    expect(handlers.onChange).not.toHaveBeenCalled();
    rerender(<RichDocumentEditor content="Plain" {...handlers} />);
    expect(screen.getByText('Plain')).toBeInTheDocument();
  });

  it('preserves pasted Markdown at the insertion point', () => {
    const onChange = vi.fn();
    const { container } = render(<RichDocumentEditor content="Hello world" onChange={onChange} />);
    const field = container.querySelector('.ProseMirror');
    act(() => field.editor.commands.setTextSelection(7));
    const text = '![a](a.png)';
    fireEvent.paste(field, { clipboardData: { getData: () => text } });
    expect(screen.getByRole('textbox')).toHaveValue('Hello ' + text + 'world');
    expect(onChange).toHaveBeenCalledWith('Hello ' + text + 'world');
  });

  it('keeps task markers typed into rich lists usable by the checklist', async () => {
    const onChange = vi.fn();
    const onBlur = vi.fn();
    const { container } = render(<RichDocumentEditor {...{ onChange, onBlur }} />);
    const field = container.querySelector('.ProseMirror');
    act(() => field.editor.commands.setContent('- [ ] Pending\n- [x] Done'));
    expect(onChange).toHaveBeenCalledWith('- [ ] Pending\n- [x] Done');
    await act(async () => fireEvent.blur(field));
    fireEvent.blur(field);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});
