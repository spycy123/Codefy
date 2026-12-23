import {
  normalizePath,
  getParentDir,
  getBaseName,
  fileExists,
  folderExists,
  readFile,
  writeFile,
  createFolder,
  deleteNode,
  renameNode,
  copyFile,
  listDir,
  buildTree,
  searchInProject
} from './vfs.js';
import { getLanguageInfo } from './languages.js';
import { formatCode } from './formatter.js';
import { parseShellCommand, resolveStageTokens, expandEnvVars } from './shell-parser.js';
import { runSandboxedJs, createJsReplSession } from './js-runtime.js';
import { runSqlScript, createSqlReplSession } from './sql-runner.js';
import {
  isWebContainerSupported,
  getWebContainerInstance,
  runInWebContainer,
  bootWebContainer
} from './webcontainer.js';
import { computeGitChanges } from './github.js';

const HISTORY_STORAGE_KEY = '__codefy_term_history_v1';

export const KNOWN_COMMANDS = [
  'help', 'clear', 'pwd', 'ls', 'll', 'cd', 'tree', 'mkdir', 'touch',
  'cat', 'head', 'tail', 'wc', 'rm', 'mv', 'cp', 'echo', 'stat', 'du',
  'diff', 'grep', 'find', 'sort', 'uniq', 'cut', 'tr', 'sed', 'nl', 'rev',
  'code', 'format', 'run', 'preview', 'node', 'ts', 'npm', 'npx', 'yarn', 'pnpm', 'jsh',
  'python', 'py', 'pip', 'sql', 'sqlite', 'json', 'sh', 'bash',
  'curl', 'sha256', 'base64', 'calc', 'export', 'unset', 'env',
  'alias', 'unalias', 'which', 'git', 'runtime', 'history', 'date',
  'whoami', 'uname'
];

let pyodideInstance = null;
let pyodideLoadingPromise = null;

function loadSharedHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(-150);
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

function saveSharedHistory(list) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(-150)));
  } catch {
    // Ignore storage errors
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function simpleLineDiff(textA, textB) {
  const a = String(textA || '').split('\n');
  const b = String(textB || '').split('\n');
  const max = Math.max(a.length, b.length);
  const out = [];
  let diffs = 0;

  for (let i = 0; i < max; i++) {
    const la = a[i];
    const lb = b[i];
    if (la === lb) continue;
    diffs++;
    if (la !== undefined) out.push({ text: `- ${String(i + 1).padStart(3, ' ')} | ${la}`, level: 'error' });
    if (lb !== undefined) out.push({ text: `+ ${String(i + 1).padStart(3, ' ')} | ${lb}`, level: 'success' });
  }
  return { diffs, lines: out };
}

function queryJsonPath(obj, dotPath) {
  if (!dotPath) return obj;
  const parts = dotPath.replace(/^\./, '').split('.');
  let cur = obj;
  for (const seg of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[seg];
  }
  return cur;
}

async function computeSha256(text) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API tidak tersedia di lingkungan ini.');
  }
  const data = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function ensurePyodide(print) {
  if (pyodideInstance) return pyodideInstance;
  if (pyodideLoadingPromise) return pyodideLoadingPromise;

  print('Memuat runtime Python 3 (Pyodide WebAssembly)... mohon tunggu sebentar.', 'info');
  pyodideLoadingPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-pyodide-loader]');
    const onLoad = async () => {
      try {
        if (typeof window.loadPyodide !== 'function') {
          throw new Error('Loader Pyodide tidak tersedia.');
        }
        pyodideInstance = await window.loadPyodide({
          indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
        });
        resolve(pyodideInstance);
      } catch (err) {
        pyodideLoadingPromise = null;
        reject(err);
      }
    };

    if (existing && typeof window.loadPyodide === 'function') {
      onLoad();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
    script.async = true;
    script.dataset.pyodideLoader = '1';
    script.onload = onLoad;
    script.onerror = () => {
      pyodideLoadingPromise = null;
      reject(new Error('Gagal mengunduh runtime Python. Periksa koneksi internet kamu.'));
    };
    document.head.appendChild(script);
  });

  return pyodideLoadingPromise;
}

function syncProjectToPyodide(pyodide, project, cwd) {
  const root = '/workspace';
  try { pyodide.FS.mkdir(root); } catch {}
  for (const [fPath, content] of Object.entries(project.files || {})) {
    const parts = fPath.split('/');
    parts.pop();
    let cur = root;
    for (const p of parts) {
      cur += '/' + p;
      try { pyodide.FS.mkdir(cur); } catch {}
    }
    pyodide.FS.writeFile(`${root}/${fPath}`, content);
  }
  const workDir = cwd ? `${root}/${cwd}` : root;
  try { pyodide.FS.chdir(workDir); } catch { pyodide.FS.chdir(root); }
}

// =========================================================
// Single Terminal Session
// =========================================================
export class TerminalSession {
  constructor(id, name, manager) {
    this.id = id;
    this.name = name;
    this.manager = manager;
    this.cwd = '';
    this.lines = [];
    this.isRunning = false;
    this.env = {
      USER: 'developer',
      SHELL: '/bin/codefy-sh',
      LANG: 'id_ID.UTF-8',
      '?': '0'
    };
    this.aliases = {
      ll: 'ls -l',
      la: 'ls -la',
      '..': 'cd ..',
      cls: 'clear'
    };

    // Active interactive REPL state: null | 'js' | 'python' | 'sql'
    this.replMode = null;
    this.jsRepl = null;
    this.sqlRepl = null;
    this.pyReplNamespace = null;
  }

  get hooks() {
    return this.manager.hooks;
  }

  getPromptLabel() {
    if (this.replMode === 'js') return 'node >';
    if (this.replMode === 'python') return 'py >>>';
    if (this.replMode === 'sql') return 'sql >';
    const proj = this.hooks.getProject();
    const slug = (proj?.name || 'workspace')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workspace';
    return this.cwd ? `~/${slug}/${this.cwd} $` : `~/${slug} $`;
  }

  print(text, level = 'stdout') {
    this.lines.push({ text: String(text), level });
    if (this.lines.length > 600) {
      this.lines = this.lines.slice(-600);
    }
    this.hooks.onOutput();
  }

  clear() {
    this.lines = [];
    this.hooks.onOutput();
  }

  exitRepl(silent = false) {
    if (!this.replMode) return;
    const prev = this.replMode;
    if (this.jsRepl) {
      this.jsRepl.destroy();
      this.jsRepl = null;
    }
    if (this.sqlRepl) {
      this.sqlRepl.close();
      this.sqlRepl = null;
    }
    this.pyReplNamespace = null;
    this.replMode = null;
    if (!silent) {
      this.print(`Keluar dari mode ${prev.toUpperCase()} REPL.`, 'info');
    }
    this.hooks.onOutput();
  }

  destroy() {
    this.exitRepl(true);
  }

  resetForProject(silent = false) {
    this.exitRepl(true);
    this.cwd = '';
    const proj = this.hooks.getProject();
    const wcNote = isWebContainerSupported()
      ? 'WebContainer Node.js/npm aktif.'
      : 'Shell VFS + Pipe + JS/TS + Python + SQLite siap.';
    this.lines = [
      {
        text: `${this.name} aktif di "${proj?.name || 'Workspace'}". ${wcNote} Ketik "help" untuk panduan.`,
        level: 'info'
      }
    ];
    if (!silent) {
      this.hooks.onOutput();
    }
  }

