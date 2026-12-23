// What the settings tabs "Types and templates", "Relations" and the option lists have in common.

import { useState, type ReactNode } from 'react';
import type { WorldTypes } from '../../../shared/api';
import { checkLabel } from '../../../shared/validation';
import { codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Input } from '../ui/components';

/** Runs a change and shows its answer, or keeps the reason why it failed. `run` tells whether it worked. */
export function useChange<Result, Problem>(onDone: (result: Result) => void, problemOf: (err: unknown) => Problem) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const run = async (work: () => Promise<Result>) => {
    try {
      onDone(await work());
      setProblem(null);
      return true;
    } catch (err) {
      setProblem(problemOf(err));
      return false;
    }
  };
  return { problem, setProblem, run };
}

export const useTypesChange = (onTypes: (types: WorldTypes) => void) => useChange(onTypes, (err) => errorText(codeOf(err)));

/** The ids with the one at `index` moved by one place. */
export function moved(items: ReadonlyArray<{ id: string }>, index: number, step: number): string[] {
  const ids = items.map(({ id }) => id);
  ids.splice(index + step, 0, ...ids.splice(index, 1));
  return ids;
}

/** "Move up" and "Move down" of a row in a list. */
export function MoveButtons({ name, index, count, onMove }: { name: string; index: number; count: number; onMove: (step: number) => void }) {
  return (
    <>
      <Button variant="ghost" size="sm" iconOnly icon="up" disabled={index === 0} onClick={() => onMove(-1)}>
        {t('fieldMenu.moveUp', { name })}
      </Button>
      <Button variant="ghost" size="sm" iconOnly icon="down" disabled={index === count - 1} onClick={() => onMove(1)}>
        {t('fieldMenu.moveDown', { name })}
      </Button>
    </>
  );
}

interface NewNameFormProps {
  title: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  onCancel: () => void;
  /** More to choose below the name. */
  children?: ReactNode;
}

/** The small form below a list that adds something with a name of its own. */
export function NewNameForm({ title, label, placeholder, submitLabel, onSubmit, onCancel, children }: NewNameFormProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const problem = checkLabel(name);
    if (problem) return setError(errorText(problem));
    try {
      await onSubmit(name);
    } catch (err) {
      setError(errorText(codeOf(err)));
    }
  };
  return (
    <div
      className="field-form"
      role="group"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void submit();
        }
        if (e.key === 'Escape') onCancel();
      }}
    >
      <Input
        size="sm"
        autoFocus
        label={label}
        placeholder={placeholder}
        value={name}
        error={error}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      {children}
      <div className="field-form-actions">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('settings.cancel')}
        </Button>
        <Button variant="primary" size="sm" onClick={() => void submit()}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
