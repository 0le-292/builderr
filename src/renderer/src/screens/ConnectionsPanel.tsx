import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CERTAINTIES,
  LIMITS,
  PARENTAGES,
  type BaseType,
  type Certainty,
  type Connection,
  type EntryConnections,
  type EntryDetail,
  type EntrySummary,
  type EntryTypeInfo,
  type NewRelationInput,
  type Parentage,
  type RelationInfo,
  type RelationRef,
  type RelationTypeInfo,
} from '../../../shared/api';
import { fold } from '../../../shared/find-entries';
import { api, ApiError, codeOf } from '../api/client';
import { EntrySuggestionList, suggestEntries, type EntryChoice, type KeyHandler } from '../editor/SuggestionMenus';
import { errorText, relationLabel, t } from '../i18n/i18n';
import { Button, Dialog, Icon, Input } from '../ui/components';
import { NewEntryDialog } from './NewEntryDialog';

interface ConnectionActions {
  worldId: string;
  onChanged: () => void;
  onRemoved: (relation: RelationInfo, name: string) => void;
}

interface Props extends ConnectionActions {
  entry: EntryDetail;
  type: EntryTypeInfo | undefined;
  types: Map<string, EntryTypeInfo>;
  entries: EntrySummary[];
  data: EntryConnections | null;
  error: string | null;
  onOpenEntry: (id: string) => void;
  onCreatedEntry: (entry: EntryDetail) => void;
  onRetry: () => void;
}

