// quick_clip: state, view/edit modes, theme, storage, clipboard, editor, import/export.
(function () {
  'use strict';

  const STORAGE_KEY = 'quick-clip.snippets.v1';
  const THEME_KEY = 'quick-clip.theme.v1'; // also read by the bootstrap script in index.html
  const TONES = 8; // block colors, defined in styles.css as .snippet[data-tone]
  const COPIED_MS = 1500; // how long a block keeps its "已复制" pill
  const IF_OPEN = '{{#if weekday == 周一}}';
  const IF_CLOSE = '{{/if}}';
  const TOKEN_HELP = {
    date: '今日日期，如 12-17',
    fullDate: '完整日期，如 2026-12-17',
    year: '年份，如 2026',
    month: '月份，如 12',
    day: '日期，如 17',
    weekday: '星期，如 周四',
    week: 'ISO 周数，如 51',
    time: '当前时间，如 14:05',
  };
  const { resolve, TOKENS, SEED_SNIPPETS } = window.QuickClip;

  const $ = (id) => document.getElementById(id);
  const els = {
    modeBtn: $('mode-btn'),
    themeBtn: $('theme-btn'),
    themeMeta: document.querySelector('meta[name="theme-color"]'),
    actions: $('actions'),
    addBtn: $('add-btn'),
    exportBtn: $('export-btn'),
    importBtn: $('import-btn'),
    importFile: $('import-file'),
    search: $('search'),
    board: $('board'),
    tray: $('tray'),
    trayText: $('tray-text'),
    trayTime: $('tray-time'),
    notice: $('notice'),
    editor: $('editor'),
    editorForm: $('editor-form'),
    editorTitle: $('editor-title'),
    title: $('snippet-title'),
    note: $('snippet-note'),
    content: $('snippet-content'),
    chips: $('token-chips'),
    ifChip: $('if-chip'),
    previewDate: $('preview-date'),
    preview: $('editor-preview'),
    editorError: $('editor-error'),
    editorCancel: $('editor-cancel'),
    fallback: $('copy-fallback'),
  };

  /* ---------- helpers ---------- */

  const h = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const byId = (id) => state.snippets.find((s) => s.id === id);
  const toneOf = (snippet) => state.snippets.indexOf(snippet) % TONES;
  const pad = (n) => String(n).padStart(2, '0');
  const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const newId = () =>
    window.crypto && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const isTextField = (el) =>
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable;

  let noticeTimer = 0;
  function notify(message) {
    els.notice.textContent = message;
    els.notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      els.notice.hidden = true;
    }, 3200);
  }

  /* ---------- storage ---------- */

  function isSnippet(value) {
    return (
      typeof value === 'object' &&
      value !== null &&
      typeof value.id === 'string' &&
      typeof value.title === 'string' &&
      typeof value.content === 'string'
    );
  }

  const seedCopy = () => SEED_SNIPPETS.map((s) => ({ ...s }));

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage unavailable: run from memory and say so on the first save.
    }
    if (raw === null) {
      const snippets = seedCopy();
      persist(snippets);
      return snippets;
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isSnippet) : seedCopy();
    } catch {
      return seedCopy();
    }
  }

  function persist(snippets = state.snippets) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snippets));
    } catch {
      notify('浏览器禁用了本地存储，这次的修改刷新后会丢失');
    }
  }

  const state = {
    snippets: load(),
    editing: false, // edit mode on/off
    editingId: null, // snippet open in the dialog; null = new snippet
    query: '',
    hasCopied: false,
  };

  /* ---------- rendering ---------- */

  function visible() {
    const q = state.query;
    if (!q) return state.snippets;
    return state.snippets.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.note || '').toLowerCase().includes(q) ||
        resolve(s.content).toLowerCase().includes(q),
    );
  }

  function render() {
    const list = visible();
    els.board.replaceChildren(
      ...(list.length ? list.map(state.editing ? editBlock : viewBlock) : [emptyState()]),
    );
  }

  // Card text: the note is a hand-written label and wins when present; otherwise the
  // resolved content previews. Notes are shown verbatim ({{tokens}} are not expanded).
  function blockParts(snippet) {
    const head = h('span', 'snippet-head');
    head.append(h('span', 'snippet-title', snippet.title));
    const text = snippet.note ? snippet.note : resolve(snippet.content);
    return { head, text: h('span', 'snippet-text', text) };
  }

  // View mode: the whole block is one button that copies.
  function viewBlock(snippet) {
    const { head, text } = blockParts(snippet);
    const foot = h('span', 'snippet-foot');
    foot.append(h('span', 'snippet-hint', '复制'));
    const block = h('button', 'snippet');
    block.type = 'button';
    block.dataset.id = snippet.id;
    block.dataset.tone = toneOf(snippet);
    block.append(head, text, foot);
    block.addEventListener('click', () => copy(snippet, block));
    return block;
  }

  // Edit mode: the body opens the editor; the footer holds the explicit actions.
  function editBlock(snippet) {
    const { head, text } = blockParts(snippet);
    const hit = h('button', 'snippet-hit');
    hit.type = 'button';
    hit.append(head, text);
    hit.addEventListener('click', () => openEditor(snippet.id));

    const del = h('button', 'snippet-delete', '删除');
    del.type = 'button';
    del.addEventListener('click', () => remove(snippet, del));
    const edit = h('button', 'snippet-edit', '编辑');
    edit.type = 'button';
    edit.addEventListener('click', () => openEditor(snippet.id));

    const foot = h('div', 'snippet-foot');
    foot.append(del, edit);

    const block = h('div', 'snippet is-editable');
    block.dataset.id = snippet.id;
    block.dataset.tone = toneOf(snippet);
    block.append(hit, foot);
    return block;
  }

  function emptyState() {
    const box = h('div', 'empty');
    if (state.query) {
      box.append(h('p', null, `没有匹配「${els.search.value.trim()}」的片段。`));
      const clear = h('button', 'btn', '清除搜索');
      clear.type = 'button';
      clear.addEventListener('click', () => {
        els.search.value = '';
        state.query = '';
        render();
        els.search.focus();
      });
      box.append(clear);
    } else {
      box.append(h('p', null, '还没有片段。'));
      const add = h('button', 'btn btn-primary', '添加片段');
      add.type = 'button';
      add.addEventListener('click', () => {
        setEditing(true);
        openEditor(null);
      });
      box.append(add);
    }
    return box;
  }

  // Dynamic values change with the clock: refresh the preview text in place so focus is kept.
  // Same precedence as the card: the note, when set, is what stays on screen.
  function refreshPreviews() {
    for (const block of els.board.querySelectorAll('.snippet[data-id]')) {
      const snippet = byId(block.dataset.id);
      const text = block.querySelector('.snippet-text');
      if (!snippet || !text) continue;
      const next = snippet.note ? snippet.note : resolve(snippet.content);
      if (text.textContent !== next) text.textContent = next;
    }
  }

  /* ---------- clipboard ---------- */

  const copiedTimers = new WeakMap();

  // Feedback first, clipboard second: the pill shows on the click itself, and a failed
  // write takes it back and says why.
  function copy(snippet, block) {
    const text = resolve(snippet.content);
    setCopied(block, true);
    writeClipboard(text).then((ok) => {
      if (!ok) {
        setCopied(block, false);
        notify('复制失败：浏览器拒绝了剪贴板访问');
        return;
      }
      state.hasCopied = true;
      els.tray.hidden = false;
      els.trayText.textContent = text;
      els.trayTime.textContent = resolve('{{time}}');
    });
  }

  function setCopied(block, on) {
    clearTimeout(copiedTimers.get(block));
    block.classList.toggle('is-copied', on);
    const hint = block.querySelector('.snippet-hint');
    if (hint) hint.textContent = on ? '已复制' : '复制';
    if (on) copiedTimers.set(block, setTimeout(() => setCopied(block, false), COPIED_MS));
  }

  async function writeClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to the legacy path.
      }
    }
    return legacyCopy(text);
  }

  // Fallback for browsers that refuse navigator.clipboard: select a hidden textarea and run the copy command.
  function legacyCopy(text) {
    const previous = document.activeElement;
    const ta = els.fallback;
    ta.value = text;
    ta.hidden = false; // must be rendered for the selection to be copyable
    ta.focus();
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.hidden = true;
    if (previous && previous.focus) previous.focus();
    return ok;
  }

  /* ---------- theme ---------- */

  // The bootstrap script in index.html already set data-theme before first paint; here we
  // own the button, the persisted choice, and the tab/title-bar color. Until the user picks
  // a side, the page keeps following the system preference live.
  let themeChosen = false;
  try {
    themeChosen = localStorage.getItem(THEME_KEY) !== null;
  } catch {
    // Storage unavailable: the toggle still works, it just won't survive a reload.
  }

  function isDark() {
    return document.documentElement.dataset.theme === 'dark';
  }

  function applyTheme(dark, { save = true } = {}) {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    els.themeBtn.textContent = dark ? '浅色' : '深色';
    els.themeBtn.setAttribute('aria-pressed', String(dark));
    if (els.themeMeta) {
      // Read the token back from the stylesheet so the JS copy can't drift from the CSS.
      const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
      els.themeMeta.setAttribute('content', paper || '#ffffff');
    }
    if (save) {
      themeChosen = true;
      try {
        localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
      } catch {
        // Ignore: same reason as above.
      }
    }
  }

  const prefersDark = matchMedia('(prefers-color-scheme: dark)');
  prefersDark.addEventListener('change', (event) => {
    if (!themeChosen) applyTheme(event.matches, { save: false });
  });

  /* ---------- modes ---------- */

  function setEditing(on) {
    state.editing = on;
    document.body.classList.toggle('is-editing', on);
    els.modeBtn.textContent = on ? '完成' : '编辑';
    els.modeBtn.setAttribute('aria-pressed', String(on));
    els.actions.hidden = !on;
    els.tray.hidden = on || !state.hasCopied;
    render();
  }

  /* ---------- editor ---------- */

  function openEditor(id) {
    const snippet = id ? byId(id) : null;
    state.editingId = snippet ? snippet.id : null;
    els.editorTitle.textContent = snippet ? '编辑片段' : '新增片段';
    els.title.value = snippet ? snippet.title : '';
    els.note.value = snippet ? snippet.note || '' : '';
    els.content.value = snippet ? snippet.content : '';
    els.previewDate.value = toDateInput(new Date());
    els.editorError.hidden = true;
    updatePreview();
    els.editor.showModal();
    els.title.select();
  }

  // The preview resolves for the picked calendar date at the current time of day.
  function previewNow() {
    const [y, m, d] = els.previewDate.value.split('-').map(Number);
    if (!y || !m || !d) return new Date();
    const now = new Date();
    return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
  }

  function updatePreview() {
    els.preview.textContent = resolve(els.content.value, previewNow());
  }

  function insertAtCaret(text, caretOffset = text.length) {
    const ta = els.content;
    ta.focus();
    const start = ta.selectionStart;
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
    ta.setSelectionRange(start + caretOffset, start + caretOffset);
    updatePreview();
  }

  function saveFromEditor(event) {
    event.preventDefault();
    const title = els.title.value.trim();
    const note = els.note.value.trim(); // a label for the card; empty means "show the content"
    // Never trimmed: blank lines and trailing spaces are part of the snippet.
    const content = els.content.value;
    if (!title || !content) {
      els.editorError.textContent = '标题和内容都要填写。';
      els.editorError.hidden = false;
      return;
    }
    if (state.editingId) {
      Object.assign(byId(state.editingId), { title, content, note });
    } else {
      state.snippets.push({ id: newId(), title, content, note });
    }
    persist();
    els.editor.close();
    render();
  }

  /* ---------- delete ---------- */

  // Two-step confirm inside the button, so no native dialog is needed.
  function remove(snippet, button) {
    if (!button.classList.contains('is-armed')) {
      button.classList.add('is-armed');
      button.textContent = '确认删除';
      setTimeout(() => {
        button.classList.remove('is-armed');
        button.textContent = '删除';
      }, 3000);
      return;
    }
    state.snippets = state.snippets.filter((s) => s !== snippet);
    persist();
    render();
    notify(`已删除「${snippet.title}」`);
  }

  /* ---------- import / export ---------- */

  function exportJson() {
    const blob = new Blob([JSON.stringify(state.snippets, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `quick-clip-${toDateInput(new Date())}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function importJson(file) {
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      parsed = null;
    }
    if (!Array.isArray(parsed) || !parsed.every(isSnippet)) {
      notify('无法导入：不是 quick_clip 导出的 JSON');
      return;
    }
    let added = 0;
    for (const item of parsed) {
      const existing = byId(item.id);
      if (existing) Object.assign(existing, item);
      else {
        // Older exports have no note field; normalize so cards can rely on it being a string.
        state.snippets.push({ ...item, note: typeof item.note === 'string' ? item.note : '' });
        added += 1;
      }
    }
    persist();
    render();
    notify(`已导入 ${parsed.length} 个片段，其中新增 ${added} 个`);
  }

  /* ---------- wiring ---------- */

  els.modeBtn.addEventListener('click', () => setEditing(!state.editing));
  els.themeBtn.addEventListener('click', () => applyTheme(!isDark()));
  applyTheme(isDark(), { save: false }); // sync the button and meta tag with the bootstrapped theme
  els.addBtn.addEventListener('click', () => openEditor(null));
  els.exportBtn.addEventListener('click', exportJson);
  els.importBtn.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', () => {
    const file = els.importFile.files[0];
    els.importFile.value = ''; // allow picking the same file again
    if (file) importJson(file);
  });
  els.editorCancel.addEventListener('click', () => els.editor.close());
  els.editor.addEventListener('close', () => {
    state.editingId = null;
  });
  els.editorForm.addEventListener('submit', saveFromEditor);
  els.content.addEventListener('input', updatePreview);
  els.previewDate.addEventListener('change', updatePreview);
  els.search.addEventListener('input', () => {
    state.query = els.search.value.trim().toLowerCase();
    render();
  });

  for (const token of TOKENS) {
    const chip = h('button', 'chip', `{{${token}}}`);
    chip.type = 'button';
    chip.title = TOKEN_HELP[token];
    chip.addEventListener('click', () => insertAtCaret(chip.textContent));
    els.chips.append(chip);
  }
  els.ifChip.addEventListener('click', () => insertAtCaret(IF_OPEN + IF_CLOSE, IF_OPEN.length));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.editing && !els.editor.open) {
      setEditing(false);
      return;
    }
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isTextField(event.target)) {
      event.preventDefault();
      els.search.focus();
      els.search.select();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshPreviews();
  });
  setInterval(refreshPreviews, 15000);

  render();

  // PWA: register the service worker so Chrome can install the page as an app.
  // Skipped silently on file:// (no serviceWorker there, not a secure context).
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