  getLiveSuggestions(rawInput) {
    if (this.replMode) {
      if (this.replMode === 'sql') return ['.tables', '.schema', 'SELECT ', 'CREATE TABLE ', '.exit'];
      if (this.replMode === 'python') return ['print()', 'len()', 'import math', 'exit()'];
      return ['console.log()', 'Math.', 'JSON.stringify()', '.exit'];
    }

    const project = this.hooks.getProject();
    const text = String(rawInput || '');
    const trimmed = text.trimStart();
    if (!trimmed) return [];

    // Find active segment after last |, ;, &&, ||
    const sepMatch = trimmed.match(/^(.*?(?:\|\||&&|\||;)\s*)([^|;&]*)$/);
    const seg = sepMatch ? sepMatch[2] : trimmed;
    const parts = seg.split(/\s+/);

    if (parts.length === 1 && !text.endsWith(' ')) {
      const prefix = parts[0].toLowerCase();
      const allCmds = [...new Set([...KNOWN_COMMANDS, ...Object.keys(this.aliases)])].sort();
      return allCmds.filter((c) => c.startsWith(prefix)).slice(0, 8);
    }

    const lastPart = text.endsWith(' ') ? '' : parts[parts.length - 1];
    if (lastPart.startsWith('-')) return [];
    const slashIdx = lastPart.lastIndexOf('/');
    const dirPart = slashIdx === -1 ? '' : lastPart.slice(0, slashIdx);
    const namePrefix = slashIdx === -1 ? lastPart : lastPart.slice(slashIdx + 1);
    const lookupDir = normalizePath(dirPart || '.', this.cwd);
    const entries = listDir(project, lookupDir);
    return entries
      .filter((e) => e.name.toLowerCase().startsWith(namePrefix.toLowerCase()))
      .slice(0, 8)
      .map((m) => (dirPart ? `${dirPart}/${m.name}` : m.name) + (m.type === 'folder' ? '/' : ''));
  }

  applyAutocomplete(rawInput, chosen = null) {
    const suggestions = this.getLiveSuggestions(rawInput);
    const pick = chosen || (suggestions.length === 1 ? suggestions[0] : null);
    if (!pick) return { value: rawInput, suggestions };

    if (this.replMode) {
      return { value: pick, suggestions: [] };
    }

    const endsSpace = rawInput.endsWith(' ');
    const match = rawInput.match(/^(.*\s)?(\S*)$/);
    const prefix = endsSpace ? rawInput : (match?.[1] || '');
    const suffix = pick.endsWith('/') ? '' : ' ';
    return { value: prefix + pick + suffix, suggestions: [] };
  }

  async execute(rawLine, options = {}) {
    const line = String(rawLine || '').trim();
    if (!line) return 0;

    if (!options.quietEcho) {
      this.print(`${this.getPromptLabel()} ${line}`, 'cmd');
    }

    if (!options.skipHistory) {
      this.manager.recordHistory(line);
    }

    // Route directly to active interactive REPL if in REPL mode
    if (this.replMode) {
      await this.executeReplLine(line);
      return 0;
    }

    let chains;
    try {
      chains = parseShellCommand(line);
    } catch (err) {
      this.print(err.message, 'error');
      this.env['?'] = '1';
      return 1;
    }

    let lastExit = 0;

    for (const chain of chains) {
      if (chain.connector === '&&' && lastExit !== 0) continue;
      if (chain.connector === '||' && lastExit === 0) continue;

      lastExit = await this.executePipeline(chain.pipeline);
      this.env['?'] = String(lastExit);
    }

    return lastExit;
  }

  async executeReplLine(line) {
    if (line === '.exit' || line === 'exit' || line === 'exit()' || line === 'quit') {
      this.exitRepl();
      return;
    }
    if (line === 'clear' || line === '.clear') {
      this.clear();
      return;
    }

    this.setRunning(true);
    try {
      if (this.replMode === 'js') {
        const res = await this.jsRepl.evalLine(line);
        res.logs.forEach((l) => this.print(l.text, l.level));
        if (res.error) this.print(res.error, 'error');
        else if (res.result !== undefined) this.print(res.result, 'info');
      } else if (this.replMode === 'sql') {
        const res = this.sqlRepl.exec(line);
        res.tables.forEach((t) => this.print(t.ascii, 'stdout'));
        this.print(res.summary, 'success');
      } else if (this.replMode === 'python') {
        const pyodide = await ensurePyodide((m, l) => this.print(m, l));
        pyodide.setStdout({ batched: (s) => this.print(s, 'stdout') });
        pyodide.setStderr({ batched: (s) => this.print(s, 'error') });
        const val = await pyodide.runPythonAsync(line, { globals: this.pyReplNamespace });
        if (val !== undefined && val !== null) {
          this.print(String(val), 'info');
        }
      }
    } catch (err) {
      this.print(err.message || String(err), 'error');
    } finally {
      this.setRunning(false);
    }
  }

  async executePipeline(stages) {
    let stdinText = null;
    let lastCode = 0;

    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      const isLast = i === stages.length - 1;
      const shouldCapture = !isLast || Boolean(stage.redirMode);
      const project = this.hooks.getProject();
      const argv = resolveStageTokens(stage.rawWords, this.env, project, this.cwd);

      const res = await this.executeSingleStage(argv, stdinText, shouldCapture);
      lastCode = res.code;

      if (stage.redirMode && stage.redirTargetTok) {
        const rawTarget = expandEnvVars(stage.redirTargetTok.value, this.env, stage.redirTargetTok.singleQuoted);
        const dst = normalizePath(rawTarget, this.cwd);
        const textOut = res.stdout.join('\n') + (res.stdout.length ? '\n' : '');
        const prev = stage.redirMode === '>>' && fileExists(project, dst) ? readFile(project, dst) : '';
        writeFile(project, dst, prev + textOut);
        this.hooks.onVfsChanged(dst);
      }

      if (!isLast) {
        stdinText = res.stdout.join('\n');
      }
    }

