import { describe, expect, it } from 'vitest';
import { HISTORY_MAX, NavHistory, type Place } from '../src/renderer/src/navigation/history';

const entry = (id: string): Place => ({ kind: 'entry', id });
const dashboard: Place = { kind: 'dashboard' };

describe('back and forward', () => {
  it('A → B → C, back twice gives A, forward gives B', () => {
    const h = new NavHistory();
    h.visit(entry('A'));
    h.visit(entry('B'));
    h.visit(entry('C'));
    expect(h.back()).toEqual(entry('B'));
    expect(h.back()).toEqual(entry('A'));
    expect(h.back()).toBeNull();
    expect(h.forward()).toEqual(entry('B'));
  });

  it('opening a page after going back drops what was ahead', () => {
    const h = new NavHistory();
    h.visit(entry('A'));
    h.visit(entry('B'));
    h.back();
    h.visit(entry('D'));
    expect(h.forward()).toBeNull();
    expect(h.back()).toEqual(entry('A'));
  });

  it('the Network of an Entry is a page of its own: entry → network → other entry, back twice', () => {
    const h = new NavHistory();
    h.visit(entry('Kira'));
    h.visit({ kind: 'network', id: 'Kira' });
    h.visit({ kind: 'network', id: 'Kira' });
    h.visit(entry('Mara'));
    expect(h.back()).toEqual({ kind: 'network', id: 'Kira' });
    expect(h.back()).toEqual(entry('Kira'));
  });

  it('replaces an empty Atlas with its first Map and visits each subsequent Map', () => {
    const h = new NavHistory();
    h.visit(dashboard);
    h.visit({ kind: 'atlas', id: null });
    h.visit({ kind: 'atlas', id: 'planet' });
    h.visit({ kind: 'atlas', id: 'city' });
    expect(h.back()).toEqual({ kind: 'atlas', id: 'planet' });
    expect(h.back()).toEqual(dashboard);
    expect(h.forward()).toEqual({ kind: 'atlas', id: 'planet' });
  });

  it('opening the same page again adds no step', () => {
    const h = new NavHistory();
    h.visit(dashboard);
    h.visit(entry('A'));
    h.visit(entry('A'));
    expect(h.back()).toEqual(dashboard);
  });

  it('keeps the search words; typing changes the current step instead of adding one per key', () => {
    const h = new NavHistory();
    h.visit(dashboard);
    h.visit({ kind: 'search', query: 'k' });
    h.visit({ kind: 'search', query: 'ke' });
    h.visit({ kind: 'search', query: 'kethra' });
    h.visit(entry('A'));
    expect(h.back()).toEqual({ kind: 'search', query: 'kethra' });
    expect(h.back()).toEqual(dashboard);
  });

  it('skips entries that went to the trash, and the copy that leaves behind', () => {
    const h = new NavHistory();
    h.visit(entry('A'));
    h.visit(entry('T'));
    h.visit(entry('A'));
    h.visit(entry('B'));
    const gone = (p: Place) => p.kind === 'entry' && p.id === 'T';
    expect(h.back(gone)).toEqual(entry('A'));
    // Further back is T (gone), then A again: nothing new to show.
    expect(h.canGoBack(gone)).toBe(false);
    expect(h.back(gone)).toBeNull();
    expect(h.current).toEqual(entry('A'));
    expect(h.canGoForward(gone)).toBe(true);
  });

  it('keeps the Timeline as a page, a new step for each highlighted Entry', () => {
    const h = new NavHistory();
    h.visit({ kind: 'timeline', highlight: null });
    h.visit(entry('A'));
    h.visit({ kind: 'timeline', highlight: 'A' });
    h.visit({ kind: 'timeline', highlight: 'A' });
    h.visit({ kind: 'timeline', highlight: null });
    expect(h.back()).toEqual({ kind: 'timeline', highlight: 'A' });
    expect(h.back()).toEqual(entry('A'));
    expect(h.back()).toEqual({ kind: 'timeline', highlight: null });
    expect(h.canGoBack()).toBe(false);
  });

  it('makes every opened Revision in Changes a step of its own', () => {
    const h = new NavHistory();
    h.visit(entry('A'));
    h.visit({ kind: 'changes', id: 'A' });
    h.visit({ kind: 'changes', id: 'A' });
    h.visit({ kind: 'changes', id: 'A', revisionId: 7 });
    h.visit({ kind: 'changes', id: 'B', revisionId: 7 });
    expect(h.back()).toEqual({ kind: 'changes', id: 'A', revisionId: 7 });
    expect(h.back()).toEqual({ kind: 'changes', id: 'A' });
    expect(h.back()).toEqual(entry('A'));
  });

  it('stays small', () => {
    const h = new NavHistory();
    for (let i = 0; i < HISTORY_MAX + 50; i++) h.visit(entry(String(i)));
    let steps = 0;
    while (h.back()) steps++;
    expect(steps).toBe(HISTORY_MAX - 1);
  });
});
