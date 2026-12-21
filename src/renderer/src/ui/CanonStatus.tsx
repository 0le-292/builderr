import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CANON_STATUSES, type CanonStatus } from '../../../shared/api';
import type { AppearancePreferences } from '../../../shared/accent-colors';
import { t } from '../i18n/i18n';
import { Button, Icon, useDismiss } from './components';

/** The Author's Appearance settings for lists. Null while the World does not use Canon Status. */
export type CanonListPreferences = Pick<AppearancePreferences, 'showCanonStatusInLists' | 'discardedEntriesInLists'>;

export const CanonStatusContext = createContext<CanonListPreferences | null>(null);
export const useCanonLists = () => useContext(CanonStatusContext);
export const isDiscarded = (lists: CanonListPreferences | null | undefined, status: CanonStatus | undefined) =>
  !!lists && status === 'discarded';
/** Entries for a list: without the Discarded ones when Appearance hides them. */
export const visibleInLists = <T extends { canonStatus: CanonStatus }>(entries: T[], lists: CanonListPreferences | null) =>
  lists?.discardedEntriesInLists === 'hidden' ? entries.filter((entry) => !isDiscarded(lists, entry.canonStatus)) : entries;

export function CanonBadge({ status }: { status: CanonStatus }) {
  return <span className="canon-badge text-caption" data-canon-status={status}>{t(`canonStatus.${status}`)}</span>;
}

export function listCanonDescription(status: CanonStatus | undefined, lists: CanonListPreferences | null) {
  return status && status !== 'canon' && lists?.showCanonStatusInLists ? t(`canonStatus.${status}`) : undefined;
}

export function ListCanonBadge({ status, lists }: { status: CanonStatus; lists: CanonListPreferences | null }) {
  return lists?.showCanonStatusInLists && status !== 'canon' ? <CanonBadge status={status} /> : null;
}

export function CanonStatusPicker({ status, disabled, onChange }: {
  status: CanonStatus;
  disabled: boolean;
  onChange: (status: CanonStatus) => void;
}) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const shown = open && !disabled;
  const close = (focus: boolean) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  useDismiss(root, shown, (event) => close(event.type === 'keydown'));
  useEffect(() => {
    if (disabled) setOpen(false);
    if (shown) menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }, [shown, disabled]);

  const moveFocus = (event: KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll('button') ?? [])];
    const index = items.findIndex((item) => item === document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step) {
      event.preventDefault();
      items[(index + step + items.length) % items.length]?.focus();
    }
  };

  return <span className="canon-picker-root" ref={root} onBlur={(event) => {
    if (!root.current?.contains(event.relatedTarget)) close(false);
  }}>
    <Button ref={trigger} size="sm" className="canon-picker" data-canon-status={status}
      disabled={disabled} aria-haspopup="menu" aria-expanded={shown} aria-controls={shown ? id : undefined}
      aria-label={t('canonStatus.current', { status: t(`canonStatus.${status}`) })}
      onClick={() => setOpen(!open)}>
      {t(`canonStatus.${status}`)}<Icon name="chevron-down" />
    </Button>
    {shown && <span className="menu canon-options canon-picker-options" id={id} role="menu" ref={menu}
      aria-label={t('canonStatus.label')} onKeyDown={moveFocus}>
      <span className="canon-options-label text-label" aria-hidden>{t('canonStatus.label')}</span>
      {CANON_STATUSES.map((value) => <button key={value} type="button" className="menu-item" role="menuitemradio"
        aria-checked={value === status} onClick={() => {
          close(true);
          if (value !== status) onChange(value);
        }}>
        <CanonBadge status={value} />
        {value === status && <Icon name="check" />}
      </button>)}
    </span>}
  </span>;
}
