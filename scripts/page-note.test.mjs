import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import {
  MAX_HOST_NOTE_CHARS,
  MAX_NOTE_CHARS,
  cleanName,
  cleanNoteText,
  countChars,
  formatNoteTime,
  isNoteTextValid,
  mergeNotes,
  normalizeCreatedNote,
  normalizeNote,
  normalizeNotes,
  restoreFailedText,
  truncateByChars,
} from '../src/lib/page-note.mjs';

const read = (path) => readFileSync(path, 'utf8');

test('留言正文去掉首尾和行尾空白，但保留句中的换行', () => {
  assert.equal(cleanNoteText('  你好  \n第二行 \n'), '你好\n第二行');
  assert.equal(cleanNoteText('第一行\r\n第二行'), '第一行\n第二行');
  assert.equal(cleanNoteText(null), '');
});

test('字数按 Unicode 码点计算，emoji 算一个字', () => {
  assert.equal(countChars('你好'), 2);
  assert.equal(countChars('🙂'), 1);
  assert.equal(countChars(''), 0);
  assert.equal(isNoteTextValid('   '), false);
  assert.equal(isNoteTextValid('好'), true);
  assert.equal(isNoteTextValid('字'.repeat(MAX_NOTE_CHARS)), true);
  assert.equal(isNoteTextValid('字'.repeat(MAX_NOTE_CHARS + 1)), false);
});

test('昵称选填：去空白并按码点截到 12 字', () => {
  assert.equal(cleanName('  林 '), '林');
  assert.equal(cleanName(null), '');
  assert.equal(cleanName('名'.repeat(20)).length, 12);
  assert.equal(cleanName('🙂'.repeat(13)), '🙂'.repeat(12));
});

test('相对时间文案覆盖刚才、分钟、小时、昨天、月日和跨年', () => {
  const now = new Date(2026, 10, 29, 17, 0, 0);
  assert.equal(formatNoteTime(new Date(2026, 10, 29, 16, 59, 30), now), '刚才');
  assert.equal(formatNoteTime(new Date(2026, 10, 29, 16, 55, 0), now), '5 分钟前');
  assert.equal(formatNoteTime(new Date(2026, 10, 29, 14, 0, 0), now), '3 小时前');
  assert.equal(formatNoteTime(new Date(2026, 10, 28, 9, 0, 0), now), '昨天');
  assert.equal(formatNoteTime(new Date(2026, 10, 20, 9, 0, 0), now), '11.20');
  assert.equal(formatNoteTime(new Date(2025, 11, 31, 9, 0, 0), now), '2025.12.31');
  assert.equal(formatNoteTime('不是时间', now), '');
});

test('接口留言的容错：host/is_host、id 缺失、坏数据丢弃', () => {
  assert.deepEqual(normalizeNote({ id: 7, text: ' 你好 ', name: ' 林 ', host: true, at: '2026-11-28T15:02:00+08:00' }), {
    id: '7',
    text: '你好',
    name: '林',
    host: true,
    at: '2026-11-28T15:02:00+08:00',
  });
  assert.equal(normalizeNote({ text: '好', is_host: 1 }).host, true);
  assert.equal(normalizeNote({ text: '好', at: 'not-a-date' }).at, '');
  assert.equal(normalizeNote({ text: '   ' }), null);
  // 超长不再整条丢弃：普通留言截到 100 字，宿主回复放宽到 600 字。
  assert.equal(normalizeNote({ text: '字'.repeat(101) }).text, '字'.repeat(100) + '…');
  const longHost = normalizeNote({ text: '字'.repeat(MAX_HOST_NOTE_CHARS + 10), host: true });
  assert.equal(longHost.text.length, MAX_HOST_NOTE_CHARS + 1);
  assert.equal(normalizeNote(null), null);
});

test('列表和单条创建返回值都能容错', () => {
  const notes = normalizeNotes({ notes: [{ id: 1, text: '一' }, { text: '' }, { text: '二', host: true }] });
  assert.equal(notes.length, 2);
  assert.equal(notes[1].host, true);
  assert.deepEqual(normalizeNotes(null), []);
  assert.deepEqual(normalizeNotes([{ text: '三' }]).map((note) => note.text), ['三']);
  assert.equal(normalizeCreatedNote({ note: { id: 9, text: '新的一句' } }).text, '新的一句');
  assert.equal(normalizeCreatedNote({ id: 10, text: '直接返回' }).id, '10');
  assert.equal(normalizeCreatedNote({ error: 'nope' }), null);
});

