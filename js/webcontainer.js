// On-demand WebContainers bridge for real Node.js, npm, and jsh inside the browser.
// Works automatically when hosted with COOP/COEP headers (Vercel via vercel.json
// or Cloudflare Pages/Netlify via _headers).

let wcInstance = null;
let wcBootPromise = null;
let serverListenerAttached = false;
let latestServerReadyCb = null;

const SKIP_PULL_DIRS = new Set(['node_modules', '.git', '.npm', '.cache', 'dist']);
const SKIP_PULL_FILES = new Set(['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']);

export function isWebContainerSupported() {
  return typeof window !== 'undefined' && window.crossOriginIsolated === true;
}

export function getWebContainerInstance() {
  return wcInstance;
}

function vfsToWebContainerTree(files) {
  const tree = {};
  for (const [rawPath, content] of Object.entries(files || {})) {
    const parts = rawPath.split('/').filter(Boolean);
    let cursor = tree;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      if (isLast) {
        cursor[part] = { file: { contents: String(content) } };
      } else {
        if (!cursor[part]) {
          cursor[part] = { directory: {} };
        }
        cursor = cursor[part].directory;
      }
    }
  }
  return tree;
}

export function cleanTerminalChunkLine(rawLine) {
  // Strip ANSI CSI and OSC escape sequences
  let s = String(rawLine || '')
    .replace(/\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)/g, '')
    .replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\x1B[@-Z\\-_]/g, '');

  // Emulate carriage return overwrite: keep text after the last \r
  if (s.includes('\r')) {
    const segs = s.split('\r');
    // Pick last non-empty segment, or empty if overwritten cleanly
    let picked = '';
    for (let i = segs.length - 1; i >= 0; i--) {
      const candidate = segs[i];
      if (candidate.trim() && !/^[\\|/\-\s⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]+$/.test(candidate)) {
        picked = candidate;
        break;
      }
    }
    s = picked;
  }

  // Drop spinner-only lines and leading lone spinner glyph before spaces
  if (/^[\\|/\-\s⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]+$/.test(s)) return '';
  s = s.replace(/^[\\|/\-⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏](?=\S)/, '');
  return s.trimEnd();
}

export async function bootWebContainer(files, onLog) {
  if (!isWebContainerSupported()) {
    throw new Error(
      'WebContainer membutuhkan isolasi cross-origin (COOP/COEP). Deploy proyek ini gratis ke Vercel (vercel.json sudah disiapkan) atau Cloudflare Pages (_headers sudah disiapkan) untuk mengaktifkan Node.js & npm asli.'
    );
  }

  if (wcInstance) {
    await syncFilesToWebContainer(files);
    return wcInstance;
  }

  if (wcBootPromise) return wcBootPromise;

  wcBootPromise = (async () => {
    if (onLog) onLog('Memuat WebContainer API dan menyalakan Node.js di browser...', 'info');
    const mod = await import('https://cdn.jsdelivr.net/npm/@webcontainer/api@1.5.1/+esm');
    const WebContainer = mod.WebContainer || mod.default?.WebContainer;
    if (!WebContainer) {
      throw new Error('Gagal memuat WebContainer API dari CDN.');
    }
    const instance = await WebContainer.boot();
    await instance.mount(vfsToWebContainerTree(files));
    wcInstance = instance;

    if (!serverListenerAttached) {
      serverListenerAttached = true;
      instance.on('server-ready', (port, url) => {
        if (latestServerReadyCb) latestServerReadyCb(port, url);
      });
    }

    if (onLog) onLog('WebContainer Node.js & npm aktif. Paket node_modules dan CLI global siap digunakan.', 'success');
    return instance;
  })();

  try {
    return await wcBootPromise;
  } catch (err) {
    wcBootPromise = null;
    throw err;
  }
}

export async function syncFilesToWebContainer(files) {
  if (!wcInstance) return;
  await wcInstance.mount(vfsToWebContainerTree(files));
}

export async function pullFilesFromWebContainer(maxFiles = 80) {
  if (!wcInstance) return {};
  const collected = {};
  let count = 0;

  async function walk(relDir) {
    if (count >= maxFiles) return;
    let entries;
    try {
      entries = await wcInstance.fs.readdir(relDir || '.', { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (count >= maxFiles) break;
      const name = entry.name;
      const fullPath = relDir ? `${relDir}/${name}` : name;

      if (entry.isDirectory()) {
        if (SKIP_PULL_DIRS.has(name)) continue;
        await walk(fullPath);
      } else if (entry.isFile()) {
        if (SKIP_PULL_FILES.has(name)) continue;
        try {
          const text = await wcInstance.fs.readFile(fullPath, 'utf-8');
          if (text.length <= 150_000 && !text.includes('\u0000')) {
            collected[fullPath] = text;
            count++;
          }
        } catch {
          // Skip unreadable or binary files
        }
      }
    }
  }

  await walk('');
  return collected;
}

export async function runInWebContainer(command, args, files, onOutput, onServerReady, cwd = '') {
  const instance = await bootWebContainer(files, onOutput);
  if (onServerReady) latestServerReadyCb = onServerReady;

  const spawnOpts = cwd ? { cwd } : undefined;
  const proc = await instance.spawn(command, args, spawnOpts);
  const reader = proc.output.getReader();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split('\n');
    buffer = parts.pop() || '';
    for (const rawLine of parts) {
      const clean = cleanTerminalChunkLine(rawLine);
      if (clean.length > 0) {
        onOutput(clean, 'stdout');
      }
    }
  }
  if (buffer) {
    const clean = cleanTerminalChunkLine(buffer);
    if (clean.length > 0) {
      onOutput(clean, 'stdout');
    }
  }

  const exitCode = await proc.exit;
  const updatedFiles = await pullFilesFromWebContainer();
  return { exitCode, updatedFiles };
}
