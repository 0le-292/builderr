import type { ReactNode } from 'react';
import { connectionLabel } from '../../../shared/builtin-names';
import type { ChangeDetails, LoggedField, LoggedFieldValue, LoggedRelation } from '../../../shared/changes';
import { fieldLabel, formatNumberExact, optionLabel, t } from '../i18n/i18n';
import { formatTimeSpan } from '../i18n/time-span';
import { CanonBadge } from '../ui/CanonStatus';

function Values({ label, before, after }: { label: string; before: ReactNode; after: ReactNode }) {
  return <div className="change">
    <div className="text-label changes-muted">{label}</div>
    <div className="change-values">
      <span>{before || t('fieldValue.empty')}</span>
      <span className="changes-muted">{t('changes.arrow')}</span>
      <span>{after || t('fieldValue.empty')}</span>
    </div>
  </div>;
}

function withUnit(value: string, field: LoggedField) {
  return field.unit ? t('changes.withUnit', { value, unit: field.unit }) : value;
}

function fieldValue(value: LoggedFieldValue | null, field: LoggedField) {
  if (typeof value === 'number') return withUnit(formatNumberExact(value), field);
  if (typeof value === 'boolean') return t(value ? 'fieldValue.yes' : 'fieldValue.no');
  if (Array.isArray(value)) return value.map(optionLabel).join(t('app.listSeparator'));
  return value;
}

function relationValues(value: LoggedRelation | null, era: string) {
  return {
    role: value?.role,
    certaintyLabel: value && t(`connections.certainty.${value.certainty}`),
    parentageLabel: value?.parentage && t(`connections.parentage.${value.parentage}`),
    timeSpan: value?.timeSpan && formatTimeSpan(value.timeSpan, era),
  };
}

export function ChangedValues({ details: d, era }: { details: ChangeDetails; era: string }) {
  switch (d.type) {
    case 'name':
      return <Values label={t('changes.name')} before={d.old} after={d.new} />;
    case 'aliases':
      return <Values label={t('changes.alias')} before={d.old.join(t('app.listSeparator'))} after={d.new.join(t('app.listSeparator'))} />;
    case 'canon_status':
      return <Values label={t('canonStatus.label')} before={<CanonBadge status={d.old} />} after={<CanonBadge status={d.new} />} />;
    case 'time':
      return <Values label={t(`timeSpan.${d.time}`)}
        before={d.old ? formatTimeSpan(d.old, era) : t('timeSpan.undated')}
        after={d.new ? formatTimeSpan(d.new, era) : t('timeSpan.undated')} />;
    case 'field_value':
      return <Values label={fieldLabel(d.field)} before={fieldValue(d.old, d.field)} after={fieldValue(d.new, d.field)} />;
    case 'field_added':
      return <Values label={t('changes.fieldAdded')} before={null} after={withUnit(fieldLabel(d.field), d.field)} />;
    case 'field_changed':
      return <Values label={t('changes.kind.field')} before={withUnit(fieldLabel(d.old), d.old)} after={withUnit(fieldLabel(d.new), d.new)} />;
    case 'field_deleted':
      return <Values label={t('changes.fieldDeleted', { name: fieldLabel(d.field) })} before={fieldValue(d.old, d.field)} after={t('changes.removed')} />;
    case 'relation': {
      const { key, name, side } = d.relationType;
      const label = t('changes.relation', { label: connectionLabel(key, name, side), name: d.entry.name });
      const before = relationValues(d.old, era);
      const after = relationValues(d.new, era);
      if (!d.old || !d.new) {
        const summary = Object.values(d.old ? before : after).filter(Boolean).join(t('app.listSeparator'));
        return <Values label={label} before={d.old && summary} after={d.new ? summary : t('changes.removed')} />;
      }
      return (Object.keys(before) as (keyof typeof before)[]).map(part => before[part] !== after[part] &&
        <Values key={part} label={t('changes.property', { label, part: t(`connections.${part}`) })}
          before={before[part]} after={after[part]} />);
    }
  }
}