    return lastCode;
  }

  setRunning(val) {
    this.isRunning = val;
    this.hooks.onStatusChange(val);
  }

  async executeSingleStage(rawArgv, stdinText, captureStdout) {
    if (!rawArgv || rawArgv.length === 0) return { code: 0, stdout: [] };

    // Single-level alias expansion
    let argv = [...rawArgv];
    const firstLower = argv[0].toLowerCase();
    if (Object.prototype.hasOwnProperty.call(this.aliases, firstLower)) {
      const expanded = this.aliases[firstLower].split(/\s+/);
      argv = [...expanded, ...argv.slice(1)];
    }

    const cmd = argv[0].toLowerCase();
    const args = argv.slice(1);
    const project = this.hooks.getProject();

    const stdoutBuf = [];
    const emit = (text, level = 'stdout') => {
      if (captureStdout && level === 'stdout') {
        stdoutBuf.push(String(text));
      } else {
        this.print(text, level);
      }
    };

    const fail = (msg) => {
      this.print(msg, 'error');
      return { code: 1, stdout: stdoutBuf };
    };

    try {
      switch (cmd) {
        case 'help': {
          const topic = (args[0] || '').toLowerCase();
          if (topic === 'pipe' || topic === 'shell') {
            emit([
              'Fitur Shell Power-User Codefy:',
              '  Pipe (|)       : cat js/main.js | grep count | wc -l',
              '  Chain (&&/;/||): mkdir demo && cd demo && touch app.js',
              '  Redir (>/>>)   : echo "baris 1" > log.txt && echo "baris 2" >> log.txt',
              '  Variabel ($VAR): export NAMA=Codefy && echo "Halo $NAMA"',
              '  Glob (* / ?)   : ls js/*.js atau wc data/*.json',
              '  Alias          : alias hi="echo halo" (ketik alias untuk daftar)',
              '  Shell Script   : sh build.sh (menjalankan skrip baris demi baris)'
            ].join('\n'), 'info');
            break;
          }
          emit([
            'Perintah Terminal Codefy (ketik "help pipe" untuk contoh pipe & &&):',
            '  [File]     ls [-l], cd, pwd, tree, mkdir, touch, cat, head, tail, wc',
            '             rm [-r], mv, cp, stat, du, diff <f1> <f2>, find [kata]',
            '  [Teks]     echo, grep [-i|-n|-v|-c], sort [-r|-u|-n], uniq [-c]',
            '             cut -d <sep> -f <kol>, tr <a-z> <A-Z>, sed s/a/b/g, nl, rev',
            '  [Runtime]  node [file.js | -e kode]  (kosong = JS REPL, dukung require())',
            '             ts <file.ts>              (jalankan TypeScript dasar)',
            '             python [file.py | -c]     (kosong = Python 3 REPL)',
            '             pip install <paket>       (install paket pure-Python Pyodide)',
            '             sql [file.sql | -e]       (kosong = SQLite REPL interaktif)',
            '             json <file> [key.path]    (validasi, format, atau query JSON)',
            '             sh <file.sh>              (jalankan skrip shell lokal)',
            '             npm / npx <args>          (WebContainer di Vercel/Cloudflare)',
            '  [Alat]     curl [-X|-H|-d|-i] <url>, sha256, base64 [-d], calc <rumus>',
            '             export, unset, env, alias, unalias, which, history, clear',
            '  [IDE/Git]  code <file>, format [file], run, git status, git clone, runtime'
          ].join('\n'));
          break;
        }

        case 'clear':
          this.clear();
          return { code: 0, stdout: [] };

        case 'pwd':
          emit('/' + this.cwd);
          break;

        case 'whoami':
          emit(this.env.USER || 'developer');
          break;

        case 'uname':
          emit('Codefy PowerShell/WebShell 2.0 (Browser VFS + Pipes + WebAssembly)');
          break;

        case 'date':
          emit(new Date().toLocaleString('id-ID'));
          break;

        case 'which': {
          if (!args[0]) return fail('Penggunaan: which <perintah>');
          const q = args[0].toLowerCase();
          if (this.aliases[q]) emit(`${q}: alias untuk "${this.aliases[q]}"`);
          else if (KNOWN_COMMANDS.includes(q)) emit(`/bin/${q}`);
          else return fail(`${q}: perintah tidak ditemukan`);
          break;
        }

        case 'runtime':
          emit([
            'Status Runtime Codefy:',
            '  Shell Engine       : POSIX Pipe (|), Chain (&&, ||, ;), Glob (*), Env ($VAR), REPL',
            '  JS/TS Sandbox      : Siap (CommonJS require() lokal, fs, path, Buffer, REPL)',
            `  Python 3 (Pyodide) : ${pyodideInstance ? 'Aktif di memori (pip/micropip siap)' : 'Siap muat on-demand (butuh internet awal)'}`,
            '  SQLite (sql.js)    : Siap muat on-demand (file, -e, dan REPL interaktif)',
            `  WebContainer (npm) : ${isWebContainerSupported() ? 'Aktif (crossOriginIsolated)' : 'Butuh header COOP/COEP (deploy Vercel / Cloudflare Pages)'}`
          ].join('\n'), 'info');
          break;

        case 'history': {
          if (args[0] === '-c' || args[0] === 'clear') {
            this.manager.clearHistory();
            emit('Riwayat perintah dibersihkan.', 'info');
            break;
          }
          this.manager.history.forEach((item, idx) => emit(`${String(idx + 1).padStart(3, ' ')}  ${item}`));
          break;
        }

        case 'export': {
          if (args.length === 0) {
            Object.entries(this.env).forEach(([k, v]) => emit(`${k}=${v}`));
            break;
          }
          for (const pair of args) {
            const eq = pair.indexOf('=');
            if (eq <= 0) return fail(`Format tidak valid: "${pair}". Gunakan export NAMA=NILAI`);
            const key = pair.slice(0, eq).trim();
            const val = pair.slice(eq + 1);
            this.env[key] = val;
          }
          break;
        }

        case 'unset': {
          args.forEach((k) => delete this.env[k]);
          break;
        }

        case 'env': {
          Object.entries(this.env).forEach(([k, v]) => emit(`${k}=${v}`));
          break;
        }

        case 'alias': {
          if (args.length === 0) {
            Object.entries(this.aliases).forEach(([k, v]) => emit(`alias ${k}='${v}'`));
            break;
          }
          const joined = args.join(' ');
          const eq = joined.indexOf('=');
          if (eq <= 0) {
            const name = joined.trim();
            if (this.aliases[name]) emit(`alias ${name}='${this.aliases[name]}'`);
            else return fail(`alias: ${name}: tidak ditemukan`);
            break;
          }
          const key = joined.slice(0, eq).trim();
          const val = joined.slice(eq + 1).replace(/^['"]|['"]$/g, '');
          this.aliases[key] = val;
          emit(`Alias disimpan: ${key} -> ${val}`, 'success');
          break;
        }

        case 'unalias': {
          if (!args[0]) return fail('Penggunaan: unalias <nama>');
          delete this.aliases[args[0]];
          break;
        }

        case 'ls':
        case 'dir': {
          const flags = args.filter((a) => a.startsWith('-'));
          const targets = args.filter((a) => !a.startsWith('-'));
          const longMode = flags.some((f) => f.includes('l'));

          // Support listing multiple explicit files (e.g. from glob ls js/*.js)
          if (targets.length > 1 || (targets.length === 1 && fileExists(project, normalizePath(targets[0], this.cwd)))) {
            for (const t of targets) {
              const norm = normalizePath(t, this.cwd);
              if (fileExists(project, norm)) {
                const size = new Blob([readFile(project, norm) || '']).size;
                emit(longMode ? `-rw-r--r--  ${formatBytes(size).padStart(8, ' ')}  ${t}` : t);
              } else if (folderExists(project, norm)) {
                emit(longMode ? `drwxr-xr-x         -  ${t}/` : `${t}/`);
              } else {
                return fail(`ls: "${t}" tidak ditemukan.`);
              }
            }
            break;
          }

          const targetDir = normalizePath(targets[0] || '.', this.cwd);
          if (!folderExists(project, targetDir)) {
            return fail(`ls: "${targets[0]}" tidak ditemukan.`);
          }
          const items = listDir(project, targetDir);
          if (items.length === 0) {
            emit('(folder kosong)', 'muted');
          } else if (longMode) {
            items.forEach((item) => {
              if (item.type === 'folder') emit(`drwxr-xr-x         -  ${item.name}/`);
              else emit(`-rw-r--r--  ${formatBytes(item.size).padStart(8, ' ')}  ${item.name}`);
            });
          } else {
            emit(items.map((i) => (i.type === 'folder' ? i.name + '/' : i.name)).join('   '));
          }
          break;
        }

        case 'cd': {
          const dest = args[0] || '';
          if (!dest || dest === '~' || dest === '/') {
            this.cwd = '';
            break;
          }
          const next = normalizePath(dest, this.cwd);
          if (!folderExists(project, next)) return fail(`cd: folder "${dest}" tidak ditemukan.`);
          this.cwd = next;
          break;
        }

        case 'tree': {
          const targetDir = normalizePath(args[0] || '.', this.cwd);
          if (!folderExists(project, targetDir)) return fail(`tree: "${args[0]}" tidak ditemukan.`);
          const nodes = buildTree(project, targetDir);
          const out = [targetDir || '.'];
          const walk = (list, prefix) => {
            list.forEach((node, idx) => {
              const isLast = idx === list.length - 1;
              out.push(prefix + (isLast ? '└── ' : '├── ') + node.name + (node.type === 'folder' ? '/' : ''));
              if (node.type === 'folder' && node.children.length > 0) {
                walk(node.children, prefix + (isLast ? '    ' : '│   '));
              }
            });
          };
          walk(nodes, '');
          emit(out.join('\n'));
          break;
        }

        case 'mkdir': {
          const targets = args.filter((a) => !a.startsWith('-'));
          if (targets.length === 0) return fail('Penggunaan: mkdir <nama-folder>');
          for (const raw of targets) createFolder(project, normalizePath(raw, this.cwd));
          this.hooks.onVfsChanged();
          emit(`Folder dibuat: ${targets.join(', ')}`, 'success');
          break;
        }

        case 'touch': {
          if (args.length === 0) return fail('Penggunaan: touch <nama-file>');
          for (const raw of args) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target)) writeFile(project, target, '');
          }
          this.hooks.onVfsChanged();
          emit(`File siap: ${args.join(', ')}`, 'success');
          break;
        }

        case 'cat': {
          if (args.length === 0) {
            if (stdinText !== null) {
              emit(stdinText);
              break;
            }
            return fail('Penggunaan: cat <nama-file>');
          }
          for (const raw of args) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target)) return fail(`cat: "${raw}" tidak ditemukan.`);
            emit(readFile(project, target));
          }
          break;
        }

        case 'head':
        case 'tail': {
          let count = 10;
          const fileArgs = [];
          for (let i = 0; i < args.length; i++) {
            if (args[i] === '-n' && args[i + 1]) {
              count = Math.max(1, parseInt(args[i + 1], 10) || 10);
              i++;
            } else if (/^-\d+$/.test(args[i])) {
              count = Math.max(1, parseInt(args[i].slice(1), 10) || 10);
            } else {
              fileArgs.push(args[i]);
            }
          }
          let sourceText = stdinText;
          if (fileArgs[0]) {
            const target = normalizePath(fileArgs[0], this.cwd);
            if (!fileExists(project, target)) return fail(`${cmd}: "${fileArgs[0]}" tidak ditemukan.`);
            sourceText = readFile(project, target) || '';
          }
          if (sourceText === null) return fail(`Penggunaan: ${cmd} [-n jumlah] <file>`);
          const allLines = sourceText.split('\n');
          emit((cmd === 'head' ? allLines.slice(0, count) : allLines.slice(-count)).join('\n'));
          break;
        }

        case 'wc': {
          const flags = args.filter((a) => a.startsWith('-'));
          const fileArgs = args.filter((a) => !a.startsWith('-'));
          const onlyLines = flags.some((f) => f.includes('l'));
          const onlyWords = flags.some((f) => f.includes('w'));
          const onlyChars = flags.some((f) => f.includes('c'));

          const formatWc = (text, label) => {
            const lines = text ? text.split('\n').length : 0;
            const words = text.trim() ? text.trim().split(/\s+/).length : 0;
            const chars = text.length;
            if (onlyLines) return `${lines}${label ? ' ' + label : ''}`;
            if (onlyWords) return `${words}${label ? ' ' + label : ''}`;
            if (onlyChars) return `${chars}${label ? ' ' + label : ''}`;
            return `${lines} baris, ${words} kata, ${chars} karakter${label ? ` (${label})` : ''}`;
          };

          if (fileArgs.length === 0) {
            if (stdinText === null) return fail('Penggunaan: wc [-l|-w|-c] <file>');
            emit(formatWc(stdinText, ''));
            break;
          }
          for (const raw of fileArgs) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target)) return fail(`wc: "${raw}" tidak ditemukan.`);
            emit(formatWc(readFile(project, target) || '', target));
          }
          break;
        }

        case 'stat': {
          if (!args[0]) return fail('Penggunaan: stat <file>');
          const target = normalizePath(args[0], this.cwd);
          if (!fileExists(project, target)) return fail(`stat: "${args[0]}" tidak ditemukan.`);
          const content = readFile(project, target) || '';
          const lang = getLanguageInfo(target);
          emit([
            `File   : ${target}`,
            `Bahasa : ${lang.label}`,
            `Ukuran : ${formatBytes(new Blob([content]).size)}`,
            `Baris  : ${content ? content.split('\n').length : 0}`
          ].join('\n'));
          break;
        }

        case 'du': {
          let totalBytes = 0;
          const entries = Object.entries(project.files).sort((a, b) => a[0].localeCompare(b[0]));
          entries.forEach(([p, content]) => {
            const bytes = new Blob([content]).size;
            totalBytes += bytes;
            emit(`${formatBytes(bytes).padStart(9, ' ')}  ${p}`);
          });
          emit(`${formatBytes(totalBytes).padStart(9, ' ')}  TOTAL (${entries.length} file)`, 'info');
          break;
        }

        case 'diff': {
          if (args.length < 2) return fail('Penggunaan: diff <file1> <file2>');
          const p1 = normalizePath(args[0], this.cwd);
          const p2 = normalizePath(args[1], this.cwd);
          if (!fileExists(project, p1)) return fail(`diff: "${args[0]}" tidak ditemukan.`);
          if (!fileExists(project, p2)) return fail(`diff: "${args[1]}" tidak ditemukan.`);
          const res = simpleLineDiff(readFile(project, p1), readFile(project, p2));
          if (res.diffs === 0) {
            emit('Kedua file identik (tidak ada perbedaan).', 'success');
          } else {
            emit(`Perbedaan ${p1} vs ${p2} (${res.diffs} baris berbeda):`, 'info');
            res.lines.forEach((l) => emit(l.text, l.level));
          }
          break;
        }

        case 'echo':
          emit(args.join(' '));
          break;

        case 'rm': {
          const flags = args.filter((a) => a.startsWith('-'));
          const targets = args.filter((a) => !a.startsWith('-'));
          const recursive = flags.some((f) => f.includes('r') || f.includes('R'));
          const force = flags.some((f) => f.includes('f'));
          if (targets.length === 0) return fail('Penggunaan: rm [-rf] <file-atau-folder>');
          for (const raw of targets) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target) && !folderExists(project, target)) {
              if (force) continue;
              return fail(`rm: "${raw}" tidak ditemukan.`);
            }
            if (!fileExists(project, target) && folderExists(project, target) && !recursive) {
              return fail(`rm: "${raw}" adalah folder. Gunakan rm -r ${raw}`);
            }
            const removed = deleteNode(project, target);
            this.hooks.onFilesRemoved(removed);
          }
          this.hooks.onVfsChanged();
          emit(`Dihapus: ${targets.join(', ')}`, 'success');
          break;
        }

        case 'mv': {
          if (args.length < 2) return fail('Penggunaan: mv <asal> <tujuan>');
          const src = normalizePath(args[0], this.cwd);
          let dst = normalizePath(args[1], this.cwd);
          if (folderExists(project, dst) && !fileExists(project, dst)) {
            dst = normalizePath(`${dst}/${getBaseName(src)}`);
          }
          const result = renameNode(project, src, dst);
          this.hooks.onFilesRenamed(result.renamedFiles);
          this.hooks.onVfsChanged();
          emit(`Dipindahkan: ${src} -> ${dst}`, 'success');
          break;
        }

        case 'cp': {
          if (args.length < 2) return fail('Penggunaan: cp <file-asal> <tujuan>');
          const created = copyFile(project, normalizePath(args[0], this.cwd), normalizePath(args[1], this.cwd));
          this.hooks.onVfsChanged();
          emit(`Disalin ke ${created}`, 'success');
          break;
        }

        // ---- Pipe-ready Text Processing Utilities ----
        case 'grep': {
          const flags = args.filter((a) => a.startsWith('-'));
          const rest = args.filter((a) => !a.startsWith('-'));
          if (!rest[0]) return fail('Penggunaan: grep [-i|-n|-v|-c] <pola> [file]');
          const pattern = rest[0];
          const ignoreCase = flags.some((f) => f.includes('i'));
          const invert = flags.some((f) => f.includes('v'));
          const countOnly = flags.some((f) => f.includes('c'));
          const showNum = flags.some((f) => f.includes('n'));
          const regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ignoreCase ? 'i' : '');

          if (stdinText !== null && !rest[1]) {
            const lines = stdinText.split('\n');
            const hits = [];
            lines.forEach((ln, idx) => {
              const matched = regex.test(ln);
              if (invert ? !matched : matched) {
                hits.push(showNum ? `${idx + 1}:${ln}` : ln);
              }
            });
            if (countOnly) emit(String(hits.length));
            else if (hits.length > 0) emit(hits.join('\n'));
            else return { code: 1, stdout: stdoutBuf };
            break;
          }

          const scopeFile = rest[1] ? normalizePath(rest[1], this.cwd) : null;
          const fileMatches = searchInProject(project, pattern, !ignoreCase).filter(
            (r) => !scopeFile || r.path === scopeFile
          );
          let total = 0;
          fileMatches.forEach((res) => {
            total += res.matches.length;
            if (!countOnly) {
              res.matches.forEach((m) => emit(`${res.path}:${m.line}: ${m.text.trim()}`));
            }
          });
          if (countOnly) emit(String(total));
          else if (total === 0) emit(`Tidak ada kecocokan untuk "${pattern}".`, 'muted');
          break;
        }

        case 'sort': {
          const flags = args.filter((a) => a.startsWith('-'));
          const fileArgs = args.filter((a) => !a.startsWith('-'));
          const reverse = flags.some((f) => f.includes('r'));
          const unique = flags.some((f) => f.includes('u'));
          const numeric = flags.some((f) => f.includes('n'));

          let source = stdinText;
          if (fileArgs[0]) {
            const t = normalizePath(fileArgs[0], this.cwd);
            if (!fileExists(project, t)) return fail(`sort: "${fileArgs[0]}" tidak ditemukan.`);
            source = readFile(project, t) || '';
          }
          if (source === null) return fail('Penggunaan: sort [-r|-u|-n] <file>');
          let lines = source.split('\n');
          lines.sort((a, b) => (numeric ? (parseFloat(a) || 0) - (parseFloat(b) || 0) : a.localeCompare(b)));
          if (reverse) lines.reverse();
          if (unique) lines = [...new Set(lines)];
          emit(lines.join('\n'));
          break;
        }

        case 'uniq': {
          const countMode = args.includes('-c');
          const fileArg = args.find((a) => !a.startsWith('-'));
          let source = stdinText;
          if (fileArg) {
            const t = normalizePath(fileArg, this.cwd);
            if (!fileExists(project, t)) return fail(`uniq: "${fileArg}" tidak ditemukan.`);
            source = readFile(project, t) || '';
          }
          if (source === null) return fail('Penggunaan: uniq [-c] <file>');
          const lines = source.split('\n');
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            let count = 1;
            while (i + 1 < lines.length && lines[i + 1] === lines[i]) {
              count++;
              i++;
            }
            out.push(countMode ? `${String(count).padStart(4, ' ')} ${lines[i]}` : lines[i]);
          }
          emit(out.join('\n'));
          break;
        }

        case 'cut': {
          let delim = ',';
          let fields = [1];
          let fileArg = null;
          for (let i = 0; i < args.length; i++) {
            if (args[i] === '-d' && args[i + 1]) { delim = args[++i]; }
            else if (args[i] === '-f' && args[i + 1]) {
              fields = args[++i].split(',').map((n) => Math.max(1, parseInt(n, 10) || 1));
            } else if (!args[i].startsWith('-')) {
              fileArg = args[i];
            }
          }
          let source = stdinText;
          if (fileArg) {
            const t = normalizePath(fileArg, this.cwd);
            if (!fileExists(project, t)) return fail(`cut: "${fileArg}" tidak ditemukan.`);
            source = readFile(project, t) || '';
          }
          if (source === null) return fail('Penggunaan: cut -d "," -f 1,2 <file>');
          const out = source.split('\n').map((ln) => {
            const cols = ln.split(delim);
            return fields.map((idx) => cols[idx - 1] ?? '').join(delim);
          });
          emit(out.join('\n'));
          break;
        }

        case 'tr': {
          if (args.length < 2 || stdinText === null) return fail('Penggunaan: echo "abc" | tr a-z A-Z');
          const from = args[0];
          const to = args[1];
          let result = stdinText;
          if (from === 'a-z' && to === 'A-Z') result = result.toUpperCase();
          else if (from === 'A-Z' && to === 'a-z') result = result.toLowerCase();
          else result = result.split(from).join(to);
          emit(result);
          break;
        }

        case 'sed': {
          if (!args[0]) return fail('Penggunaan: sed "s/lama/baru/g" [file]');
          const expr = args[0];
          const m = expr.match(/^s\/(.+?)\/(.*)\/([gi]*)$/);
          if (!m) return fail('Format sed yang didukung: s/pola/pengganti/g');
          const re = new RegExp(m[1], m[3] || '');
          let source = stdinText;
          if (args[1]) {
            const t = normalizePath(args[1], this.cwd);
            if (!fileExists(project, t)) return fail(`sed: "${args[1]}" tidak ditemukan.`);
            source = readFile(project, t) || '';
          }
          if (source === null) return fail('Berikan input lewat pipe atau nama file.');
          emit(source.split('\n').map((ln) => ln.replace(re, m[2])).join('\n'));
          break;
        }

        case 'nl': {
          let source = stdinText;
          if (args[0]) {
            const t = normalizePath(args[0], this.cwd);
            if (!fileExists(project, t)) return fail(`nl: "${args[0]}" tidak ditemukan.`);
            source = readFile(project, t) || '';
          }
          if (source === null) return fail('Penggunaan: nl <file>');
          emit(source.split('\n').map((ln, i) => `${String(i + 1).padStart(4, ' ')}  ${ln}`).join('\n'));
          break;
        }

        case 'rev': {
          const source = stdinText !== null ? stdinText : args.join(' ');
          emit(source.split('\n').map((ln) => [...ln].reverse().join('')).join('\n'));
          break;
        }

        case 'find': {
          const q = (args[0] || '').toLowerCase();
          const paths = Object.keys(project.files).sort().filter((p) => !q || p.toLowerCase().includes(q));
          if (paths.length === 0) emit('Tidak ada file yang cocok.', 'muted');
          else paths.forEach((p) => emit(p));
          break;
        }

        // ---- Network, Crypto & Utility Tools ----
        case 'calc': {
          const expr = args.join(' ');
          if (!expr) return fail('Penggunaan: calc "(15 + 25) * 2"');
          if (/[^0-9+\-*/.%()\s^]/.test(expr)) return fail('calc hanya menerima angka dan operator matematika dasar.');
          const normalized = expr.replace(/\^/g, '**');
          const val = Function(`"use strict"; return (${normalized});`)();
          emit(String(val));
          break;
        }

        case 'base64': {
          const decode = args.includes('-d') || args.includes('--decode');
          const rest = args.filter((a) => a !== '-d' && a !== '--decode');
          let input = stdinText;
          if (rest.length > 0) {
            const maybePath = normalizePath(rest[0], this.cwd);
            input = fileExists(project, maybePath) ? readFile(project, maybePath) : rest.join(' ');
          }
          if (input === null) return fail('Penggunaan: base64 [-d] <teks-atau-file>');
          emit(decode ? atob(input.trim()) : btoa(input));
          break;
        }

        case 'sha256': {
          let input = stdinText;
          if (args.length > 0) {
            const maybePath = normalizePath(args[0], this.cwd);
            input = fileExists(project, maybePath) ? readFile(project, maybePath) : args.join(' ');
          }
          if (input === null) return fail('Penggunaan: sha256 <teks-atau-file>');
          emit(await computeSha256(input));
          break;
        }

        case 'curl': {
          let method = 'GET';
          let includeHeaders = false;
          let body = null;
          const reqHeaders = {};
          let url = '';

          for (let i = 0; i < args.length; i++) {
            const a = args[i];
            if ((a === '-X' || a === '--request') && args[i + 1]) {
              method = args[++i].toUpperCase();
            } else if ((a === '-H' || a === '--header') && args[i + 1]) {
              const hdr = args[++i];
              const idx = hdr.indexOf(':');
              if (idx > 0) reqHeaders[hdr.slice(0, idx).trim()] = hdr.slice(idx + 1).trim();
            } else if ((a === '-d' || a === '--data') && args[i + 1]) {
              body = args[++i];
              if (method === 'GET') method = 'POST';
            } else if (a === '-i' || a === '--include') {
              includeHeaders = true;
            } else if (!a.startsWith('-')) {
              url = a;
            }
          }

          if (!url) return fail('Penggunaan: curl [-X POST] [-H "Content-Type: application/json"] [-d "{}"] <url>');
          if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

          this.setRunning(true);
          try {
            const resp = await fetch(url, { method, headers: reqHeaders, body });
            const text = await resp.text();
            if (includeHeaders) {
              emit(`HTTP ${resp.status} ${resp.statusText}`, resp.ok ? 'success' : 'warn');
              resp.headers.forEach((v, k) => emit(`${k}: ${v}`, 'muted'));
              emit('');
            }
            try {
              emit(JSON.stringify(JSON.parse(text), null, 2));
            } catch {
              emit(text.slice(0, 6000));
            }
          } catch (err) {
            return fail(`curl gagal: ${err.message}. (Catatan: server tujuan harus mengizinkan CORS untuk permintaan langsung dari browser.)`);
          } finally {
            this.setRunning(false);
          }
          break;
        }

        // ---- IDE & File Operations ----
        case 'code':
        case 'edit': {
          if (!args[0]) return fail('Penggunaan: code <nama-file>');
          const target = normalizePath(args[0], this.cwd);
          if (!fileExists(project, target)) {
            writeFile(project, target, '');
            this.hooks.onVfsChanged();
          }
          this.hooks.onOpenFile(target);
          emit(`Membuka ${target} di editor.`, 'info');
          break;
        }

        case 'format': {
          const target = normalizePath(args[0] || this.hooks.getActiveFile(), this.cwd);
          if (!target || !fileExists(project, target)) return fail('File tidak ditemukan untuk dirapikan.');
          const formatted = formatCode(readFile(project, target), getLanguageInfo(target).id);
          writeFile(project, target, formatted);
          this.hooks.onVfsChanged(target);
          emit(`Kode ${target} berhasil dirapikan.`, 'success');
          break;
        }

        case 'run':
        case 'preview': {
          if (args[0]) {
            const target = normalizePath(args[0], this.cwd);
            if (fileExists(project, target)) {
              const lang = getLanguageInfo(target);
              if (lang.runnable === 'js') {
                const ok = await this.runNodeFile(target, args.slice(1), stdinText, emit);
                return { code: ok ? 0 : 1, stdout: stdoutBuf };
              }
              if (lang.runnable === 'python') {
                await this.runPythonFile(target);
                break;
              }
              if (lang.runnable === 'sql') {
                await this.runSqlFile(target, emit);
                break;
              }
              this.hooks.onOpenFile(target);
            }
          }
          this.hooks.onRunPreview();
          emit('Live Preview diperbarui.', 'success');
          break;
        }

        case 'json': {
          let rawText = stdinText;
          let keyPath = '';
          if (args[0]) {
            const maybePath = normalizePath(args[0], this.cwd);
            if (fileExists(project, maybePath)) {
              rawText = readFile(project, maybePath);
              keyPath = args[1] || '';
            } else if (stdinText !== null) {
              keyPath = args[0];
            } else {
              return fail(`json: file "${args[0]}" tidak ditemukan.`);
            }
          }
          if (rawText === null) return fail('Penggunaan: json <file.json> [key.subkey]');
          const parsed = JSON.parse(rawText);
          const result = queryJsonPath(parsed, keyPath);
          emit(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
          break;
        }

        case 'sh':
        case 'bash': {
          if (!args[0]) return fail('Penggunaan: sh <file.sh>');
          const target = normalizePath(args[0], this.cwd);
          if (!fileExists(project, target)) return fail(`sh: "${args[0]}" tidak ditemukan.`);
          const lines = (readFile(project, target) || '').split('\n');
          for (const raw of lines) {
            const clean = raw.trim();
            if (!clean || clean.startsWith('#')) continue;
            const rc = await this.execute(clean, { skipHistory: true });
            if (rc !== 0) return { code: rc, stdout: stdoutBuf };
          }
          break;
        }

        // ---- Runtimes & Interactive REPLs ----
        case 'node':
        case 'ts': {
          if (args.length === 0 && cmd === 'node') {
            this.jsRepl = createJsReplSession();
            this.replMode = 'js';
            this.print('Masuk ke JavaScript REPL (variabel tersimpan antar baris). Ketik ".exit" atau Ctrl+C untuk keluar.', 'info');
            this.hooks.onOutput();
            break;
          }
          if (args[0] === '-e' || args[0] === '--eval') {
            const inlineCode = args.slice(1).join(' ');
            if (!inlineCode) return fail('Penggunaan: node -e "console.log(2 + 2)"');
            const ok = await this.runNodeCode(inlineCode, [], this.cwd, stdinText, emit, cmd === 'ts');
            return { code: ok ? 0 : 1, stdout: stdoutBuf };
          }
          if (!args[0]) return fail('Penggunaan: ts <file.ts>');
          const target = normalizePath(args[0], this.cwd);
          const ok = await this.runNodeFile(target, args.slice(1), stdinText, emit, cmd === 'ts' || target.endsWith('.ts') || target.endsWith('.tsx'));
          return { code: ok ? 0 : 1, stdout: stdoutBuf };
        }

        case 'python':
        case 'python3':
        case 'py': {
          if (args.length === 0) {
            this.setRunning(true);
            try {
              const pyodide = await ensurePyodide((m, l) => this.print(m, l));
              syncProjectToPyodide(pyodide, project, this.cwd);
              this.pyReplNamespace = pyodide.globals.get('dict')();
              this.replMode = 'python';
              this.print('Masuk ke Python 3 REPL interaktif. Ketik "exit()" atau Ctrl+C untuk keluar.', 'info');
            } finally {
              this.setRunning(false);
            }
            break;
          }
          if (args[0] === '-c') {
            await this.runPythonCode(args.slice(1).join(' '));
          } else {
            await this.runPythonFile(normalizePath(args[0], this.cwd));
          }
          break;
        }

        case 'pip': {
          if (args[0] !== 'install' || !args[1]) {
            return fail('Penggunaan: pip install <nama-paket> (menggunakan micropip Pyodide untuk paket pure-Python)');
          }
          const pkgs = args.slice(1).filter((a) => !a.startsWith('-'));
          this.setRunning(true);
          try {
            const pyodide = await ensurePyodide((m, l) => this.print(m, l));
            this.print(`Mengunduh & memasang paket Python: ${pkgs.join(', ')}...`, 'info');
            await pyodide.loadPackage('micropip');
            const micropip = pyodide.pyimport('micropip');
            await micropip.install(pkgs);
            this.print(`Berhasil memasang: ${pkgs.join(', ')}.`, 'success');
          } catch (err) {
            return fail(`pip gagal: ${err.message || err}`);
          } finally {
            this.setRunning(false);
          }
          break;
        }

        case 'sql':
        case 'sqlite': {
          if (args.length === 0) {
            this.setRunning(true);
            try {
              this.sqlRepl = await createSqlReplSession((m, l) => this.print(m, l));
              this.replMode = 'sql';
              this.print('Masuk ke SQLite REPL interaktif (database persisten selama sesi). Gunakan ".tables", ".schema", atau ".exit".', 'info');
            } finally {
              this.setRunning(false);
            }
            break;
          }
          if (args[0] === '-e') {
            const query = args.slice(1).join(' ');
            if (!query) return fail('Penggunaan: sql -e "SELECT 1 + 1 AS hasil;"');
            await this.runSqlQuery(query, emit);
          } else {
            await this.runSqlFile(normalizePath(args[0], this.cwd), emit);
          }
          break;
        }

        case 'npm':
        case 'npx':
        case 'yarn':
        case 'pnpm':
        case 'tsc':
        case 'vite':
        case 'eslint':
        case 'prettier': {
          const rc = await this.runWebContainerCommand(cmd, args);
          return { code: rc, stdout: stdoutBuf };
        }

        case 'jsh': {
          const subCmd = args.join(' ');
          if (!subCmd) return fail('Penggunaan: jsh <perintah-webcontainer>');
          const rc = await this.runWebContainerCommand('jsh', ['-c', subCmd]);
          return { code: rc, stdout: stdoutBuf };
        }

        case 'git': {
          const sub = (args[0] || '').toLowerCase();
          if (!sub || sub === 'status') {
            if (!project.github?.owner) {
              emit('Proyek ini belum terhubung ke GitHub. Buka panel GitHub di sidebar kiri untuk Clone atau hubungkan repo.', 'info');
              break;
            }
            const diff = computeGitChanges(project);
            emit(`Repo: ${project.github.owner}/${project.github.repo} (branch: ${project.github.branch})`, 'info');
            if (diff.total === 0) {
              emit('Working tree bersih. Belum ada perubahan sejak sinkronisasi terakhir.', 'success');
            } else {
              diff.added.forEach((p) => emit(`  A  ${p}`, 'success'));
              diff.modified.forEach((p) => emit(`  M  ${p}`, 'warn'));
              diff.deleted.forEach((p) => emit(`  D  ${p}`, 'error'));
            }
            break;
          }
          if (sub === 'clone') {
            if (!args[1]) return fail('Penggunaan: git clone <owner/repo> [branch]');
            if (this.hooks.onGitClone) {
              await this.hooks.onGitClone(args[1], args[2] || '', (m) => this.print(m, 'info'));
            }
            break;
          }
          emit('Perintah git di terminal: "git status" dan "git clone <owner/repo>". Untuk Commit & Push, buka panel GitHub di sidebar.', 'info');
          break;
        }

        default: {
          // If WebContainer is already booted, forward unknown commands (e.g. globally installed npm CLIs) to jsh
          if (isWebContainerSupported() && getWebContainerInstance()) {
            const fullCmd = [cmd, ...args].map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ');
            const rc = await this.runWebContainerCommand('jsh', ['-c', fullCmd]);
            return { code: rc, stdout: stdoutBuf };
          }
          if (isWebContainerSupported()) {
            return fail(
              `Perintah "${cmd}" tidak dikenal di shell bawaan. Jika ini CLI Node.js/npm, jalankan "npx ${cmd}" atau "npm install -g <paket>" terlebih dahulu (ketik "help" untuk daftar perintah).`
            );
          }
          return fail(`Perintah "${cmd}" tidak dikenal. Ketik "help" untuk daftar perintah.`);
        }
      }
    } catch (err) {
      return fail(`Error: ${err.message || err}`);
    }

    return { code: 0, stdout: stdoutBuf };
  }

  async runWebContainerCommand(cmd, args) {
    const project = this.hooks.getProject();
    if (!isWebContainerSupported()) {
      this.print(
        `Perintah "${cmd}" membutuhkan WebContainer (header COOP/COEP). Deploy gratis ke Vercel (vercel.json sudah siap) atau Cloudflare Pages (_headers sudah siap) agar npm dan Node.js penuh aktif.`,
        'warn'
      );
      return 1;
    }

    this.setRunning(true);
    try {
      const { exitCode, updatedFiles } = await runInWebContainer(
        cmd,
        args,
        project.files,
        (msg, lvl) => this.print(msg, lvl),
        (port, url) => {
          this.print(`Dev server aktif di port ${port}: ${url}`, 'success');
          if (this.hooks.onExternalPreviewUrl) {
            this.hooks.onExternalPreviewUrl(url, `localhost:${port}`);
          }
        },
        this.cwd
      );

      // Sync newly created/edited files (e.g. package.json) back into Codefy Explorer
      let changed = false;
      for (const [fPath, content] of Object.entries(updatedFiles || {})) {
        if (project.files[fPath] !== content) {
          writeFile(project, fPath, content);
          changed = true;
        }
      }
      if (changed) this.hooks.onVfsChanged();

      if (exitCode === 0) this.print('Selesai (exit code 0).', 'success');
      else this.print(`Proses berakhir dengan exit code ${exitCode}.`, 'warn');
      return exitCode;
    } catch (err) {
      this.print(err.message || String(err), 'error');
      return 1;
    } finally {
      this.setRunning(false);
    }
  }

  async bootNodeContainer() {
    const project = this.hooks.getProject();
    this.setRunning(true);
    try {
      await bootWebContainer(project.files, (msg, lvl) => this.print(msg, lvl));
    } catch (err) {
      this.print(err.message || String(err), 'warn');
    } finally {
      this.setRunning(false);
    }
  }

  async runSqlFile(path, emit = (t, l) => this.print(t, l)) {
    const project = this.hooks.getProject();
    if (!fileExists(project, path)) {
      this.print(`sql: file "${path}" tidak ditemukan.`, 'error');
      return;
    }
    await this.runSqlQuery(readFile(project, path), emit);
  }

  async runSqlQuery(sqlText, emit = (t, l) => this.print(t, l)) {
    this.setRunning(true);
    try {
      const res = await runSqlScript(sqlText, (msg, lvl) => this.print(msg, lvl));
      res.tables.forEach((tbl) => emit(tbl.ascii, 'stdout'));
      this.print(res.summary, 'success');
    } catch (err) {
      this.print(`SQL Error: ${err.message || err}`, 'error');
    } finally {
      this.setRunning(false);
    }
  }

  async runNodeFile(path, argv = [], stdinText = '', emit = (t, l) => this.print(t, l), isTs = false) {
    const project = this.hooks.getProject();
    if (!fileExists(project, path)) {
      this.print(`node: file "${path}" tidak ditemukan.`, 'error');
      return false;
    }
    // Use real WebContainer Node.js when WebContainer is active (or package.json exists on COOP/COEP host) so npm packages work
    if (!isTs && isWebContainerSupported() && (getWebContainerInstance() || fileExists(project, 'package.json'))) {
      const rc = await this.runWebContainerCommand('node', [path, ...argv]);
      return rc === 0;
    }
    const baseDir = getParentDir(path);
    return this.runNodeCode(readFile(project, path), [path, ...argv], baseDir, stdinText, emit, isTs);
  }

  async runNodeCode(code, argv = [], baseDir = '', stdinText = '', emit = (t, l) => this.print(t, l), isTs = false) {
    const project = this.hooks.getProject();
    this.setRunning(true);
    try {
      const result = await runSandboxedJs({
        code,
        files: { ...project.files },
        cwd: this.cwd,
        baseDir: baseDir || this.cwd,
        argv,
        env: { ...this.env },
        stdin: stdinText || '',
        isTypeScript: isTs
      });
      result.logs.forEach((item) => emit(item.text, item.level));
      if (result.error) {
        this.print(result.error, 'error');
      }
      if (result.mutatedFiles) {
        let changed = false;
        for (const [k, v] of Object.entries(result.mutatedFiles)) {
          if (project.files[k] !== v) {
            writeFile(project, k, v);
            changed = true;
          }
        }
        if (changed) this.hooks.onVfsChanged();
      }
      return result.ok;
    } finally {
      this.setRunning(false);
    }
  }

  async runPythonFile(path) {
    const project = this.hooks.getProject();
    if (!fileExists(project, path)) {
      this.print(`python: file "${path}" tidak ditemukan.`, 'error');
      return;
    }
    await this.runPythonCode(readFile(project, path));
  }

  async runPythonCode(code) {
    const project = this.hooks.getProject();
    this.setRunning(true);
    try {
      const pyodide = await ensurePyodide((msg, lvl) => this.print(msg, lvl));
      syncProjectToPyodide(pyodide, project, this.cwd);
      pyodide.setStdout({ batched: (str) => this.print(str, 'stdout') });
      pyodide.setStderr({ batched: (str) => this.print(str, 'error') });
      await pyodide.runPythonAsync(code);
    } catch (err) {
      this.print(err.message || String(err), 'error');
    } finally {
      this.setRunning(false);
    }
  }
}

