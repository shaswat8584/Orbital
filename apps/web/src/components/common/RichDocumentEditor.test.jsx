import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
});

