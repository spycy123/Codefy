import { TEMPLATES } from './templates.js';
import { highlightCode } from './highlighter.js';
import { formatCode } from './formatter.js';
import {
  loadProjects,
  saveProjects,
  getActiveProjectId,
  setActiveProjectId,
  createProjectFromTemplate,
  generateId,
  loadSettings,
  saveSettings
} from './storage.js';

// =========================================================
// State
// =========================================================
let projects = loadProjects();
let activeProjectId = getActiveProjectId();
if (!projects.some((p) => p.id === activeProjectId)) {
  activeProjectId = projects[0].id;
  setActiveProjectId(activeProjectId);
}

let settings = loadSettings();
let currentLang = 'html';
let currentLayout = window.innerWidth <= 768 ? 'editor' : 'split';
let autoRunTimer = null;
let saveTimer = null;
let consoleLogs = [];
let unreadErrors = 0;
let lastBlobUrl = null;
let runCounter = 0;

// =========================================================
// DOM References
// =========================================================
const $ = (id) => document.getElementById(id);

const workspace = $('workspace');
const editorPane = $('editor-pane');
const previewPane = $('preview-pane');
const resizer = $('resizer');

const projectNameLabel = $('project-name-label');
const saveStatus = $('save-status');
const codeContainer = $('code-container');
const lineNumbers = $('line-numbers');
const codeHighlight = $('code-highlight');
const codeHighlightInner = $('code-highlight-inner');
const codeInput = $('code-input');
const symbolBar = $('symbol-bar');

const previewIframe = $('preview-iframe');
const iframeFrame = $('iframe-frame');
const previewUrl = $('preview-url');

const consolePanel = $('console-panel');
const consoleOutput = $('console-output');
const consoleBadge = $('console-badge');
const consoleCount = $('console-count');

const drawerOverlay = $('drawer-overlay');
const projectsDrawer = $('projects-drawer');
const projectListEl = $('project-list');
const templateGridEl = $('template-grid');
const toastEl = $('toast');

const btnAutoRun = $('btn-autorun');
const settingTheme = $('setting-theme');
const fontSizeValue = $('font-size-value');
const settingWrap = $('setting-wrap');
const settingAutoClose = $('setting-autoclose');
const settingSymbolBar = $('setting-symbolbar');

// =========================================================
// Helpers
// =========================================================
function getActiveProject() {
  return projects.find((p) => p.id === activeProjectId) || projects[0];
}

function slugify(text) {
  return (text || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'project';
}

let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2200);
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// =========================================================
// Settings Application
// =========================================================
function applySettings() {
  document.documentElement.setAttribute('data-theme', settings.theme);
  document.documentElement.style.setProperty('--code-size', `${settings.fontSize}px`);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0d1117' : '#ffffff');
  }

  codeContainer.classList.toggle('word-wrap', settings.wordWrap);
  symbolBar.classList.toggle('hidden', !settings.symbolBar);
  btnAutoRun.classList.toggle('active', settings.autoRun);

  settingTheme.value = settings.theme;
  fontSizeValue.textContent = String(settings.fontSize);
  settingWrap.checked = settings.wordWrap;
  settingAutoClose.checked = settings.autoClose;
  settingSymbolBar.checked = settings.symbolBar;
}

function updateSetting(key, value) {
  settings[key] = value;
  saveSettings(settings);
  applySettings();
}

