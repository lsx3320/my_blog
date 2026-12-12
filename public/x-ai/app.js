// 列表来自同目录 posts.json，不要把帖子写进这个文件。
// 替换 posts.json 即可更新。对象形如 { title, timezone, posts }，也接受纯数组。
// 每条：id, date, author, url, lang, summary?, original?, translation_zh?, excerpted?, comment_zh?, likes?, bookmarks?
// date 用北京时间，"YYYY-MM-DD HH:mm" 或 "YYYY-MM-DD"。按日期分组，新的日期在前，同一天保持数组顺序。
// original / translation_zh / comment_zh 为空或省略时不渲染该区块。
// excerpted 为 true 时在原文旁标「节选」；原文里已经有「（节选）」则不再标第二次。
// lang 为 ja / es 等时保留该语言，不标成中文。筛选：全部、中文、English，其余归入「其他」。

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const listEl = document.getElementById('list');
const rangeEl = document.getElementById('range');
const countEl = document.getElementById('count');
const errorEl = document.getElementById('error');
const emptyEl = document.getElementById('empty');
const titleEl = document.getElementById('title');
const themeButton = document.getElementById('theme-toggle');

let posts = [];
let lang = 'all';

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function dayKey(date) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(date ?? '').trim());
  return match ? match[1] : '';
}

