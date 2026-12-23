import { TEMPLATES } from './templates.js';
import { getLanguageInfo, getStarterContentForFile } from './languages.js';
import {
  normalizePath,
  fileExists,
  readFile,
  writeFile,
  createFolder,
  deleteNode,
  renameNode,
  buildTree,
  searchInProject,
  getBaseName
} from './vfs.js';
import {
  loadProjects,
  saveProjects,
  getActiveProjectId,
  setActiveProjectId,
  createProjectFromTemplate,
  normalizeProject,
  generateId,
  loadSettings,
  saveSettings
} from './storage.js';
import { highlightCode } from './highlighter.js';
import { formatCode } from './formatter.js';
import { analyzeProject } from './diagnostics.js';
import { buildPreviewDocument, buildBundledHtml, pickPreviewEntry } from './preview.js';
import { TerminalController } from './terminal.js';
import {
  loadGithubToken,
  saveGithubToken,
  fetchGithubUser,
  listUserRepos,
  cloneGithubRepo,
  computeGitChanges,
  createGithubRepo,
  commitAndPushGithub
} from './github.js';
import {
  encodeProjectToShareUrl,
  decodeProjectFromShareHash,
  loadCloudConfig,
  saveCloudConfig,
  loadCloudSession,
  cloudSignUp,
  cloudSignIn,
  cloudSignOut,
  cloudSaveProject,
  cloudListProjects,
  cloudDeleteProject
} from './cloud.js';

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
let sidebarPanel = 'explorer';
let sidebarOpen = window.innerWidth >= 1024;
let dockOpen = true;
let activeDock = 'terminal';
let previewOpen = window.innerWidth >= 1024;
let mobileView = 'editor';

let collapsedFolders = new Set();
let consoleLogs = [];
let unreadConsoleErrors = 0;
let problems = [];
let searchCaseSensitive = false;
let findMatches = [];
let findCursor = -1;

// Per-file Undo/Redo history map: { "projId::path": { stack: string[], idx: number } }
const editHistories = new Map();
let suppressHistoryPush = false;
let historyCommitTimer = null;

// GitHub auth state
let githubToken = loadGithubToken();
let githubUser = null;

let autoRunTimer = null;
let saveTimer = null;
let diagTimer = null;
let lastBlobUrl = null;
let modalReturnFocus = null;
let inputModalSubmitHandler = null;
let confirmModalOkHandler = null;
let paletteSelectedIndex = 0;
let currentPaletteItems = [];

// =========================================================
// DOM References
// =========================================================
const $ = (id) => document.getElementById(id);

const appShell = $('app-shell');
const sidebar = $('sidebar');
const sidebarBackdrop = $('sidebar-backdrop');
const btnToggleSidebar = $('btn-toggle-sidebar');
const btnToggleTerminal = $('btn-toggle-terminal');
const btnTogglePreview = $('btn-toggle-preview');
const btnRunActive = $('btn-run-active');
const btnRunLabel = $('btn-run-label');
const btnThemeQuick = $('btn-theme-quick');
const iconThemeSun = $('icon-theme-sun');
const iconThemeMoon = $('icon-theme-moon');

const projectNameLabel = $('project-name-label');
const explorerProjectName = $('explorer-project-name');
const explorerFileCount = $('explorer-file-count');
const fileTreeEl = $('file-tree');
const projectListEl = $('project-list');
const templateGridEl = $('template-grid');

const openTabsEl = $('open-tabs');
const btnUndo = $('btn-undo');
const btnRedo = $('btn-redo');
const breadcrumbPathEl = $('breadcrumb-path');
const saveStatusEl = $('save-status');
const editorEmptyEl = $('editor-empty');
const codeContainer = $('code-container');
const lineNumbersEl = $('line-numbers');
const codeHighlight = $('code-highlight');
const codeHighlightInner = $('code-highlight-inner');
const codeInput = $('code-input');
const symbolBar = $('symbol-bar');

const findBar = $('find-bar');
const findInput = $('find-input');
const replaceInput = $('replace-input');
const findCountEl = $('find-count');

const projectSearchInput = $('project-search-input');
const btnSearchCase = $('btn-search-case');
const searchSummaryEl = $('search-summary');
const searchResultsEl = $('search-results');

// GitHub DOM
const gitActivityBadge = $('git-activity-badge');
const gitLinkedRepoEl = $('git-linked-repo');
const gitLinkedBranchEl = $('git-linked-branch');
const gitUnlinkedActions = $('git-unlinked-actions');
const gitCommitBox = $('git-commit-box');
const gitCommitMsgInput = $('git-commit-msg');
const gitDiffListEl = $('git-diff-list');
const gitStatusMsgEl = $('git-status-msg');
const gitCloneForm = $('git-clone-form');
const gitCloneUrlInput = $('git-clone-url');
const gitCloneBranchInput = $('git-clone-branch');
const gitAccountStateEl = $('git-account-state');
const gitTokenForm = $('git-token-form');
const gitTokenInput = $('git-token-input');
const gitAccountActions = $('git-account-actions');
const gitUserReposEl = $('git-user-repos');
const statusGitText = $('status-git-text');

// Cloud & Share DOM
const cloudModal = $('cloud-modal');
const shareUrlOutput = $('share-url-output');
const shareUrlMsg = $('share-url-msg');
const cloudConfigDetails = $('cloud-config-details');
const cloudUrlInput = $('cloud-url-input');
const cloudKeyInput = $('cloud-key-input');
const cloudAuthForm = $('cloud-auth-form');
const cloudEmailInput = $('cloud-email-input');
const cloudPassInput = $('cloud-pass-input');
const cloudAuthedBox = $('cloud-authed-box');
const cloudUserEmailEl = $('cloud-user-email');
const cloudProjectListEl = $('cloud-project-list');
const cloudStatusMsgEl = $('cloud-status-msg');

const bottomPanel = $('bottom-panel');
const panelResizer = $('panel-resizer');
const termSessionsListEl = $('term-sessions-list');
const termReplBadgeEl = $('term-repl-badge');
const btnExitRepl = $('btn-exit-repl');
const termFilterBar = $('term-filter-bar');
const terminalFilterInput = $('terminal-filter-input');
const terminalSuggestionsEl = $('terminal-suggestions');
const btnDockMaximize = $('btn-dock-maximize');
const terminalOutputEl = $('terminal-output');
const terminalForm = $('terminal-form');
const terminalPromptEl = $('terminal-prompt');
const terminalInput = $('terminal-input');
const terminalRunningIndicator = $('terminal-running-indicator');

const consoleOutputEl = $('console-output');
const consoleBadgeEl = $('console-badge');
const consoleEvalForm = $('console-eval-form');
const consoleEvalInput = $('console-eval-input');

const problemsListEl = $('problems-list');
const problemsBadgeEl = $('problems-badge');

const previewPane = $('preview-pane');
const previewResizer = $('preview-resizer');
const previewIframe = $('preview-iframe');
const iframeFrame = $('iframe-frame');
const previewEntryLabel = $('preview-entry-label');
const btnAutoRun = $('btn-autorun');

const statusProblemsText = $('status-problems-text');
const statusCursorEl = $('status-cursor');
const statusLangEl = $('status-lang');

const paletteModal = $('palette-modal');
const paletteInput = $('palette-input');
const paletteListEl = $('palette-list');

const inputModal = $('input-modal');
const inputModalTitle = $('input-modal-title');
const inputModalLabel = $('input-modal-label');
const inputModalField = $('input-modal-field');
const inputModalHint = $('input-modal-hint');
const inputModalError = $('input-modal-error');
const inputModalSubmit = $('input-modal-submit');
const inputModalForm = $('input-modal-form');

const confirmModal = $('confirm-modal');
const confirmModalTitle = $('confirm-modal-title');
const confirmModalDesc = $('confirm-modal-desc');
const confirmModalOk = $('confirm-modal-ok');

const settingTheme = $('setting-theme');
const fontSizeValue = $('font-size-value');
const settingWrap = $('setting-wrap');
const settingAutoClose = $('setting-autoclose');
const settingSymbolBar = $('setting-symbolbar');
const toastEl = $('toast');

// =========================================================
// Helpers
// =========================================================
function getActiveProject() {
  return projects.find((p) => p.id === activeProjectId) || projects[0];
}

function getActiveFile() {
  return getActiveProject().activeFile || '';
}

function isMobileViewport() {
  return window.innerWidth < 640;
}

function isTabletOrSmaller() {
  return window.innerWidth < 1024;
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
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2500);
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function triggerDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// =========================================================
// Per-File Undo / Redo History
// =========================================================
function getHistoryKey(projId, filePath) {
  return `${projId}::${filePath}`;
}

function getFileHistory(projId, filePath, initialContent = '') {
  const key = getHistoryKey(projId, filePath);
  if (!editHistories.has(key)) {
    editHistories.set(key, { stack: [initialContent], idx: 0 });
  }
  return editHistories.get(key);
}

function pushHistorySnapshot(content) {
  const activeFile = getActiveFile();
  if (!activeFile || suppressHistoryPush) return;
  const hist = getFileHistory(activeProjectId, activeFile, content);
  if (hist.stack[hist.idx] === content) return;
  hist.stack = hist.stack.slice(0, hist.idx + 1);
  hist.stack.push(content);
  if (hist.stack.length > 80) {
    hist.stack.shift();
  }
  hist.idx = hist.stack.length - 1;
  updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
  const activeFile = getActiveFile();
  if (!activeFile) {
    btnUndo.disabled = true;
    btnRedo.disabled = true;
    return;
  }
  const hist = getFileHistory(activeProjectId, activeFile, codeInput.value);
  btnUndo.disabled = hist.idx <= 0;
  btnRedo.disabled = hist.idx >= hist.stack.length - 1;
}

function performUndo() {
  const activeFile = getActiveFile();
  if (!activeFile) return;
  const hist = getFileHistory(activeProjectId, activeFile, codeInput.value);
  if (hist.idx <= 0) return;
  hist.idx--;
  suppressHistoryPush = true;
  codeInput.value = hist.stack[hist.idx];
  handleCodeChange(true);
  suppressHistoryPush = false;
  updateUndoRedoButtons();
}

function performRedo() {
  const activeFile = getActiveFile();
  if (!activeFile) return;
  const hist = getFileHistory(activeProjectId, activeFile, codeInput.value);
  if (hist.idx >= hist.stack.length - 1) return;
  hist.idx++;
  suppressHistoryPush = true;
  codeInput.value = hist.stack[hist.idx];
  handleCodeChange(true);
  suppressHistoryPush = false;
  updateUndoRedoButtons();
}

// =========================================================
// Terminal Instance
// =========================================================
let terminal = null;
terminal = new TerminalController({
  getProject: () => getActiveProject(),
  getActiveFile: () => getActiveFile(),
  onOutput: () => { if (terminal) renderTerminal(); },
  onStatusChange: (running) => {
    terminalRunningIndicator.classList.toggle('hidden', !running);
  },
  onOpenFile: (path) => {
    openFile(path);
    if (isMobileViewport()) setMobileView('editor');
  },
  onFilesRemoved: (removedPaths) => {
    const proj = getActiveProject();
    proj.openTabs = proj.openTabs.filter((t) => !removedPaths.includes(t));
    if (removedPaths.includes(proj.activeFile)) {
      proj.activeFile = proj.openTabs[proj.openTabs.length - 1] || Object.keys(proj.files)[0] || '';
      if (proj.activeFile && !proj.openTabs.includes(proj.activeFile)) {
        proj.openTabs.push(proj.activeFile);
      }
    }
  },
  onFilesRenamed: (pairs) => {
    const proj = getActiveProject();
    pairs.forEach(({ from, to }) => {
      proj.openTabs = proj.openTabs.map((t) => (t === from ? to : t));
      if (proj.activeFile === from) proj.activeFile = to;
    });
  },
  onVfsChanged: (specificPath) => {
    persistNow();
    renderFileTree();
    renderOpenTabs();
    renderGitPanel();
    if (!specificPath || specificPath === getActiveFile()) {
      loadActiveFileIntoEditor();
    }
    scheduleDiagnostics();
    if (settings.autoRun) scheduleAutoPreview();
  },
  onRunPreview: () => {
    runLivePreview(true);
    if (isMobileViewport()) {
      setMobileView('preview');
    } else if (!previewOpen) {
      setPreviewOpen(true);
    }
  },
  onExternalPreviewUrl: (url, label) => {
    previewIframe.removeAttribute('srcdoc');
    previewIframe.src = url;
    previewEntryLabel.textContent = label || url;
    if (isMobileViewport()) setMobileView('preview');
    else setPreviewOpen(true);
  },
  onGitClone: async (repoInput, branch, onLog) => {
    await executeCloneGithubRepo(repoInput, branch, onLog);
  }
});