// =========================================================
// Layout & View Management
// =========================================================
function setLayout(layout) {
  currentLayout = layout;
  workspace.setAttribute('data-layout', layout);
  editorPane.style.flex = '';
  previewPane.style.flex = '';

  document.querySelectorAll('.view-btn').forEach((btn) => {
    const isActive = btn.dataset.view === layout;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
}

// =========================================================
// Editor Rendering & Sync
// =========================================================
function updateLineNumbers(code) {
  const count = code.split('\n').length;
  let nums = '';
  for (let i = 1; i <= count; i++) {
    nums += i + (i < count ? '\n' : '');
  }
  lineNumbers.textContent = nums;
}

function renderEditor() {
  const project = getActiveProject();
  const code = project[currentLang] || '';

  projectNameLabel.textContent = project.name;
  previewUrl.textContent = `localhost:5500/${slugify(project.name)}/index.html`;

  if (codeInput.value !== code) {
    codeInput.value = code;
  }

  codeHighlightInner.innerHTML = highlightCode(code, currentLang);
  updateLineNumbers(code);
  syncScroll();

  document.querySelectorAll('.file-tab').forEach((tab) => {
    const active = tab.dataset.lang === currentLang;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
}

function syncScroll() {
  codeHighlight.scrollTop = codeInput.scrollTop;
  codeHighlight.scrollLeft = codeInput.scrollLeft;
  lineNumbers.scrollTop = codeInput.scrollTop;
}

function handleCodeChange() {
  const project = getActiveProject();
  const value = codeInput.value;
  project[currentLang] = value;
  project.updatedAt = Date.now();

  codeHighlightInner.innerHTML = highlightCode(value, currentLang);
  updateLineNumbers(value);
  syncScroll();

  saveStatus.textContent = 'Menyimpan...';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveProjects(projects);
    saveStatus.textContent = 'Tersimpan';
  }, 300);

  if (settings.autoRun) {
    clearTimeout(autoRunTimer);
    autoRunTimer = setTimeout(() => {
      runPreview({ clearConsole: true });
    }, 420);
  }
}

// =========================================================
// Live Server Preview Builder
// =========================================================
function buildConsoleBridge(runId) {
  return `<script>
(function() {
  const RUN_ID = ${runId};
  function serialize(arg) {
    if (arg === null) return 'null';
    if (arg === undefined) return 'undefined';
    if (arg instanceof Error) return arg.stack || arg.message;
    if (typeof arg === 'object') {
      try { return JSON.stringify(arg, null, 2); } catch (e) { return String(arg); }
    }
    return String(arg);
  }
  function emit(level, args) {
    try {
      window.parent.postMessage({
        source: 'pocketcode-preview',
        runId: RUN_ID,
        level: level,
        message: Array.prototype.slice.call(args).map(serialize).join(' '),
        time: Date.now()
      }, '*');
    } catch (e) {}
  }
  ['log', 'info', 'warn', 'error'].forEach(function(fn) {
    const orig = console[fn];
    console[fn] = function() {
      emit(fn, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function(e) {
    emit('error', [e.message + (e.lineno ? ' (baris ' + e.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(e) {
    emit('error', ['Unhandled Promise Rejection: ' + serialize(e.reason)]);
  });
})();
</script>`;
}

function escapeScriptClose(jsCode) {
  return (jsCode || '').replace(/<\/script>/gi, '<\\/script>');
}

function buildDocument(project, { includeBridge = true, runId = 0 } = {}) {
  const html = project.html || '';
  const css = project.css || '';
  const js = escapeScriptClose(project.js || '');
  const bridge = includeBridge ? buildConsoleBridge(runId) : '';
  const styleTag = `<style>\n${css}\n</style>`;
  const scriptTag = js.trim() ? `<script>\n${js}\n<\/script>` : '';

  const isFullHtml = /<!doctype|<html[\s>]/i.test(html);
  if (isFullHtml) {
    let doc = html;
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${styleTag}\n${bridge}\n</head>`);
    } else {
      doc = `${styleTag}\n${bridge}\n${doc}`;
    }
    if (/<\/body>/i.test(doc)) {
      doc = doc.replace(/<\/body>/i, `${scriptTag}\n</body>`);
    } else {
      doc += `\n${scriptTag}`;
    }
    return doc;
  }

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${project.name.replace(/</g, '&lt;')}</title>
  ${styleTag}
  ${bridge}
</head>
<body>
${html}
${scriptTag}
</body>
</html>`;
}

function runPreview({ clearConsole = true, switchToPreviewOnMobile = false } = {}) {
  const project = getActiveProject();
  runCounter += 1;

  if (clearConsole) {
    clearConsoleLogs();
  }

  const doc = buildDocument(project, { includeBridge: true, runId: runCounter });
  previewIframe.srcdoc = doc;

  if (switchToPreviewOnMobile && window.innerWidth <= 768 && currentLayout === 'editor') {
    setLayout('preview');
  }
}

// =========================================================
// Virtual Console
// =========================================================
function renderConsole() {
  consoleCount.textContent = `${consoleLogs.length} pesan`;

  if (unreadErrors > 0 && consolePanel.classList.contains('collapsed')) {
    consoleBadge.textContent = String(unreadErrors);
    consoleBadge.classList.remove('hidden');
  } else {
    consoleBadge.classList.add('hidden');
  }

  if (consoleLogs.length === 0) {
    consoleOutput.innerHTML =
      '<div class="console-empty">Output console.log() dan error JS akan muncul di sini.</div>';
    return;
  }

  consoleOutput.innerHTML = '';
  for (const item of consoleLogs) {
    const row = document.createElement('div');
    row.className = `console-line ${item.level}`;

    const time = document.createElement('span');
    time.className = 'console-time';
    time.textContent = formatTime(item.time);

    const msg = document.createElement('span');
    msg.textContent = item.message;

    row.append(time, msg);
    consoleOutput.appendChild(row);
  }
  consoleOutput.scrollTop = consoleOutput.scrollHeight;
}

function clearConsoleLogs() {
  consoleLogs = [];
  unreadErrors = 0;
  renderConsole();
}

function toggleConsole(forceOpen) {
  const shouldOpen =
    typeof forceOpen === 'boolean' ? forceOpen : consolePanel.classList.contains('collapsed');
  consolePanel.classList.toggle('collapsed', !shouldOpen);
  if (shouldOpen) {
    unreadErrors = 0;
    renderConsole();
  }
}

window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.source !== 'pocketcode-preview') return;
  if (data.runId !== runCounter) return;

  consoleLogs.push({
    level: data.level || 'log',
    message: data.message ?? '',
    time: data.time || Date.now()
  });

  if (data.level === 'error' && consolePanel.classList.contains('collapsed')) {
    unreadErrors += 1;
  }

  renderConsole();
});