function clock(date) {
  const match = /(?:\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(String(date ?? ''));
  return match ? match[1] : '';
}

function weekday(ymd) {
  const [year, month, day] = ymd.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

function formatCount(value) {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

function syncThemeButton() {
  const dark = document.documentElement.classList.contains('dark');
  const label = dark ? '切换到浅色主题' : '切换到深色主题';
  themeButton.setAttribute('aria-label', label);
  themeButton.title = label;
}

themeButton.addEventListener('click', () => {
  const dark = !document.documentElement.classList.contains('dark');
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch {}
  syncThemeButton();
});
syncThemeButton();

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', ({ matches }) => {
  let choice;
  try { choice = localStorage.getItem('theme'); } catch {}
  if (choice === 'light' || choice === 'dark') return;
  document.documentElement.classList.toggle('dark', matches);
  document.documentElement.classList.toggle('light', !matches);
  syncThemeButton();
});

function readPosts(data) {
  const rows = Array.isArray(data) ? data : data?.posts;
  if (!Array.isArray(rows)) throw new Error('posts.json 缺少 posts 数组');
  return rows.filter((row) => row && typeof row === 'object');
}

function groupByDate(rows) {
  const groups = [];
  const byDay = new Map();
  rows.forEach((post) => {
    const key = dayKey(post.date) || '';
    let group = byDay.get(key);
    if (!group) {
      group = { key, posts: [] };
      byDay.set(key, group);
      groups.push(group);
    }
    group.posts.push(post);
  });
  groups.sort((a, b) => {
    if (!a.key) return 1;
    if (!b.key) return -1;
    return a.key < b.key ? 1 : a.key > b.key ? -1 : 0;
  });
  return groups;
}

function rangeLabel(rows) {
  const days = rows.map((post) => dayKey(post.date)).filter(Boolean).sort();
  if (!days.length) return `共 ${rows.length} 篇`;
  const start = days[0].replaceAll('-', '.');
  const end = days.at(-1).replaceAll('-', '.');
  const span = start === end ? start : `${start} – ${end}`;
  return `${span} · 北京时间 · 共 ${rows.length} 篇`;
}

const LANG_LABEL = { zh: '中文', en: 'EN', ja: '日文', es: '西班牙文' };

function quoteLang(code) {
  if (code === 'zh') return 'zh-CN';
  if (code === 'en' || code === 'ja' || code === 'es') return code;
  return typeof code === 'string' && /^[a-z]{2}(?:-[A-Za-z0-9]+)?$/.test(code) ? code : '';
}

function visible(post) {
  if (lang === 'all') return true;
  if (lang === 'other') return post.lang !== 'zh' && post.lang !== 'en';
  return post.lang === lang;
}

function externalLink(node, href) {
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
}

function renderQuote(post) {
  const original = text(post.original);
  if (!original) return null;
  const section = el('section', 'block');
  const label = el('h3', 'block-label', '原文');
  const markedInText = original.includes('（节选）');
  if (post.excerpted === true && !markedInText) label.append(el('span', 'excerpt-mark', '节选'));
  const quote = document.createElement('blockquote');
  quote.className = 'original';
  const language = quoteLang(post.lang);
  if (language) quote.lang = language;
  quote.append(el('p', null, original));
  const author = text(post.author);
  if (author) quote.append(el('footer', 'attribution', `— ${author}`));
  section.append(label, quote);
  return section;
}

function renderTranslation(post) {
  const translation = text(post.translation_zh);
  if (!translation) return null;
  const section = el('section', 'block');
  section.append(el('h3', 'block-label', '译文'), el('p', 'translation', translation));
  section.lang = 'zh-CN';
  return section;
}

function renderComment(post) {
  const comment = text(post.comment_zh);
  if (!comment) return null;
  const section = el('section', 'comment');
  section.lang = 'zh-CN';
  section.append(el('h3', 'block-label', '评论'), el('p', null, comment));
  return section;
}

function renderPost(post) {
  const item = el('li', 'post');
  if (typeof post.lang === 'string' && post.lang) item.dataset.lang = post.lang;

  const meta = el('div', 'post-meta');
  const authorName = text(post.author) || '未知作者';
  const handle = authorName.startsWith('@') ? authorName.slice(1) : '';
  const author = handle ? el('a', 'author', authorName) : el('span', 'author', authorName);
  if (handle) externalLink(author, `https://x.com/${encodeURIComponent(handle)}`);
  meta.append(author);
  const time = clock(post.date);
  if (time) {
    const node = el('time', 'post-time', time);
    const day = dayKey(post.date);
    if (day) node.dateTime = `${day}T${time}`;
    meta.append(node);
  }
  const langLabel = LANG_LABEL[post.lang] || (typeof post.lang === 'string' && post.lang ? post.lang : '');
  if (langLabel) meta.append(el('span', 'lang-chip', langLabel));
  item.append(meta);

  const summary = text(post.summary);
  if (summary) item.append(el('p', 'lead', summary));

  for (const block of [renderQuote(post), renderTranslation(post), renderComment(post)]) {
    if (block) item.append(block);
  }

  const foot = el('div', 'post-foot');
  const url = text(post.url);
  if (url) {
    const source = el('a', 'source', '查看原帖');
    externalLink(source, url);
    foot.append(source);
  }
  const likes = formatCount(post.likes);
  const bookmarks = formatCount(post.bookmarks);
  if (likes || bookmarks) {
    const stats = el('p', 'stats');
    if (likes) {
      const like = el('span', null, '点赞 ');
      like.append(el('b', null, likes));
      stats.append(like);
    }
    if (bookmarks) {
      const mark = el('span', null, '收藏 ');
      mark.append(el('b', null, bookmarks));
      stats.append(mark);
    }
    foot.append(stats);
  }
  if (foot.childNodes.length) item.append(foot);
  return item;
}

function render() {
  const shown = posts.filter(visible);
  listEl.replaceChildren();
  for (const group of groupByDate(shown)) {
    const section = el('section', 'day');
    const heading = el('h2', 'day-heading');
    if (group.key) {
      const time = el('time', 'day-date', group.key.replaceAll('-', '.'));
      time.dateTime = group.key;
      heading.append(time, el('span', 'day-week', weekday(group.key)));
    } else {
      heading.append(el('span', 'day-date', '日期不详'));
    }
    heading.append(el('span', 'day-count', `${group.posts.length} 篇`));
    const items = el('ol', 'day-list');
    for (const post of group.posts) items.append(renderPost(post));
    section.append(heading, items);
    listEl.append(section);
  }
  countEl.textContent = lang === 'all' ? `${posts.length} 篇` : `显示 ${shown.length} / ${posts.length} 篇`;
  emptyEl.hidden = shown.length !== 0;
}

function setLang(next) {
  lang = next;
  for (const button of document.querySelectorAll('.filters button')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === next));
  }
  render();
}

for (const button of document.querySelectorAll('.filters button')) {
  button.addEventListener('click', () => setLang(button.dataset.lang));
}

async function load() {
  const response = await fetch(new URL('posts.json', document.baseURI).href, { cache: 'no-cache' });
  if (!response.ok) throw new Error(String(response.status));
  const data = await response.json();
  posts = readPosts(data);
  const title = text(data?.title) || 'AI 自动化帖子';
  titleEl.textContent = title;
  document.title = `${title} | 卢仕潇的博客`;
  rangeEl.textContent = rangeLabel(posts);
  const tally = { all: posts.length, zh: 0, en: 0, other: 0 };
  for (const post of posts) {
    if (post.lang === 'zh' || post.lang === 'en') tally[post.lang] += 1;
    else tally.other += 1;
  }
  for (const [key, value] of Object.entries(tally)) {
    const slot = document.querySelector(`[data-count="${key}"]`);
    if (slot) slot.textContent = String(value);
  }
  render();
}

load().catch(() => {
  rangeEl.textContent = '列表没有载入';
  errorEl.hidden = false;
});
