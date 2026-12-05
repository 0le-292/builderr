// Dialog for a new Entry: name and Entry Type.

import { useEffect, useRef, useState } from 'react';
import type { EntryDetail, EntryTypeInfo } from '../../../shared/api';
import { checkEntryName } from '../../../shared/validation';
import { api, codeOf } from '../api/client';
import { errorText, t, typeLabel } from '../i18n/i18n';
import { Button, Dialog, Input, TypeIcon } from '../ui/components';

interface Props {
  worldId: string;
  types: EntryTypeInfo[];
  initialTypeId: string;
  /** Name typed in the editor's suggestion list. The author then only picks the type. */
  initialName?: string;
  onClose: () => void;
  onCreated: (entry: EntryDetail) => void;
}

export function NewEntryDialog({ worldId, types, initialTypeId, initialName, onClose, onCreated }: Props) {
  const [name, setName] = useState(initialName ?? '');
  const [typeId, setTypeId] = useState(initialTypeId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typesRef = useRef<HTMLDivElement>(null);

  // With the name given, the type is all that is left: start there.
  useEffect(() => {
    if (initialName) typesRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [initialName]);

  const submit = async () => {
    const problem = checkEntryName(name);
    if (problem) return setError(errorText(problem));
    setBusy(true);
    try {
      onCreated(await api.createEntry(worldId, { typeId, name }));
    } catch (err) {
      setError(errorText(codeOf(err)));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('newEntry.title')}
      onClose={onClose}
      onSubmit={submit}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('newEntry.cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {t('newEntry.create')}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <Input
          label={t('newEntry.nameLabel')}
          placeholder={t('newEntry.namePlaceholder')}
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
        />
        <div className="wb-field" role="radiogroup" aria-label={t('newEntry.typeLabel')}>
          <span className="wb-field-label text-label">{t('newEntry.typeLabel')}</span>
          <div className="type-grid" ref={typesRef}>
            {types.map((ty) => (
              <button
                type="button"
                key={ty.id}
                role="radio"
                aria-checked={ty.id === typeId}
                tabIndex={ty.id === typeId ? 0 : -1}
                className="type-option text-ui"
                onClick={() => setTypeId(ty.id)}
                onKeyDown={(e) => {
                  // Enter on a type creates the Entry, like everywhere else in the dialog.
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void submit();
                    return;
                  }
                  // Arrow keys move through the types like any radio group.
                  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                  if (!step) return;
                  e.preventDefault();
                  const i = (types.findIndex((x) => x.id === typeId) + step + types.length) % types.length;
                  setTypeId(types[i]!.id);
                  (e.currentTarget.parentElement?.children[i] as HTMLElement | undefined)?.focus();
                }}
              >
                <TypeIcon type={ty.baseType} />
                <span>{typeLabel(ty)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
