// 页边留言：纯函数与数据规整。
// 页面组件（src/components/PageNote.astro）和脚本（src/scripts/page-note.ts）共用这里的规则，
// 这样时间文案、字数上限、接口数据容错、失败回填、去重都能被 node --test 单独覆盖。

export const MAX_NOTE_CHARS = 100;
export const MAX_HOST_NOTE_CHARS = 600;
export const MAX_NAME_CHARS = 12;
export const HOST_LABEL = '后生仔';

/** 统一换行符，去掉行尾空白和首尾空白，但不吞掉句中的换行。 */
export function cleanNoteText(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** 按 Unicode 码点计数，emoji 也算一个字，和 textarea 的 maxlength 口径不同，
 * 所以前端提交前以这里的结果为准。 */
export function countChars(value) {
  return [...String(value ?? '')].length;
}

/** 留言正文是否可发：非空且不超过 100 字。 */
export function isNoteTextValid(value) {
  const text = cleanNoteText(value);
  const length = countChars(text);
  return length > 0 && length <= MAX_NOTE_CHARS;
}

/** 昵称选填：去掉首尾空白，按码点截到 12 字。 */
export function cleanName(value) {
  return [...String(value ?? '').trim()].slice(0, MAX_NAME_CHARS).join('');
}

/** 按码点截断，超长时补一个省略号。 */
export function truncateByChars(value, limit) {
  const chars = [...String(value ?? '')];
  return chars.length <= limit ? chars.join('') : chars.slice(0, limit).join('') + '…';
}

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** 相对时间文案，和原型保持一致。无效时间返回空串。 */
export function formatNoteTime(iso, now = new Date()) {
  const time = new Date(iso);
  if (Number.isNaN(time.valueOf())) return '';
  const diff = now.valueOf() - time.valueOf();
  if (diff < 60 * 1000) return '刚才';
  if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
  // 用年月日判断「昨天」，不用两个午夜相差 24 小时，避免夏令时切换日算错。
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(time, yesterday)) return '昨天';
  const month = String(time.getMonth() + 1);
  const day = String(time.getDate());
  return time.getFullYear() === now.getFullYear()
    ? month + '.' + day
    : time.getFullYear() + '.' + month + '.' + day;
}

/** 接口单条留言 → 组件内部结构；text 为空时返回 null。
 * 宿主回复放宽到 600 字，普通留言超过 100 字按截断处理（不静默丢弃整条）。 */
export function normalizeNote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = cleanNoteText(raw.text);
  if (!text) return null;
  const host = Boolean(raw.host ?? raw.is_host);
  const name = cleanName(raw.name);
  const at = typeof raw.at === 'string' && !Number.isNaN(new Date(raw.at).valueOf()) ? raw.at : '';
  const id = raw.id === undefined || raw.id === null ? '' : String(raw.id);
  const limit = host ? MAX_HOST_NOTE_CHARS : MAX_NOTE_CHARS;
  return { id, text: truncateByChars(text, limit), name, host, at };
}

/** GET /notes 的返回值容错：接受 { notes: [...] } 或数组；坏的条目直接丢掉。 */
export function normalizeNotes(payload) {
  const list = Array.isArray(payload) ? payload : Array.isArray(payload?.notes) ? payload.notes : [];
  return list.map(normalizeNote).filter(Boolean);
}

/** POST /notes 的返回值容错：接受服务端直接返回 note，也接受 { note }。 */
export function normalizeCreatedNote(payload) {
  if (!payload || typeof payload !== 'object') return null;
  return normalizeNote(payload.note ?? payload);
}

/** 把刚拉到的服务端列表和还在发送中的本地占位合并：
 * 服务端列表内部原样保留；本地占位按 id 或 text+name 去重，避免 GET 先看到刚发的留言时出现两遍。 */
export function mergeNotes(latest, pending = []) {
  const ids = new Set(latest.map((note) => note.id).filter(Boolean));
  const keys = new Set(latest.map((note) => note.text + '\u0000' + note.name));
  const merged = latest.slice();
  for (const note of pending) {
    if (!note) continue;
    const key = note.text + '\u0000' + note.name;
    if ((note.id && ids.has(note.id)) || keys.has(key)) continue;
    if (note.id) ids.add(note.id);
    keys.add(key);
    merged.push(note);
  }
  return merged;
}

/** 发送失败时的回填规则：
 * 输入框还是空的 → 把原话放回去；用户已经在写下一句 → 把原话接在末尾，绝不覆盖新输入。 */
export function restoreFailedText(currentValue, sentText) {
  const sent = cleanNoteText(sentText);
  if (!sent) return String(currentValue ?? '');
  const current = String(currentValue ?? '');
  if (cleanNoteText(current).length === 0) return sent;
  if (current.includes(sent)) return current;
  return current.replace(/[ \t]+$/, '') + '\n' + sent;
}