test('发送失败回填：空输入框放回原话，已有新输入则接在末尾不覆盖', () => {
  assert.equal(restoreFailedText('', '没发出去的一句'), '没发出去的一句');
  assert.equal(restoreFailedText('   ', '没发出去的一句'), '没发出去的一句');
  assert.equal(restoreFailedText('正在写的下一句', '没发出去的一句'), '正在写的下一句\n没发出去的一句');
  assert.equal(restoreFailedText('下一句\n没发出去的一句', '没发出去的一句'), '下一句\n没发出去的一句');
  assert.equal(restoreFailedText('', ''), '');
});

test('服务端列表与本地占位合并时会去重，服务端自己的重复保留', () => {
  const latest = [
    { id: 'a', text: '一', name: '' },
    { id: 'a', text: '一', name: '' },
    { id: 'b', text: '二', name: '林' },
  ];
  const pending = [
    { id: 'tmp-1', text: '一', name: '' },
    { id: 'b', text: '二', name: '林' },
    { id: 'tmp-2', text: '三', name: '' },
  ];
  const merged = mergeNotes(latest, pending);
  assert.deepEqual(merged.map((note) => note.id), ['a', 'a', 'b', 'tmp-2']);
  assert.deepEqual(mergeNotes([], pending).map((note) => note.id), ['tmp-1', 'b', 'tmp-2']);
});

test('滚动截断按码点算，超长补省略号', () => {
  assert.equal(truncateByChars('你好', 5), '你好');
  assert.equal(truncateByChars('一二三四五', 3), '一二三…');
  assert.equal(truncateByChars('🙂🙂🙂', 2), '🙂🙂…');
});

test('「昨天」按年月日判断，不受夏令时影响', () => {
  const now = new Date(2026, 10, 29, 22, 0, 0);
  assert.equal(formatNoteTime(new Date(2026, 10, 28, 20, 0, 0), now), '昨天');
  assert.equal(formatNoteTime(new Date(2026, 10, 29, 0, 30, 0), new Date(2026, 10, 29, 1, 10, 0)), '40 分钟前');
  assert.equal(formatNoteTime(new Date(2026, 10, 27, 10, 0, 0), now), '11.27');
});

test('页边留言已经接进全站布局，接口与 Turnstile 是公开配置', () => {
  const layout = read('src/layouts/BaseLayout.astro');
  const componentPath = 'src/components/PageNote.astro';
  assert.ok(existsSync(componentPath), 'PageNote.astro 应该存在');
  const component = read(componentPath);
  assert.match(component, /page-note-panel/);
  assert.match(component, /想说的话直接写就好，不必留名字。/);
  assert.match(component, /留下一句/);
  assert.match(component, /说一句…/);
  assert.match(component, /viewBox="0 0 214 304"/);
  assert.match(component, /#87cbb5/);
  assert.match(component, /data-turnstile/);
  assert.match(layout, /PageNote/);
  assert.match(layout, /transition:persist="page-note"/);

  const script = read('src/scripts/page-note.ts');
  assert.match(script, /page-notes\.15527759825\.workers\.dev/);
  assert.match(script, /0x4AAAAAAGXExZNv2PlwzTLo/);
  assert.match(script, /challenges\.cloudflare\.com\/turnstile/);
  assert.match(script, /execution: 'execute'/);
  assert.match(script, /size: 'invisible'/);
  assert.doesNotMatch(script, /interaction-only/);
  assert.match(component, /0x4AAAAAAGXExZNv2PlwzTLo/);
  assert.match(component, /width: 26px/);
  assert.match(component, /height: 38px/);
  assert.doesNotMatch(component, /backdrop-filter/);

  const readme = read('README.md');
  assert.match(readme, /PUBLIC_TURNSTILE_SITE_KEY/);

  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts.test, /page-note\.test\.mjs/);
});