// =========================================================
// Settings & Theme
// =========================================================
function applySettings() {
  document.documentElement.setAttribute('data-theme', settings.theme);
  document.documentElement.style.setProperty('--code-size', `${settings.fontSize}px`);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', settings.theme === 'dark' ? '#171613' : '#f5f1e8');
  }

  iconThemeSun.classList.toggle('hidden', settings.theme !== 'dark');
  iconThemeMoon.classList.toggle('hidden', settings.theme === 'dark');

  settingTheme.value = settings.theme;
  fontSizeValue.textContent = settings.fontSize;
  settingWrap.checked = settings.wordWrap;
  settingAutoClose.checked = settings.autoClose;
  settingSymbolBar.checked = settings.symbolBar;

  codeContainer.classList.toggle('wrap-on', settings.wordWrap);
  symbolBar.classList.toggle('hidden', !settings.symbolBar);

  btnAutoRun.classList.toggle('active', settings.autoRun);
  btnAutoRun.setAttribute('aria-pressed', String(settings.autoRun));
}

function updateSettings(partial) {
  settings = { ...settings, ...partial };
  saveSettings(settings);
  applySettings();
}

// =========================================================
// Responsive Layout & Shell Controls
// =========================================================
function syncLayoutUI() {
  const mobile = isMobileViewport();
  const tabletOrMobile = isTabletOrSmaller();

  appShell.setAttribute('data-mobile-view', mobileView);

  sidebar.classList.toggle('collapsed', !sidebarOpen);
  btnToggleSidebar.setAttribute('aria-expanded', String(sidebarOpen));

  const showBackdrop = tabletOrMobile && sidebarOpen;
  sidebarBackdrop.classList.toggle('hidden', !showBackdrop);

  bottomPanel.classList.toggle('collapsed', !dockOpen);
  panelResizer.classList.toggle('hidden', !dockOpen);
  btnToggleTerminal.setAttribute('aria-pressed', String(dockOpen));

  previewPane.classList.toggle('collapsed', !previewOpen);
  previewResizer.classList.toggle('hidden', !previewOpen);
  btnTogglePreview.setAttribute('aria-pressed', String(previewOpen));

  document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
    const view = btn.dataset.mobileView;
    const isActive = view === 'files' ? (mobile && sidebarOpen) : (mobile && !sidebarOpen && mobileView === view);
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function setSidebarPanel(panel) {
  sidebarPanel = panel;
  document.querySelectorAll('.activity-btn[data-panel]').forEach((btn) => {
    const active = btn.dataset.panel === panel && sidebarOpen;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('.sheet-tab[data-panel]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.panel === panel);
  });

  $('sidebar-explorer').classList.toggle('hidden', panel !== 'explorer');
  $('sidebar-search').classList.toggle('hidden', panel !== 'search');
  $('sidebar-git').classList.toggle('hidden', panel !== 'git');
  $('sidebar-projects').classList.toggle('hidden', panel !== 'projects');

  if (panel === 'search') {
    setTimeout(() => projectSearchInput.focus(), 40);
  } else if (panel === 'git') {
    renderGitPanel();
  }
}

function setSidebarOpen(open) {
  sidebarOpen = open;
  syncLayoutUI();
  setSidebarPanel(sidebarPanel);
}

function setDockTab(tab) {
  activeDock = tab;
  document.querySelectorAll('.panel-tab').forEach((btn) => {
    const active = btn.dataset.dock === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  $('dock-terminal').classList.toggle('hidden', tab !== 'terminal');
  $('dock-console').classList.toggle('hidden', tab !== 'console');
  $('dock-problems').classList.toggle('hidden', tab !== 'problems');

  if (tab === 'console') {
    unreadConsoleErrors = 0;
    updateConsoleBadge();
  }
  if (tab === 'terminal') {
    setTimeout(() => terminalInput.focus(), 40);
  }
}

function setDockOpen(open) {
  dockOpen = open;
  syncLayoutUI();
}

function setPreviewOpen(open) {
  previewOpen = open;
  syncLayoutUI();
  if (open) runLivePreview(false);
}

function setMobileView(view) {
  if (view === 'files') {
    setSidebarOpen(!sidebarOpen);
    return;
  }
  mobileView = view;
  if (isMobileViewport() && sidebarOpen) {
    sidebarOpen = false;
  }
  if (view === 'terminal') {
    dockOpen = true;
    setDockTab(activeDock);
  } else if (view === 'preview') {
    runLivePreview(false);
  }
  syncLayoutUI();
}

// =========================================================
// Persistence
// =========================================================
function persistNow() {
  saveProjects(projects);
  saveStatusEl.textContent = 'Tersimpan';
}

function scheduleSave() {
  saveStatusEl.textContent = 'Menyimpan...';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    persistNow();
    renderGitPanel();
  }, 350);
}

// =========================================================
// File Explorer Tree
// =========================================================
function renderFileTree() {
  const project = getActiveProject();
  const activeFile = getActiveFile();
  const fileCount = Object.keys(project.files).length;

  projectNameLabel.textContent = project.name;
  explorerProjectName.textContent = project.name.toUpperCase();
  explorerFileCount.textContent = `${fileCount} file`;

  const tree = buildTree(project);
  fileTreeEl.innerHTML = '';

  if (tree.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'dock-empty';
    empty.style.padding = '16px 12px';
    empty.textContent = 'Folder proyek masih kosong. Klik tombol + di atas untuk membuat file baru.';
    fileTreeEl.appendChild(empty);
    return;
  }

  function renderNodes(nodes, depth) {
    for (const node of nodes) {
      const row = document.createElement('div');
      row.className = 'tree-row' + (node.type === 'file' && node.path === activeFile ? ' active' : '');
      row.setAttribute('role', 'treeitem');
      row.style.paddingLeft = `${10 + depth * 14}px`;

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'tree-select-btn';

      if (node.type === 'folder') {
        const isCollapsed = collapsedFolders.has(node.path);
        const chev = document.createElement('span');
        chev.className = 'tree-chevron';
        chev.setAttribute('aria-hidden', 'true');
        chev.textContent = isCollapsed ? '▸' : '▾';

        const name = document.createElement('span');
        name.className = 'tree-name';
        name.textContent = node.name;

        selectBtn.append(chev, name);
        selectBtn.setAttribute('aria-expanded', String(!isCollapsed));
        selectBtn.addEventListener('click', () => {
          if (collapsedFolders.has(node.path)) collapsedFolders.delete(node.path);
          else collapsedFolders.add(node.path);
          renderFileTree();
        });
      } else {
        const lang = getLanguageInfo(node.path);
        const badge = document.createElement('span');
        badge.className = 'lang-tag';
        badge.textContent = lang.badge;

        const name = document.createElement('span');
        name.className = 'tree-name';
        name.textContent = node.name;

        selectBtn.append(badge, name);
        selectBtn.addEventListener('click', () => {
          openFile(node.path);
          if (isTabletOrSmaller()) setSidebarOpen(false);
          if (isMobileViewport()) setMobileView('editor');
        });
      }

      const actions = document.createElement('div');
      actions.className = 'tree-row-actions';

      if (node.type === 'folder') {
        const addFileBtn = document.createElement('button');
        addFileBtn.type = 'button';
        addFileBtn.className = 'tree-act-btn';
        addFileBtn.title = `Buat file di ${node.path}`;
        addFileBtn.setAttribute('aria-label', `Buat file di folder ${node.name}`);
        addFileBtn.textContent = '+';
        addFileBtn.addEventListener('click', () => promptNewFile(node.path + '/'));
        actions.appendChild(addFileBtn);
      }

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'tree-act-btn';
      renameBtn.title = `Ganti nama ${node.name}`;
      renameBtn.setAttribute('aria-label', `Ganti nama ${node.name}`);
      renameBtn.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;
      renameBtn.addEventListener('click', () => promptRenameNode(node.path));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tree-act-btn danger';
      delBtn.title = `Hapus ${node.name}`;
      delBtn.setAttribute('aria-label', `Hapus ${node.name}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => promptDeleteNode(node.path, node.type));

      actions.append(renameBtn, delBtn);
      row.append(selectBtn, actions);
      fileTreeEl.appendChild(row);

      if (node.type === 'folder' && !collapsedFolders.has(node.path)) {
        renderNodes(node.children, depth + 1);
      }
    }
  }

  renderNodes(tree, 0);
}

// =========================================================
// GitHub Source Control Panel
// =========================================================
function setGitStatus(message, kind = 'info') {
  if (!message) {
    gitStatusMsgEl.classList.add('hidden');
    gitStatusMsgEl.textContent = '';
    return;
  }
  gitStatusMsgEl.textContent = message;
  gitStatusMsgEl.className = `git-status-msg ${kind}`;
}

function renderGitPanel() {
  const project = getActiveProject();
  const gh = project.github;

  // Token / account UI
  if (githubToken) {
    gitTokenForm.classList.add('hidden');
    gitAccountActions.classList.remove('hidden');
    gitAccountStateEl.textContent = githubUser
      ? `Terhubung sebagai @${githubUser.login}`
      : 'Token GitHub tersimpan dan siap dipakai.';
  } else {
    gitTokenForm.classList.remove('hidden');
    gitAccountActions.classList.add('hidden');
    gitAccountStateEl.textContent = 'Belum terhubung. Token diperlukan untuk push dan repo privat.';
  }

  // Linked repo & diff UI
  if (gh && gh.owner && gh.repo) {
    const diff = computeGitChanges(project);
    gitLinkedRepoEl.textContent = `${gh.owner}/${gh.repo}`;
    gitLinkedBranchEl.textContent = gh.branch || 'main';
    gitLinkedBranchEl.classList.remove('hidden');
    gitUnlinkedActions.classList.add('hidden');
    gitCommitBox.classList.remove('hidden');

    statusGitText.textContent = `${gh.repo}:${gh.branch || 'main'}${diff.total > 0 ? ` (${diff.total})` : ''}`;

    if (diff.total > 0) {
      gitActivityBadge.textContent = String(diff.total);
      gitActivityBadge.classList.remove('hidden');
    } else {
      gitActivityBadge.classList.add('hidden');
    }

    gitDiffListEl.innerHTML = '';
    if (diff.total === 0) {
      const clean = document.createElement('p');
      clean.className = 'storage-note';
      clean.textContent = 'Tidak ada perubahan sejak sinkronisasi terakhir.';
      gitDiffListEl.appendChild(clean);
    } else {
      const renderDiffGroup = (list, mark, cls, title) => {
        list.forEach((p) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'git-diff-row';
          btn.title = `${title}: ${p}`;

          const pathSpan = document.createElement('span');
          pathSpan.className = 'git-diff-path';
          pathSpan.textContent = p;

          const tag = document.createElement('span');
          tag.className = `diff-mark ${cls}`;
          tag.textContent = mark;

          btn.append(pathSpan, tag);
          if (cls !== 'deleted') {
            btn.addEventListener('click', () => {
              openFile(p);
              if (isTabletOrSmaller()) setSidebarOpen(false);
              if (isMobileViewport()) setMobileView('editor');
            });
          }
          gitDiffListEl.appendChild(btn);
        });
      };

      renderDiffGroup(diff.added, 'A', 'added', 'Ditambahkan');
      renderDiffGroup(diff.modified, 'M', 'modified', 'Diubah');
      renderDiffGroup(diff.deleted, 'D', 'deleted', 'Dihapus');
    }
  } else {
    gitLinkedRepoEl.textContent = 'Belum terhubung ke GitHub';
    gitLinkedBranchEl.classList.add('hidden');
    gitUnlinkedActions.classList.remove('hidden');
    gitCommitBox.classList.add('hidden');
    gitActivityBadge.classList.add('hidden');
    statusGitText.textContent = 'Lokal';
  }
}

async function executeCloneGithubRepo(repoInput, branch = '', onLog = null) {
  setGitStatus('Mengunduh repositori dari GitHub...', 'info');
  try {
    const cloned = await cloneGithubRepo(repoInput, branch, githubToken, (msg) => {
      setGitStatus(msg, 'info');
      if (onLog) onLog(msg);
    });
    const newProj = normalizeProject({
      id: generateId(),
      name: cloned.name,
      files: cloned.files,
      folders: cloned.folders,
      github: cloned.github,
      updatedAt: Date.now()
    });
    projects.unshift(newProj);
    switchProject(newProj.id);
    const note = cloned.skippedCount > 0
      ? `Berhasil clone ${cloned.github.owner}/${cloned.github.repo} (${cloned.skippedCount} file biner/besar dilewati).`
      : `Berhasil clone ${cloned.github.owner}/${cloned.github.repo}.`;
    setGitStatus(note, 'success');
    if (onLog) onLog(note);
    showToast(`Repo ${cloned.name} siap diedit.`);
  } catch (err) {
    setGitStatus(err.message || 'Gagal clone repositori.', 'error');
    if (onLog) onLog(`Error: ${err.message}`);
  }
}

// =========================================================
// Cloud Sync & Instant Share Modal
// =========================================================
function setCloudStatus(message, kind = 'info') {
  if (!message) {
    cloudStatusMsgEl.classList.add('hidden');
    cloudStatusMsgEl.textContent = '';
    return;
  }
  cloudStatusMsgEl.textContent = message;
  cloudStatusMsgEl.className = `git-status-msg ${kind}`;
}

function renderCloudModalState() {
  const cfg = loadCloudConfig();
  cloudUrlInput.value = cfg.url;
  cloudKeyInput.value = cfg.anonKey;
  cloudConfigDetails.open = !cfg.url || !cfg.anonKey;

  const session = loadCloudSession();
  if (session?.user?.email) {
    cloudAuthForm.classList.add('hidden');
    cloudAuthedBox.classList.remove('hidden');
    cloudUserEmailEl.textContent = session.user.email;
  } else {
    cloudAuthForm.classList.remove('hidden');
    cloudAuthedBox.classList.add('hidden');
  }
}

function openCloudModal() {
  shareUrlOutput.classList.add('hidden');
  shareUrlMsg.classList.add('hidden');
  setCloudStatus('');
  renderCloudModalState();
  openModal(cloudModal);
}

async function refreshCloudProjectsList() {
  setCloudStatus('Memuat proyek dari Cloud...', 'info');
  cloudProjectListEl.innerHTML = '';
  try {
    const rows = await cloudListProjects();
    if (!rows || rows.length === 0) {
      setCloudStatus('Belum ada proyek tersimpan di Cloud. Klik "Simpan Proyek Aktif ke Cloud".', 'info');
      return;
    }
    setCloudStatus(`${rows.length} proyek ditemukan di Cloud.`, 'success');
    rows.forEach((row) => {
      const wrap = document.createElement('div');
      wrap.className = 'git-repo-row';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'project-select-btn';
      openBtn.textContent = `${row.name} (${formatDate(row.updated_at)})`;
      openBtn.addEventListener('click', () => {
        const imported = normalizeProject(row.payload);
        if (!imported) return;
        const existingIdx = projects.findIndex((p) => p.id === imported.id);
        if (existingIdx !== -1) projects[existingIdx] = imported;
        else projects.unshift(imported);
        closeModal(cloudModal);
        switchProject(imported.id);
        showToast(`Proyek Cloud "${imported.name}" dibuka.`);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tree-act-btn danger';
      delBtn.setAttribute('aria-label', `Hapus ${row.name} dari Cloud`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async () => {
        try {
          await cloudDeleteProject(row.id);
          await refreshCloudProjectsList();
          showToast(`"${row.name}" dihapus dari Cloud.`);
        } catch (err) {
          setCloudStatus(err.message, 'error');
        }
      });

      wrap.append(openBtn, delBtn);
      cloudProjectListEl.appendChild(wrap);
    });
  } catch (err) {
    setCloudStatus(err.message || 'Gagal memuat proyek Cloud.', 'error');
  }
}

async function checkIncomingShareHash() {
  if (!window.location.hash.includes('#share=')) return;
  try {
    const shared = await decodeProjectFromShareHash(window.location.hash);
    if (!shared) return;
    const imported = normalizeProject({
      ...shared,
      id: generateId(),
      name: `${shared.name || 'Proyek Bagikan'} (Shared)`,
      updatedAt: Date.now()
    });
    projects.unshift(imported);
    switchProject(imported.id);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    showToast(`Proyek "${shared.name}" berhasil dimuat dari tautan.`);
  } catch (err) {
    showToast('Tautan proyek tidak valid atau rusak.');
  }
}

// =========================================================
// Tabs & Editor
// =========================================================
function openFile(path, targetLine = null) {
  const project = getActiveProject();
  if (!fileExists(project, path)) return;

  if (!project.openTabs.includes(path)) {
    project.openTabs.push(path);
  }
  project.activeFile = path;
  persistNow();

  renderOpenTabs();
  renderFileTree();
  loadActiveFileIntoEditor();

  if (targetLine && targetLine > 0) {
    jumpToLine(targetLine);
  }
  if (settings.autoRun && (previewOpen || mobileView === 'preview')) {
    scheduleAutoPreview();
  }
}

function closeTab(path) {
  const project = getActiveProject();
  const idx = project.openTabs.indexOf(path);
  if (idx === -1) return;
  project.openTabs.splice(idx, 1);

  if (project.activeFile === path) {
    project.activeFile = project.openTabs[Math.max(0, idx - 1)] || '';
  }
  persistNow();
  renderOpenTabs();
  renderFileTree();
  loadActiveFileIntoEditor();
}

function renderOpenTabs() {
  const project = getActiveProject();
  openTabsEl.innerHTML = '';

  project.openTabs.forEach((path) => {
    const isActive = path === project.activeFile;
    const lang = getLanguageInfo(path);

    const wrap = document.createElement('div');
    wrap.className = 'open-tab' + (isActive ? ' active' : '');

    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = 'open-tab-btn';
    tabBtn.setAttribute('role', 'tab');
    tabBtn.setAttribute('aria-selected', String(isActive));
    tabBtn.title = path;

    const tag = document.createElement('span');
    tag.className = 'lang-tag';
    tag.textContent = lang.badge;

    const label = document.createElement('span');
    label.textContent = getBaseName(path);

    tabBtn.append(tag, label);
    tabBtn.addEventListener('click', () => openFile(path));

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'open-tab-close';
    closeBtn.setAttribute('aria-label', `Tutup tab ${getBaseName(path)}`);
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(path);
    });

    wrap.append(tabBtn, closeBtn);
    openTabsEl.appendChild(wrap);
  });
}

function updateRunButtonLabel() {
  const activeFile = getActiveFile();
  const lang = getLanguageInfo(activeFile);
  if (lang.runnable === 'js') {
    btnRunLabel.textContent = lang.id === 'ts' ? 'Run TS' : 'Run JS';
  } else if (lang.runnable === 'python') {
    btnRunLabel.textContent = 'Run Python';
  } else if (lang.runnable === 'sql') {
    btnRunLabel.textContent = 'Run SQL';
  } else if (lang.runnable === 'sh') {
    btnRunLabel.textContent = 'Run Shell';
  } else if (lang.runnable === 'json') {
    btnRunLabel.textContent = 'Cek JSON';
  } else {
    btnRunLabel.textContent = 'Jalankan';
  }
}

function loadActiveFileIntoEditor() {
  const project = getActiveProject();
  const activeFile = project.activeFile;

  if (!activeFile || !fileExists(project, activeFile)) {
    editorEmptyEl.classList.remove('hidden');
    codeContainer.classList.add('hidden');
    breadcrumbPathEl.textContent = 'Tidak ada file aktif';
    statusLangEl.textContent = '-';
    statusCursorEl.textContent = 'Ln 0, Col 0';
    updateRunButtonLabel();
    updateUndoRedoButtons();
    return;
  }

  editorEmptyEl.classList.add('hidden');
  codeContainer.classList.remove('hidden');

  const content = readFile(project, activeFile) || '';
  const lang = getLanguageInfo(activeFile);

  codeInput.value = content;
  getFileHistory(project.id, activeFile, content);
  breadcrumbPathEl.textContent = activeFile.split('/').join(' / ');
  statusLangEl.textContent = lang.label;

  updateHighlightAndLines();
  updateCursorPosition();
  updateRunButtonLabel();
  updateUndoRedoButtons();

  if (!findBar.classList.contains('hidden')) {
    refreshFindMatches();
  }
}

function updateHighlightAndLines() {
  const code = codeInput.value;
  const lang = getLanguageInfo(getActiveFile()).id;
  codeHighlightInner.innerHTML = highlightCode(code, lang);

  const count = code.split('\n').length;
  let nums = '';
  for (let i = 1; i <= count; i++) {
    nums += i + (i === count ? '' : '\n');
  }
  lineNumbersEl.textContent = nums;
  syncEditorScroll();
}

function syncEditorScroll() {
  codeHighlight.scrollTop = codeInput.scrollTop;
  codeHighlight.scrollLeft = codeInput.scrollLeft;
  lineNumbersEl.scrollTop = codeInput.scrollTop;
}

function updateCursorPosition() {
  const pos = codeInput.selectionStart || 0;
  const before = codeInput.value.slice(0, pos);
  const lines = before.split('\n');
  const ln = lines.length;
  const col = lines[lines.length - 1].length + 1;
  statusCursorEl.textContent = `Ln ${ln}, Col ${col}`;
}

function jumpToLine(lineNumber) {
  const lines = codeInput.value.split('\n');
  const clamped = Math.max(1, Math.min(lineNumber, lines.length));
  let offset = 0;
  for (let i = 0; i < clamped - 1; i++) {
    offset += lines[i].length + 1;
  }
  codeInput.focus();
  codeInput.setSelectionRange(offset, offset + (lines[clamped - 1]?.length || 0));
  const lineHeight = settings.fontSize * 1.6;
  codeInput.scrollTop = Math.max(0, (clamped - 4) * lineHeight);
  syncEditorScroll();
  updateCursorPosition();
}

function handleCodeChange(fromHistory = false) {
  const project = getActiveProject();
  const activeFile = getActiveFile();
  if (!activeFile) return;

  project.files[activeFile] = codeInput.value;
  project.updatedAt = Date.now();

  updateHighlightAndLines();
  updateCursorPosition();
  scheduleSave();
  scheduleDiagnostics();

  if (!fromHistory && !suppressHistoryPush) {
    clearTimeout(historyCommitTimer);
    const snapshot = codeInput.value;
    historyCommitTimer = setTimeout(() => pushHistorySnapshot(snapshot), 260);
  }

  if (settings.autoRun) {
    scheduleAutoPreview();
  }
  if (!findBar.classList.contains('hidden')) {
    refreshFindMatches();
  }
}

function insertAtCursor(text, cursorOffset = 0) {
  if (!getActiveFile()) return;
  const start = codeInput.selectionStart;
  const end = codeInput.selectionEnd;
  const val = codeInput.value;
  const selected = val.slice(start, end);

  let inserted = text;
  let newCursor = start + text.length + cursorOffset;

  if (selected && text.length === 2 && cursorOffset === -1) {
    inserted = text[0] + selected + text[1];
    newCursor = start + inserted.length;
  }

  codeInput.value = val.slice(0, start) + inserted + val.slice(end);
  codeInput.focus();
  codeInput.setSelectionRange(newCursor, newCursor);
  handleCodeChange();
}

function toggleLineComment() {
  if (!getActiveFile()) return;
  const lang = getLanguageInfo(getActiveFile());
  const prefix = lang.comment === '#' ? '# ' : lang.comment === '--' ? '-- ' : '// ';
  const val = codeInput.value;
  const start = codeInput.selectionStart;
  const lineStart = val.lastIndexOf('\n', start - 1) + 1;
  const lineEndIdx = val.indexOf('\n', start);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const lineText = val.slice(lineStart, lineEnd);

  let updated;
  if (lineText.trimStart().startsWith(prefix.trim())) {
    updated = lineText.replace(new RegExp(`^(\\s*)${prefix.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s?`), '$1');
  } else {
    updated = lineText.replace(/^(\s*)/, `$1${prefix}`);
  }

  codeInput.value = val.slice(0, lineStart) + updated + val.slice(lineEnd);
  codeInput.focus();
  codeInput.setSelectionRange(lineStart + updated.length, lineStart + updated.length);
  handleCodeChange();
}

// =========================================================
// In-File Find & Replace
// =========================================================
function openFindBar() {
  if (!getActiveFile()) return;
  findBar.classList.remove('hidden');
  const sel = codeInput.value.slice(codeInput.selectionStart, codeInput.selectionEnd);
  if (sel && !sel.includes('\n') && sel.length < 60) {
    findInput.value = sel;
  }
  findInput.focus();
  findInput.select();
  refreshFindMatches();
}

function closeFindBar() {
  findBar.classList.add('hidden');
  codeInput.focus();
}

function refreshFindMatches() {
  const query = findInput.value;
  findMatches = [];
  findCursor = -1;

  if (!query) {
    findCountEl.textContent = '0 hasil';
    return;
  }

  const text = codeInput.value.toLowerCase();
  const needle = query.toLowerCase();
  let idx = text.indexOf(needle, 0);
  while (idx !== -1) {
    findMatches.push({ start: idx, end: idx + query.length });
    idx = text.indexOf(needle, idx + Math.max(1, needle.length));
  }

  findCountEl.textContent = `${findMatches.length} hasil`;
}

function navigateFind(step) {
  if (findMatches.length === 0) {
    refreshFindMatches();
    if (findMatches.length === 0) return;
  }
  findCursor = (findCursor + step + findMatches.length) % findMatches.length;
  const hit = findMatches[findCursor];
  codeInput.focus();
  codeInput.setSelectionRange(hit.start, hit.end);
  const beforeLines = codeInput.value.slice(0, hit.start).split('\n').length;
  codeInput.scrollTop = Math.max(0, (beforeLines - 4) * settings.fontSize * 1.6);
  syncEditorScroll();
  findCountEl.textContent = `${findCursor + 1}/${findMatches.length}`;
}

function replaceCurrentMatch() {
  if (findMatches.length === 0) return;
  if (findCursor < 0) navigateFind(1);
  const hit = findMatches[findCursor];
  if (!hit) return;

  const replacement = replaceInput.value;
  codeInput.value = codeInput.value.slice(0, hit.start) + replacement + codeInput.value.slice(hit.end);
  handleCodeChange();
  refreshFindMatches();
  if (findMatches.length > 0) navigateFind(0);
}

function replaceAllMatches() {
  const query = findInput.value;
  if (!query || findMatches.length === 0) return;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const count = findMatches.length;
  codeInput.value = codeInput.value.replace(new RegExp(escaped, 'gi'), replaceInput.value);
  handleCodeChange();
  refreshFindMatches();
  showToast(`${count} kecocokan diganti.`);
}

// =========================================================
// Project-Wide Search
// =========================================================
function runProjectSearch() {
  const query = projectSearchInput.value.trim();
  searchResultsEl.innerHTML = '';

  if (!query) {
    searchSummaryEl.textContent = 'Ketik kata kunci untuk mencari di semua file proyek.';
    return;
  }

  const results = searchInProject(getActiveProject(), query, searchCaseSensitive);
  const totalHits = results.reduce((sum, r) => sum + r.matches.length, 0);

  if (totalHits === 0) {
    searchSummaryEl.textContent = `Tidak ada hasil untuk "${query}".`;
    return;
  }

  searchSummaryEl.textContent = `${totalHits} hasil di ${results.length} file.`;

  results.forEach((fileResult) => {
    const group = document.createElement('div');
    group.className = 'search-file-group';

    const head = document.createElement('div');
    head.className = 'search-file-head';
    head.textContent = `${fileResult.path} (${fileResult.matches.length})`;
    group.appendChild(head);

    fileResult.matches.slice(0, 30).forEach((hit) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-hit-btn';

      const ln = document.createElement('span');
      ln.className = 'search-hit-line';
      ln.textContent = `:${hit.line}`;

      const txt = document.createElement('span');
      txt.className = 'search-hit-text';
      txt.textContent = hit.text.trim();

      btn.append(ln, txt);
      btn.addEventListener('click', () => {
        openFile(fileResult.path, hit.line);
        if (isTabletOrSmaller()) setSidebarOpen(false);
        if (isMobileViewport()) setMobileView('editor');
      });

      group.appendChild(btn);
    });

    searchResultsEl.appendChild(group);
  });
}

// =========================================================
// Live Preview & Smart Run
// =========================================================
function runLivePreview(clearConsole = false) {
  const project = getActiveProject();
  if (clearConsole) {
    consoleLogs = [];
    unreadConsoleErrors = 0;
    renderConsole();
  }

  const doc = buildPreviewDocument(project, getActiveFile(), settings.theme);
  previewEntryLabel.textContent = doc.entryPath || 'Tidak ada HTML';
  previewIframe.removeAttribute('src');
  previewIframe.srcdoc = doc.html;
}

function scheduleAutoPreview() {
  clearTimeout(autoRunTimer);
  autoRunTimer = setTimeout(() => {
    if (previewOpen || (isMobileViewport() && mobileView === 'preview')) {
      runLivePreview(false);
    }
  }, 420);
}

async function runActiveTarget() {
  const activeFile = getActiveFile();
  const lang = getLanguageInfo(activeFile);

  const openTerminalPanel = () => {
    if (isMobileViewport()) setMobileView('terminal');
    else setDockOpen(true);
    setDockTab('terminal');
  };

  if (lang.runnable === 'js') {
    openTerminalPanel();
    await terminal.execute(`node ${activeFile}`);
    return;
  }

  if (lang.runnable === 'python') {
    openTerminalPanel();
    await terminal.execute(`python ${activeFile}`);
    return;
  }

  if (lang.runnable === 'sql') {
    openTerminalPanel();
    await terminal.execute(`sql ${activeFile}`);
    return;
  }

  if (lang.runnable === 'sh') {
    openTerminalPanel();
    await terminal.execute(`sh ${activeFile}`);
    return;
  }

  if (lang.runnable === 'json') {
    openTerminalPanel();
    await terminal.execute(`json ${activeFile}`);
    return;
  }

  runLivePreview(true);
  if (isMobileViewport()) {
    setMobileView('preview');
  } else if (!previewOpen) {
    setPreviewOpen(true);
  }
  showToast('Live Preview dijalankan.');
}

// =========================================================
// Terminal, Console & Diagnostics Rendering
// =========================================================
function appendTerminalLineContent(container, text) {
  const project = getActiveProject();
  // Detect clickable path:line patterns (e.g. js/main.js:12) referencing existing project files
  const refRe = /([A-Za-z0-9_./-]+\.[A-Za-z0-9]+):(\d+)/g;
  let lastIdx = 0;
  let match;
  let foundAny = false;

  while ((match = refRe.exec(text)) !== null) {
    const candidatePath = normalizePath(match[1]);
    const lineNum = parseInt(match[2], 10);
    if (!fileExists(project, candidatePath)) continue;

    foundAny = true;
    if (match.index > lastIdx) {
      container.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const linkBtn = document.createElement('button');
    linkBtn.type = 'button';
    linkBtn.className = 'term-link';
    linkBtn.textContent = match[0];
    linkBtn.title = `Buka ${candidatePath} baris ${lineNum}`;
    linkBtn.addEventListener('click', () => {
      openFile(candidatePath, lineNum);
      if (isMobileViewport()) setMobileView('editor');
    });
    container.appendChild(linkBtn);
    lastIdx = match.index + match[0].length;
  }

  if (!foundAny) {
    container.textContent = text;
  } else if (lastIdx < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

function renderTerminalSessions() {
  termSessionsListEl.innerHTML = '';
  terminal.sessions.forEach((sess) => {
    const isActive = sess.id === terminal.activeSessionId;
    const wrap = document.createElement('div');
    wrap.className = 'term-session-tab' + (isActive ? ' active' : '');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'term-session-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(isActive));
    btn.textContent = sess.replMode ? `${sess.name} (${sess.replMode})` : sess.name;
    btn.addEventListener('click', () => {
      terminal.switchSession(sess.id);
      terminalInput.focus();
    });
    wrap.appendChild(btn);

    if (terminal.sessions.length > 1) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'term-session-close';
      closeBtn.setAttribute('aria-label', `Tutup ${sess.name}`);
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        terminal.closeSession(sess.id);
      });
      wrap.appendChild(closeBtn);
    }

    termSessionsListEl.appendChild(wrap);
  });

  const repl = terminal.replMode;
  if (repl) {
    termReplBadgeEl.textContent = `${repl.toUpperCase()} REPL`;
    termReplBadgeEl.classList.remove('hidden');
    btnExitRepl.classList.remove('hidden');
  } else {
    termReplBadgeEl.classList.add('hidden');
    btnExitRepl.classList.add('hidden');
  }
}

function renderTerminalSuggestions() {
  const raw = terminalInput.value;
  const list = raw.trim() ? terminal.getLiveSuggestions(raw) : [];
  terminalSuggestionsEl.innerHTML = '';

  if (list.length === 0) {
    terminalSuggestionsEl.classList.add('hidden');
    return;
  }

  terminalSuggestionsEl.classList.remove('hidden');
  list.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'term-suggest-btn';
    btn.textContent = item;
    btn.addEventListener('click', () => {
      const res = terminal.applyAutocomplete(terminalInput.value, item);
      terminalInput.value = res.value;
      renderTerminalSuggestions();
      terminalInput.focus();
    });
    terminalSuggestionsEl.appendChild(btn);
  });
}

function renderTerminal() {
  renderTerminalSessions();
  terminalPromptEl.textContent = terminal.getPromptLabel();
  terminalOutputEl.innerHTML = '';

  const filterText = (terminalFilterInput?.value || '').trim().toLowerCase();
  const visibleLines = filterText
    ? terminal.lines.filter((l) => l.text.toLowerCase().includes(filterText))
    : terminal.lines;

  if (visibleLines.length === 0 && filterText) {
    const empty = document.createElement('div');
    empty.className = 'dock-empty';
    empty.textContent = `Tidak ada baris output yang cocok dengan "${filterText}".`;
    terminalOutputEl.appendChild(empty);
    return;
  }

  visibleLines.forEach((line) => {
    const div = document.createElement('div');
    div.className = `term-line ${line.level}`;
    appendTerminalLineContent(div, line.text);
    terminalOutputEl.appendChild(div);
  });

  terminalOutputEl.scrollTop = terminalOutputEl.scrollHeight;
}

function updateConsoleBadge() {
  if (unreadConsoleErrors > 0) {
    consoleBadgeEl.textContent = unreadConsoleErrors > 99 ? '99+' : String(unreadConsoleErrors);
    consoleBadgeEl.classList.remove('hidden');
  } else {
    consoleBadgeEl.classList.add('hidden');
  }
}

function renderConsole() {
  updateConsoleBadge();
  consoleOutputEl.innerHTML = '';

  if (consoleLogs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'dock-empty';
    empty.textContent = 'Belum ada output console dari Live Preview. Klik Jalankan atau panggil console.log().';
    consoleOutputEl.appendChild(empty);
    return;
  }

  consoleLogs.forEach((entry) => {
    const row = document.createElement('div');
    row.className = `console-row ${entry.type}`;

    const lvl = document.createElement('span');
    lvl.className = 'console-level';
    lvl.textContent = entry.type;

    const msg = document.createElement('span');
    msg.className = 'console-msg';
    msg.textContent = entry.message;

    const time = document.createElement('span');
    time.className = 'console-time';
    time.textContent = formatTime(entry.time);

    row.append(lvl, msg, time);
    consoleOutputEl.appendChild(row);
  });

  consoleOutputEl.scrollTop = consoleOutputEl.scrollHeight;
}

function scheduleDiagnostics() {
  clearTimeout(diagTimer);
  diagTimer = setTimeout(() => {
    problems = analyzeProject(getActiveProject());
    renderProblems();
  }, 300);
}

function renderProblems() {
  const count = problems.length;
  statusProblemsText.textContent = `${count} masalah`;

  if (count > 0) {
    problemsBadgeEl.textContent = String(count);
    problemsBadgeEl.classList.remove('hidden');
  } else {
    problemsBadgeEl.classList.add('hidden');
  }

  problemsListEl.innerHTML = '';
  if (count === 0) {
    const empty = document.createElement('div');
    empty.className = 'dock-empty';
    empty.textContent = 'Tidak ada masalah sintaks atau referensi terdeteksi di proyek ini.';
    problemsListEl.appendChild(empty);
    return;
  }

  problems.forEach((prob) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'problem-row';

    const sev = document.createElement('span');
    sev.className = `problem-sev ${prob.severity}`;
    sev.textContent = prob.severity === 'error' ? 'ERR' : 'WARN';

    const msg = document.createElement('span');
    msg.textContent = prob.message;

    const loc = document.createElement('span');
    loc.className = 'problem-loc';
    loc.textContent = `${prob.path}:${prob.line}`;

    btn.append(sev, msg, loc);
    btn.addEventListener('click', () => {
      openFile(prob.path, prob.line);
      if (isMobileViewport()) setMobileView('editor');
    });

    problemsListEl.appendChild(btn);
  });
}

// =========================================================
// Modals (Accessible Open / Close / Escape / Focus Return)
// =========================================================
function openModal(modalEl, focusEl = null) {
  modalReturnFocus = document.activeElement;
  modalEl.classList.remove('hidden');
  if (focusEl) {
    setTimeout(() => focusEl.focus(), 20);
  }
}

function closeModal(modalEl) {
  modalEl.classList.add('hidden');
  if (modalReturnFocus && typeof modalReturnFocus.focus === 'function') {
    modalReturnFocus.focus();
  }
  modalReturnFocus = null;
}

function closeAllModals() {
  document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((m) => closeModal(m));
}

function showInputDialog({ title, label, placeholder, value = '', hint = '', submitLabel = 'Simpan', onSubmit }) {
  inputModalTitle.textContent = title;
  inputModalLabel.textContent = label;
  inputModalField.placeholder = placeholder || '';
  inputModalField.value = value;
  inputModalHint.textContent = hint;
  inputModalSubmit.textContent = submitLabel;
  inputModalError.classList.add('hidden');
  inputModalError.textContent = '';
  inputModalSubmitHandler = onSubmit;
  openModal(inputModal, inputModalField);
  setTimeout(() => inputModalField.select(), 25);
}

function showConfirmDialog({ title, description, okLabel = 'Hapus', onConfirm }) {
  confirmModalTitle.textContent = title;
  confirmModalDesc.textContent = description;
  confirmModalOk.textContent = okLabel;
  confirmModalOkHandler = onConfirm;
  openModal(confirmModal, confirmModalOk);
}

// =========================================================
// File, Folder & Project CRUD Dialogs
// =========================================================
function promptNewFile(prefix = '') {
  showInputDialog({
    title: 'Buat File Baru',
    label: 'Path atau nama file (mendukung folder otomatis)',
    placeholder: 'contoh: src/app.js, main.py, queries.sql, notes.md',
    value: prefix,
    hint: 'Mendukung .html, .css, .js, .ts, .py, .sql, .json, .md, .svg, .txt, dan lainnya.',
    submitLabel: 'Buat File',
    onSubmit: (raw) => {
      const norm = normalizePath(raw);
      if (!norm) return 'Nama file tidak boleh kosong.';
      const project = getActiveProject();
      if (fileExists(project, norm)) return `File "${norm}" sudah ada.`;
      writeFile(project, norm, getStarterContentForFile(norm));
      openFile(norm);
      renderGitPanel();
      scheduleDiagnostics();
      showToast(`File ${norm} dibuat.`);
      return null;
    }
  });
}

function promptNewFolder(prefix = '') {
  showInputDialog({
    title: 'Buat Folder Baru',
    label: 'Nama folder',
    placeholder: 'contoh: components atau src/utils',
    value: prefix,
    hint: 'Gunakan tanda / untuk membuat subfolder bertingkat.',
    submitLabel: 'Buat Folder',
    onSubmit: (raw) => {
      const norm = normalizePath(raw);
      if (!norm) return 'Nama folder tidak boleh kosong.';
      try {
        createFolder(getActiveProject(), norm);
      } catch (err) {
        return err.message;
      }
      persistNow();
      renderFileTree();
      showToast(`Folder ${norm} dibuat.`);
      return null;
    }
  });
}

function promptRenameNode(oldPath) {
  showInputDialog({
    title: 'Ganti Nama',
    label: 'Nama path baru',
    value: oldPath,
    hint: 'Kamu juga bisa memindahkan lokasi dengan mengubah nama folder di depannya.',
    submitLabel: 'Simpan Nama',
    onSubmit: (raw) => {
      const project = getActiveProject();
      try {
        const res = renameNode(project, oldPath, raw);
        res.renamedFiles.forEach(({ from, to }) => {
          project.openTabs = project.openTabs.map((t) => (t === from ? to : t));
          if (project.activeFile === from) project.activeFile = to;
        });
        persistNow();
        renderFileTree();
        renderOpenTabs();
        renderGitPanel();
        loadActiveFileIntoEditor();
        scheduleDiagnostics();
        showToast(`Nama diubah menjadi ${res.to}.`);
        return null;
      } catch (err) {
        return err.message;
      }
    }
  });
}

function promptDeleteNode(path, type) {
  showConfirmDialog({
    title: type === 'folder' ? 'Hapus Folder' : 'Hapus File',
    description: type === 'folder'
      ? `Hapus folder "${path}" beserta seluruh file di dalamnya? Tindakan ini tidak bisa dibatalkan.`
      : `Hapus file "${path}" secara permanen dari proyek ini?`,
    okLabel: 'Hapus',
    onConfirm: () => {
      const project = getActiveProject();
      const removed = deleteNode(project, path);
      project.openTabs = project.openTabs.filter((t) => !removed.includes(t));
      if (removed.includes(project.activeFile)) {
        project.activeFile = project.openTabs[project.openTabs.length - 1] || Object.keys(project.files)[0] || '';
        if (project.activeFile && !project.openTabs.includes(project.activeFile)) {
          project.openTabs.push(project.activeFile);
        }
      }
      persistNow();
      renderFileTree();
      renderOpenTabs();
      renderGitPanel();
      loadActiveFileIntoEditor();
      scheduleDiagnostics();
      showToast(`"${path}" dihapus.`);
    }
  });
}

function promptRenameProject() {
  const project = getActiveProject();
  showInputDialog({
    title: 'Ganti Nama Proyek',
    label: 'Nama proyek',
    value: project.name,
    hint: 'Nama ini tampil di topbar, Explorer, dan prompt Terminal.',
    submitLabel: 'Simpan',
    onSubmit: (raw) => {
      const trimmed = raw.trim();
      if (!trimmed) return 'Nama proyek tidak boleh kosong.';
      project.name = trimmed;
      project.updatedAt = Date.now();
      persistNow();
      renderFileTree();
      renderProjectsList();
      renderTerminal();
      showToast('Nama proyek diperbarui.');
      return null;
    }
  });
}

function promptNewProject() {
  showInputDialog({
    title: 'Buat Proyek Baru',
    label: 'Nama proyek baru',
    placeholder: 'contoh: Aplikasi Catatan',
    value: `Proyek ${projects.length + 1}`,
    hint: 'Akan dimulai dari template Starter Web Studio dan bisa kamu ubah bebas.',
    submitLabel: 'Buat Proyek',
    onSubmit: (raw) => {
      const name = raw.trim();
      if (!name) return 'Nama proyek tidak boleh kosong.';
      const proj = createProjectFromTemplate(TEMPLATES[0], name);
      projects.unshift(proj);
      switchProject(proj.id);
      showToast(`Proyek "${name}" dibuat.`);
      return null;
    }
  });
}

function promptCreateGithubRepo() {
  if (!githubToken) {
    setGitStatus('Hubungkan Personal Access Token GitHub di bawah terlebih dahulu.', 'error');
    gitTokenInput.focus();
    return;
  }
  const project = getActiveProject();
  showInputDialog({
    title: 'Buat Repo GitHub Baru',
    label: 'Nama repositori baru di akun GitHub kamu',
    placeholder: 'contoh: tugas-web-pertama',
    value: slugify(project.name),
    hint: 'Akan dibuat sebagai repositori publik baru lalu langsung dihubungkan ke proyek ini.',
    submitLabel: 'Buat & Hubungkan',
    onSubmit: async (raw) => {
      const name = raw.trim();
      if (!name) return 'Nama repositori tidak boleh kosong.';
      try {
        setGitStatus(`Membuat repositori "${name}" di GitHub...`, 'info');
        const created = await createGithubRepo({
          name,
          description: `Dibuat dengan Codefy Studio`,
          isPrivate: false,
          token: githubToken
        });
        project.github = {
          owner: created.owner,
          repo: created.repo,
          branch: created.branch,
          baseCommitSha: '',
          snapshot: {}
        };
        persistNow();
        renderGitPanel();
        setGitStatus(`Terhubung ke ${created.owner}/${created.repo}. Isi pesan commit lalu klik Commit & Push.`, 'success');
        showToast(`Repo ${created.owner}/${created.repo} dibuat.`);
        return null;
      } catch (err) {
        return err.message || 'Gagal membuat repositori GitHub.';
      }
    }
  });
}

// =========================================================
// Projects & Templates Rendering
// =========================================================
function switchProject(projectId) {
  activeProjectId = projectId;
  setActiveProjectId(projectId);
  collapsedFolders.clear();
  consoleLogs = [];
  unreadConsoleErrors = 0;

  renderProjectsList();
  renderFileTree();
  renderOpenTabs();
  renderGitPanel();
  loadActiveFileIntoEditor();
  renderConsole();
  terminal.resetForProject();
  scheduleDiagnostics();
  runLivePreview(true);
}

function renderProjectsList() {
  projectListEl.innerHTML = '';

  projects.forEach((proj) => {
    const isActive = proj.id === activeProjectId;
    const item = document.createElement('div');
    item.className = 'project-item' + (isActive ? ' active' : '');

    const top = document.createElement('div');
    top.className = 'project-item-top';

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'project-select-btn';
    selectBtn.textContent = proj.name;
    selectBtn.addEventListener('click', () => {
      switchProject(proj.id);
      if (isTabletOrSmaller()) setSidebarOpen(false);
    });

    top.appendChild(selectBtn);

    if (projects.length > 1) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tree-act-btn danger';
      delBtn.setAttribute('aria-label', `Hapus proyek ${proj.name}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        showConfirmDialog({
          title: 'Hapus Proyek',
          description: `Hapus proyek "${proj.name}" beserta semua filenya secara permanen?`,
          okLabel: 'Hapus Proyek',
          onConfirm: () => {
            projects = projects.filter((p) => p.id !== proj.id);
            if (activeProjectId === proj.id) {
              switchProject(projects[0].id);
            } else {
              persistNow();
              renderProjectsList();
            }
            showToast(`Proyek "${proj.name}" dihapus.`);
          }
        });
      });
      top.appendChild(delBtn);
    }

    const meta = document.createElement('div');
    meta.className = 'project-item-meta';
    const count = Object.keys(proj.files || {}).length;
    const ghSuffix = proj.github?.repo ? ` • ${proj.github.repo}` : '';
    meta.textContent = `${count} file • ${formatDate(proj.updatedAt)}${ghSuffix}`;

    item.append(top, meta);
    projectListEl.appendChild(item);
  });
}

function renderTemplates() {
  templateGridEl.innerHTML = '';
  TEMPLATES.forEach((tpl) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'template-card';

    const tag = document.createElement('span');
    tag.className = 'template-tag';
    tag.textContent = tpl.badge;

    const title = document.createElement('strong');
    title.textContent = tpl.name;

    const desc = document.createElement('span');
    desc.textContent = tpl.description;

    btn.append(tag, title, desc);
    btn.addEventListener('click', () => {
      const created = createProjectFromTemplate(tpl);
      projects.unshift(created);
      closeModal($('templates-modal'));
      switchProject(created.id);
      showToast(`Template "${tpl.name}" siap digunakan.`);
    });

    templateGridEl.appendChild(btn);
  });
}

