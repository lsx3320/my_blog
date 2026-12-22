import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const POSTS_PATH = join(ROOT, 'public/x-ai/posts.json');
const SUMMARIES_PATH = join(ROOT, 'src/data/x-ai-summaries.json');

export const LANG_LABEL = { zh: '中文', en: 'English', ja: '日文', es: '西班牙文', th: '泰文' };
export const QUOTE_LANG = { zh: 'zh-CN', en: 'en', ja: 'ja', es: 'es', th: 'th' };
export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const TITLE_MAX = 64;
const TITLE_MIN_KEEP = 28;
const TITLE_HARD_CAP = 80;
const TITLE_PUNCT = '，。；：、！？,.;:!?';

export function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function isChinese(post) {
  return post?.lang === 'zh';
}

export function readingText(post) {
  if (isChinese(post)) return text(post.original);
  return text(post.translation_zh) || text(post.original);
}

export function markExcerpt(post, reading = readingText(post)) {
  if (post?.excerpted !== true) return false;
  if (reading.includes('（节选）') || text(post.original).includes('（节选）')) return false;
  return true;
}

export function showOriginal(post) {
  return Boolean(text(post?.original) && !isChinese(post) && text(post?.translation_zh));
}

export function paragraphs(value) {
  return text(value)
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.replace(/[ \t]+\n/g, '\n').trim())
    .filter(Boolean);
}

export function firstSentence(value) {
  const source = text(value).replace(/\s+/g, ' ');
  if (!source) return '';
  const match = source.match(/^.*?[。！？!?]/);
  return (match ? match[0] : source).trim();
}

export function shortenTitle(value) {
  const source = text(value);
  if (!source) return '';
  if ([...source].length <= TITLE_MAX) return source;
  const chars = [...source];
  let last = -1;
  for (let i = 0; i < Math.min(chars.length, TITLE_MAX); i += 1) {
    if (TITLE_PUNCT.includes(chars[i])) last = i;
  }
  if (last + 1 >= TITLE_MIN_KEEP) {
    return chars.slice(0, last).join('').replace(/[，、,;；:：]+$/u, '') + '…';
  }
  for (let i = TITLE_MAX; i < Math.min(chars.length, TITLE_HARD_CAP); i += 1) {
    if (TITLE_PUNCT.includes(chars[i])) {
      return chars.slice(0, i).join('').replace(/[，、,;；:：]+$/u, '') + '…';
    }
  }
  return chars.slice(0, TITLE_MAX).join('').trimEnd() + '…';
}

export function listSummary(post) {
  const blocks = paragraphs(readingText(post));
  if (!blocks.length) return '';
  if (blocks.length === 1) return blocks[0].replace(/\n+/g, ' ');
  return `${blocks[0].replace(/\n+/g, ' ')} ${blocks[1].replace(/\n+/g, ' ')}`.trim();
}

export function dayKey(date) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(date ?? '').trim());
  return match ? match[1] : '';
}

export function clock(date) {
  const match = /(?:\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(String(date ?? ''));
  return match ? match[1] : '';
}

export function weekday(ymd) {
  const [year, month, day] = ymd.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

export function displayDay(ymd) {
  return ymd.replaceAll('-', '.');
}

export function displayStamp(date) {
  return String(date ?? '').trim().replace(/^(\d{4})-(\d{2})-(\d{2})/, '$1.$2.$3');
}

export function langLabel(code) {
  if (LANG_LABEL[code]) return LANG_LABEL[code];
  return typeof code === 'string' && code ? code : '';
}

export function quoteLang(code) {
  if (QUOTE_LANG[code]) return QUOTE_LANG[code];
  return typeof code === 'string' && /^[a-z]{2}(?:-[A-Za-z0-9]+)?$/.test(code) ? code : '';
}

export function postHref(post) {
  return `/x-ai/${encodeURIComponent(String(post.id))}/`;
}

export function loadSummaries() {
  return JSON.parse(readFileSync(SUMMARIES_PATH, 'utf8'));
}

export function loadRawPosts() {
  const data = JSON.parse(readFileSync(POSTS_PATH, 'utf8'));
  const rows = Array.isArray(data) ? data : data?.posts;
  if (!Array.isArray(rows)) throw new Error('posts.json 缺少 posts 数组');
  return rows.filter((row) => row && typeof row === 'object');
}

export function titleFor(post, summaries = loadSummaries()) {
  const given = text(summaries[post.url]);
  if (given) return shortenTitle(given);
  return shortenTitle(firstSentence(readingText(post))) || '未命名帖子';
}

export function decoratePost(post, summaries = loadSummaries()) {
  const reading = readingText(post);
  return {
    ...post,
    title: titleFor(post, summaries),
    summaryLine: text(summaries[post.url]),
    listSummary: listSummary(post),
    reading,
    excerptMark: markExcerpt(post, reading),
    href: postHref(post),
    day: dayKey(post.date),
    time: clock(post.date),
    langLabel: langLabel(post.lang),
  };
}

export function sortNewestFirst(posts) {
  return [...posts].sort((a, b) => {
    const left = String(a.date ?? '');
    const right = String(b.date ?? '');
    if (left === right) return String(b.id ?? '').localeCompare(String(a.id ?? ''));
    return left < right ? 1 : -1;
  });
}

export function loadXaiPosts() {
  const summaries = loadSummaries();
  return sortNewestFirst(loadRawPosts().map((post) => decoratePost(post, summaries)));
}

export function groupByDate(posts) {
  const groups = [];
  const byDay = new Map();
  for (const post of posts) {
    const key = post.day || dayKey(post.date) || '';
    let group = byDay.get(key);
    if (!group) {
      group = { key, posts: [] };
      byDay.set(key, group);
      groups.push(group);
    }
    group.posts.push(post);
  }
  groups.sort((a, b) => {
    if (!a.key) return 1;
    if (!b.key) return -1;
    return a.key < b.key ? 1 : a.key > b.key ? -1 : 0;
  });
  return groups;
}

export function neighbors(posts, id) {
  const index = posts.findIndex((post) => String(post.id) === String(id));
  if (index < 0) return { prev: null, next: null, index: -1 };
  return {
    prev: index < posts.length - 1 ? posts[index + 1] : null,
    next: index > 0 ? posts[index - 1] : null,
    index,
  };
}
