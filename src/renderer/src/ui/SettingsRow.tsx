import { useId, type ReactNode } from 'react';

export function SettingsRow({ label, group, children }: { label: string; group?: boolean; children: ReactNode }) {
  const labelId = useId();
  return (
    <div className="settings-row">
      <span className="settings-row-label text-label" id={labelId}>{label}</span>
      <div className="settings-row-value" role={group ? 'group' : undefined} aria-labelledby={group ? labelId : undefined}>
        {children}
      </div>
    </div>
  );
}
