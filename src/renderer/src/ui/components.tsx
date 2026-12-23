// Building blocks from the Design System (artifact "Design System", components/src/index.jsx),
// rebuilt in TypeScript. Classes and measures come from components.css and tokens.css.
// No component holds its own text: everything arrives as props from the language file.

import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type RefObject } from 'react';
import type { BaseType, Certainty } from '../../../shared/api';
import { matchRanges } from '../../../shared/find-entries';
import { ICONS, type IconName } from './icons';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={cx('wb-icon', className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={(1.5 * 24) / size}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: RefObject<HTMLButtonElement | null>;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  icon?: IconName;
  /** Show only the icon; the text becomes the accessible label. */
  iconOnly?: boolean;
};

export function Button({ variant = 'secondary', size = 'md', icon, iconOnly, children, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx('wb-btn', 'text-ui-strong', `wb-btn-${variant}`, size === 'sm' && 'wb-btn-sm', iconOnly && 'wb-btn-icon', className)}
      aria-label={iconOnly && typeof children === 'string' ? children : rest['aria-label']}
      title={iconOnly && typeof children === 'string' ? children : rest.title}
    >
      {icon && <Icon name={icon} />}
      {!iconOnly && children && <span>{children}</span>}
    </button>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: IconName;
  size?: 'md' | 'sm';
};

/** The line that shows a Certainty: solid, dashed (rumor) or dotted (disputed). Without certainty it takes the style of its parent. */
export function CertaintyLine({ certainty }: { certainty?: Certainty }) {
  return (
    <svg className={cx('wb-certainty-line', certainty && `wb-certainty-${certainty}`)} viewBox="0 0 20 8" aria-hidden="true">
      <line x1="1" y1="4" x2="19" y2="4" />
    </svg>
  );
}

/** An on/off switch as a small button with a check mark: "Hide uncertain". */
export function Toggle({ on, onChange, children, disabled }: { on: boolean; onChange: (on: boolean) => void; children: string; disabled?: boolean }) {
  return (
    <Button variant="ghost" size="sm" icon={on ? 'check' : undefined} className={on ? 'is-on' : undefined} aria-pressed={on} disabled={disabled} onClick={() => onChange(!on)}>
      {children}
    </Button>
  );
}

export function Input({ label, hint, error, icon, size = 'md', className, id, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const noteId = `${inputId}-note`;
  return (
    <div className={cx('wb-field', error && 'wb-field-error', className)}>
      {label && (
        <label className="wb-field-label text-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className={cx('wb-input', 'text-ui', size === 'sm' && 'wb-input-sm')}>
        {icon && (
          <span className="wb-input-icon">
            <Icon name={icon} />
          </span>
        )}
        <input id={inputId} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? noteId : undefined} {...rest} />
      </div>
      {(error || hint) && (
        <div id={noteId} className={cx('text-caption', error ? 'wb-field-error-text' : 'wb-field-hint')}>
          {error || hint}
        </div>
      )}
    </div>
  );
}

interface DialogProps {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
  /** Called on Enter inside the dialog, like pressing the main button. */
  onSubmit?: () => void;
}

export function Dialog({ title, children, actions, onClose, onSubmit }: DialogProps) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Focus the first field so the author can type right away.
    const form = ref.current;
    (form?.querySelector<HTMLElement>('input:enabled, button:enabled') ?? form)?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="app-overlay">
      <div className="wb-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <form
          ref={ref}
          className="wb-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return;
            const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]',
            )).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled')
              && element.checkVisibility({ visibilityProperty: true }) && !element.closest('[inert]'));
            const first = stops[0];
            const last = stops.at(-1);
            const current = document.activeElement;
            if (!first || !stops.some((stop) => stop === current) || current === (e.shiftKey ? first : last)) {
              e.preventDefault();
              (e.shiftKey ? last : first)?.focus();
            }
          }}
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit?.();
          }}
        >
          <h2 className="wb-dialog-title text-title">{title}</h2>
          <div className="wb-dialog-body text-ui">{children}</div>
          <div className="wb-dialog-actions">{actions}</div>
        </form>
      </div>
    </div>
  );
}

/** Adds .is-scrolling for a moment so the thin scrollbar shows while scrolling (Design System). */
export function useScrollingClass<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    let timer: number | undefined;
    const onScroll = () => {
      el.classList.add('is-scrolling');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove('is-scrolling'), 800);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, [enabled]);
  return ref;
}

/** The icon of a Base Type in its type colour (--type-<id>). */
export function TypeIcon({ type, size = 16 }: { type: BaseType; size?: number }) {
  return (
    <span className="wb-type-icon" style={{ color: `var(--type-icon-override, var(--type-${type}))` }}>
      <Icon name={type} size={size} />
    </span>
  );
}

export function TypeTag({ type, label }: { type: BaseType; label: string }) {
  return (
    <span className="wb-type-tag text-caption">
      <TypeIcon type={type} />
      <span>{label}</span>
    </span>
  );
}

/** Calls onClose when the author clicks outside `ref` or presses Escape while `open`. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: (event: MouseEvent | KeyboardEvent) => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose(e);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose(e);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [ref, open, onClose]);
}

/** A popover menu under a button: open state plus closing on outside click and Escape. */
export function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  /** For a menu item: closes the menu, then does what the item stands for. */
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return { open, setOpen, ref, pick };
}

interface MenuItemProps {
  icon?: IconName;
  children: ReactNode;
  onSelect: () => void;
  /** For options that can be on or off: shows a tick and reports the state. */
  checked?: boolean;
  single?: boolean;
  disabled?: boolean;
}

export function MenuItem({ icon, children, onSelect, checked, single, disabled }: MenuItemProps) {
  const role = checked === undefined ? 'menuitem' : single ? 'menuitemradio' : 'menuitemcheckbox';
  return (
    <button type="button" role={role} aria-checked={checked} disabled={disabled} className="menu-item text-ui" onClick={onSelect}>
      {checked !== undefined ? <span className="menu-check">{checked && <Icon name="check" />}</span> : icon && <Icon name={icon} />}
      <span className="menu-item-label">{children}</span>
    </button>
  );
}

export function Checkbox({ label, hint, checked, onChange }: { label: string; hint?: ReactNode; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="check-field">
      <label className="check text-ui" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {hint && <div className="check-hint wb-field-hint text-caption">{hint}</div>}
    </div>
  );
}

interface ConfirmProps {
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
}

/** "Are you sure?" before something that cannot be undone. */
export function ConfirmDialog({ title, body, confirm, cancel, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      onSubmit={onConfirm}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {cancel}
          </Button>
          <Button variant="danger" type="submit">
            {confirm}
          </Button>
        </>
      }
    >
      <p>{body}</p>
    </Dialog>
  );
}

/** Keycaps with an optional label, e.g. "↑ ↓ Select" under a list. */
export function Keys({ keys, label }: { keys: string[]; label?: string }) {
  return (
    <span className="wb-hint">
      {keys.map((k) => (
        <kbd key={k} className="wb-keycap text-caption">
          {k}
        </kbd>
      ))}
      {label && <span>{label}</span>}
    </span>
  );
}

/** Text with every search word marked. */
export function Marked({ text, words }: { text: string; words: readonly string[] }) {
  const ranges = matchRanges(text, words);
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let at = 0;
  ranges.forEach(([from, to], i) => {
    if (from > at) parts.push(text.slice(at, from));
    parts.push(<mark key={i}>{text.slice(from, to)}</mark>);
    at = to;
  });
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}
