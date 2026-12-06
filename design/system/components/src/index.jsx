import { ICONS } from './icons.js';
const React = window.React;
const cx = (...a) => a.filter(Boolean).join(' ');

/* ---------- small parts ---------- */

export function Icon({ name, size = 16, className, title }) {
  const inner = ICONS[name];
  if (!inner) return null;
  return (
    <svg className={cx('wb-icon', className)} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.5 * 24 / size} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}
      dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : '') + inner }} />
  );
}

export function Keycap({ children }) {
  return <kbd className="wb-keycap text-caption">{children}</kbd>;
}

export function TypeTag({ type, label, variant = 'tag' }) {
  const icon = <span className="wb-type-icon" style={{ color: `var(--type-${type})` }}><Icon name={type} /></span>;
  if (variant === 'icon') return <span className="wb-type-only" title={label}>{icon}</span>;
  return <span className="wb-type-tag text-caption">{icon}<span>{label}</span></span>;
}

export function EntryLink({ type, name, href = '#', onClick }) {
  return (
    <a className="wb-entry-link" href={href} onClick={onClick}>
      <span className="wb-type-icon" style={{ color: `var(--type-${type})` }}><Icon name={type} size={14} /></span>
      <span className="wb-entry-link-name">{name}</span>
    </a>
  );
}

export function CertaintyMark({ certainty = 'confirmed', label, showLabel }) {
  const show = showLabel ?? certainty !== 'confirmed';
  return (
    <span className={cx('wb-certainty', 'wb-certainty-' + certainty)} title={label}>
      <svg className="wb-certainty-line" width="20" height="8" viewBox="0 0 20 8" aria-hidden="true">
        <line x1="1" y1="4" x2="19" y2="4" />
      </svg>
      {show && <span className="wb-certainty-label text-caption">{label}</span>}
    </span>
  );
}

/* ---------- controls ---------- */

export function Button({ variant = 'secondary', size = 'md', icon, iconOnly, children, className, ...rest }) {
  return (
    <button type="button" {...rest}
      className={cx('wb-btn', 'text-ui-strong', 'wb-btn-' + variant, size === 'sm' && 'wb-btn-sm', iconOnly && 'wb-btn-icon', className)}
      aria-label={iconOnly ? rest['aria-label'] || children : undefined}>
      {icon && <Icon name={icon} />}
      {!iconOnly && children && <span>{children}</span>}
    </button>
  );
}

export function Input({ label, hint, error, icon, shortcut, id, size = 'md', className, ...rest }) {
  const iid = id || ('wb-in-' + Math.random().toString(36).slice(2, 8));
  return (
    <div className={cx('wb-field', error && 'wb-field-error', className)}>
      {label && <label className="wb-field-label text-label" htmlFor={iid}>{label}</label>}
      <div className={cx('wb-input', 'text-ui', size === 'sm' && 'wb-input-sm')}>
        {icon && <span className="wb-input-icon"><Icon name={icon} /></span>}
        <input id={iid} aria-invalid={error ? true : undefined} {...rest} />
        {shortcut && <span className="wb-input-keys">{shortcut.map(k => <Keycap key={k}>{k}</Keycap>)}</span>}
      </div>
      {(error || hint) && <div className={cx('text-caption', error ? 'wb-field-error-text' : 'wb-field-hint')}>{error || hint}</div>}
    </div>
  );
}

