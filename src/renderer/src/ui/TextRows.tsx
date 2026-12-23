import type { RefObject } from 'react';
import { Button, Input } from './components';

/** A list of short texts, one box each: the Aliases of an Entry, the first options of a choice Field. */
export function TextRows({ values, label, placeholder, removeLabel, onChange }: {
  values: readonly string[];
  label: string;
  placeholder: string;
  removeLabel: (name: string) => string;
  onChange: (values: string[]) => void;
}) {
  return values.map((value, i) => (
    <div className="alias-row" key={i}>
      <Input
        size="sm"
        className="form-grow"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(values.map((v, j) => (j === i ? e.target.value : v)))}
      />
      <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => onChange(values.filter((_, j) => j !== i))}>
        {removeLabel(value || placeholder)}
      </Button>
    </div>
  ));
}

/** Puts the cursor into the last box once a newly added one is drawn. */
export function focusLastInput(list: RefObject<HTMLElement | null>): void {
  requestAnimationFrame(() => {
    const inputs = list.current?.querySelectorAll('input');
    inputs?.[inputs.length - 1]?.focus();
  });
}
