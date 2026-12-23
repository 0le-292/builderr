import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CERTAINTIES,
  LIMITS,
  PARENTAGES,
  RELATION_ENDS,
  type BaseType,
  type Certainty,
  type Connection,
  type EntryConnections,
  type EntryDetail,
  type EntrySummary,
  type EntryTypeInfo,
  type Parentage,
  type RelationInfo,
  type RelationEnd,
  type RelationRef,
  type RelationTypeInfo,
  type WorldTime,
} from '../../../shared/api';
import { fold } from '../../../shared/find-entries';
import { relationEndpoints, relationHasEnded, relationSide, relationStartsAfterPresent } from '../../../shared/relations';
import { relationOtherTypes } from '../../../shared/validation';
import { api, ApiError, codeOf } from '../api/client';
import { EntrySuggestionList, suggestEntries, type EntryChoice, type KeyHandler } from '../editor/SuggestionMenus';
import { errorText, relationLabel, t } from '../i18n/i18n';
import { formatTimeBoundary, formatTimeSpan } from '../i18n/time-span';
import { useCanonLists } from '../ui/CanonStatus';
import { Button, CertaintyLine, Checkbox, Dialog, Icon, Input } from '../ui/components';
import { RelationEntryLink, RelationTimeSpan } from '../ui/RelationDetails';
import { readTimeSpanDraft, timeSpanDraft, TimeSpanFields, type TimeSpanDraft } from '../ui/TimeSpanFields';
import { NewEntryDialog } from './NewEntryDialog';

interface ConnectionActions {
  worldId: string;
  worldTime: WorldTime;
  onChanged: () => void;
  onRemoved: (relation: RelationInfo, name: string) => void;
}

export interface ConnectionContext extends ConnectionActions {
  entryId: string;
  readOnly?: boolean;
  /** Read only for a while (Edit Lock or no connection, M6.5): the "Add" button stays, but disabled. */
  blocked?: boolean;
  baseType: BaseType | undefined;
  types: Map<string, EntryTypeInfo>;
  entries: EntrySummary[];
  baseTypes: ReadonlyMap<string, BaseType | undefined>;
  onOpenEntry: (id: string) => void;
  onCreatedEntry: (entry: EntryDetail) => void;
}

interface Props {
  context: ConnectionContext;
  data: EntryConnections | null;
  error: string | null;
  onRetry: () => void;
  children?: React.ReactNode;
}

