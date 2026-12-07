// How a Mention looks in the text: the type icon and the current name of the
// Entry, looked up by id every time (ADR 0004). A click opens the Entry.
// An Entry deleted forever shows its last name, greyed out and without a link.

import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { t } from '../i18n/i18n';
import { TypeIcon } from '../ui/components';
import { MENTION_DELETED_NAME } from '../../../shared/text';
import { mentionTarget, useEditorWorld } from './world';

export function MentionView({ node }: ReactNodeViewProps) {
  const world = useEditorWorld();
  const id = typeof node.attrs.id === 'string' ? node.attrs.id : '';
  const target = mentionTarget(world, id);

  if (!target) {
    const lastName = node.attrs[MENTION_DELETED_NAME];
    return (
      <NodeViewWrapper as="span" className="mention is-missing" data-entry-id={id}>
        {typeof lastName === 'string' && lastName ? lastName : t('editor.deletedEntry')}
      </NodeViewWrapper>
    );
  }

  const open = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!target.trashed) world.openEntry(target.id);
  };

  return (
    <NodeViewWrapper
      as="span"
      className={`mention wb-entry-link${target.trashed ? ' is-trashed' : ''}`}
      data-entry-id={id}
      role="link"
      title={target.trashed ? t('editor.trashedEntry', { name: target.name }) : t('editor.openEntry', { name: target.name })}
      onClick={open}
    >
      <TypeIcon type={target.baseType} size={14} />
      <span className="wb-entry-link-name">{target.name}</span>
    </NodeViewWrapper>
  );
}