// =========================================================
// Smart Editor Key Handling & Mobile Symbol Insertion
// =========================================================
const AUTO_PAIRS = {
  '(': ')',
  '{': '}',
  '[': ']',
  '"': '"',
  "'": "'",
  '`': '`'
};

function insertAtCursor(text, cursorOffset = 0) {
  const start = codeInput.selectionStart;
  const end = codeInput.selectionEnd;
  const current = codeInput.value;

  const nextValue = current.slice(0, start) + text + current.slice(end);
  codeInput.value = nextValue;

  const newPos = start + text.length + cursorOffset;
  codeInput.focus();
  codeInput.setSelectionRange(newPos, newPos);
  handleCodeChange();
}

codeInput.addEventListener('keydown', (e) => {
  const start = codeInput.selectionStart;
  const end = codeInput.selectionEnd;
  const val = codeInput.value;

  // Tab / Shift+Tab
  if (e.key === 'Tab') {
    e.preventDefault();
    if (e.shiftKey) {
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      if (val.slice(lineStart, lineStart + 2) === '  ') {
        codeInput.value = val.slice(0, lineStart) + val.slice(lineStart + 2);
        const pos = Math.max(lineStart, start - 2);
        codeInput.setSelectionRange(pos, pos);
        handleCodeChange();
      }
    } else {
      insertAtCursor('  ', 0);
    }
    return;
  }

  // Enter with Auto-Indent
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const currentLine = val.slice(lineStart, start);
    const baseIndent = (currentLine.match(/^[\t ]*/) || [''])[0];
    const prevChar = val[start - 1];
    const nextChar = val[end];

    if ((prevChar === '{' && nextChar === '}') || (prevChar === '>' && nextChar === '<')) {
      const insert = `\n${baseIndent}  \n${baseIndent}`;
      insertAtCursor(insert, -(baseIndent.length + 1));
    } else if (prevChar === '{' || prevChar === '(' || prevChar === '[') {
      insertAtCursor(`\n${baseIndent}  `, 0);
    } else {
      insertAtCursor(`\n${baseIndent}`, 0);
    }
    return;
  }

  // Auto-Close Brackets & Quotes
  if (settings.autoClose && AUTO_PAIRS[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const close = AUTO_PAIRS[e.key];
    // Wrap selection if text is selected
    if (start !== end) {
      e.preventDefault();
      const selected = val.slice(start, end);
      codeInput.value = val.slice(0, start) + e.key + selected + close + val.slice(end);
      codeInput.setSelectionRange(start + 1, end + 1);
      handleCodeChange();
      return;
    }
    // Skip over existing closing quote if typing same quote
    if ((e.key === '"' || e.key === "'" || e.key === '`') && val[start] === e.key) {
      e.preventDefault();
      codeInput.setSelectionRange(start + 1, start + 1);
      return;
    }
    e.preventDefault();
    insertAtCursor(e.key + close, -1);
    return;
  }
});