export function Dialog({ title, children, actions, width }) {
  return (
    <div className="wb-scrim">
      <div className="wb-dialog" role="dialog" aria-modal="true" aria-label={title} style={width ? { width } : undefined}>
        <h2 className="wb-dialog-title text-title">{title}</h2>
        <div className="wb-dialog-body text-ui">{children}</div>
        {actions && <div className="wb-dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}

/* ---------- app parts ---------- */

export function Sidebar({ world, search, favorites, sections = [], footer = [] }) {
  return (
    <nav className="wb-sidebar text-ui" aria-label={world?.label}>
      <div className="wb-sidebar-top">
        <button type="button" className="wb-world text-ui-strong">
          <span className="wb-world-name">{world?.name}</span>
          <Icon name="chevron-down" />
        </button>
        {search && <Input size="sm" icon="search" placeholder={search.placeholder} shortcut={search.shortcut} aria-label={search.placeholder} />}
      </div>
      <div className="wb-sidebar-sections wb-scroll">
        {favorites && favorites.items && favorites.items.length > 0 && (
          <div className="wb-side-section wb-side-favorites">
            <div className="wb-side-row wb-side-fav-head">
              <span className="wb-side-icon"><Icon name="star" /></span>
              <span className="wb-side-label text-label">{favorites.label}</span>
            </div>
            {favorites.items.map(e => (
              <a href="#" key={e.name} className={cx('wb-side-row', 'wb-side-fav', e.selected && 'is-selected')} aria-current={e.selected ? 'page' : undefined}>
                <span className="wb-type-icon" style={{ color: `var(--type-${e.type})` }}><Icon name={e.type} /></span>
                <span className="wb-side-label">{e.name}</span>
              </a>
            ))}
          </div>
        )}
        {sections.map(s => (
          <div className="wb-side-section" key={s.type}>
            <button type="button" className="wb-side-row wb-side-head" aria-expanded={!!s.expanded}>
              <span className="wb-type-icon" style={{ color: `var(--type-${s.type})` }}><Icon name={s.type} /></span>
              <span className="wb-side-label">{s.label}</span>
              <span className="wb-side-count text-caption">{s.count}</span>
            </button>
            {s.expanded && (s.entries || []).map(e => (
              <a href="#" key={e.name} className={cx('wb-side-row', 'wb-side-entry', e.selected && 'is-selected')} aria-current={e.selected ? 'page' : undefined}>
                <span className="wb-side-label">{e.name}</span>
              </a>
            ))}
          </div>
        ))}
      </div>
      <div className="wb-sidebar-foot">
        {footer.map(f => (
          <button type="button" className="wb-side-row" key={f.label}>
            <span className="wb-side-icon"><Icon name={f.icon} /></span>
            <span className="wb-side-label">{f.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function EntryHeader({ type, typeLabel, name, aliasesLabel, aliases = [], meta, actions }) {
  return (
    <header className="wb-entry-head">
      <div className="wb-entry-head-top">
        <TypeTag type={type} label={typeLabel} />
        <div className="wb-entry-head-actions">{actions}</div>
      </div>
      <h1 className="wb-entry-title text-entry-title">{name}</h1>
      {aliases.length > 0 && <p className="wb-entry-aliases text-ui"><span>{aliasesLabel}</span> {aliases.join(', ')}</p>}
      {meta && <p className="wb-entry-meta text-caption">{meta}</p>}
    </header>
  );
}

function FieldValue({ f }) {
  if (f.kind === 'reference') return <span className="wb-ref-list">{f.refs.map(r => <EntryLink key={r.name} {...r} />)}</span>;
  if (f.kind === 'date') return <span className={cx('wb-date', f.uncertain && 'wb-date-uncertain')}>{f.value}</span>;
  if (f.kind === 'number') return <span className="wb-number">{f.value}</span>;
  if (f.empty) return <span className="wb-field-empty">{f.value}</span>;
  return <span>{f.value}</span>;
}

export function FieldList({ title, fields = [], addLabel }) {
  return (
    <section className="wb-fields text-ui">
      {title && <h2 className="wb-section-title text-section">{title}</h2>}
      <dl className="wb-field-rows">
        {fields.map(f => (
          <div className="wb-field-row" key={f.label}>
            <dt className="wb-field-name">{f.label}</dt>
            <dd className="wb-field-value"><FieldValue f={f} /></dd>
          </div>
        ))}
      </dl>
      {addLabel && <Button variant="ghost" size="sm" icon="plus" className="wb-add-row">{addLabel}</Button>}
    </section>
  );
}

export function RelationList({ title, groups = [], addLabel }) {
  return (
    <section className="wb-relations text-ui">
      {title && <h2 className="wb-section-title text-section">{title}</h2>}
      {groups.map(g => (
        <div className="wb-rel-group" key={g.label}>
          <h3 className="wb-rel-label text-label">{g.label}</h3>
          <ul className="wb-rel-items">
            {g.items.map(it => (
              <li className="wb-rel-item" key={it.entry.name}>
                <CertaintyMark certainty={it.certainty} label={it.certaintyLabel} showLabel={false} />
                <EntryLink {...it.entry} />
                {it.certainty && it.certainty !== 'confirmed' && <span className={'wb-rel-cert text-caption wb-certainty-text-' + it.certainty}>{it.certaintyLabel}</span>}
                {it.span && <span className={cx('wb-rel-span', 'text-caption', it.spanUncertain && 'wb-date-uncertain')}>{it.span}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {addLabel && <Button variant="ghost" size="sm" icon="plus" className="wb-add-row">{addLabel}</Button>}
    </section>
  );
}

function highlight(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return [text.slice(0, i), <mark key="m">{text.slice(i, i + q.length)}</mark>, text.slice(i + q.length)];
}

export function SuggestionList({ query, items = [], activeIndex = 0, createLabel, hints = [], label }) {
  return (
    <div className="wb-suggest text-ui" role="listbox" aria-label={label}>
      <ul className="wb-suggest-items">
        {items.map((it, i) => (
          <li key={it.name} role="option" aria-selected={i === activeIndex} className={cx('wb-suggest-item', i === activeIndex && 'is-active')}>
            <span className="wb-type-icon" style={{ color: `var(--type-${it.type})` }}><Icon name={it.type} /></span>
            <span className="wb-suggest-name">{highlight(it.name, it.matchedAlias ? '' : query)}</span>
            {it.matchedAlias && <span className="wb-suggest-alias text-caption">{highlight(it.matchedAlias, query)}</span>}
            <span className="wb-suggest-type text-caption">{it.typeLabel}</span>
          </li>
        ))}
      </ul>
      {createLabel && (
        <div className="wb-suggest-create" role="option" aria-selected={activeIndex === items.length}>
          <span className="wb-side-icon"><Icon name="plus" /></span><span>{createLabel}</span>
        </div>
      )}
      {hints.length > 0 && (
        <div className="wb-suggest-hints text-caption">
          {hints.map(h => <span key={h.label} className="wb-hint">{h.keys.map(k => <Keycap key={k}>{k}</Keycap>)}<span>{h.label}</span></span>)}
        </div>
      )}
    </div>
  );
}

/* TimeSpan: one row of the timeline language. Positions are world years mapped onto [min, max]. */
export function TimeSpan({ label, dateText, range = [0, 100], start, end, startFuzz = 0, endFuzz = 0, startBound = 'known', endBound = 'known', point, pointKnown = true }) {
  const W = 240, H = 16, [min, max] = range;
  const x = v => Math.max(0, Math.min(W, (v - min) / (max - min) * W));
  const pid = 'wb-hatch-' + Math.random().toString(36).slice(2, 8);
  const parts = [];
  if (point != null) {
    if (startFuzz) parts.push(<rect key="f" className="wb-ts-fuzz" x={x(point - startFuzz)} y="3" width={x(point + startFuzz) - x(point - startFuzz)} height="10" rx="2" fill={`url(#${pid})`} />);
    if (pointKnown) parts.push(<rect key="p" className="wb-ts-point" x={x(point) - 2} y="1" width="4" height="14" rx="2" />);
  } else {
    const s0 = startBound === 'open' ? 0 : x(start - startFuzz), s1 = startBound === 'open' ? 0 : x(start);
    const e1 = endBound === 'open' ? W - 10 : x(end), e2 = endBound === 'open' ? W - 10 : x(end + endFuzz);
    if (s1 > s0) parts.push(<rect key="sf" x={s0} y="3" width={s1 - s0} height="10" fill={`url(#${pid})`} className="wb-ts-fuzz" />);
    parts.push(<rect key="core" className={cx('wb-ts-core', endBound === 'open' && 'is-open')} x={s1} y="3" width={Math.max(2, e1 - s1)} height="10" rx="2" />);
    if (e2 > e1) parts.push(<rect key="ef" x={e1} y="3" width={e2 - e1} height="10" fill={`url(#${pid})`} className="wb-ts-fuzz" />);
    if (startBound === 'unknown') parts.push(<line key="su" className="wb-ts-edge" x1={s0} x2={s0} y1="0" y2="16" />);
    if (endBound === 'unknown') parts.push(<line key="eu" className="wb-ts-edge" x1={e2} x2={e2} y1="0" y2="16" />);
    if (endBound === 'open') parts.push(<path key="eo" className="wb-ts-open" d={`M${W - 7} 3 L${W - 1} 8 L${W - 7} 13`} />);
  }
  return (
    <div className="wb-ts text-ui">
      <span className="wb-ts-label">{label}</span>
      <svg className="wb-ts-bar" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <defs>
          <pattern id={pid} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1.5" height="4" className="wb-ts-hatch" />
          </pattern>
        </defs>
        <line className="wb-ts-axis" x1="0" x2={W} y1="8" y2="8" />
        {parts}
      </svg>
      <span className="wb-ts-date text-caption">{dateText}</span>
    </div>
  );
}
