import { useState } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/react';
import { describe, expect, it } from 'vitest';
import { RichTextEditor } from '@/components/ui/rich-text-editor';

type EditorElement = HTMLElement & { editor: Editor };

let saved = '';
let setValue: (value: string) => void;

function Form({ disabled = false }: { disabled?: boolean }) {
  const [value, set] = useState('<p>Start</p>');
  saved = value;
  setValue = set;
  // A new onChange on every render, as the settings form passes.
  return <RichTextEditor content={value} onChange={(html) => set(html)} disabled={disabled} />;
}

async function openEditor() {
  const view = render(<Form />);
  const find = () => view.container.querySelector<EditorElement>('.ProseMirror');
  await waitFor(() => expect(find()).toBeTruthy());
  return { ...view, element: () => find() as EditorElement };
}

const typeAtEnd = (editor: Editor, text: string) =>
  act(async () => {
    editor.view.dispatch(editor.state.tr.insertText(text, editor.state.doc.content.size - 1));
  });

describe('RichTextEditor', () => {
  it('keeps the same editor while someone types', async () => {
    const { element } = await openEditor();
    const first = element();
    for (const letter of 'Hello') await typeAtEnd(first.editor, letter);

    expect(element()).toBe(first);
    expect(first.editor.isDestroyed).toBe(false);
    expect(saved).toBe('<p>StartHello</p>');
  });

  it('shows content set from outside', async () => {
    const { element } = await openEditor();
    await act(async () => setValue('<p>Replaced</p>'));
    expect(element().textContent).toBe('Replaced');
  });

  it('stops and restarts editing when disabled changes', async () => {
    const { element, rerender } = await openEditor();
    await act(async () => rerender(<Form disabled />));
    await waitFor(() => expect(element().getAttribute('contenteditable')).toBe('false'));
    await act(async () => rerender(<Form />));
    await waitFor(() => expect(element().getAttribute('contenteditable')).toBe('true'));
  });
});
