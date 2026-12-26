import React, { useLayoutEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import Placeholder from '@tiptap/extension-placeholder';

// StarterKit drops images and tables, and escapes task markers when serializing.
function needsMarkdownSource(text) {
  return /!\[|^[ \t]*[-*+]\s+\[[ xX]\](?:\s|$)|^[^\n]*\|[^\n]*\n[ \t|:]*-[ \t|:-]*$/m.test(text);
}

export function RichDocumentEditor({
  content = '',
  onChange,
  onBlur,
  placeholder = 'Add a detailed description, reproduction steps, or context...',
  editable = true,
  autoFocus = false,
  className = '',
}) {
  const [source, setSource] = useState(() => needsMarkdownSource(content));
  const draft = useRef(content);
  const saved = useRef(content);
  const savedDoc = useRef(null);
  const sourceField = useRef(null);
  const caret = useRef(null);
  const revision = useRef(0);
  const pending = useRef(null);

  function change(text) {
    if (draft.current === text) return;
    draft.current = text;
    onChange?.(text);
  }

  async function save(doc) {
    const text = draft.current;
    // Reverting to the saved text still needs a write if another edit is in flight.
    if (!editable || !onBlur || text === (pending.current ?? saved.current)) return;
    pending.current = text;
    const current = ++revision.current;
    const success = await onBlur(text);
    if (current !== revision.current) return;
    pending.current = null;
    if (success !== false) {
      saved.current = text;
      savedDoc.current = doc;
    }
  }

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
            class: 'border-l-2 border-accent/60 pl-3 my-2 text-text-muted',
          },
        },
        bulletList: {
          HTMLAttributes: {
            class: 'list-disc pl-5 my-2 space-y-1',
          },
        },
        orderedList: {
          HTMLAttributes: {
            class: 'list-decimal pl-5 my-2 space-y-1',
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
    content: source ? '' : content,
    editable,
    autofocus: autoFocus && !source,
    onUpdate: ({ editor, transaction }) => {
      if (!transaction.docChanged || !editor.isEditable) return;
      const { doc } = editor.state;
      const text = doc.eq(savedDoc.current)
        ? saved.current
        : editor.storage.markdown.getMarkdown().replace(/^([ \t]*[-*+] +)\\\[([ xX])\\\]/gm, '$1[$2]');
      change(text);
    },
    onBlur: ({ editor }) => {
      if (!source) save(editor.state.doc);
    },
  });

  useLayoutEffect(() => {
    if (!editor) return;
    if (!savedDoc.current && !source) savedDoc.current = editor.state.doc;
    if (content === draft.current) return;
    // A server refresh or rollback supersedes the draft, even while focused.
    revision.current++;
    pending.current = null;
    saved.current = draft.current = content;
    const raw = needsMarkdownSource(content);
    setSource(raw);
    if (!raw) editor.commands.setContent(content, { emitUpdate: false });
    savedDoc.current = raw ? null : editor.state.doc;
    if (raw && sourceField.current) sourceField.current.value = content;
  }, [content, editor]);

  useLayoutEffect(() => {
    editor?.setEditable(editable, false);
  }, [editable, editor]);

  useLayoutEffect(() => {
    if (source && caret.current !== null) {
      sourceField.current.focus();
      sourceField.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  }, [source]);

  function paste(event) {
    const text = event.clipboardData.getData('text/plain');
    if (!editor || !editable || !needsMarkdownSource(text)) return;
    event.preventDefault();
    event.stopPropagation();
    // Serialize a temporary selection marker without dispatching an editor update.
    const marker = 'ORBITALPASTE' + Date.now();
    const { doc } = editor.state.tr.insertText(marker);
    const marked = editor.storage.markdown.serializer.serialize(doc);
    caret.current = marked.indexOf(marker) + text.length;
    setSource(true);
    change(marked.replace(marker, () => text));
  }

  const wrapper = `rich-document-editor w-full p-4 rounded-lg bg-background border border-border focus-within:border-accent text-xs leading-relaxed text-text-primary transition-colors duration-150 ease-out cursor-text min-h-[140px] ${className}`;
  if (source) {
    return (
      <textarea
        ref={sourceField}
        aria-label="Markdown description"
        className={`${wrapper} block font-mono tabular-nums [field-sizing:content]`}
        readOnly={!editable}
        autoFocus={autoFocus}
        defaultValue={draft.current}
        placeholder={placeholder}
        onChange={event => change(event.target.value)}
        onBlur={() => save(null)}
      />
    );
  }

  return (
    <div
      onPasteCapture={paste}
      onClick={() => {
        if (editor?.isEditable && !editor.isFocused) editor.commands.focus();
      }}
      className={wrapper}
    >
      <EditorContent editor={editor} />
    </div>
  );
}

export default RichDocumentEditor;