// =========================================================
// Command Palette / Quick Open
// =========================================================
function getCommandPaletteEntries(rawQuery) {
  const q = rawQuery.trim();
  const isCommandMode = q.startsWith('>');
  const term = (isCommandMode ? q.slice(1) : q).trim().toLowerCase();

  const commands = [
    { kind: 'cmd', label: 'Buat File Baru', meta: 'File', action: () => promptNewFile('') },
    { kind: 'cmd', label: 'Buat Folder Baru', meta: 'Folder', action: () => promptNewFolder('') },
    { kind: 'cmd', label: 'Buka GitHub Source Control (Clone & Push)', meta: 'GitHub', action: () => { setSidebarOpen(true); setSidebarPanel('git'); } },
    { kind: 'cmd', label: 'Bagikan Tautan & Sinkronisasi Cloud', meta: 'Cloud', action: () => openCloudModal() },
    { kind: 'cmd', label: 'Buka atau Tutup Terminal', meta: 'Ctrl+`', action: () => { if (isMobileViewport()) setMobileView('terminal'); else setDockOpen(!dockOpen); setDockTab('terminal'); } },
    { kind: 'cmd', label: 'Nyalakan WebContainer Node.js / npm', meta: 'Runtime', action: () => { if (isMobileViewport()) setMobileView('terminal'); else setDockOpen(true); setDockTab('terminal'); terminal.bootNodeContainer(); } },
    { kind: 'cmd', label: 'Jalankan File Aktif / Preview', meta: 'Ctrl+Enter', action: () => runActiveTarget() },
    { kind: 'cmd', label: 'Rapikan Kode File Aktif', meta: 'Shift+Alt+F', action: () => formatActiveFile() },
    { kind: 'cmd', label: 'Cari & Ganti di File Ini', meta: 'Ctrl+F', action: () => openFindBar() },
    { kind: 'cmd', label: 'Cari Teks di Seluruh Proyek', meta: 'Ctrl+Shift+F', action: () => { setSidebarOpen(true); setSidebarPanel('search'); } },
    { kind: 'cmd', label: 'Ganti Tema Gelap / Terang', meta: 'Tema', action: () => { updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' }); runLivePreview(false); } },
    { kind: 'cmd', label: 'Pilih Template Proyek', meta: 'Template', action: () => openModal($('templates-modal')) },
    { kind: 'cmd', label: 'Ekspor & Cadangkan Proyek', meta: 'Ekspor', action: () => openExportModal() },
    { kind: 'cmd', label: 'Buka Setelan Editor', meta: 'Setelan', action: () => openModal($('settings-modal')) }
  ];

  const files = Object.keys(getActiveProject().files)
    .sort()
    .map((path) => ({
      kind: 'file',
      label: path,
      meta: getLanguageInfo(path).label,
      action: () => {
        openFile(path);
        if (isMobileViewport()) setMobileView('editor');
      }
    }));

  const source = isCommandMode ? commands : [...files, ...commands];
  if (!term) return source;
  return source.filter(
    (item) => item.label.toLowerCase().includes(term) || item.meta.toLowerCase().includes(term)
  );
}

function openPalette(prefill = '') {
  paletteInput.value = prefill;
  paletteSelectedIndex = 0;
  renderPaletteItems();
  openModal(paletteModal, paletteInput);
}

function renderPaletteItems() {
  currentPaletteItems = getCommandPaletteEntries(paletteInput.value);
  if (paletteSelectedIndex >= currentPaletteItems.length) {
    paletteSelectedIndex = Math.max(0, currentPaletteItems.length - 1);
  }
  paletteListEl.innerHTML = '';

  if (currentPaletteItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'dock-empty';
    empty.style.padding = '12px';
    empty.textContent = 'Tidak ada file atau perintah yang cocok.';
    paletteListEl.appendChild(empty);
    return;
  }

  currentPaletteItems.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette-item' + (idx === paletteSelectedIndex ? ' selected' : '');
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === paletteSelectedIndex));

    const label = document.createElement('span');
    label.textContent = item.label;

    const meta = document.createElement('span');
    meta.className = 'palette-meta';
    meta.textContent = item.meta;

    btn.append(label, meta);
    btn.addEventListener('click', () => {
      closeModal(paletteModal);
      item.action();
    });
    paletteListEl.appendChild(btn);
  });
}