// Symbol bar buttons (prevent focus loss on mobile keyboard)
symbolBar.addEventListener('mousedown', (e) => {
  if (e.target.closest('.sym-btn')) {
    e.preventDefault();
  }
});

symbolBar.addEventListener('click', (e) => {
  const btn = e.target.closest('.sym-btn');
  if (!btn) return;

  if (btn.dataset.action === 'tab') {
    insertAtCursor('  ', 0);
    return;
  }

  const text = btn.dataset.insert || '';
  const offset = Number(btn.dataset.cursor || 0);
  insertAtCursor(text, offset);
});

codeInput.addEventListener('input', handleCodeChange);
codeInput.addEventListener('scroll', syncScroll);

// =========================================================
// Projects Drawer & Templates
// =========================================================
function openDrawer() {
  renderProjectList();
  drawerOverlay.classList.remove('hidden');
  projectsDrawer.classList.add('open');
  projectsDrawer.setAttribute('aria-hidden', 'false');
}

function closeDrawer() {
  drawerOverlay.classList.add('hidden');
  projectsDrawer.classList.remove('open');
  projectsDrawer.setAttribute('aria-hidden', 'true');
}

function switchProject(id) {
  activeProjectId = id;
  setActiveProjectId(id);
  renderEditor();
  runPreview({ clearConsole: true });
  closeDrawer();
  showToast(`Membuka "${getActiveProject().name}"`);
}

function createNewProject(template = TEMPLATES[1], customName) {
  const proj = createProjectFromTemplate(template, customName);
  projects.unshift(proj);
  saveProjects(projects);
  switchProject(proj.id);
}

function duplicateProject(id) {
  const source = projects.find((p) => p.id === id);
  if (!source) return;
  const copy = {
    ...source,
    id: generateId(),
    name: `${source.name} (Salinan)`,
    updatedAt: Date.now()
  };
  projects.unshift(copy);
  saveProjects(projects);
  renderProjectList();
  showToast('Proyek diduplikasi');
}

function deleteProject(id) {
  if (projects.length <= 1) {
    showToast('Minimal harus ada 1 proyek tersisa.');
    return;
  }
  const target = projects.find((p) => p.id === id);
  if (!target) return;
  if (!confirm(`Hapus proyek "${target.name}"?`)) return;

  projects = projects.filter((p) => p.id !== id);
  saveProjects(projects);

  if (activeProjectId === id) {
    activeProjectId = projects[0].id;
    setActiveProjectId(activeProjectId);
    renderEditor();
    runPreview({ clearConsole: true });
  }
  renderProjectList();
  showToast('Proyek dihapus');
}

function renderProjectList() {
  projectListEl.innerHTML = '';
  for (const proj of projects) {
    const item = document.createElement('div');
    item.className = 'project-item' + (proj.id === activeProjectId ? ' active' : '');

    const info = document.createElement('div');
    info.className = 'project-item-info';

    const name = document.createElement('div');
    name.className = 'project-item-name';
    name.textContent = proj.name;

    const date = document.createElement('div');
    date.className = 'project-item-date';
    date.textContent = `Diubah ${formatDate(proj.updatedAt)}`;

    info.append(name, date);
    info.addEventListener('click', () => switchProject(proj.id));

    const actions = document.createElement('div');
    actions.className = 'project-item-actions';

    const dupBtn = document.createElement('button');
    dupBtn.className = 'proj-mini-btn';
    dupBtn.title = 'Duplikasi';
    dupBtn.innerHTML = '⧉';
    dupBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      duplicateProject(proj.id);
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'proj-mini-btn danger';
    delBtn.title = 'Hapus';
    delBtn.innerHTML = '✕';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteProject(proj.id);
    });

    actions.append(dupBtn, delBtn);
    item.append(info, actions);
    projectListEl.appendChild(item);
  }
}

