// 列表来自同目录 posts.json。替换该文件即可更新，不要把帖子写进这个脚本。
// 接受 { posts: [...] } 或纯数组。
// 中文帖直接显示 original。英文、日文、西班牙文和其他非中文帖默认显示 translation_zh，原文收在「查看原文」里。
// 评论在中文阅读文字之后，来源链接在最后，文案固定为「在 X 上查看原帖」。
// excerpted 为 true 时标一次「节选」；原文或阅读文字里已经有「（节选）」就不再加标记。

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const LANG_LABEL = { zh: '中文', en: 'EN', ja: '日文', es: '西班牙文' };
const QUOTE_LANG = { zh: 'zh-CN', en: 'en', ja: 'ja', es: 'es' };

let posts = [];
let lang = 'all';
let requestId = 0;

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

function displayDay(ymd) {
  return ymd.replaceAll('-', '.');
}

function displayStamp(date) {
  return String(date ?? '').trim().replace(/^(\d{4})-(\d{2})-(\d{2})/, '$1.$2.$3');
}

function quoteLang(code) {
  if (QUOTE_LANG[code]) return QUOTE_LANG[code];
  return typeof code === 'string' && /^[a-z]{2}(?:-[A-Za-z0-9]+)?$/.test(code) ? code : '';
}

function formatCount(value) {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

function readPosts(data) {
  const rows = Array.isArray(data) ? data : data?.posts;
  if (!Array.isArray(rows)) throw new Error('posts.json 缺少 posts 数组');
  return rows.filter((row) => row && typeof row === 'object');
}

function updatedField(data) {
  if (!data || Array.isArray(data)) return '';
  return text(data.updated) || text(data.updatedAt) || text(data.updated_at);
}

function newestStamp(rows) {
  const stamps = rows.map((post) => String(post.date ?? '').trim()).filter((date) => dayKey(date));
  stamps.sort();
  return stamps.at(-1) || '';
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

function isChinese(post) {
  return post.lang === 'zh';
}

function visible(post) {
  if (lang === 'all') return true;
  return post.lang === lang;
}

function externalLink(node, href) {
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
}

function readingText(post) {
  if (isChinese(post)) return text(post.original);
  return text(post.translation_zh) || text(post.original);
}

function markExcerpt(post, reading) {
  if (post.excerpted !== true) return false;
  if (reading.includes('（节选）') || text(post.original).includes('（节选）')) return false;
  return true;
}

function renderOriginal(post) {
  const original = text(post.original);
  const translation = text(post.translation_zh);
  if (!original || isChinese(post) || !translation) return null;
  const details = el('details', 'original-fold');
  details.append(el('summary', null, '查看原文'));
  const quote = document.createElement('blockquote');
  quote.className = 'original';
  const language = quoteLang(post.lang);
  if (language) quote.lang = language;
  quote.append(el('p', null, original));
  const author = text(post.author);
  if (author) quote.append(el('footer', 'attribution', `— ${author}`));
  details.append(quote);
  return details;
}

function renderPost(post) {
  const item = el('li', 'post');
  if (typeof post.lang === 'string' && post.lang) item.dataset.lang = post.lang;

  const meta = el('div', 'post-meta');
  const metaParts = [];
  const stamp = displayStamp(post.date);
  if (stamp) {
    const time = el('time', 'post-time', stamp);
    const day = dayKey(post.date);
    const hour = clock(post.date);
    if (day) time.dateTime = hour ? `${day}T${hour}` : day;
    metaParts.push(time);
  }
  const authorName = text(post.author) || '未知作者';
  const handle = authorName.startsWith('@') ? authorName.slice(1) : '';
  const author = handle ? el('a', 'author', authorName) : el('span', 'author', authorName);
  if (handle) externalLink(author, `https://x.com/${encodeURIComponent(handle)}`);
  metaParts.push(author);
  const langLabel = LANG_LABEL[post.lang] || (typeof post.lang === 'string' && post.lang ? post.lang : '');
  if (langLabel) metaParts.push(el('span', 'lang-chip', langLabel));
  metaParts.forEach((part, index) => {
    if (index) meta.append(el('span', 'sep', '·'));
    meta.append(part);
  });
  item.append(meta);

  const reading = readingText(post);
  if (markExcerpt(post, reading)) item.append(el('p', 'excerpt-mark', '节选'));
  if (reading) {
    const paragraph = el('p', 'reading', reading);
    const translated = !isChinese(post) && text(post.translation_zh);
    const language = translated || isChinese(post) ? 'zh-CN' : quoteLang(post.lang);
    if (language) paragraph.lang = language;
    item.append(paragraph);
  }

  const original = renderOriginal(post);
  if (original) item.append(original);

  const comment = text(post.comment_zh);
  if (comment) {
    const section = el('section', 'comment');
    section.lang = 'zh-CN';
    section.append(el('h3', null, '评论'), el('p', null, comment));
    item.append(section);
  }

  const end = el('div', 'post-end');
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
      if (likes) stats.append(document.createTextNode('  '));
      const mark = el('span', null, '收藏 ');
      mark.append(el('b', null, bookmarks));
      stats.append(mark);
    }
    end.append(stats);
  }
  const url = text(post.url);
  if (url) {
    const source = el('a', 'source', '在 X 上查看原帖');
    externalLink(source, url);
    end.append(source);
  }
  if (end.childNodes.length) item.append(end);
  return item;
}