export function ConnectionsPanel({ data, error, onRetry, context, children }: Props) {
  const { baseType, baseTypes, onOpenEntry } = context;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ label: string; name: string; relation: RelationInfo } | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);
  const closeAdd = useCallback(() => setAdding(false), []);

  return (
    <>
      <section className="wb-fields text-ui" aria-label={t('connections.title')}>
        <h2 className="wb-section-title text-section">{t('connections.title')}</h2>
        {error && (
          <div className="connections-error" role="alert">
            <span className="wb-field-error-text">{error}</span>
            <Button size="sm" variant="ghost" onClick={onRetry}>{t('connections.retry')}</Button>
          </div>
        )}
        {data?.groups.map((group) => (
          <section className="connection-group" key={group.id} aria-label={group.label}>
            <dl className="connection-sections">
              {group.sections.map(({ label, connections }) => (
                <div key={label} className="wb-rel-group">
                  <dt className="connection-label wb-rel-label">{label}</dt>
                  <dd>
                    <ul className="wb-rel-items">
                      {connections.map((connection) => (
                        <ConnectionRow
                          key={connection.kind === 'relation' ? connection.relation.id : connection.entry.id}
                          connection={connection}
                          baseType={baseTypes.get(connection.entry.id)}
                          worldTime={context.worldTime}
                          onOpenEntry={onOpenEntry}
                          onEdit={context.readOnly ? undefined : (relation) => setEditing({ label, name: connection.entry.name, relation })}
                        />
                      ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {(!context.readOnly || context.blocked) && <div className="wb-add-row">
          <Button variant="ghost" size="sm" icon="plus" disabled={!baseType || context.blocked} onClick={() => setAdding(true)}>
            {t('connections.add')}
          </Button>
        </div>}
        {data && (
          <details className="mention-group wb-rel-group">
            <summary className="wb-rel-label">
              <Icon name="chevron-right" />
              {t('connections.mentionedIn', { count: data.mentionedIn.length })}
            </summary>
            {data.mentionedIn.length > 0 && (
              <ul className="wb-rel-items">
                {data.mentionedIn.map((entry) => (
                  <li className="wb-rel-item" key={entry.id}>
                    <RelationEntryLink entry={entry} baseType={baseTypes.get(entry.id)} onOpenEntry={onOpenEntry} />
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
        {data && children}
      </section>

      {adding && baseType && <AddConnectionDialog {...context} baseType={baseType} onClose={closeAdd} />}
      {editing && <EditConnectionDialog {...context} {...editing} onClose={closeEdit} />}
    </>
  );
}

export function ConnectionRow({ connection, baseType, worldTime, inField = false, secondary = false, onOpenEntry, onEdit }: {
  connection: Connection;
  baseType?: BaseType;
  worldTime: WorldTime;
  inField?: boolean;
  secondary?: boolean;
  onOpenEntry: (id: string) => void;
  onEdit?: (relation: RelationInfo) => void;
}) {
  const certainty = connection.kind === 'relation' ? connection.relation.certainty : 'confirmed';
  const span = connection.kind === 'relation' ? connection.relation.timeSpan : null;
  const ended = !inField && relationHasEnded(span, worldTime.present);
  const earlier = secondary && !relationStartsAfterPresent(span, worldTime.present);
  const referencePeriod = secondary && span && (
    earlier && span.start.kind === 'unknown' && span.end?.kind === 'date'
      ? t('timeSpan.until', { end: formatTimeBoundary(span.end, worldTime.eraSuffix) })
      : formatTimeSpan(span, worldTime.eraSuffix)
  );
  return (
    <li className={`connection-row${inField ? '' : ' wb-rel-item'}${ended ? ' is-ended' : ''}${secondary ? ' is-reference-history' : ''}`}>
      {!inField && (
        <CertaintyLine certainty={certainty} />
      )}
      <RelationEntryLink entry={connection.entry} baseType={baseType} onOpenEntry={onOpenEntry}>
        {secondary ? (
          <span className="text-caption">
            {earlier && <>{t('fieldValue.earlier')}{' '}</>}
            <span className="wb-entry-link-name">{connection.entry.name}</span>
            {referencePeriod && <> {t('fieldValue.referencePeriod', { period: referencePeriod })}</>}
          </span>
        ) : undefined}
      </RelationEntryLink>
      <ConnectionDetails connection={connection} inField={inField} />
      {!inField && <RelationTimeSpan span={span} era={worldTime.eraSuffix} />}
      {connection.kind === 'relation' && onEdit && (
        <Button variant="ghost" size="sm" icon="pencil" iconOnly onClick={() => onEdit(connection.relation)}>
          {t('connections.edit', { name: connection.entry.name })}
        </Button>
      )}
    </li>
  );
}

function ConnectionDetails({ connection, inField }: { connection: Connection; inField: boolean }) {
  if (connection.kind === 'sibling') {
    return (
      <span className="connection-details text-caption">
        <span>{t('connections.viaParents')}</span>
        {connection.half && <span>{t('connections.half')}</span>}
      </span>
    );
  }
  const { certainty, role, parentage } = connection.relation;
  return (
    <span className="connection-details text-caption">
      {role && <span>{role}</span>}
      {parentage && parentage !== 'biological' && <span>{t(`connections.parentage.${parentage}`)}</span>}
      {certainty !== 'confirmed' && (
        <span className={inField ? undefined : `wb-certainty-text-${certainty}`}>{t(`connections.certainty.${certainty}`)}</span>
      )}
    </span>
  );
}

interface RelationChoice {
  type: RelationTypeInfo;
  end: RelationEnd;
  label: string;
  otherTypes: BaseType[];
}

type AddProps = Pick<ConnectionContext, 'worldId' | 'worldTime' | 'entryId' | 'types' | 'entries' | 'onChanged' | 'onCreatedEntry'> & {
  baseType: BaseType;
  reference?: { id: string; label: string; relationTypeId: string; direction: RelationEnd };
  onClose: () => void;
};

export function AddConnectionDialog({ worldId, worldTime, entryId, baseType, types, entries, reference, onCreatedEntry, onChanged, onClose }: AddProps) {
  const canonLists = useCanonLists();
  const [relationChoices, setRelationChoices] = useState<RelationChoice[] | null>(null);
  const [pickedRelation, setPickedRelation] = useState<RelationChoice | null>(null);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState<string | null>(null);
  const [replace, setReplace] = useState<{ conflicts: RelationRef[]; otherEntryId: string } | null>(null);
  const [timeDraft, setTimeDraft] = useState<TimeSpanDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useRef<KeyHandler>(null);

  useEffect(() => {
    let alive = true;
    api.relationTypes(worldId).then(({ types }) => {
      if (!alive) return;
      const options: RelationChoice[] = [];
      for (const type of types) {
        for (const end of RELATION_ENDS) {
          const otherTypes = relationOtherTypes(type, baseType, end);
          if (otherTypes) options.push({ type, end, label: relationLabel(type, relationSide(end)), otherTypes });
        }
      }
      setRelationChoices(options);
    }, (err) => alive && setError(errorText(codeOf(err))));
    return () => { alive = false; };
  }, [worldId, baseType]);

  const relationChoice = reference
    ? relationChoices?.find(({ type, end }) => type.id === reference.relationTypeId && end === reference.direction)
    : pickedRelation;
  const choosingEntry = Boolean(reference || relationChoice);
  const directionError = reference && relationChoices && !relationChoice ? errorText('relation_type_not_allowed') : null;
  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const changeStep = (next: RelationChoice | null) => {
    setPickedRelation(next);
    setQuery('');
    setError(null);
  };

  const save = async (otherEntryId: string, replaceCurrent = false) => {
    if (busy || !relationChoice) return;
    const time = readRelationTimeDraft(timeDraft, worldTime.eraSuffix);
    if ('error' in time) {
      setError(errorText(time.error));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (reference) {
        await api.addReference(worldId, entryId, reference.id, { otherEntryId, timeSpan: time.value, replace: replaceCurrent });
      } else {
        await api.createRelation(worldId, {
          typeId: relationChoice.type.id,
          ...relationEndpoints(entryId, otherEntryId, relationChoice.end),
          timeSpan: time.value,
          replace: replaceCurrent,
        });
      }
      onChanged();
      onClose();
    } catch (err) {
      const conflicts = replacementConflicts(err);
      if (conflicts) {
        setReplace({ conflicts, otherEntryId });
      } else {
        setReplace(null);
        setError(errorText(codeOf(err)));
      }
    } finally {
      setBusy(false);
    }
  };

  const allowedTypes = [...types.values()].filter((type) => relationChoice?.otherTypes.includes(type.baseType));
  const allowedIds = new Set(allowedTypes.map((type) => type.id));
  const cancelNew = useCallback(() => setNewName(null), []);
  const cancelReplace = useCallback(() => { if (!busy) setReplace(null); }, [busy]);

  if (newName !== null && allowedTypes[0]) {
    return (
      <NewEntryDialog
        worldId={worldId}
        types={allowedTypes}
        initialTypeId={allowedTypes[0].id}
        initialName={newName}
        onClose={cancelNew}
        onCreated={(created) => {
          onCreatedEntry(created);
          setNewName(null);
          void save(created.id);
        }}
      />
    );
  }

  if (replace && relationChoice) {
    const label = timeDraft ? undefined : relationLabel(relationChoice.type, 'forward');
    return (
      <ReplaceConnectionDialog
        conflicts={replace.conflicts}
        label={label}
        locatedIn={relationChoice.type.key === 'located-in' && relationChoice.type.forwardName === null && !timeDraft}
        busy={busy}
        onCancel={cancelReplace}
        onConfirm={() => void save(replace.otherEntryId, true)}
      />
    );
  }

  const matchingRelations = relationChoices?.filter(({ label }) => fold(label).includes(fold(query.trim()))) ?? [];
  const choices = relationChoice ? suggestEntries(entries.filter((e) => e.id !== entryId && allowedIds.has(e.typeId)), query, canonLists) : [];
  const pick = (choice: EntryChoice) => {
    if (busy) return;
    if (choice.kind === 'entry') {
      void save(choice.entry.id);
      return;
    }
    const time = readRelationTimeDraft(timeDraft, worldTime.eraSuffix);
    if ('error' in time) setError(errorText(time.error));
    else setNewName(choice.name);
  };

  return (
    <Dialog
      key={choosingEntry ? 'entry' : 'type'}
      title={reference ? t('fieldValue.addReference', { name: reference.label }) : t('connections.add')}
      onClose={dismiss}
      actions={
        <>
          {relationChoice && !reference && <Button variant="ghost" disabled={busy} onClick={() => changeStep(null)}>{t('connections.back')}</Button>}
          <span className="form-grow" />
          <Button variant="ghost" disabled={busy} onClick={dismiss}>{t('entry.cancel')}</Button>
        </>
      }
    >
      <div className="form-stack">
        {relationChoice && !reference && <span className="text-ui-strong">{relationChoice.label}</span>}
        <Input
          label={t(choosingEntry ? 'connections.searchEntry' : 'connections.searchType')}
          icon="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setError(null); }}
          onKeyDown={(e) => {
            if (busy) return;
            if (relationChoice && e.key !== 'Tab' && list.current?.onKeyDown(e.nativeEvent)) e.preventDefault();
            if (!choosingEntry && e.key === 'Enter' && matchingRelations[0]) {
              e.preventDefault();
              changeStep(matchingRelations[0]);
            }
          }}
        />
        {choosingEntry ? (
          relationChoice && <div className="connection-picker">
            <EntrySuggestionList items={choices} query={query} command={pick} types={types} canonLists={canonLists} inDialog ref={list} />
          </div>
        ) : (
          <div className="connection-type-list wb-scroll">
            {matchingRelations.map((option) => (
              <button
                key={`${option.type.id}:${option.end}`}
                type="button"
                className="menu-item text-ui"
                onClick={() => changeStep(option)}
              >
                {option.label}
              </button>
            ))}
            {relationChoices && matchingRelations.length === 0 && !error && <div className="menu-note">{t('connections.noTypes')}</div>}
          </div>
        )}
        {relationChoice && <RelationTimeFields draft={timeDraft} disabled={busy} onChange={(next) => {
          setTimeDraft(next);
          setError(null);
        }} />}
        {(directionError || error) && <p className="wb-field-error-text" role="alert">{directionError || error}</p>}
      </div>
    </Dialog>
  );
}

interface EditProps extends ConnectionActions {
  relation: RelationInfo;
  name: string;
  label: string;
  onClose: () => void;
}

export function EditConnectionDialog({ worldId, worldTime, relation, name, label, onClose, onChanged, onRemoved }: EditProps) {
  const [certainty, setCertainty] = useState(relation.certainty);
  const [role, setRole] = useState(relation.role);
  const [parentage, setParentage] = useState(relation.parentage);
  const [timeDraft, setTimeDraft] = useState(() => relation.timeSpan && timeSpanDraft(relation.timeSpan, false));
  const [replace, setReplace] = useState<RelationRef[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const cancelReplace = useCallback(() => { if (!busy) setReplace(null); }, [busy]);

  const change = async (remove: boolean, replaceCurrent = false) => {
    if (busy) return;
    const time = remove ? { value: null } : readRelationTimeDraft(timeDraft, worldTime.eraSuffix);
    if ('error' in time) {
      setError(errorText(time.error));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (remove) onRemoved(await api.deleteRelation(worldId, relation.id), name);
      else {
        await api.updateRelation(worldId, relation.id, {
          certainty, role, ...(parentage ? { parentage } : {}), timeSpan: time.value, replace: replaceCurrent,
        });
        onChanged();
      }
      onClose();
    } catch (err) {
      const conflicts = replacementConflicts(err);
      setReplace(conflicts);
      if (!conflicts) setError(errorText(codeOf(err)));
      setBusy(false);
    }
  };

  if (replace) return <ReplaceConnectionDialog conflicts={replace} busy={busy} onCancel={cancelReplace} onConfirm={() => void change(false, true)} />;

  return (
    <Dialog
      title={t('connections.editTitle')}
      onClose={dismiss}
      onSubmit={() => void change(false)}
      actions={
        <>
          <Button variant="danger" disabled={busy} onClick={() => void change(true)}>{t('connections.remove')}</Button>
          <span className="form-grow" />
          <Button variant="ghost" disabled={busy} onClick={dismiss}>{t('entry.cancel')}</Button>
          <Button variant="primary" type="submit" disabled={busy}>{t('fieldMenu.save')}</Button>
        </>
      }
    >
      <div className="form-stack">
        <div className="text-ui-strong">{t('connections.editDetails', { label, name })}</div>
        <label className="wb-field">
          <span className="wb-field-label text-label">{t('connections.certaintyLabel')}</span>
          <select className="wb-input text-ui connection-select" value={certainty} onChange={(e) => setCertainty(e.target.value as Certainty)}>
            {CERTAINTIES.map((value) => <option key={value} value={value}>{t(`connections.certainty.${value}`)}</option>)}
          </select>
        </label>
        <Input label={t('connections.role')} value={role} maxLength={LIMITS.roleMaxLength} onChange={(e) => setRole(e.target.value)} />
        {parentage && (
          <label className="wb-field">
            <span className="wb-field-label text-label">{t('connections.parentageLabel')}</span>
            <select className="wb-input text-ui connection-select" value={parentage} onChange={(e) => setParentage(e.target.value as Parentage)}>
              {PARENTAGES.map((value) => <option key={value} value={value}>{t(`connections.parentage.${value}`)}</option>)}
            </select>
          </label>
        )}
        <RelationTimeFields draft={timeDraft} disabled={busy} onChange={(next) => {
          setTimeDraft(next);
          setError(null);
        }} />
        {error && <p className="wb-field-error-text" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

function readRelationTimeDraft(draft: TimeSpanDraft | null, eraSuffix: string) {
  return draft ? readTimeSpanDraft(draft, eraSuffix, false) : { value: null };
}

function RelationTimeFields({ draft, disabled, onChange }: {
  draft: TimeSpanDraft | null;
  disabled: boolean;
  onChange: (draft: TimeSpanDraft | null) => void;
}) {
  return (
    <fieldset className="relation-time-fields form-stack" disabled={disabled}>
      <Checkbox label={t('connections.timeSpan')} checked={draft !== null} onChange={(checked) => onChange(checked ? timeSpanDraft(null, false) : null)} />
      {draft && <TimeSpanFields draft={draft} startLabel={t('timeSpan.start')} endLabel={t('timeSpan.end')} disabled={disabled} onChange={onChange} />}
    </fieldset>
  );
}

function replacementConflicts(err: unknown): RelationRef[] | null {
  if (!(err instanceof ApiError) || err.code !== 'relation_single_target' || !err.details.existing) return null;
  return err.details.conflicts ?? [err.details.existing];
}

function ReplaceConnectionDialog({ conflicts, label, locatedIn, busy, onCancel, onConfirm }: {
  conflicts: RelationRef[];
  label?: string;
  locatedIn?: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { sourceName: source, targetName: target } = conflicts[0]!;
  const describeSingleTarget = label !== undefined && conflicts.length === 1;
  return (
    <Dialog
      title={t('connections.replaceTitle')}
      onClose={onCancel}
      onSubmit={onConfirm}
      actions={
        <>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>{t('entry.cancel')}</Button>
          <Button variant="danger" type="submit" disabled={busy}>{t('connections.replace')}</Button>
        </>
      }
    >
      {describeSingleTarget
        ? <p>{t(locatedIn ? 'connections.replaceLocatedIn' : 'connections.replaceOther', { source, target, label })}</p>
        : <>
            <p>{t('connections.replaceOverlapping')}</p>
            <ul>{conflicts.map((item) => <li key={item.id}>{item.targetName}</li>)}</ul>
          </>}
    </Dialog>
  );
}