function renderTemplates() {
  templateGridEl.innerHTML = '';
  for (const tpl of TEMPLATES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'template-card';
    card.innerHTML = `
      <span class="template-badge">${tpl.badge}</span>
      <strong>${tpl.name}</strong>
      <p>${tpl.description}</p>
    `;
    card.addEventListener('click', () => {
      closeModal('templates-modal');
      createNewProject(tpl);
    });
    templateGridEl.appendChild(card);
  }
}

// =========================================================
// Export, Download & Import
// =========================================================
function triggerDownload(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBundledHtml() {
  const project = getActiveProject();
  const doc = buildDocument(project, { includeBridge: false });
  triggerDownload(`${slugify(project.name)}.html`, doc, 'text/html;charset=utf-8');
  closeModal('export-modal');
  showToast('File HTML lengkap diunduh');
}

function downloadSeparateFiles() {
  const project = getActiveProject();
  const linkedHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${project.name}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
${project.html}
  <script src="script.js"><\/script>
</body>
</html>`;

  triggerDownload('index.html', linkedHtml, 'text/html;charset=utf-8');
  setTimeout(() => triggerDownload('style.css', project.css, 'text/css;charset=utf-8'), 150);
  setTimeout(() => triggerDownload('script.js', project.js, 'application/javascript;charset=utf-8'), 300);
  closeModal('export-modal');
  showToast('3 file proyek diunduh');
}

function downloadProjectJson() {
  const project = getActiveProject();
  const payload = JSON.stringify(
    { name: project.name, html: project.html, css: project.css, js: project.js },
    null,
    2
  );
  triggerDownload(`${slugify(project.name)}.pocketcode.json`, payload, 'application/json');
  closeModal('export-modal');
  showToast('Backup JSON diunduh');
}

function openPreviewInNewTab() {
  const project = getActiveProject();
  const doc = buildDocument(project, { includeBridge: false });
  if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  lastBlobUrl = URL.createObjectURL(blob);
  window.open(lastBlobUrl, '_blank', 'noopener');
}

// =========================================================
// Modals
// =========================================================
function openModal(id) {
  $(id).classList.remove('hidden');
}

function closeModal(id) {
  $(id).classList.add('hidden');
}

document.querySelectorAll('.modal-close').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.add('hidden');
  });
});

// =========================================================
// Split Resizer (Mouse & Touch)
// =========================================================
let isDragging = false;

resizer.addEventListener('pointerdown', (e) => {
  isDragging = true;
  resizer.classList.add('dragging');
  previewIframe.style.pointerEvents = 'none';
  resizer.setPointerCapture(e.pointerId);
});

resizer.addEventListener('pointermove', (e) => {
  if (!isDragging) return;
  const rect = workspace.getBoundingClientRect();
  const isVertical = window.innerWidth <= 768;

  if (isVertical) {
    const pct = Math.min(80, Math.max(20, ((e.clientY - rect.top) / rect.height) * 100));
    editorPane.style.flex = `0 0 ${pct}%`;
    previewPane.style.flex = `1 1 ${100 - pct}%`;
  } else {
    const pct = Math.min(80, Math.max(20, ((e.clientX - rect.left) / rect.width) * 100));
    editorPane.style.flex = `0 0 ${pct}%`;
    previewPane.style.flex = `1 1 ${100 - pct}%`;
  }
});

resizer.addEventListener('pointerup', () => {
  if (!isDragging) return;
  isDragging = false;
  resizer.classList.remove('dragging');
  previewIframe.style.pointerEvents = '';
});

// =========================================================
// Event Bindings
// =========================================================
document.querySelectorAll('.file-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    currentLang = tab.dataset.lang;
    renderEditor();
    codeInput.focus();
  });
});

document.querySelectorAll('.view-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setLayout(btn.dataset.view);
    if (btn.dataset.view !== 'editor') {
      runPreview({ clearConsole: false });
    }
  });
});

document.querySelectorAll('.vp-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const vp = btn.dataset.vp;
    iframeFrame.setAttribute('data-vp', vp);
    document.querySelectorAll('.vp-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

$('btn-projects').addEventListener('click', openDrawer);
$('btn-close-drawer').addEventListener('click', closeDrawer);
drawerOverlay.addEventListener('click', closeDrawer);

$('btn-new-project').addEventListener('click', () => {
  const name = prompt('Nama proyek baru:', `Proyek ${projects.length + 1}`);
  if (name === null) return;
  createNewProject(TEMPLATES[1], name.trim() || `Proyek ${projects.length + 1}`);
});

$('btn-rename-project').addEventListener('click', () => {
  const project = getActiveProject();
  const next = prompt('Ganti nama proyek:', project.name);
  if (next && next.trim()) {
    project.name = next.trim();
    project.updatedAt = Date.now();
    saveProjects(projects);
    renderEditor();
    showToast('Nama proyek diperbarui');
  }
});

$('btn-autorun').addEventListener('click', () => {
  updateSetting('autoRun', !settings.autoRun);
  showToast(settings.autoRun ? 'Auto-Reload Aktif' : 'Auto-Reload Nonaktif (Manual Run)');
});

$('btn-run').addEventListener('click', () => {
  saveProjects(projects);
  runPreview({ clearConsole: true, switchToPreviewOnMobile: true });
  showToast('Live Server diperbarui');
});

$('btn-reload-preview').addEventListener('click', () => {
  runPreview({ clearConsole: true });
  showToast('Preview di-refresh');
});

$('btn-open-tab').addEventListener('click', openPreviewInNewTab);
$('btn-toggle-console').addEventListener('click', () => toggleConsole());
$('btn-close-console').addEventListener('click', () => toggleConsole(false));
$('btn-clear-console').addEventListener('click', clearConsoleLogs);

$('btn-format').addEventListener('click', () => {
  const project = getActiveProject();
  const formatted = formatCode(project[currentLang], currentLang);
  codeInput.value = formatted;
  handleCodeChange();
  showToast('Kode dirapikan');
});

$('btn-copy-code').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(codeInput.value);
    showToast(`Kode ${currentLang.toUpperCase()} disalin`);
  } catch (err) {
    showToast('Gagal menyalin ke clipboard');
  }
});

$('btn-templates').addEventListener('click', () => {
  renderTemplates();
  openModal('templates-modal');
});

$('btn-export').addEventListener('click', () => openModal('export-modal'));
$('btn-dl-bundle').addEventListener('click', downloadBundledHtml);
$('btn-dl-separate').addEventListener('click', downloadSeparateFiles);
$('btn-dl-json').addEventListener('click', downloadProjectJson);

$('btn-import-json').addEventListener('click', () => $('import-file-input').click());
$('import-file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const proj = {
        id: generateId(),
        name: data.name || file.name.replace(/\.json$/i, ''),
        html: typeof data.html === 'string' ? data.html : '',
        css: typeof data.css === 'string' ? data.css : '',
        js: typeof data.js === 'string' ? data.js : '',
        updatedAt: Date.now()
      };
      projects.unshift(proj);
      saveProjects(projects);
      switchProject(proj.id);
      showToast('Proyek berhasil di-import');
    } catch (err) {
      showToast('File JSON tidak valid');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

$('btn-settings').addEventListener('click', () => openModal('settings-modal'));
settingTheme.addEventListener('change', (e) => updateSetting('theme', e.target.value));
settingWrap.addEventListener('change', (e) => updateSetting('wordWrap', e.target.checked));
settingAutoClose.addEventListener('change', (e) => updateSetting('autoClose', e.target.checked));
settingSymbolBar.addEventListener('change', (e) => updateSetting('symbolBar', e.target.checked));

$('btn-font-dec').addEventListener('click', () => {
  updateSetting('fontSize', Math.max(11, settings.fontSize - 1));
});
$('btn-font-inc').addEventListener('click', () => {
  updateSetting('fontSize', Math.min(22, settings.fontSize + 1));
});

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    runPreview({ clearConsole: true });
    showToast('Live Server diperbarui');
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveProjects(projects);
    runPreview({ clearConsole: true });
    saveStatus.textContent = 'Tersimpan';
    showToast('Proyek disimpan & dijalankan');
  } else if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    $('btn-format').click();
  } else if (e.key === 'Escape') {
    closeDrawer();
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
  }
});

// =========================================================
// Initialize App
// =========================================================
applySettings();
setLayout(currentLayout);
renderEditor();
runPreview({ clearConsole: true });
