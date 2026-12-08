import { describe, expect, it } from 'vitest';
import { keyToAction } from './usePlayerKeys';

const key = (k: string, extra: Partial<KeyboardEvent> = {}) => ({
  key: k,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...extra,
});
const el = (html: string) => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d.firstElementChild!;
};

describe('player shortcuts (FR-24..FR-28)', () => {
  it('maps the keys', () => {
    const body = document.body;
    expect(keyToAction(key(' '), body)).toEqual({ type: 'toggle' });
    expect(keyToAction(key('ArrowLeft'), body)).toEqual({ type: 'step-back' });
    expect(keyToAction(key('ArrowRight'), body)).toEqual({ type: 'step-forward' });
    expect(keyToAction(key('ArrowLeft', { shiftKey: true }), body)).toEqual({ type: 'prev-marker' });
    expect(keyToAction(key('ArrowRight', { shiftKey: true }), body)).toEqual({ type: 'next-marker' });
    expect(keyToAction(key('Home'), body)).toEqual({ type: 'jump-start' });
    expect(keyToAction(key('End'), body)).toEqual({ type: 'jump-end' });
    expect(keyToAction(key('a'), body)).toBeNull();
    expect(keyToAction(key('ArrowRight', { ctrlKey: true }), body)).toBeNull();
  });

  it('ignores Space on buttons and links, and every key in fields, the scrubber and tab lists', () => {
    expect(keyToAction(key(' '), el('<button>x</button>'))).toBeNull();
    expect(keyToAction(key(' '), el('<a href="#">x</a>'))).toBeNull();
    expect(keyToAction(key('ArrowRight'), el('<button>x</button>'))).toEqual({ type: 'step-forward' });
    expect(keyToAction(key('ArrowRight'), el('<input type="range">'))).toBeNull();
    expect(keyToAction(key(' '), el('<textarea></textarea>'))).toBeNull();
    expect(keyToAction(key('Home'), el('<select></select>'))).toBeNull();
    expect(
      keyToAction(key('ArrowRight'), el('<div role="tablist"><button role="tab">P</button></div>').firstElementChild),
    ).toBeNull();
  });

  it('leaves ←/→/Home/End to scroll regions (code, complexity table, data-native-keys); Space still toggles', () => {
    const region = el('<div role="region" tabindex="0" aria-label="t"></div>');
    const pre = el('<div class="sw-pre" tabindex="0"><span>x</span></div>');
    const marked = el('<div data-native-keys><span tabindex="0">x</span></div>').firstElementChild;
    for (const t of [region, pre, pre.firstElementChild, marked]) {
      for (const k of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
        expect(keyToAction(key(k), t)).toBeNull();
        expect(keyToAction(key(k, { shiftKey: true }), t)).toBeNull();
      }
    }
    expect(keyToAction(key(' '), region)).toEqual({ type: 'toggle' });
    expect(keyToAction(key('ArrowRight'), el('<div role="region"></div>'))).toEqual({ type: 'step-forward' });
  });
});

describe('keyToAction inside a dialog (CR-5.6)', () => {
  it('leaves every key to an open dialog, such as the player help', () => {
    const dialog = document.createElement('dialog');
    const inner = document.createElement('div');
    dialog.append(inner);
    document.body.append(dialog);
    const k = (key: string, shiftKey = false) => ({ key, shiftKey, altKey: false, ctrlKey: false, metaKey: false });
    for (const e of [k(' '), k('ArrowLeft'), k('ArrowRight', true), k('Home'), k('End')]) {
      expect(keyToAction(e, inner)).toBeNull();
    }
    dialog.remove();
  });
});
