import {
  normalizePath,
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
  searchInProject,
  getBaseName
} from './vfs.js';
import { getLanguageInfo } from './languages.js';
import { formatCode } from './formatter.js';

const KNOWN_COMMANDS = [
  'help', 'clear', 'pwd', 'ls', 'cd', 'tree', 'mkdir', 'touch',
  'cat', 'head', 'tail', 'wc', 'rm', 'mv', 'cp', 'echo', 'grep',
  'find', 'code', 'run', 'preview', 'format', 'node', 'python', 'py',
  'json', 'history', 'date', 'whoami', 'uname'
];

let pyodideInstance = null;
let pyodideLoadingPromise = null;

function tokenizeCommand(input) {
  const tokens = [];
  let current = '';
  let quote = null;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    if (ch === '>') {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      if (input[i + 1] === '>') {
        tokens.push('>>');
        i++;
      } else {
        tokens.push('>');
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function runSandboxedJs(code, vfsSnapshot, cwd, argv) {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.display = 'none';
    const runId = 'jsrun_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const logs = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        logs,
        error: 'Eksekusi dihentikan: melebihi batas waktu 6 detik (kemungkinan infinite loop).',
        mutatedFiles: null
      });
    }, 6000);

    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener('message', onMsg);
      iframe.remove();
    }

    function onMsg(event) {
      const data = event.data;
      if (!data || data.runId !== runId) return;
      if (data.type === 'log') {
        logs.push({ level: data.level || 'stdout', text: data.text });
      } else if (data.type === 'done') {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({
          ok: data.ok,
          logs,
          error: data.error || null,
          mutatedFiles: data.files || null
        });
      }
    }

    window.addEventListener('message', onMsg);

    const payload = JSON.stringify({ runId, code, files: vfsSnapshot, cwd, argv });
    const safePayload = payload.replace(/<\/script>/gi, '<\\/script>');

    iframe.srcdoc = `<!DOCTYPE html><html><body><script>
(async function() {
  const payload = ${safePayload};
  const files = Object.assign({}, payload.files);
  const runId = payload.runId;

  function norm(p) {
    let s = String(p || '').replace(/\\\\/g, '/').trim();
    if (s.startsWith('/')) s = s.slice(1);
    else if (payload.cwd) s = payload.cwd + '/' + s;
    const out = [];
    for (const seg of s.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') out.pop();
      else out.push(seg);
    }
    return out.join('/');
  }

  function fmt(v) {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.name + ': ' + v.message;
    try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); }
  }

  function sendLog(level, args) {
    parent.postMessage({
      runId,
      type: 'log',
      level,
      text: Array.from(args).map(fmt).join(' ')
    }, '*');
  }

  const console = {
    log: (...a) => sendLog('stdout', a),
    info: (...a) => sendLog('info', a),
    warn: (...a) => sendLog('warn', a),
    error: (...a) => sendLog('error', a)
  };

  const fs = {
    readFileSync(p) {
      const k = norm(p);
      if (!Object.prototype.hasOwnProperty.call(files, k)) {
        throw new Error('ENOENT: file tidak ditemukan: ' + p);
      }
      return files[k];
    },
    writeFileSync(p, data) {
      const k = norm(p);
      files[k] = String(data);
    },
    existsSync(p) {
      const k = norm(p);
      return Object.prototype.hasOwnProperty.call(files, k);
    },
    readdirSync(p = '') {
      const k = norm(p);
      const prefix = k ? k + '/' : '';
      const set = new Set();
      for (const f of Object.keys(files)) {
        if (prefix && !f.startsWith(prefix)) continue;
        const rest = prefix ? f.slice(prefix.length) : f;
        if (rest) set.add(rest.split('/')[0]);
      }
      return Array.from(set).sort();
    }
  };

  const process = {
    cwd: () => '/' + (payload.cwd || ''),
    argv: ['node', ...payload.argv]
  };

  try {
    const fn = new Function('console', 'fs', 'process', 'return (async () => {\\n' + payload.code + '\\n})();');
    const ret = await fn(console, fs, process);
    if (ret !== undefined) sendLog('info', [ret]);
    parent.postMessage({ runId, type: 'done', ok: true, files }, '*');
  } catch (err) {
    parent.postMessage({ runId, type: 'done', ok: false, error: (err && err.stack) ? err.message : String(err), files }, '*');
  }
})();
<\\/script></body></html>`;

    document.body.appendChild(iframe);
  });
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

