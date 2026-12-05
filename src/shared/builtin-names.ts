// Names of the Fields, options, Relation Groups and Relation Types that come with a World
// (they have a key, no name). The interface takes them from its language file; the server
// needs them too, for the search index (Issue #24) and to keep labels of Relation Types
// apart (M2.1). They are read from the same file, so there is one source. When the German
// interface comes, its names can be added here as a second set.

import en from '../renderer/src/i18n/en.json';

export type BuiltinNameKind = 'field' | 'option' | 'relation-group' | 'relation-forward' | 'relation-backward';

export function builtinNames(): Array<{ kind: BuiltinNameKind; key: string; name: string }> {
  const relationTypes = en.relationTypes as Record<string, { forward: string; backward?: string }>;
  return [
    ...Object.entries(en.fields).map(([key, name]) => ({ kind: 'field' as const, key, name })),
    ...Object.entries(en.options).map(([key, name]) => ({ kind: 'option' as const, key, name })),
    ...Object.entries(en.relationGroups).map(([key, name]) => ({ kind: 'relation-group' as const, key, name })),
    ...Object.entries(relationTypes).map(([key, l]) => ({ kind: 'relation-forward' as const, key, name: l.forward })),
    ...Object.entries(relationTypes)
      .filter(([, l]) => l.backward !== undefined)
      .map(([key, l]) => ({ kind: 'relation-backward' as const, key, name: l.backward! })),
  ];
}

/** The built-in name of one thing, or null when it has none. */
export function builtinName(kind: BuiltinNameKind, key: string | null): string | null {
  if (key === null) return null;
  return builtinNames().find((n) => n.kind === kind && n.key === key)?.name ?? null;
}

/** A short heading for the entry page, e.g. "Parents" for the backward label "child of". */
export function connectionLabel(
  key: string | null,
  ownName: string | null,
  side: 'forward' | 'backward',
): string {
  if (ownName !== null) return ownName;
  const headings = en.connectionLabels as Record<string, { forward?: string; backward?: string }>;
  const name = key && headings[key]?.[side];
  if (name) return name;
  const label = builtinName(side === 'forward' ? 'relation-forward' : 'relation-backward', key) ?? '';
  return label.charAt(0).toLocaleUpperCase(en.app.locale) + label.slice(1);
}
