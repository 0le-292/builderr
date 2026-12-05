// Names of the Fields and options that come with a World (they have a key, no name).
// The interface takes them from its language file; the server needs them too, for the
// search index (Issue #24). They are read from the same file, so there is one source.
// When the German interface comes, its names can be added here as a second set.

import en from '../renderer/src/i18n/en.json';

export type BuiltinNameKind = 'field' | 'option';

export function builtinNames(): Array<{ kind: BuiltinNameKind; key: string; name: string }> {
  return [
    ...Object.entries(en.fields).map(([key, name]) => ({ kind: 'field' as const, key, name })),
    ...Object.entries(en.options).map(([key, name]) => ({ kind: 'option' as const, key, name })),
  ];
}
