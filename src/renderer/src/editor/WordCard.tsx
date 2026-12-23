// Fixed to the word even in a scrolling editor. Flip above it near the bottom of the window.
import type { Editor } from '@tiptap/core';
import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { useDismiss } from '../ui/components';

interface Props extends HTMLAttributes<HTMLDivElement> {
  editor: Editor;
  at: number;
  dismiss: (returnFocus: boolean) => void;
}

export function WordCard({ editor, at, dismiss, ...props }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, true, (event) => dismiss(event.type === 'keydown'));
  useLayoutEffect(() => {
    const card = ref.current!;
    const place = () => {
      if (editor.isDestroyed || at > editor.state.doc.content.size) return;
      const word = editor.view.coordsAtPos(at);
      const above = word.bottom + card.offsetHeight > window.innerHeight && word.top > window.innerHeight - word.bottom;
      card.style.left = Math.max(0, Math.min(word.left, window.innerWidth - card.offsetWidth)) + 'px';
      card.style.top = (above ? word.top : word.bottom) + 'px';
      card.classList.toggle('above', above);
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, [editor, at]);

  return createPortal(<div {...props} className={`word-card ${props.className}`} ref={ref} />, document.body);
}