// =========================================================
// Format & Export
// =========================================================
function formatActiveFile() {
  const activeFile = getActiveFile();
  if (!activeFile) return;
  const lang = getLanguageInfo(activeFile).id;
  codeInput.value = formatCode(codeInput.value, lang);
  handleCodeChange();
  showToast(`Kode ${getBaseName(activeFile)} dirapikan.`);
}

function openExportModal() {
  const activeFile = getActiveFile();
  $('export-active-desc').textContent = activeFile
    ? `Unduh ${activeFile} ke penyimpanan perangkat.`
    : 'Tidak ada file aktif yang sedang dibuka.';
  $('btn-dl-active').disabled = !activeFile;
  openModal($('export-modal'));
}

// =========================================================
// Drag Resizers (Desktop)
// =========================================================
function setupHorizontalDrag(resizerEl, onDrag) {
  let dragging = false;
  resizerEl.addEventListener('pointerdown', (e) => {
    if (isTabletOrSmaller()) return;
    dragging = true;
    resizerEl.classList.add('dragging');
    resizerEl.setPointerCapture(e.pointerId);
    previewIframe.style.pointerEvents = 'none';
  });

  resizerEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    onDrag(e);
  });

  const end = () => {
    if (!dragging) return;
    dragging = false;
    resizerEl.classList.remove('dragging');
    previewIframe.style.pointerEvents = '';
  };

  resizerEl.addEventListener('pointerup', end);
  resizerEl.addEventListener('pointercancel', end);
}