export class TerminalController {
  constructor(hooks) {
    this.hooks = hooks;
    this.cwd = '';
    this.history = [];
    this.historyIndex = -1;
    this.lines = [];
    this.isRunning = false;
  }

  getPromptPath() {
    const proj = this.hooks.getProject();
    const slug = (proj?.name || 'workspace')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workspace';
    return this.cwd ? `~/${slug}/${this.cwd}` : `~/${slug}`;
  }

  print(text, level = 'stdout') {
    this.lines.push({ text: String(text), level });
    if (this.lines.length > 400) {
      this.lines = this.lines.slice(-400);
    }
    this.hooks.onOutput();
  }

  clear() {
    this.lines = [];
    this.hooks.onOutput();
  }

  resetForProject() {
    this.cwd = '';
    const proj = this.hooks.getProject();
    this.lines = [
      {
        text: `Terminal aktif di proyek "${proj?.name || 'Workspace'}". Ketik "help" untuk daftar perintah.`,
        level: 'info'
      }
    ];
    this.hooks.onOutput();
  }

  getAutocomplete(rawInput) {
    const project = this.hooks.getProject();
    const trimmed = rawInput.trimStart();
    if (!trimmed) return { value: rawInput, suggestions: [] };

    const parts = trimmed.split(/\s+/);
    if (parts.length === 1 && !rawInput.endsWith(' ')) {
      const prefix = parts[0].toLowerCase();
      const matches = KNOWN_COMMANDS.filter((c) => c.startsWith(prefix));
      if (matches.length === 1) return { value: matches[0] + ' ', suggestions: [] };
      return { value: rawInput, suggestions: matches };
    }

    const lastPart = rawInput.endsWith(' ') ? '' : parts[parts.length - 1];
    const slashIdx = lastPart.lastIndexOf('/');
    const dirPart = slashIdx === -1 ? '' : lastPart.slice(0, slashIdx);
    const namePrefix = slashIdx === -1 ? lastPart : lastPart.slice(slashIdx + 1);
    const lookupDir = normalizePath(dirPart || '.', this.cwd);
    const entries = listDir(project, lookupDir);
    const matches = entries.filter((e) => e.name.toLowerCase().startsWith(namePrefix.toLowerCase()));

    if (matches.length === 1) {
      const match = matches[0];
      const completed = (dirPart ? dirPart + '/' : '') + match.name + (match.type === 'folder' ? '/' : '');
      const base = rawInput.endsWith(' ') ? rawInput : rawInput.slice(0, rawInput.length - lastPart.length);
      return { value: base + completed, suggestions: [] };
    }
    return {
      value: rawInput,
      suggestions: matches.map((m) => m.name + (m.type === 'folder' ? '/' : ''))
    };
  }