// =========================================================
// Multi-Session Terminal Manager (VS Code style tabs)
// =========================================================
export class TerminalController {
  constructor(hooks) {
    this.hooks = hooks;
    this.history = loadSharedHistory();
    this.historyIndex = this.history.length;
    this.sessionSeq = 1;
    this.sessions = [];
    this.activeSessionId = null;
    this.createSession(null, true);
  }

  recordHistory(cmd) {
    if (this.history[this.history.length - 1] !== cmd) {
      this.history.push(cmd);
      if (this.history.length > 150) this.history.shift();
      saveSharedHistory(this.history);
    }
    this.historyIndex = this.history.length;
  }

  clearHistory() {
    this.history = [];
    this.historyIndex = 0;
    saveSharedHistory([]);
  }

  createSession(customName = null, silent = false) {
    const id = 'term_' + this.sessionSeq;
    const name = customName || `Shell ${this.sessionSeq}`;
    this.sessionSeq++;
    const session = new TerminalSession(id, name, this);
    this.sessions.push(session);
    this.activeSessionId = id;
    session.resetForProject(silent);
    if (!silent) {
      this.hooks.onOutput();
    }
    return session;
  }

  getActiveSession() {
    return this.sessions.find((s) => s.id === this.activeSessionId) || this.sessions[0];
  }

