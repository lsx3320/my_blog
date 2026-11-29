// 页边留言：全站共用一条公屏，角落水晶 + 弹层。
// 视觉与交互按已确认的原型（Desktop/Grok 文件归档/博客公屏评论）复刻；
// 后端是 Cloudflare Worker + Turnstile（invisible），接口全部是公开值。
import {
  HOST_LABEL,
  MAX_NOTE_CHARS,
  cleanName,
  cleanNoteText,
  countChars,
  formatNoteTime,
  isNoteTextValid,
  mergeNotes,
  normalizeCreatedNote,
  normalizeNotes,
  restoreFailedText,
} from '../lib/page-note.mjs';

// 公开配置：可被 Cloudflare Pages 环境变量覆盖；默认值本身就是公开值（不是密钥）。
const DEFAULT_API_BASE = 'https://page-notes.15527759825.workers.dev';
const DEFAULT_TURNSTILE_SITE_KEY = '0x4AAAAAAGXExZNv2PlwzTLo';
const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SCRIPT_TIMEOUT_MS = 12_000;
const TURNSTILE_TIMEOUT_MS = 15_000;
const POST_TIMEOUT_MS = 15_000;
const ERROR_COPY = {
  send: '没发出去，等一下再试一次。',
  empty: '先写一句再发。',
  load: '最近的留言没加载出来，稍后再看。',
};
const SENDING_COPY = '正在发出去…';

type Note = { id: string; text: string; name: string; host: boolean; at: string };
type TokenHandlers = { resolve: (token: string) => void; reject: (error: Error) => void };
type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  execute: (widgetId?: string) => void;
  reset: (widgetId?: string) => void;
};

type ImportMetaEnv = { PUBLIC_NOTES_API_BASE?: string; PUBLIC_TURNSTILE_SITE_KEY?: string };
const env = (import.meta as ImportMeta & { env?: ImportMetaEnv }).env ?? {};

const root = document.getElementById('page-note');
if (root && root.dataset.ready !== '1') start(root);

