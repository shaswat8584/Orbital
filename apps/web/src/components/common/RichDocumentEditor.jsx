import React, { useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import Placeholder from '@tiptap/extension-placeholder';

export function RichDocumentEditor({
  content = '',
  onChange,
  onBlur,
  placeholder = 'Add a detailed description, reproduction steps, or context...',
  editable = true,
  autoFocus = false,
  className = '',
}) {
  const contentRef = useRef(content);
  contentRef.current = content;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
        codeBlock: {
          HTMLAttributes: {
            class: 'bg-surface p-3 rounded-lg border border-border font-mono text-xs my-2 text-text-primary',
          },
        },
        blockquote: {
          HTMLAttributes: {
            class: 'border-l-2 border-accent/60 pl-3 my-2 text-text-muted italic',
          },
        },
        bulletList: {
          HTMLAttributes: {
            class: 'list-disc pl-5 my-1.5 space-y-0.5',
          },
        },
        orderedList: {
          HTMLAttributes: {
            class: 'list-decimal pl-5 my-1.5 space-y-0.5',
          },
        },
      }),
      Markdown.configure({
        html: false,
        transformPastedText: true,
        transformCopiedText: true,
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    content,
    editable,
    autofocus: autoFocus,
    onUpdate: ({ editor }) => {
      if (onChange) {
        const markdown = editor.storage.markdown.getMarkdown();
        onChange(markdown);
      }
    },
    onBlur: ({ editor }) => {
      if (onBlur) {
        const markdown = editor.storage.markdown.getMarkdown();
        onBlur(markdown);
      }
    },
  });

  // Sync content only if changed externally (avoid resetting cursor on local typing)
  useEffect(() => {
    if (editor && !editor.isFocused && content !== editor.storage.markdown.getMarkdown()) {
      editor.commands.setContent(content || '');
    }
  }, [content, editor]);

  // Update editable state dynamically
  useEffect(() => {
    if (editor) {
      editor.setEditable(editable);
    }
  }, [editable, editor]);

  return (
    <div
      onClick={() => {
        if (editor && !editor.isFocused) {
          editor.commands.focus();
        }
      }}
      className={`rich-document-editor w-full p-4 rounded-lg bg-background border border-border focus-within:border-accent text-xs leading-relaxed text-text-primary transition-colors cursor-text min-h-[140px] ${className}`}
    >
      <EditorContent editor={editor} />
    </div>
  );
}

export default RichDocumentEditor;

