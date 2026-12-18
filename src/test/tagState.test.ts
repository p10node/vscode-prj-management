import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TagState, loadTagState, saveTagState } from '../lib/tagState';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p10-tagstate-')), 'tag-state.json');

test('nothing stored: every tag open', () => {
  const s = TagState.from(undefined);
  assert.equal(s.isExpanded('work'), true);
  assert.deepEqual(s.toJSON(), { expanded: true, except: [] });
});

test('malformed data falls back to every tag open, keeping valid tag names', () => {
  assert.deepEqual(TagState.from('junk').toJSON(), { expanded: true, except: [] });
  assert.deepEqual(TagState.from({ expanded: 'no', except: ['a', 1, null, 'b'] }).toJSON(), { expanded: true, except: ['a', 'b'] });
});

test('a tag closed by hand stays closed after a round trip through storage', () => {
  const s = TagState.from(undefined);
  assert.equal(s.set('work', false), true);
  const again = TagState.from(JSON.parse(JSON.stringify(s.toJSON())));
  assert.equal(again.isExpanded('work'), false);
  assert.equal(again.isExpanded('home'), true);
});

test('setting a tag back to the default removes it from the exceptions', () => {
  const s = TagState.from(undefined);
  s.set('work', false);
  assert.equal(s.set('work', true), true);
  assert.deepEqual(s.toJSON(), { expanded: true, except: [] });
});

test('set reports no change when the tag is already in that state', () => {
  const s = TagState.from({ expanded: false, except: ['work'] });
  assert.equal(s.set('work', true), false);
  assert.equal(s.set('home', false), false);
});

test('Collapse All closes every tag, including new ones, and clears hand-made exceptions', () => {
  const s = TagState.from({ expanded: true, except: ['work'] });
  s.setAll(false);
  assert.equal(s.isExpanded('work'), false);
  assert.equal(s.isExpanded('brand-new'), false);
  assert.deepEqual(s.toJSON(), { expanded: false, except: [] });
  s.set('work', true);
  assert.deepEqual(s.toJSON(), { expanded: false, except: ['work'] });
});

test('equals compares the effective state; clone is independent', () => {
  const a = TagState.from({ expanded: true, except: ['b', 'a'] });
  const b = a.clone();
  assert.equal(a.equals(b), true);
  b.set('a', true);
  assert.equal(a.equals(b), false);
  assert.equal(a.isExpanded('a'), false);
});

test('file: missing means every tag open; a saved state reads back', () => {
  const file = tmpFile();
  assert.deepEqual(loadTagState(file)?.toJSON(), { expanded: true, except: [] });
  const s = TagState.from(undefined);
  s.set('work', false);
  saveTagState(file, s);
  assert.equal(loadTagState(file)?.isExpanded('work'), false);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['tag-state.json']); // no temp file left behind
});

test('file: unreadable or half-edited gives undefined, so the caller keeps its state', () => {
  const file = tmpFile();
  fs.writeFileSync(file, '{ "expanded": fal');
  assert.equal(loadTagState(file), undefined);
  assert.equal(loadTagState(path.dirname(file)), undefined); // a folder: EISDIR, not ENOENT
});
