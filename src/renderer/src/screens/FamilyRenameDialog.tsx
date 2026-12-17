import { useCallback, useState } from 'react';
import { familyName, type FamilyMember, type FamilyRename, type FamilyRenameResult } from '../../../shared/family-name';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, CertaintyLine, Checkbox, Dialog, useScrollingClass } from '../ui/components';

export interface FamilyProposal extends FamilyRename {
  id: string;
  relatives: FamilyMember[];
}

interface Props {
  worldId: string;
  proposal: FamilyProposal;
  onSaved: (input: FamilyRename, result: FamilyRenameResult) => void;
  onClose: () => void;
}

export function FamilyRenameDialog({ worldId, proposal, onSaved, onClose }: Props) {
  const { id, from, to, relatives } = proposal;
  const listRef = useScrollingClass<HTMLDivElement>();
  const [selected, setSelected] = useState(() => new Set(relatives.map((member) => member.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);

  const save = async (includeSelected: boolean) => {
    if (busy) return;
    setBusy(true);
    const input = {
      from, to,
      relatives: relatives.filter((member) => includeSelected && selected.has(member.id))
        .map(({ id, name }) => ({ id, name })),
    };
    try {
      onSaved(input, await api.renameFamily(worldId, id, input));
    } catch (err) {
      setError(errorText(codeOf(err)));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('familyRename.title')}
      onClose={close}
      onSubmit={() => void save(false)}
      actions={<>
        <Button className="wb-number" disabled={busy || !selected.size} onClick={() => void save(true)}>
          {t('familyRename.selected', { count: selected.size })}
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>{t('familyRename.only', { name: from })}</Button>
      </>}
    >
      <p>{t('familyRename.change', { from: familyName(from)!, to: familyName(to)! })}</p>
      <div ref={listRef} className="family-rename-list wb-scroll">
        {relatives.map((member) => (
          <Checkbox key={member.id} label={member.name}
            hint={<span className="wb-certainty">
              <CertaintyLine certainty={member.certainty} />
              <span>{t('familyRename.relation', { relation: member.relation, name: member.via })}</span>
              {member.certainty !== 'confirmed' && (
                <span className={`wb-certainty-text-${member.certainty}`}>{t(`connections.certainty.${member.certainty}`)}</span>
              )}
            </span>}
            checked={selected.has(member.id)}
            onChange={(checked) => {
              const next = new Set(selected);
              if (checked) next.add(member.id);
              else next.delete(member.id);
              setSelected(next);
            }}
          />
        ))}
      </div>
      {error && <div role="alert" className="wb-field-error-text text-caption">{error}</div>}
    </Dialog>
  );
}

export function familyRenameNotice({ changed, skipped }: FamilyRenameResult): string {
  if (skipped.length) {
    const names = skipped.map((person) => t('familyRename.editing', person)).join(t('app.listSeparator'));
    return t('familyRename.skipped', { names });
  }
  return changed.length === 1 ? t('familyRename.renamed', { name: changed[0]!.name })
    : t('familyRename.renamedMany', { count: changed.length });
}
