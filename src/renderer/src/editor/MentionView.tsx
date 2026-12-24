// A Mention follows the Entry's current name unless it has its own Mention Text (ADR 0004).
import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { LIMITS } from '../../../shared/api';
import { deletedNameOf, isMentionText, mentionTextOf, MENTION_TEXT, ownMentionText } from '../../../shared/text';
import { t } from '../i18n/i18n';
import { Button, Input, TypeIcon } from '../ui/components';
import { requestContextMenu, type MenuEntry } from '../ui/ContextMenu';
import { WordCard } from './WordCard';
import { mentionTarget, useEditorWorld } from './world';

export function MentionView({ node, editor, getPos, updateAttributes }: ReactNodeViewProps) {
  const world = useEditorWorld();
  const id = typeof node.attrs.id === 'string' ? node.attrs.id : '';
  const target = mentionTarget(world, id);
  const mentionText = mentionTextOf(node);
  const name = target?.name ?? deletedNameOf(node);
  const [draft, setDraft] = useState<string | null>(null);
  const at = draft !== null ? getPos() : undefined;

  const close = (focus: boolean) => {
    setDraft(null);
    if (focus) editor.view.focus();
  };
  const save = (text: string | null) => {
    if (editor.isDestroyed || !editor.isEditable || getPos() === undefined) return;
    const next = ownMentionText(text, name);
    if (next !== mentionText) updateAttributes({ [MENTION_TEXT]: next });
    close(true);
  };
  const menu = (event: React.MouseEvent) => {
    if (!editor.isEditable || !name || !world.entryMenu) return;
    const actions: MenuEntry[] = [
      'separator',
      { label: t('editor.changeText'), icon: 'pencil', onSelect: () => setDraft(mentionText ?? name) },
    ];
    if (mentionText) actions.push({ label: t('editor.useEntryName'), icon: 'character', onSelect: () => save(null) });
    actions.push('separator');
    const items = world.entryMenu(id, actions);
    requestContextMenu(event, () => items);
  };

  return (
    <NodeViewWrapper as="span" onContextMenu={menu}
      className={target ? `mention wb-entry-link${target.trashed ? ' is-trashed' : ''}` : `mention is-missing${name ? ' is-deleted' : ''}`}
      data-entry-id={target?.id}
      role={target ? 'link' : undefined}
      title={!target ? name ?? undefined : t(target.trashed ? 'editor.trashedEntry' : 'editor.openEntry', { name: target.name })}
      onClick={(event: React.MouseEvent) => {
        event.preventDefault();
        if (target && !target.trashed) world.openEntry(target.id);
      }}
    >
      {target && <TypeIcon type={target.baseType} size={14} />}
      <span className={target ? 'wb-entry-link-name' : undefined}>{mentionText ?? name ?? t('editor.deletedEntry')}</span>
      {draft !== null && name && at !== undefined && (
        <WordCard editor={editor} at={at} className="link-card link-card-form" dismiss={close}
          onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (isMentionText(draft)) save(draft);
            }
          }}>
          <Input size="sm" label={t('editor.textFor', { name })} value={draft} maxLength={LIMITS.mentionTextMaxLength}
            autoFocus onFocus={(event) => event.target.select()} onChange={(event) => setDraft(event.target.value)} />
          <div className="link-card-actions">
            <Button variant="ghost" size="sm" onClick={() => close(true)}>{t('editor.link.cancel')}</Button>
            <Button variant="primary" size="sm" disabled={!isMentionText(draft)} onClick={() => save(draft)}>{t('editor.saveText')}</Button>
          </div>
        </WordCard>
      )}
    </NodeViewWrapper>
  );
}