// =========================================================
// Event Listeners
// =========================================================
function bindEvents() {
  // Topbar actions
  btnToggleSidebar.addEventListener('click', () => setSidebarOpen(!sidebarOpen));
  btnToggleTerminal.addEventListener('click', () => setDockOpen(!dockOpen));
  btnTogglePreview.addEventListener('click', () => setPreviewOpen(!previewOpen));
  btnRunActive.addEventListener('click', () => runActiveTarget());
  $('btn-cloud-top').addEventListener('click', () => openCloudModal());
  $('btn-cloud-rail').addEventListener('click', () => openCloudModal());
  $('btn-projects-cloud').addEventListener('click', () => openCloudModal());
  $('btn-mobile-cloud').addEventListener('click', () => { setSidebarOpen(false); openCloudModal(); });
  $('btn-rename-project').addEventListener('click', () => promptRenameProject());
  $('btn-command-palette').addEventListener('click', () => openPalette(''));
  $('btn-mobile-palette').addEventListener('click', () => openPalette(''));
  btnThemeQuick.addEventListener('click', () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
    runLivePreview(false);
  });

  // Activity bar & sidebar sheet tabs
  document.querySelectorAll('.activity-btn[data-panel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const panel = btn.dataset.panel;
      if (sidebarOpen && sidebarPanel === panel) {
        setSidebarOpen(false);
      } else {
        sidebarOpen = true;
        setSidebarPanel(panel);
        syncLayoutUI();
      }
    });
  });

  document.querySelectorAll('.sheet-tab[data-panel]').forEach((btn) => {
    btn.addEventListener('click', () => setSidebarPanel(btn.dataset.panel));
  });

  $('btn-close-sidebar-mobile').addEventListener('click', () => setSidebarOpen(false));
  sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));

  // Explorer CRUD
  $('btn-new-file').addEventListener('click', () => promptNewFile(''));
  $('btn-new-folder').addEventListener('click', () => promptNewFolder(''));
  $('btn-empty-new-file').addEventListener('click', () => promptNewFile(''));
  $('btn-empty-open-explorer').addEventListener('click', () => {
    setSidebarOpen(true);
    setSidebarPanel('explorer');
  });

  $('btn-upload-files').addEventListener('click', () => $('upload-file-input').click());
  $('upload-file-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const project = getActiveProject();
    let lastPath = '';
    for (const f of files) {
      const text = await f.text();
      lastPath = writeFile(project, f.name, text);
    }
    e.target.value = '';
    if (lastPath) openFile(lastPath);
    renderGitPanel();
    scheduleDiagnostics();
    showToast(`${files.length} file berhasil diunggah.`);
  });

  // Sidebar mobile utility buttons & Activity Bar modals
  $('btn-templates').addEventListener('click', () => openModal($('templates-modal')));
  $('btn-mobile-templates').addEventListener('click', () => { setSidebarOpen(false); openModal($('templates-modal')); });
  $('btn-export').addEventListener('click', () => openExportModal());
  $('btn-mobile-export').addEventListener('click', () => { setSidebarOpen(false); openExportModal(); });
  $('btn-settings').addEventListener('click', () => openModal($('settings-modal')));
  $('btn-mobile-settings').addEventListener('click', () => { setSidebarOpen(false); openModal($('settings-modal')); });

  // Search panel
  projectSearchInput.addEventListener('input', () => runProjectSearch());
  btnSearchCase.addEventListener('click', () => {
    searchCaseSensitive = !searchCaseSensitive;
    btnSearchCase.setAttribute('aria-pressed', String(searchCaseSensitive));
    runProjectSearch();
  });

  // GitHub Source Control handlers
  gitCloneForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const repo = gitCloneUrlInput.value.trim();
    const branch = gitCloneBranchInput.value.trim();
    if (!repo) return;
    await executeCloneGithubRepo(repo, branch);
  });

  $('btn-git-create-repo').addEventListener('click', () => promptCreateGithubRepo());

  $('btn-git-push').addEventListener('click', async () => {
    const msg = gitCommitMsgInput.value.trim();
    if (!msg) {
      setGitStatus('Isi pesan commit terlebih dahulu.', 'error');
      gitCommitMsgInput.focus();
      return;
    }
    try {
      const res = await commitAndPushGithub(getActiveProject(), msg, githubToken, (m) => setGitStatus(m, 'info'));
      gitCommitMsgInput.value = '';
      persistNow();
      renderGitPanel();
      setGitStatus(`Berhasil push commit ${res.sha} ke GitHub.`, 'success');
      showToast(`Commit ${res.sha} berhasil di-push.`);
    } catch (err) {
      setGitStatus(err.message || 'Gagal push ke GitHub.', 'error');
    }
  });

  $('btn-git-connect').addEventListener('click', async () => {
    const token = gitTokenInput.value.trim();
    if (!token) {
      setGitStatus('Tempel Personal Access Token GitHub terlebih dahulu.', 'error');
      return;
    }
    setGitStatus('Memverifikasi token GitHub...', 'info');
    try {
      const user = await fetchGithubUser(token);
      githubToken = token;
      githubUser = user;
      saveGithubToken(token);
      gitTokenInput.value = '';
      renderGitPanel();
      setGitStatus(`Terhubung ke akun @${user.login}.`, 'success');
      showToast(`Terhubung ke GitHub (@${user.login}).`);
    } catch (err) {
      setGitStatus(err.message || 'Token tidak valid.', 'error');
    }
  });

  $('btn-git-disconnect').addEventListener('click', () => {
    githubToken = '';
    githubUser = null;
    saveGithubToken('');
    gitUserReposEl.innerHTML = '';
    renderGitPanel();
    setGitStatus('Token GitHub diputus dari perangkat ini.', 'info');
  });

  $('btn-git-list-repos').addEventListener('click', async () => {
    setGitStatus('Memuat daftar repositori akun kamu...', 'info');
    gitUserReposEl.innerHTML = '';
    try {
      const repos = await listUserRepos(githubToken);
      if (!repos || repos.length === 0) {
        setGitStatus('Tidak ada repositori ditemukan di akun ini.', 'info');
        return;
      }
      setGitStatus(`${repos.length} repositori dimuat. Klik untuk clone.`, 'success');
      repos.forEach((r) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'git-repo-row';

        const name = document.createElement('span');
        name.className = 'git-diff-path';
        name.textContent = r.full_name;

        const vis = document.createElement('span');
        vis.className = 'lang-tag';
        vis.textContent = r.private ? 'PRV' : 'PUB';

        btn.append(name, vis);
        btn.addEventListener('click', () => executeCloneGithubRepo(r.full_name, r.default_branch));
        gitUserReposEl.appendChild(btn);
      });
    } catch (err) {
      setGitStatus(err.message || 'Gagal memuat daftar repo.', 'error');
    }
  });

  // Cloud Sync & Instant Share handlers
  $('btn-generate-share').addEventListener('click', async () => {
    shareUrlMsg.classList.remove('hidden');
    shareUrlMsg.textContent = 'Membuat tautan terkompresi...';
    try {
      const url = await encodeProjectToShareUrl(getActiveProject());
      shareUrlOutput.value = url;
      shareUrlOutput.classList.remove('hidden');
      const copied = await copyText(url);
      shareUrlMsg.textContent = copied
        ? 'Tautan disalin ke clipboard. Kirim tautan ini untuk membuka proyek di perangkat lain.'
        : 'Tautan siap. Salin teks dari kolom di atas.';
      showToast('Tautan proyek dibuat.');
    } catch (err) {
      shareUrlOutput.classList.add('hidden');
      shareUrlMsg.textContent = err.message;
    }
  });

  $('btn-save-cloud-cfg').addEventListener('click', () => {
    const cfg = saveCloudConfig({ url: cloudUrlInput.value, anonKey: cloudKeyInput.value });
    if (cfg.url && cfg.anonKey) {
      cloudConfigDetails.open = false;
      setCloudStatus('Konfigurasi Supabase disimpan. Silakan masuk atau daftar akun.', 'success');
    } else {
      setCloudStatus('URL dan Anon Key Supabase harus diisi keduanya.', 'error');
    }
  });

  cloudAuthForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setCloudStatus('Masuk ke akun Cloud...', 'info');
    try {
      const session = await cloudSignIn(cloudEmailInput.value, cloudPassInput.value);
      cloudPassInput.value = '';
      renderCloudModalState();
      setCloudStatus(`Masuk sebagai ${session.user.email}.`, 'success');
      await refreshCloudProjectsList();
    } catch (err) {
      setCloudStatus(err.message || 'Gagal masuk.', 'error');
    }
  });

  $('btn-cloud-signup').addEventListener('click', async () => {
    if (!cloudEmailInput.value.trim() || cloudPassInput.value.length < 6) {
      setCloudStatus('Masukkan email valid dan kata sandi minimal 6 karakter.', 'error');
      return;
    }
    setCloudStatus('Mendaftarkan akun baru...', 'info');
    try {
      const res = await cloudSignUp(cloudEmailInput.value, cloudPassInput.value);
      cloudPassInput.value = '';
      if (res.needsConfirmation) {
        setCloudStatus('Pendaftaran berhasil. Cek email untuk konfirmasi lalu klik Masuk.', 'success');
      } else {
        renderCloudModalState();
        setCloudStatus('Akun dibuat dan langsung masuk.', 'success');
      }
    } catch (err) {
      setCloudStatus(err.message || 'Gagal mendaftar.', 'error');
    }
  });

  $('btn-cloud-signout').addEventListener('click', async () => {
    await cloudSignOut();
    cloudProjectListEl.innerHTML = '';
    renderCloudModalState();
    setCloudStatus('Berhasil keluar dari akun Cloud.', 'info');
  });

  $('btn-cloud-save').addEventListener('click', async () => {
    setCloudStatus('Menyimpan proyek aktif ke Cloud...', 'info');
    try {
      await cloudSaveProject(getActiveProject());
      setCloudStatus('Proyek berhasil disimpan ke Cloud.', 'success');
      showToast('Tersimpan di Cloud.');
      await refreshCloudProjectsList();
    } catch (err) {
      setCloudStatus(err.message || 'Gagal menyimpan ke Cloud.', 'error');
    }
  });

  $('btn-cloud-refresh').addEventListener('click', () => refreshCloudProjectsList());

  // Projects panel
  $('btn-new-project').addEventListener('click', () => promptNewProject());
  $('btn-import-json').addEventListener('click', () => $('import-file-input').click());
  $('import-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const imported = normalizeProject(parsed);
      if (!imported || Object.keys(imported.files).length === 0) {
        throw new Error('Format proyek tidak valid.');
      }
      imported.id = generateId();
      projects.unshift(imported);
      switchProject(imported.id);
      showToast(`Proyek "${imported.name}" berhasil di-import.`);
    } catch {
      showToast('Gagal membaca file cadangan JSON.');
    }
    e.target.value = '';
  });

  // Editor events
  codeInput.addEventListener('input', () => handleCodeChange(false));
  codeInput.addEventListener('scroll', syncEditorScroll);
  codeInput.addEventListener('click', updateCursorPosition);
  codeInput.addEventListener('keyup', updateCursorPosition);

  btnUndo.addEventListener('click', () => performUndo());
  btnRedo.addEventListener('click', () => performRedo());

  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ', 0);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
      e.preventDefault();
      toggleLineComment();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) performRedo();
      else performUndo();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      performRedo();
      return;
    }

    if (e.key === 'Enter') {
      const pos = codeInput.selectionStart;
      const val = codeInput.value;
      const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
      const lineBefore = val.slice(lineStart, pos);
      const indentMatch = lineBefore.match(/^[\t ]*/);
      let indent = indentMatch ? indentMatch[0] : '';
      if (/[{\[(:\>]$/.test(lineBefore.trimEnd())) {
        indent += '  ';
      }
      if (indent) {
        e.preventDefault();
        insertAtCursor('\n' + indent, 0);
      }
      return;
    }

    if (settings.autoClose && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const pairs = { '(': '()', '{': '{}', '[': '[]', '"': '""', "'": "''", '`': '``' };
      if (pairs[e.key]) {
        e.preventDefault();
        insertAtCursor(pairs[e.key], -1);
      }
    }
  });

  // Editor toolbar buttons
  $('btn-find-toggle').addEventListener('click', () => {
    if (findBar.classList.contains('hidden')) openFindBar();
    else closeFindBar();
  });
  $('btn-format').addEventListener('click', () => formatActiveFile());
  $('btn-copy-code').addEventListener('click', async () => {
    if (!getActiveFile()) return;
    const ok = await copyText(codeInput.value);
    if (!ok) {
      codeInput.select();
      document.execCommand('copy');
    }
    showToast('Kode disalin ke clipboard.');
  });

  // Find & Replace events
  findInput.addEventListener('input', () => refreshFindMatches());
  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      navigateFind(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      closeFindBar();
    }
  });
  $('btn-find-prev').addEventListener('click', () => navigateFind(-1));
  $('btn-find-next').addEventListener('click', () => navigateFind(1));
  $('btn-find-close').addEventListener('click', () => closeFindBar());
  $('btn-replace-one').addEventListener('click', () => replaceCurrentMatch());
  $('btn-replace-all').addEventListener('click', () => replaceAllMatches());

  // Symbol bar
  symbolBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.sym-btn');
    if (!btn) return;
    if (btn.dataset.action === 'tab') {
      insertAtCursor('  ', 0);
    } else if (btn.dataset.action === 'comment') {
      toggleLineComment();
    } else if (btn.dataset.insert) {
      insertAtCursor(btn.dataset.insert, parseInt(btn.dataset.cursor || '0', 10));
    }
  });

  // Bottom dock tabs & actions
  document.querySelectorAll('.panel-tab').forEach((btn) => {
    btn.addEventListener('click', () => setDockTab(btn.dataset.dock));
  });
  $('btn-close-dock').addEventListener('click', () => setDockOpen(false));
  btnDockMaximize.addEventListener('click', () => {
    const isMax = bottomPanel.classList.toggle('maximized');
    btnDockMaximize.setAttribute('aria-pressed', String(isMax));
  });
  $('btn-new-terminal').addEventListener('click', () => {
    terminal.createSession();
    terminalInput.focus();
  });
  btnExitRepl.addEventListener('click', () => {
    terminal.exitRepl();
    renderTerminalSuggestions();
    terminalInput.focus();
  });
  $('btn-term-search-toggle').addEventListener('click', () => {
    const hidden = termFilterBar.classList.toggle('hidden');
    if (!hidden) {
      terminalFilterInput.focus();
    } else {
      terminalFilterInput.value = '';
      renderTerminal();
    }
  });
  $('btn-term-filter-close').addEventListener('click', () => {
    termFilterBar.classList.add('hidden');
    terminalFilterInput.value = '';
    renderTerminal();
    terminalInput.focus();
  });
  terminalFilterInput.addEventListener('input', () => renderTerminal());
  $('btn-term-copy').addEventListener('click', async () => {
    const text = terminal.lines.map((l) => l.text).join('\n');
    if (!text) {
      showToast('Output terminal masih kosong.');
      return;
    }
    await copyText(text);
    showToast('Output terminal disalin.');
  });
  $('btn-clear-dock').addEventListener('click', () => {
    if (activeDock === 'terminal') {
      terminal.clear();
    } else if (activeDock === 'console') {
      consoleLogs = [];
      unreadConsoleErrors = 0;
      renderConsole();
    } else {
      scheduleDiagnostics();
      showToast('Pemeriksaan masalah diperbarui.');
    }
  });

  // Terminal form, live suggestions & shortcuts
  terminalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cmd = terminalInput.value;
    terminalInput.value = '';
    renderTerminalSuggestions();
    await terminal.execute(cmd);
    terminalInput.focus();
  });

  terminalInput.addEventListener('input', () => renderTerminalSuggestions());

  terminalInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      terminal.clear();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && terminalInput.selectionStart === terminalInput.selectionEnd) {
      e.preventDefault();
      if (terminal.replMode) {
        terminal.exitRepl();
      } else if (terminalInput.value) {
        terminal.getActiveSession().print(`${terminal.getPromptLabel()} ${terminalInput.value}^C`, 'muted');
        terminalInput.value = '';
      }
      renderTerminalSuggestions();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (terminal.history.length === 0) return;
      terminal.historyIndex = Math.max(0, terminal.historyIndex - 1);
      terminalInput.value = terminal.history[terminal.historyIndex] || '';
      renderTerminalSuggestions();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (terminal.history.length === 0) return;
      terminal.historyIndex = Math.min(terminal.history.length, terminal.historyIndex + 1);
      terminalInput.value = terminal.history[terminal.historyIndex] || '';
      renderTerminalSuggestions();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const res = terminal.applyAutocomplete(terminalInput.value);
      terminalInput.value = res.value;
      renderTerminalSuggestions();
      if (res.suggestions.length > 1) {
        terminal.getActiveSession().print(res.suggestions.join('   '), 'muted');
      }
    }
  });

  $('terminal-shortcuts').addEventListener('click', async (e) => {
    const btn = e.target.closest('.term-chip');
    if (!btn) return;
    if (btn.dataset.cmd) {
      await terminal.execute(btn.dataset.cmd);
    } else if (btn.dataset.fill) {
      terminalInput.value = btn.dataset.fill;
      renderTerminalSuggestions();
      terminalInput.focus();
    } else if (btn.dataset.insert) {
      terminalInput.value += btn.dataset.insert;
      renderTerminalSuggestions();
      terminalInput.focus();
    } else if (btn.dataset.action === 'hist-up') {
      if (terminal.history.length > 0) {
        terminal.historyIndex = Math.max(0, terminal.historyIndex - 1);
        terminalInput.value = terminal.history[terminal.historyIndex] || '';
        renderTerminalSuggestions();
        terminalInput.focus();
      }
    } else if (btn.dataset.action === 'tab-complete') {
      const res = terminal.applyAutocomplete(terminalInput.value);
      terminalInput.value = res.value;
      renderTerminalSuggestions();
      if (res.suggestions.length > 1) terminal.getActiveSession().print(res.suggestions.join('   '), 'muted');
      terminalInput.focus();
    }
  });

  // Console live eval form
  consoleEvalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const expr = consoleEvalInput.value.trim();
    if (!expr) return;
    consoleEvalInput.value = '';
    consoleLogs.push({ type: 'log', message: `> ${expr}`, time: Date.now() });
    renderConsole();
    try {
      previewIframe.contentWindow?.postMessage({ source: 'codingtanpapc-eval', code: expr }, '*');
    } catch {
      consoleLogs.push({ type: 'error', message: 'Preview belum aktif untuk evaluasi JS.', time: Date.now() });
      renderConsole();
    }
  });

  // Preview controls
  btnAutoRun.addEventListener('click', () => {
    updateSettings({ autoRun: !settings.autoRun });
    showToast(settings.autoRun ? 'Auto-reload aktif.' : 'Auto-reload dimatikan.');
  });
  $('btn-reload-preview').addEventListener('click', () => {
    runLivePreview(true);
    showToast('Live Preview dimuat ulang.');
  });
  $('btn-open-tab').addEventListener('click', () => {
    const doc = buildPreviewDocument(getActiveProject(), getActiveFile(), settings.theme);
    if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
    lastBlobUrl = URL.createObjectURL(new Blob([doc.html], { type: 'text/html' }));
    window.open(lastBlobUrl, '_blank', 'noopener');
  });

  document.querySelectorAll('.vp-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.vp-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      iframeFrame.setAttribute('data-vp', btn.dataset.vp);
    });
  });

  // Status bar triggers
  $('status-git-btn').addEventListener('click', () => {
    setSidebarOpen(true);
    setSidebarPanel('git');
  });
  $('status-problems-btn').addEventListener('click', () => {
    setDockOpen(true);
    setDockTab('problems');
  });
  $('status-terminal-btn').addEventListener('click', () => {
    setDockOpen(!dockOpen);
    if (dockOpen) setDockTab('terminal');
  });

  // Mobile bottom nav
  document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMobileView(btn.dataset.mobileView));
  });

  // Modal close buttons & backdrop clicks
  document.querySelectorAll('.modal-close').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.close);
      if (target) closeModal(target);
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  // Input & Confirm modal handlers (supports sync or async validation)
  inputModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!inputModalSubmitHandler) return;
    inputModalSubmit.disabled = true;
    try {
      const errMsg = await inputModalSubmitHandler(inputModalField.value);
      if (errMsg) {
        inputModalError.textContent = errMsg;
        inputModalError.classList.remove('hidden');
        inputModalField.focus();
      } else {
        closeModal(inputModal);
      }
    } finally {
      inputModalSubmit.disabled = false;
    }
  });

  confirmModalOk.addEventListener('click', () => {
    const fn = confirmModalOkHandler;
    closeModal(confirmModal);
    if (fn) fn();
  });

  // Command palette input & arrow keys
  paletteInput.addEventListener('input', () => {
    paletteSelectedIndex = 0;
    renderPaletteItems();
  });
  paletteInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      paletteSelectedIndex = Math.min(currentPaletteItems.length - 1, paletteSelectedIndex + 1);
      renderPaletteItems();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      paletteSelectedIndex = Math.max(0, paletteSelectedIndex - 1);
      renderPaletteItems();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = currentPaletteItems[paletteSelectedIndex];
      if (item) {
        closeModal(paletteModal);
        item.action();
      }
    }
  });

  // Export actions
  $('btn-dl-active').addEventListener('click', () => {
    const activeFile = getActiveFile();
    if (!activeFile) return;
    triggerDownload(getBaseName(activeFile), readFile(getActiveProject(), activeFile) || '');
    closeModal($('export-modal'));
    showToast(`File ${getBaseName(activeFile)} diunduh.`);
  });

  $('btn-dl-bundle').addEventListener('click', () => {
    const project = getActiveProject();
    const entry = pickPreviewEntry(project, getActiveFile());
    if (entry.mode !== 'html') {
      showToast('Tidak ada file HTML di proyek ini untuk digabung.');
      return;
    }
    const bundled = buildBundledHtml(project, entry.path, { includeConsoleBridge: false });
    triggerDownload(`${slugify(project.name)}.html`, bundled, 'text/html;charset=utf-8');
    closeModal($('export-modal'));
    showToast('File HTML gabungan diunduh.');
  });

  $('btn-dl-json').addEventListener('click', () => {
    const project = getActiveProject();
    triggerDownload(`${slugify(project.name)}-backup.json`, JSON.stringify(project, null, 2), 'application/json');
    closeModal($('export-modal'));
    showToast('Cadangan proyek JSON diunduh.');
  });

  // Settings actions
  settingTheme.addEventListener('change', (e) => {
    updateSettings({ theme: e.target.value });
    runLivePreview(false);
  });
  $('btn-font-dec').addEventListener('click', () => updateSettings({ fontSize: Math.max(11, settings.fontSize - 1) }));
  $('btn-font-inc').addEventListener('click', () => updateSettings({ fontSize: Math.min(22, settings.fontSize + 1) }));
  settingWrap.addEventListener('change', (e) => updateSettings({ wordWrap: e.target.checked }));
  settingAutoClose.addEventListener('change', (e) => updateSettings({ autoClose: e.target.checked }));
  settingSymbolBar.addEventListener('change', (e) => updateSettings({ symbolBar: e.target.checked }));

  // Console postMessage from preview iframe
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.source !== 'codingtanpapc-console') return;
    consoleLogs.push({
      type: data.type || 'log',
      message: data.message || '',
      time: Date.now()
    });
    if (consoleLogs.length > 250) consoleLogs.shift();
    if (data.type === 'error' && activeDock !== 'console') {
      unreadConsoleErrors++;
    }
    renderConsole();
  });

  // Global keyboard shortcuts (VS Code style)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.querySelector('.modal-backdrop:not(.hidden)')) {
        closeAllModals();
        return;
      }
      if (!findBar.classList.contains('hidden')) {
        closeFindBar();
        return;
      }
      if (isTabletOrSmaller() && sidebarOpen) {
        setSidebarOpen(false);
      }
      return;
    }

    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;

    if (e.key.toLowerCase() === 'p') {
      e.preventDefault();
      openPalette(e.shiftKey ? '>' : '');
    } else if (e.key.toLowerCase() === 'b') {
      e.preventDefault();
      setSidebarOpen(!sidebarOpen);
    } else if (e.key === '`') {
      e.preventDefault();
      if (isMobileViewport()) setMobileView(mobileView === 'terminal' ? 'editor' : 'terminal');
      else setDockOpen(!dockOpen);
    } else if (e.key.toLowerCase() === 'f' && e.shiftKey) {
      e.preventDefault();
      setSidebarOpen(true);
      setSidebarPanel('search');
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openFindBar();
    } else if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      persistNow();
      showToast('Semua perubahan disimpan.');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runActiveTarget();
    } else if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      formatActiveFile();
    }
  });

  // Drag resizers
  setupHorizontalDrag($('sidebar-resizer'), (e) => {
    const nextW = Math.max(190, Math.min(420, e.clientX - 48));
    sidebar.style.width = `${nextW}px`;
  });

  setupHorizontalDrag(previewResizer, (e) => {
    const rect = $('editor-and-preview').getBoundingClientRect();
    const nextW = Math.max(260, Math.min(rect.width - 280, rect.right - e.clientX));
    previewPane.style.width = `${nextW}px`;
  });

  let draggingDock = false;
  panelResizer.addEventListener('pointerdown', (e) => {
    if (isMobileViewport()) return;
    draggingDock = true;
    panelResizer.classList.add('dragging');
    panelResizer.setPointerCapture(e.pointerId);
    previewIframe.style.pointerEvents = 'none';
  });
  panelResizer.addEventListener('pointermove', (e) => {
    if (!draggingDock) return;
    const rect = $('editor-column').getBoundingClientRect();
    const nextH = Math.max(130, Math.min(rect.height - 160, rect.bottom - e.clientY));
    bottomPanel.style.height = `${nextH}px`;
  });
  const endDockDrag = () => {
    if (!draggingDock) return;
    draggingDock = false;
    panelResizer.classList.remove('dragging');
    previewIframe.style.pointerEvents = '';
  };
  panelResizer.addEventListener('pointerup', endDockDrag);
  panelResizer.addEventListener('pointercancel', endDockDrag);

  window.addEventListener('resize', () => {
    if (!isMobileViewport() && mobileView !== 'editor') {
      mobileView = 'editor';
    }
    syncLayoutUI();
  });
}

// =========================================================
// Initialize
// =========================================================
async function init() {
  bindEvents();
  applySettings();
  renderTemplates();
  renderProjectsList();
  renderFileTree();
  renderOpenTabs();
  renderGitPanel();
  loadActiveFileIntoEditor();
  terminal.resetForProject();
  renderConsole();
  scheduleDiagnostics();
  setSidebarPanel('explorer');
  setDockTab('terminal');
  syncLayoutUI();
  runLivePreview(true);

  if (githubToken) {
    fetchGithubUser(githubToken)
      .then((u) => {
        githubUser = u;
        renderGitPanel();
      })
      .catch(() => {});
  }

  await checkIncomingShareHash();

  if ('serviceWorker' in navigator && /^https?:/.test(window.location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