function start(widget: HTMLElement) {
  widget.dataset.ready = '1';

  // 组件模板固定，缺元素说明页面结构坏了：直接抛错比静默半残更容易排查。
  const pick = <T extends Element>(selector: string): T => {
    const element = widget.querySelector<T>(selector);
    if (!element) throw new Error('页边留言缺少元素：' + selector);
    return element;
  };

  const panel = pick<HTMLElement>('[data-panel]');
  const list = pick<HTMLElement>('[data-list]');
  const quiet = widget.querySelector<HTMLElement>('[data-quiet]');
  const form = pick<HTMLFormElement>('[data-form]');
  const input = pick<HTMLTextAreaElement>('[data-input]');
  const sendButton = pick<HTMLButtonElement>('[data-send]');
  const toggle = pick<HTMLButtonElement>('[data-toggle]');
  const hint = pick<HTMLButtonElement>('[data-hint]');
  const nameToggle = pick<HTMLButtonElement>('[data-name-toggle]');
  const nameField = pick<HTMLInputElement>('[data-name]');
  const countEl = pick<HTMLElement>('[data-count]');
  const statusEl = pick<HTMLElement>('[data-status]');
  const turnstileSlot = widget.querySelector<HTMLElement>('[data-turnstile]');
  const noteTemplate = pick<HTMLTemplateElement>('[data-note-template]');
  const crystal = pick<SVGElement>('.page-note-crystal');

  const apiBase = (widget.dataset.apiBase || env.PUBLIC_NOTES_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
  const siteKey = widget.dataset.siteKey || env.PUBLIC_TURNSTILE_SITE_KEY || DEFAULT_TURNSTILE_SITE_KEY;
  const storageKey = 'page-note-open';
  const maxChars = Number(widget.dataset.maxChars) || MAX_NOTE_CHARS;

  const notes: Note[] = [];
  const pendingIds = new Set<string>();
  let open = false;
  let pending = false;
  let loaded = false;
  let widgetId: string | null = null;
  let tokenHandlers: TokenHandlers | null = null;
  let turnstilePromise: Promise<TurnstileApi> | null = null;

  const isDark = () => document.documentElement.classList.contains('dark');
  const isCoarse = () => window.matchMedia('(pointer: coarse)').matches;
  const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tooLongCopy = () => `这句太长了，最多 ${maxChars} 字。`;

  // 手机软键盘弹出时把水晶和弹层抬起来，避免输入区被键盘盖住。
  const viewport = window.visualViewport;
  const syncKeyboardInset = () => {
    if (!viewport) return;
    const overlap = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    widget.style.setProperty('--page-note-keyboard', overlap > 80 ? Math.round(overlap) + 'px' : '0px');
  };
  if (viewport) {
    viewport.addEventListener('resize', syncKeyboardInset);
    viewport.addEventListener('scroll', syncKeyboardInset, { passive: true });
  }
  syncKeyboardInset();

  function setStatus(message: string, kind: 'error' | '' = '') {
    statusEl.textContent = message;
    statusEl.classList.toggle('is-error', kind === 'error');
  }

  function syncCompose() {
    // 字数按去空白后的正文算，避免「100 字 + 尾随空格」被误判超限。
    const cleaned = cleanNoteText(input.value);
    const length = countChars(cleaned);
    sendButton.disabled = pending || length === 0 || length > maxChars;
    countEl.textContent = String(Math.max(0, maxChars - length));
    countEl.classList.toggle('is-visible', length >= 80);
    countEl.classList.toggle('is-limit', length >= maxChars - 8);
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 96) + 'px';
  }

  function gleam() {
    if (prefersReducedMotion()) return;
    toggle.classList.remove('is-gleam');
    void toggle.offsetWidth;
    toggle.classList.add('is-gleam');
    window.setTimeout(() => toggle.classList.remove('is-gleam'), 620);
  }

  function renderNotes(flashId: string | null = null) {
    widget.classList.toggle('is-empty', notes.length === 0);
    quiet?.toggleAttribute('hidden', notes.length > 0);
    list.replaceChildren();
    for (const note of notes) {
      const item = noteTemplate.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
      if (!item) continue;
      const text = item.querySelector<HTMLElement>('[data-text]');
      const author = item.querySelector<HTMLElement>('[data-author]');
      const authorName = item.querySelector<HTMLElement>('[data-author-name]');
      const miniSlot = item.querySelector<HTMLElement>('[data-mini]');
      const time = item.querySelector<HTMLTimeElement>('[data-time]');
      if (text) text.textContent = note.text;
      if (time) {
        time.dateTime = note.at;
        time.textContent = formatNoteTime(note.at);
      }
      if (author && authorName) {
        const showAuthor = note.host || note.name.length > 0;
        author.hidden = !showAuthor;
        if (showAuthor) {
          author.classList.toggle('is-host', note.host);
          authorName.textContent = note.host ? HOST_LABEL : note.name;
          if (miniSlot) {
            miniSlot.replaceChildren();
            if (note.host) {
              const mini = crystal.cloneNode(true) as SVGElement;
              mini.setAttribute('class', 'page-note-mini');
              mini.setAttribute('width', '9');
              mini.setAttribute('height', '13');
              miniSlot.append(mini);
            }
          }
        }
      }
      if (flashId && note.id === flashId) item.classList.add('is-new');
      item.dataset.id = note.id;
      list.append(item);
    }
    list.scrollTop = list.scrollHeight;
  }

  function syncOpenState() {
    widget.classList.toggle('is-open', open);
    panel.setAttribute('aria-hidden', String(!open));
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '收起页边留言' : '打开页边留言');
    hint.hidden = open;
    try {
      sessionStorage.setItem(storageKey, open ? '1' : '0');
    } catch {
      /* 隐私模式下存不了也不影响使用 */
    }
  }

  function focusEntry() {
    // 触屏设备不主动弹键盘：把焦点放到面板本身，键盘/读屏用户也能 Tab 进来。
    if (isCoarse()) panel.focus({ preventScroll: true });
    else input.focus();
  }

  function setOpen(next: boolean, focus = true) {
    if (open === next) return;
    open = next;
    syncOpenState();
    if (open) {
      setStatus('');
      window.requestAnimationFrame(() => {
        list.scrollTop = list.scrollHeight;
      });
      void refreshNotes();
      void ensureTurnstile().catch(() => {
        /* 真正的报错留到发送时再提示，避免一打开就打扰 */
      });
      // 面板刚加 .is-open 时还在 visibility 过渡里，等下一帧再聚焦，否则 focus 会被忽略。
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (open && focus) focusEntry();
        });
      });
    } else if (focus) {
      toggle.focus();
    }
  }

  async function refreshNotes() {
    if (!apiBase) return;
    try {
      const response = await fetch(apiBase + '/notes', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error('notes-' + response.status);
      const payload = await response.json();
      const latest = normalizeNotes(payload);
      // 还在发送中的本地留言不能被刷新冲掉；已经出现在服务端列表里的则去重。
      const localPending = notes.filter((note) => pendingIds.has(note.id));
      notes.splice(0, notes.length, ...mergeNotes(latest, localPending));
      loaded = true;
      renderNotes();
    } catch {
      if (!loaded) setStatus(ERROR_COPY.load, 'error');
    }
  }

  function loadTurnstile(): Promise<TurnstileApi> {
    const existing = (window as Window & { turnstile?: TurnstileApi }).turnstile;
    if (existing) return Promise.resolve(existing);
    if (turnstilePromise) return turnstilePromise;
    turnstilePromise = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script');
      const timer = window.setTimeout(() => {
        turnstilePromise = null;
        reject(new Error('turnstile-script-timeout'));
      }, SCRIPT_TIMEOUT_MS);
      script.src = TURNSTILE_SCRIPT;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', () => {
        window.clearTimeout(timer);
        const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
        if (api) resolve(api);
        else {
          turnstilePromise = null;
          reject(new Error('turnstile-missing'));
        }
      });
      script.addEventListener('error', () => {
        window.clearTimeout(timer);
        turnstilePromise = null;
        reject(new Error('turnstile-load'));
      });
      document.head.append(script);
    });
    return turnstilePromise;
  }

  function ensureTurnstile(): Promise<void> {
    if (!siteKey || !turnstileSlot) return Promise.reject(new Error('turnstile-config'));
    if (widgetId) return Promise.resolve();
    return loadTurnstile().then((api) => {
      if (widgetId) return;
      widgetId = api.render(turnstileSlot, {
        sitekey: siteKey,
        appearance: 'interaction-only',
        execution: 'execute',
        theme: isDark() ? 'dark' : 'light',
        callback: (token: string) => {
          const handlers = tokenHandlers;
          tokenHandlers = null;
          if (token) handlers?.resolve(token);
          else handlers?.reject(new Error('turnstile-empty'));
        },
        'error-callback': () => {
          const handlers = tokenHandlers;
          tokenHandlers = null;
          handlers?.reject(new Error('turnstile-error'));
        },
        'expired-callback': () => {
          if (tokenHandlers) {
            const handlers = tokenHandlers;
            tokenHandlers = null;
            handlers.reject(new Error('turnstile-expired'));
          }
        },
      });
    });
  }

  async function requestToken(): Promise<string> {
    await ensureTurnstile();
    const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
    if (!api || !widgetId) throw new Error('turnstile-missing');
    const widgetKey = widgetId;
    return new Promise<string>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        tokenHandlers = null;
        reject(new Error('turnstile-timeout'));
      }, TURNSTILE_TIMEOUT_MS);
      tokenHandlers = {
        resolve: (token) => {
          window.clearTimeout(timeout);
          resolve(token);
        },
        reject: (error) => {
          window.clearTimeout(timeout);
          reject(error);
        },
      };
      try {
        api.reset(widgetKey);
        api.execute(widgetKey);
      } catch (error) {
        window.clearTimeout(timeout);
        tokenHandlers = null;
        reject(error instanceof Error ? error : new Error('turnstile-execute'));
      }
    });
  }

  async function postNote(text: string, name: string): Promise<Note | null> {
    const token = await requestToken();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), POST_TIMEOUT_MS);
    try {
      const response = await fetch(apiBase + '/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ text, name: name || undefined, token }),
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? 'post-' + response.status);
      return normalizeCreatedNote(payload);
    } finally {
      window.clearTimeout(timer);
    }
  }

  function tempId() {
    return 'tmp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  async function submit() {
    if (pending) return;
    const text = cleanNoteText(input.value);
    if (!isNoteTextValid(text)) {
      setStatus(text.length === 0 ? ERROR_COPY.empty : tooLongCopy(), 'error');
      return;
    }
    // 名字隐藏（Esc 收起或从未展开）时不带名字发送，避免「以为匿名、其实带名」。
    const name = nameField.hidden ? '' : cleanName(nameField.value);
    const temporary: Note = { id: tempId(), text, name, host: false, at: new Date().toISOString() };
    notes.push(temporary);
    pendingIds.add(temporary.id);
    input.value = '';
    syncCompose();
    renderNotes(temporary.id);
    gleam();
    setStatus(SENDING_COPY);
    pending = true;
    form.setAttribute('aria-busy', 'true');
    sendButton.disabled = true;
    try {
      const created = await postNote(text, name);
      const index = notes.findIndex((note) => note.id === temporary.id);
      pendingIds.delete(temporary.id);
      if (created) {
        if (index >= 0) notes[index] = created;
        else notes.push(created);
      } else {
        // 2xx 但响应体认不出来：不能留一个永久的本地占位，撤掉后重新拉一次。
        if (index >= 0) notes.splice(index, 1);
        await refreshNotes();
      }
      setStatus('');
      renderNotes();
      if (open && !isCoarse() && cleanNoteText(input.value).length === 0) input.focus();
    } catch {
      const index = notes.findIndex((note) => note.id === temporary.id);
      if (index >= 0) notes.splice(index, 1);
      pendingIds.delete(temporary.id);
      renderNotes();
      // 输入框为空就把原话放回去；用户已经在写下一句就把原话接在末尾，绝不覆盖新输入。
      input.value = restoreFailedText(input.value, text);
      syncCompose();
      setStatus(ERROR_COPY.send, 'error');
      resetTurnstile();
    } finally {
      pending = false;
      form.removeAttribute('aria-busy');
      syncCompose();
    }
  }

  function resetTurnstile() {
    const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
    if (api && widgetId) {
      try {
        api.reset(widgetId);
      } catch {
        /* 忽略重置异常，下一次发送会重新取 token */
      }
    }
  }

  toggle.addEventListener('click', () => setOpen(!open));
  hint.addEventListener('click', () => setOpen(true));
  nameToggle.addEventListener('click', () => {
    nameField.hidden = false;
    nameToggle.hidden = true;
    nameField.focus();
  });
  nameField.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      nameField.value = '';
      nameField.hidden = true;
      nameToggle.hidden = false;
      nameToggle.focus();
    }
  });
  nameField.addEventListener('input', () => {
    const cleaned = cleanName(nameField.value);
    if (nameField.value !== cleaned) nameField.value = cleaned;
  });
  input.addEventListener('input', () => {
    setStatus('');
    syncCompose();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void submit();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    const active = document.activeElement;
    if (!active || active === document.body || widget.contains(active)) setOpen(false);
  });

  // 首次进入默认收起；同一次浏览会话内按上次状态恢复。
  // 不跨会话记忆：读者再次打开网站时，先看到的是收起的水晶和「留下一句」。
  try {
    open = sessionStorage.getItem(storageKey) === '1';
  } catch {
    open = false;
  }
  widget.classList.add('is-empty');
  syncOpenState();
  syncCompose();
  if (open) {
    window.requestAnimationFrame(() => {
      list.scrollTop = list.scrollHeight;
      void refreshNotes();
      void ensureTurnstile().catch(() => {});
    });
  }
}