export function ConnectionsPanel({ data, error, onRetry, onOpenEntry, ...props }: Props) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ label: string; name: string; relation: RelationInfo } | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);
  const closeAdd = useCallback(() => setAdding(false), []);

  return (
    <>
      <section className="wb-fields text-ui">
        <h2 className="wb-section-title text-section">{t('connections.title')}</h2>
        {error && (
          <div className="connections-error" role="alert">
            <span className="wb-field-error-text">{error}</span>
            <Button size="sm" variant="ghost" onClick={onRetry}>{t('connections.retry')}</Button>
          </div>
        )}
        {data?.groups.map((group) => (
          <section className="connection-group" key={group.id}>
            <h3 className="text-ui-strong">{group.label}</h3>
            <dl className="connection-sections">
              {group.sections.map(({ label, connections }) => (
                <div key={label}>
                  <dt className="connection-label text-caption">{label}</dt>
                  <dd>
                    <ul className="connection-list">
                      {connections.map((connection) => (
                        <li className="connection-row" key={connection.kind === 'relation' ? connection.relation.id : connection.entry.id}>
                          <button
                            type="button"
                            className="connection-entry"
                            data-entry-id={connection.entry.id}
                            onClick={() => onOpenEntry(connection.entry.id)}
                          >
                            {connection.entry.name}
                          </button>
                          <ConnectionDetails connection={connection} />
                          {connection.kind === 'relation' && (
                            <Button
                              variant="ghost" size="sm" icon="pencil" iconOnly
                              onClick={() => setEditing({ label, name: connection.entry.name, relation: connection.relation })}
                            >
                              {t('connections.edit', { name: connection.entry.name })}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <div className="wb-add-row">
          <Button variant="ghost" size="sm" icon="plus" disabled={!props.type} onClick={() => setAdding(true)}>
            {t('connections.add')}
          </Button>
        </div>
      </section>

      {data && (
        <details className="mentioned-in text-ui">
          <summary className="text-section">
            <Icon name="chevron-right" />
            {t('connections.mentionedIn', { count: data.mentionedIn.length })}
          </summary>
          <ul className="connection-list">
            {data.mentionedIn.map((entry) => (
              <li key={entry.id}>
                <button type="button" className="connection-entry" data-entry-id={entry.id} onClick={() => onOpenEntry(entry.id)}>
                  {entry.name}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {adding && props.type && <AddConnectionDialog {...props} baseType={props.type.baseType} onClose={closeAdd} />}
      {editing && <EditConnectionDialog {...props} {...editing} onClose={closeEdit} />}
    </>
  );
}

function ConnectionDetails({ connection }: { connection: Connection }) {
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
      {certainty !== 'confirmed' && <span>{t(`connections.certainty.${certainty}`)}</span>}
    </span>
  );
}

interface Direction {
  type: RelationTypeInfo;
  side: 'forward' | 'backward';
  label: string;
  otherTypes: BaseType[];
}

type AddProps = Pick<Props, 'worldId' | 'entry' | 'types' | 'entries' | 'onChanged' | 'onCreatedEntry'> & {
  baseType: BaseType;
  onClose: () => void;
};

function AddConnectionDialog({ worldId, entry, baseType, types, entries, onCreatedEntry, onChanged, onClose }: AddProps) {
  const [directions, setDirections] = useState<Direction[]>([]);
  const [direction, setDirection] = useState<Direction | null>(null);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState<string | null>(null);
  const [replace, setReplace] = useState<{ existing: RelationRef; input: NewRelationInput } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useRef<KeyHandler>(null);

  useEffect(() => {
    let alive = true;
    api.relationTypes(worldId).then(({ types }) => {
      if (!alive) return;
      const options: Direction[] = [];
      for (const type of types) {
        if (type.sourceTypes.includes(baseType)) {
          options.push({ type, side: 'forward', label: relationLabel(type, 'forward'), otherTypes: type.targetTypes });
        }
        if (type.directed && type.targetTypes.includes(baseType)) {
          options.push({ type, side: 'backward', label: relationLabel(type, 'backward'), otherTypes: type.sourceTypes });
        }
      }
      setDirections(options);
    }, (err) => alive && setError(errorText(codeOf(err))));
    return () => { alive = false; };
  }, [worldId, baseType]);

  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const changeStep = (next: Direction | null) => {
    setDirection(next);
    setQuery('');
    setError(null);
  };

  const save = async (input: NewRelationInput) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.createRelation(worldId, input);
      onChanged();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'relation_single_target' && err.details.existing) {
        setReplace({ existing: err.details.existing, input });
      } else {
        setReplace(null);
        setError(errorText(codeOf(err)));
      }
    } finally {
      setBusy(false);
    }
  };

  const allowedTypes = [...types.values()].filter((type) => direction?.otherTypes.includes(type.baseType));
  const allowedIds = new Set(allowedTypes.map((type) => type.id));
  const chooseEntry = (other: EntrySummary) => {
    if (!direction) return;
    const [sourceId, targetId] = direction.side === 'forward' ? [entry.id, other.id] : [other.id, entry.id];
    void save({ typeId: direction.type.id, sourceId, targetId });
  };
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
          chooseEntry(created);
        }}
      />
    );
  }

  if (replace && direction) {
    const { sourceName: source, targetName: target } = replace.existing;
    const label = relationLabel(direction.type, 'forward');
    const key = direction.type.key === 'located-in' && direction.type.forwardName === null ? 'connections.replaceLocatedIn' : 'connections.replaceOther';
    const confirm = () => void save({ ...replace.input, replace: true });
    return (
      <Dialog
        key="replace"
        title={t('connections.replaceTitle')}
        onClose={cancelReplace}
        onSubmit={confirm}
        actions={
          <>
            <Button variant="ghost" disabled={busy} onClick={cancelReplace}>{t('entry.cancel')}</Button>
            <Button variant="danger" type="submit" disabled={busy}>{t('connections.replace')}</Button>
          </>
        }
      >
        <p>{t(key, { source, target, label })}</p>
      </Dialog>
    );
  }

  const matchingDirections = directions.filter(({ label }) => fold(label).includes(fold(query.trim())));
  const choices = direction ? suggestEntries(entries.filter((e) => e.id !== entry.id && allowedIds.has(e.typeId)), query) : [];
  const pick = (choice: EntryChoice) => {
    if (busy) return;
    if (choice.kind === 'create') setNewName(choice.name);
    else chooseEntry(choice.entry);
  };

  return (
    <Dialog
      key={direction ? 'entry' : 'type'}
      title={t('connections.add')}
      onClose={dismiss}
      actions={
        <>
          {direction && <Button variant="ghost" disabled={busy} onClick={() => changeStep(null)}>{t('connections.back')}</Button>}
          <span className="form-grow" />
          <Button variant="ghost" disabled={busy} onClick={dismiss}>{t('entry.cancel')}</Button>
        </>
      }
    >
      <div className="form-stack">
        {direction && <span className="text-ui-strong">{direction.label}</span>}
        <Input
          label={t(direction ? 'connections.searchEntry' : 'connections.searchType')}
          icon="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setError(null); }}
          onKeyDown={(e) => {
            if (busy) return;
            if (direction && e.key !== 'Tab' && list.current?.onKeyDown(e.nativeEvent)) e.preventDefault();
            if (!direction && e.key === 'Enter' && matchingDirections[0]) {
              e.preventDefault();
              changeStep(matchingDirections[0]);
            }
          }}
        />
        {direction ? (
          <div className="connection-picker">
            <EntrySuggestionList items={choices} query={query} command={pick} types={types} inDialog ref={list} />
          </div>
        ) : (
          <div className="connection-type-list wb-scroll">
            {matchingDirections.map((option) => (
              <button
                key={`${option.type.id}:${option.side}`}
                type="button"
                className="menu-item text-ui"
                onClick={() => changeStep(option)}
              >
                {option.label}
              </button>
            ))}
            {matchingDirections.length === 0 && !error && <div className="menu-note">{t('connections.noTypes')}</div>}
          </div>
        )}
        {error && <p className="wb-field-error-text" role="alert">{error}</p>}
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

function EditConnectionDialog({ worldId, relation, name, label, onClose, onChanged, onRemoved }: EditProps) {
  const [certainty, setCertainty] = useState(relation.certainty);
  const [role, setRole] = useState(relation.role);
  const [parentage, setParentage] = useState(relation.parentage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);

  const change = async (remove: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (remove) onRemoved(await api.deleteRelation(worldId, relation.id), name);
      else {
        await api.updateRelation(worldId, relation.id, { certainty, role, ...(parentage ? { parentage } : {}) });
        onChanged();
      }
      onClose();
    } catch (err) {
      setError(errorText(codeOf(err)));
      setBusy(false);
    }
  };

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
        {error && <p className="wb-field-error-text" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