  async execute(rawLine) {
    const line = String(rawLine || '').trim();
    if (!line) return;

    this.print(`${this.getPromptPath()} $ ${line}`, 'cmd');
    if (this.history[this.history.length - 1] !== line) {
      this.history.push(line);
      if (this.history.length > 100) this.history.shift();
    }
    this.historyIndex = this.history.length;

    const tokens = tokenizeCommand(line);
    if (tokens.length === 0) return;

    // Handle > or >> redirection
    let redirectMode = null;
    let redirectTarget = null;
    const redirIdx = tokens.findIndex((t) => t === '>' || t === '>>');
    let cmdTokens = tokens;
    if (redirIdx !== -1) {
      redirectMode = tokens[redirIdx];
      redirectTarget = tokens[redirIdx + 1];
      cmdTokens = tokens.slice(0, redirIdx);
      if (!redirectTarget) {
        this.print('Syntax error: file tujuan setelah ">" belum ditentukan.', 'error');
        return;
      }
    }

    const cmd = cmdTokens[0].toLowerCase();
    const args = cmdTokens.slice(1);
    const project = this.hooks.getProject();

    const captured = [];
    const emit = (text, level = 'stdout') => {
      if (redirectMode && level === 'stdout') {
        captured.push(String(text));
      } else {
        this.print(text, level);
      }
    };

    try {
      switch (cmd) {
        case 'help': {
          emit([
            'Perintah Terminal CodingTanpaPC:',
            '  ls [-l] [folder]      Lihat isi folder',
            '  cd <folder>           Pindah folder (cd .. untuk naik)',
            '  pwd                   Tampilkan lokasi folder aktif',
            '  tree [folder]         Tampilkan struktur file berbentuk pohon',
            '  mkdir <folder>        Buat folder baru',
            '  touch <file>          Buat file baru kosong',
            '  cat <file>            Tampilkan isi file',
            '  head / tail <file>    Lihat baris awal / akhir file',
            '  wc <file>             Hitung jumlah baris, kata, dan karakter',
            '  echo <teks> > <file>  Tulis teks ke file (>> untuk menambah)',
            '  mv <asal> <tujuan>    Pindahkan atau ganti nama file/folder',
            '  cp <asal> <tujuan>    Salin file',
            '  rm [-r] <path>        Hapus file atau folder',
            '  grep <kata> [file]    Cari teks di file proyek',
            '  find [kata]           Cari nama file di proyek',
            '  code <file>           Buka file di editor',
            '  format <file>         Rapikan format kode file',
            '  run / preview         Jalankan Live Preview',
            '  node <file.js>        Jalankan JavaScript (mendukung fs & console)',
            '  node -e "<kode>"      Jalankan satu baris JavaScript',
            '  python <file.py>      Jalankan Python 3 via Pyodide WebAssembly',
            '  json <file.json>      Validasi dan tampilkan JSON rapi',
            '  clear / history       Bersihkan layar / lihat riwayat perintah'
          ].join('\n'));
          break;
        }

        case 'clear':
        case 'cls': {
          this.clear();
          return;
        }

        case 'pwd': {
          emit('/' + this.cwd);
          break;
        }

        case 'whoami': {
          emit('developer');
          break;
        }

        case 'uname': {
          emit('CodingTanpaPC WebShell (Browser VFS)');
          break;
        }

        case 'date': {
          emit(new Date().toLocaleString('id-ID'));
          break;
        }

        case 'history': {
          this.history.forEach((item, idx) => emit(`${String(idx + 1).padStart(3, ' ')}  ${item}`));
          break;
        }

        case 'ls':
        case 'dir': {
          const flags = args.filter((a) => a.startsWith('-'));
          const targets = args.filter((a) => !a.startsWith('-'));
          const longMode = flags.some((f) => f.includes('l'));
          const targetDir = normalizePath(targets[0] || '.', this.cwd);

          if (!folderExists(project, targetDir)) {
            this.print(`ls: "${targets[0]}" tidak ditemukan.`, 'error');
            return;
          }
          const items = listDir(project, targetDir);
          if (items.length === 0) {
            emit('(folder kosong)', 'muted');
          } else if (longMode) {
            items.forEach((item) => {
              if (item.type === 'folder') {
                emit(`drwxr-xr-x       -  ${item.name}/`);
              } else {
                emit(`-rw-r--r--  ${formatBytes(item.size).padStart(7, ' ')}  ${item.name}`);
              }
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
          if (!folderExists(project, next)) {
            this.print(`cd: folder "${dest}" tidak ditemukan.`, 'error');
            return;
          }
          this.cwd = next;
          break;
        }

        case 'tree': {
          const targetDir = normalizePath(args[0] || '.', this.cwd);
          if (!folderExists(project, targetDir)) {
            this.print(`tree: "${args[0]}" tidak ditemukan.`, 'error');
            return;
          }
          const nodes = buildTree(project, targetDir);
          const out = [targetDir || '.'];
          const walk = (list, prefix) => {
            list.forEach((node, idx) => {
              const isLast = idx === list.length - 1;
              const branch = isLast ? '└── ' : '├── ';
              out.push(prefix + branch + node.name + (node.type === 'folder' ? '/' : ''));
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
          if (targets.length === 0) {
            this.print('Penggunaan: mkdir <nama-folder>', 'error');
            return;
          }
          for (const raw of targets) {
            const target = normalizePath(raw, this.cwd);
            createFolder(project, target);
          }
          this.hooks.onVfsChanged();
          emit(`Folder dibuat: ${targets.join(', ')}`, 'success');
          break;
        }

        case 'touch': {
          if (args.length === 0) {
            this.print('Penggunaan: touch <nama-file>', 'error');
            return;
          }
          for (const raw of args) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target)) {
              writeFile(project, target, '');
            }
          }
          this.hooks.onVfsChanged();
          emit(`File siap: ${args.join(', ')}`, 'success');
          break;
        }

        case 'cat': {
          if (args.length === 0) {
            this.print('Penggunaan: cat <nama-file>', 'error');
            return;
          }
          for (const raw of args) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target)) {
              this.print(`cat: "${raw}" tidak ditemukan.`, 'error');
              return;
            }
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
            } else {
              fileArgs.push(args[i]);
            }
          }
          if (!fileArgs[0]) {
            this.print(`Penggunaan: ${cmd} [-n jumlah] <nama-file>`, 'error');
            return;
          }
          const target = normalizePath(fileArgs[0], this.cwd);
          if (!fileExists(project, target)) {
            this.print(`${cmd}: "${fileArgs[0]}" tidak ditemukan.`, 'error');
            return;
          }
          const allLines = (readFile(project, target) || '').split('\n');
          const slice = cmd === 'head' ? allLines.slice(0, count) : allLines.slice(-count);
          emit(slice.join('\n'));
          break;
        }

        case 'wc': {
          if (!args[0]) {
            this.print('Penggunaan: wc <nama-file>', 'error');
            return;
          }
          const target = normalizePath(args[0], this.cwd);
          if (!fileExists(project, target)) {
            this.print(`wc: "${args[0]}" tidak ditemukan.`, 'error');
            return;
          }
          const text = readFile(project, target) || '';
          const lineCount = text ? text.split('\n').length : 0;
          const words = text.trim() ? text.trim().split(/\s+/).length : 0;
          emit(`${lineCount} baris, ${words} kata, ${text.length} karakter (${target})`);
          break;
        }

        case 'echo': {
          emit(args.join(' '));
          break;
        }

        case 'rm': {
          const flags = args.filter((a) => a.startsWith('-'));
          const targets = args.filter((a) => !a.startsWith('-'));
          const recursive = flags.some((f) => f.includes('r') || f.includes('R'));
          if (targets.length === 0) {
            this.print('Penggunaan: rm [-r] <file-atau-folder>', 'error');
            return;
          }
          for (const raw of targets) {
            const target = normalizePath(raw, this.cwd);
            if (!fileExists(project, target) && folderExists(project, target) && !recursive) {
              this.print(`rm: "${raw}" adalah folder. Gunakan rm -r ${raw}`, 'error');
              return;
            }
            const removed = deleteNode(project, target);
            this.hooks.onFilesRemoved(removed);
          }
          this.hooks.onVfsChanged();
          emit(`Dihapus: ${targets.join(', ')}`, 'success');
          break;
        }

        case 'mv': {
          if (args.length < 2) {
            this.print('Penggunaan: mv <asal> <tujuan>', 'error');
            return;
          }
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
          if (args.length < 2) {
            this.print('Penggunaan: cp <file-asal> <tujuan>', 'error');
            return;
          }
          const src = normalizePath(args[0], this.cwd);
          const dst = normalizePath(args[1], this.cwd);
          const created = copyFile(project, src, dst);
          this.hooks.onVfsChanged();
          emit(`Disalin ke ${created}`, 'success');
          break;
        }

        case 'grep': {
          if (!args[0]) {
            this.print('Penggunaan: grep <kata-kunci> [file]', 'error');
            return;
          }
          const pattern = args[0];
          const scopeFile = args[1] ? normalizePath(args[1], this.cwd) : null;
          const matches = searchInProject(project, pattern, false).filter(
            (r) => !scopeFile || r.path === scopeFile
          );
          if (matches.length === 0) {
            emit(`Tidak ada kecocokan untuk "${pattern}".`, 'muted');
          } else {
            matches.forEach((res) => {
              res.matches.forEach((m) => {
                emit(`${res.path}:${m.line}: ${m.text.trim()}`);
              });
            });
          }
          break;
        }

        case 'find': {
          const q = (args[0] || '').toLowerCase();
          const paths = Object.keys(project.files)
            .sort()
            .filter((p) => !q || p.toLowerCase().includes(q));
          if (paths.length === 0) {
            emit('Tidak ada file yang cocok.', 'muted');
          } else {
            paths.forEach((p) => emit(p));
          }
          break;
        }

        case 'code':
        case 'edit': {
          if (!args[0]) {
            this.print('Penggunaan: code <nama-file>', 'error');
            return;
          }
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
          if (!target || !fileExists(project, target)) {
            this.print('File tidak ditemukan untuk dirapikan.', 'error');
            return;
          }
          const lang = getLanguageInfo(target).id;
          const formatted = formatCode(readFile(project, target), lang);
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
                await this.runNodeFile(target, args.slice(1));
                break;
              }
              if (lang.runnable === 'python') {
                await this.runPythonFile(target);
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
          const target = normalizePath(args[0] || this.hooks.getActiveFile(), this.cwd);
          if (!target || !fileExists(project, target)) {
            this.print('Penggunaan: json <file.json>', 'error');
            return;
          }
          const parsed = JSON.parse(readFile(project, target));
          emit(JSON.stringify(parsed, null, 2));
          break;
        }

        case 'node': {
          if (args.length === 0) {
            this.print('Penggunaan: node <file.js> atau node -e "console.log(1+1)"', 'info');
            return;
          }
          if (args[0] === '-e' || args[0] === '--eval') {
            const inlineCode = args.slice(1).join(' ');
            if (!inlineCode) {
              this.print('Penggunaan: node -e "console.log(2 + 2)"', 'error');
              return;
            }
            await this.runNodeCode(inlineCode, []);
          } else {
            const target = normalizePath(args[0], this.cwd);
            await this.runNodeFile(target, args.slice(1));
          }
          break;
        }

        case 'python':
        case 'python3':
        case 'py': {
          if (args.length === 0) {
            this.print('Penggunaan: python <file.py> atau python -c "print(1+1)"', 'info');
            return;
          }
          if (args[0] === '-c') {
            const inlineCode = args.slice(1).join(' ');
            await this.runPythonCode(inlineCode);
          } else {
            const target = normalizePath(args[0], this.cwd);
            await this.runPythonFile(target);
          }
          break;
        }

        default: {
          this.print(`Perintah "${cmd}" tidak dikenal. Ketik "help" untuk melihat daftar perintah.`, 'error');
          return;
        }
      }

      if (redirectMode && redirectTarget) {
        const dst = normalizePath(redirectTarget, this.cwd);
        const textOut = captured.join('\n') + (captured.length ? '\n' : '');
        const prev = redirectMode === '>>' && fileExists(project, dst) ? readFile(project, dst) : '';
        writeFile(project, dst, prev + textOut);
        this.hooks.onVfsChanged(dst);
      }
    } catch (err) {
      this.print(`Error: ${err.message || err}`, 'error');
    }
  }

  async runNodeFile(path, argv = []) {
    const project = this.hooks.getProject();
    if (!fileExists(project, path)) {
      this.print(`node: file "${path}" tidak ditemukan.`, 'error');
      return;
    }
    await this.runNodeCode(readFile(project, path), [path, ...argv]);
  }

  async runNodeCode(code, argv = []) {
    const project = this.hooks.getProject();
    this.isRunning = true;
    this.hooks.onStatusChange(true);
    try {
      const result = await runSandboxedJs(code, { ...project.files }, this.cwd, argv);
      result.logs.forEach((item) => this.print(item.text, item.level));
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
    } finally {
      this.isRunning = false;
      this.hooks.onStatusChange(false);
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
    this.isRunning = true;
    this.hooks.onStatusChange(true);
    try {
      const pyodide = await ensurePyodide((msg, lvl) => this.print(msg, lvl));
      // Sync VFS files into /workspace in Pyodide FS
      const root = '/workspace';
      try { pyodide.FS.mkdir(root); } catch (e) {}

      const ensureDirs = (relPath) => {
        const parts = relPath.split('/');
        parts.pop();
        let cur = root;
        for (const p of parts) {
          cur += '/' + p;
          try { pyodide.FS.mkdir(cur); } catch (e) {}
        }
      };

      for (const [fPath, content] of Object.entries(project.files)) {
        ensureDirs(fPath);
        pyodide.FS.writeFile(`${root}/${fPath}`, content);
      }

      const workDir = this.cwd ? `${root}/${this.cwd}` : root;
      try { pyodide.FS.chdir(workDir); } catch (e) { pyodide.FS.chdir(root); }

      pyodide.setStdout({
        batched: (str) => this.print(str, 'stdout')
      });
      pyodide.setStderr({
        batched: (str) => this.print(str, 'error')
      });

      await pyodide.runPythonAsync(code);
    } catch (err) {
      this.print(err.message || String(err), 'error');
    } finally {
      this.isRunning = false;
      this.hooks.onStatusChange(false);
    }
  }
}