function render() {
  const list = document.getElementById('x-ai-list');
  const countEl = document.getElementById('x-ai-count');
  const emptyEl = document.getElementById('x-ai-empty');
  if (!list || !countEl || !emptyEl) return;
  const shown = posts.filter(visible);
  list.replaceChildren();
  for (const group of groupByDate(shown)) {
    const section = el('section', 'day');
    const heading = el('h2', 'day-heading');
    if (group.key) {
      const time = el('time', 'day-date', displayDay(group.key));
      time.dateTime = group.key;
      heading.append(time, el('span', 'sep', '·'), el('span', 'day-week', weekday(group.key)));
    } else {
      heading.append(el('span', 'day-date', '日期不详'));
    }
    heading.append(el('span', 'sep', '·'), el('span', 'day-count', `${group.posts.length} 篇`));
    const items = el('ol', 'day-list');
    for (const post of group.posts) items.append(renderPost(post));
    section.append(heading, items);
    list.append(section);
  }
  countEl.textContent = lang === 'all' ? `${posts.length} 篇` : `显示 ${shown.length} / ${posts.length} 篇`;
  emptyEl.hidden = shown.length !== 0;
}

function setLang(next) {
  lang = next;
  for (const button of document.querySelectorAll('#x-ai-filters button')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === next));
  }
  render();
}

function fillHeader(data) {
  const rangeEl = document.getElementById('x-ai-range');
  const updatedEl = document.getElementById('x-ai-updated');
  const titleEl = document.querySelector('#x-ai h1');
  const title = text(data?.title) || 'AI 自动化帖子';
  if (titleEl) titleEl.textContent = title;
  document.title = `${title} | 卢仕潇的博客`;
  const days = posts.map((post) => dayKey(post.date)).filter(Boolean).sort();
  const span = !days.length
    ? `共 ${posts.length} 篇`
    : days[0] === days.at(-1)
      ? `${displayDay(days[0])} · 北京时间 · 共 ${posts.length} 篇`
      : `${displayDay(days[0])} – ${displayDay(days.at(-1))} · 北京时间 · 共 ${posts.length} 篇`;
  if (rangeEl) rangeEl.textContent = span;
  const updated = updatedField(data) || newestStamp(posts);
  if (updatedEl) updatedEl.textContent = updated ? `最后更新 ${displayStamp(updated)}` : '';
  const tally = { all: posts.length, zh: 0, en: 0 };
  for (const post of posts) {
    if (post.lang === 'zh' || post.lang === 'en') tally[post.lang] += 1;
  }
  for (const [key, value] of Object.entries(tally)) {
    const slot = document.querySelector(`#x-ai-filters [data-count="${key}"]`);
    if (slot) slot.textContent = String(value);
  }
}

async function load() {
  const token = ++requestId;
  const errorEl = document.getElementById('x-ai-error');
  const rangeEl = document.getElementById('x-ai-range');
  try {
    const response = await fetch(new URL('/x-ai/posts.json', document.baseURI).href, { cache: 'no-cache' });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    if (token !== requestId) return;
    posts = readPosts(data);
    if (errorEl) errorEl.hidden = true;
    fillHeader(data);
    render();
  } catch {
    if (token !== requestId) return;
    if (rangeEl) rangeEl.textContent = '列表没有载入';
    if (errorEl) errorEl.hidden = false;
  }
}

function mount() {
  const root = document.getElementById('x-ai');
  if (!root || root.dataset.ready === '1') return;
  root.dataset.ready = '1';
  const filters = document.getElementById('x-ai-filters');
  if (filters) {
    filters.onclick = (event) => {
      const button = event.target.closest('button[data-lang]');
      if (!button || !filters.contains(button)) return;
      setLang(button.dataset.lang);
    };
  }
  load();
}

mount();
document.addEventListener('astro:page-load', mount);
