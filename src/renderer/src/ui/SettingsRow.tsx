import { useId, type ReactNode } from 'react';

export function SettingsRow({ label, group, htmlFor, children }: { label: string; group?: boolean; htmlFor?: string; children: ReactNode }) {
  const labelId = useId();
  return (
    <div className="settings-row">
      {htmlFor
        ? <label className="settings-row-label text-label" htmlFor={htmlFor}>{label}</label>
        : <span className="settings-row-label text-label" id={labelId}>{label}</span>}
      <div className="settings-row-value" role={group ? 'group' : undefined} aria-labelledby={group ? labelId : undefined}>
        {children}
      </div>
    </div>
  );
}
