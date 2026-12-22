// On-demand WebContainers bridge for real Node.js & npm inside the browser.
// Works automatically when hosted with COOP/COEP headers (e.g. Vercel via vercel.json
// or Cloudflare Pages/Netlify via _headers). Gracefully explains requirement otherwise.

let wcInstance = null;
let wcBootPromise = null;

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
    if (onLog) onLog('WebContainer Node.js & npm aktif. Kamu bisa jalankan npm init, npm install, atau node.', 'success');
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

export async function runInWebContainer(command, args, files, onOutput, onServerReady) {
  const instance = await bootWebContainer(files, onOutput);

  if (onServerReady) {
    instance.on('server-ready', (port, url) => {
      onServerReady(port, url);
    });
  }

  const proc = await instance.spawn(command, args);
  const reader = proc.output.getReader();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split(/\r?\n/);
    buffer = parts.pop() || '';
    for (const line of parts) {
      // Strip ANSI escape codes when printing into plain log lines
      const clean = line.replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '');
      if (clean.trim().length > 0) {
        onOutput(clean, 'stdout');
      }
    }
  }
  if (buffer.trim()) {
    const clean = buffer.replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '');
    onOutput(clean, 'stdout');
  }

  const exitCode = await proc.exit;
  return exitCode;
}