  switchSession(id) {
    if (this.sessions.some((s) => s.id === id)) {
      this.activeSessionId = id;
      this.hooks.onOutput();
    }
  }

  closeSession(id) {
    if (this.sessions.length <= 1) return;
    const idx = this.sessions.findIndex((s) => s.id === id);
    if (idx === -1) return;
    this.sessions[idx].destroy();
    this.sessions.splice(idx, 1);
    if (this.activeSessionId === id) {
      this.activeSessionId = this.sessions[Math.max(0, idx - 1)].id;
    }
    this.hooks.onOutput();
  }

  get lines() {
    return this.getActiveSession().lines;
  }

  get replMode() {
    return this.getActiveSession().replMode;
  }

  getPromptLabel() {
    return this.getActiveSession().getPromptLabel();
  }

  getLiveSuggestions(rawInput) {
    return this.getActiveSession().getLiveSuggestions(rawInput);
  }

  applyAutocomplete(rawInput, chosen = null) {
    return this.getActiveSession().applyAutocomplete(rawInput, chosen);
  }

  exitRepl() {
    this.getActiveSession().exitRepl();
  }

  clear() {
    this.getActiveSession().clear();
  }

  resetForProject() {
    this.sessions.forEach((s) => s.resetForProject());
  }

  execute(rawLine) {
    return this.getActiveSession().execute(rawLine);
  }

  bootNodeContainer() {
    return this.getActiveSession().bootNodeContainer();
  }
}
