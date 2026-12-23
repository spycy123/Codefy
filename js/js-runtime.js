// Enhanced Sandboxed JavaScript & TypeScript Runtime for Codefy Terminal
// Supports CommonJS require('./local.js'), require('./data.json'), virtual fs/path/process/Buffer,
// basic TypeScript type stripping, stdin piping, and persistent interactive JS REPL.

export function stripBasicTypeScript(source) {
  let code = String(source || '');
  // Remove interface and type alias blocks (single-line and simple multi-line)
  code = code.replace(/^\s*(?:export\s+)?interface\s+\w+[^{]*\{[\s\S]*?^\s*\}\s*$/gm, '');
  code = code.replace(/^\s*(?:export\s+)?type\s+\w+\s*=\s*[^;]+;\s*$/gm, '');
  // Remove "as Type" assertions
  code = code.replace(/\s+as\s+[A-Za-z_$][\w$<>[\]|&\s]*(?=[;,\)\]\n])/g, '');
  // Remove simple variable & parameter type annotations (const x: number = 1)
  code = code.replace(/(\b(?:const|let|var)\s+[A-Za-z_$][\w$]*)\s*:\s*[A-Za-z_$][\w$<>[\]|&,\s]*(?=\s*=)/g, '$1');
  // Remove function return types (function foo(a): string {)
  code = code.replace(/(\)\s*):\s*[A-Za-z_$][\w$<>[\]|&,\s]*(?=\s*(?:\{|=>))/g, '$1');
  return code;
}

function buildSandboxRuntimeScript(payloadJson) {
  const safePayload = payloadJson.replace(/<\/script>/gi, '<\\/script>');
  return `<!DOCTYPE html><html><body><script>
(async function() {
  const payload = ${safePayload};
  const files = Object.assign({}, payload.files);
  const runId = payload.runId;
  const baseDir = payload.baseDir || payload.cwd || '';

  function normPath(p, fromDir) {
    let s = String(p || '').replace(/\\\\/g, '/').trim();
    if (s.startsWith('/')) s = s.slice(1);
    else if (fromDir) s = fromDir + '/' + s;
    const out = [];
    for (const seg of s.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') out.pop();
      else out.push(seg);
    }
    return out.join('/');
  }

  function dirname(p) {
    const n = normPath(p, '');
    const i = n.lastIndexOf('/');
    return i === -1 ? '' : n.slice(0, i);
  }

  function basename(p) {
    const n = normPath(p, '');
    const i = n.lastIndexOf('/');
    return i === -1 ? n : n.slice(i + 1);
  }

  function extname(p) {
    const b = basename(p);
    const i = b.lastIndexOf('.');
    return i <= 0 ? '' : b.slice(i);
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
    error: (...a) => sendLog('error', a),
    table: (data) => sendLog('stdout', [data])
  };

  const fs = {
    readFileSync(p) {
      const k = normPath(p, payload.cwd || '');
      if (!Object.prototype.hasOwnProperty.call(files, k)) {
        throw new Error('ENOENT: file tidak ditemukan: ' + p);
      }
      return files[k];
    },
    writeFileSync(p, data) {
      const k = normPath(p, payload.cwd || '');
      files[k] = String(data);
    },
    appendFileSync(p, data) {
      const k = normPath(p, payload.cwd || '');
      files[k] = (files[k] || '') + String(data);
    },
    unlinkSync(p) {
      const k = normPath(p, payload.cwd || '');
      if (!Object.prototype.hasOwnProperty.call(files, k)) {
        throw new Error('ENOENT: file tidak ditemukan: ' + p);
      }
      delete files[k];
    },
    existsSync(p) {
      const k = normPath(p, payload.cwd || '');
      return Object.prototype.hasOwnProperty.call(files, k);
    },
    statSync(p) {
      const k = normPath(p, payload.cwd || '');
      if (!Object.prototype.hasOwnProperty.call(files, k)) {
        throw new Error('ENOENT: path tidak ditemukan: ' + p);
      }
      return {
        size: files[k].length,
        isFile: () => true,
        isDirectory: () => false
      };
    },
    readdirSync(p = '') {
      const k = normPath(p, payload.cwd || '');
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

  const pathMod = {
    join: (...parts) => normPath(parts.join('/'), ''),
    resolve: (...parts) => '/' + normPath(parts.join('/'), payload.cwd || ''),
    dirname,
    basename,
    extname
  };

  const process = {
    cwd: () => '/' + (payload.cwd || ''),
    argv: ['node', ...(payload.argv || [])],
    env: Object.assign({}, payload.env || {}),
    stdinText: payload.stdin || ''
  };

  const Buffer = {
    from(input, enc = 'utf8') {
      if (enc === 'base64') return { toString: () => atob(String(input)) };
      return {
        toString(targetEnc = 'utf8') {
          if (targetEnc === 'base64') return btoa(String(input));
          if (targetEnc === 'hex') {
            return Array.from(new TextEncoder().encode(String(input)))
              .map((b) => b.toString(16).padStart(2, '0')).join('');
          }
          return String(input);
        }
      };
    }
  };

  const moduleCache = {};

  function resolveModule(spec, fromDir) {
    if (spec === 'fs' || spec === 'node:fs') return { builtin: fs };
    if (spec === 'path' || spec === 'node:path') return { builtin: pathMod };
    if (spec === 'process' || spec === 'node:process') return { builtin: process };

    const candidates = [
      normPath(spec, fromDir),
      normPath(spec + '.js', fromDir),
      normPath(spec + '.json', fromDir),
      normPath(spec + '/index.js', fromDir)
    ];
    for (const c of candidates) {
      if (Object.prototype.hasOwnProperty.call(files, c)) {
        return { filePath: c };
      }
    }
    throw new Error('Cannot find module "' + spec + '" (hanya mendukung modul lokal proyek, fs, dan path di mode sandbox)');
  }

  function createRequire(fromDir) {
    return function require(spec) {
      const resolved = resolveModule(spec, fromDir);
      if (resolved.builtin) return resolved.builtin;
      const fp = resolved.filePath;
      if (moduleCache[fp]) return moduleCache[fp].exports;

      const raw = files[fp];
      if (fp.endsWith('.json')) {
        const parsed = JSON.parse(raw);
        moduleCache[fp] = { exports: parsed };
        return parsed;
      }

      const mod = { exports: {} };
      moduleCache[fp] = mod;
      const childReq = createRequire(dirname(fp));
      const fn = new Function(
        'require', 'module', 'exports', 'console', 'fs', 'path', 'process', 'Buffer', '__filename', '__dirname',
        raw
      );
      fn(childReq, mod, mod.exports, console, fs, pathMod, process, Buffer, '/' + fp, '/' + dirname(fp));
      return mod.exports;
    };
  }

  const rootRequire = createRequire(baseDir);

  try {
    const entryMod = { exports: {} };
    const fn = new Function(
      'require', 'module', 'exports', 'console', 'fs', 'path', 'process', 'Buffer', 'stdin',
      'return (async () => {\\n' + payload.code + '\\n})();'
    );
    const ret = await fn(rootRequire, entryMod, entryMod.exports, console, fs, pathMod, process, Buffer, payload.stdin || '');
    if (ret !== undefined) sendLog('info', [ret]);
    parent.postMessage({ runId, type: 'done', ok: true, files }, '*');
  } catch (err) {
    parent.postMessage({ runId, type: 'done', ok: false, error: err ? (err.name + ': ' + err.message) : String(err), files }, '*');
  }
})();
<\\/script></body></html>`;
}

export function runSandboxedJs({ code, files, cwd = '', baseDir = '', argv = [], env = {}, stdin = '', isTypeScript = false }) {
  const execCode = isTypeScript ? stripBasicTypeScript(code) : code;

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

    const payloadJson = JSON.stringify({
      runId,
      code: execCode,
      files,
      cwd,
      baseDir: baseDir || cwd,
      argv,
      env,
      stdin
    });

    iframe.srcdoc = buildSandboxRuntimeScript(payloadJson);
    document.body.appendChild(iframe);
  });
}

// Persistent Interactive JS REPL inside a long-lived sandboxed iframe
export function createJsReplSession() {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.style.display = 'none';
  const sessionId = 'jsrepl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

  let readyResolve;
  const readyPromise = new Promise((r) => { readyResolve = r; });
  const pending = new Map();

  function onMessage(event) {
    const d = event.data;
    if (!d || d.sessionId !== sessionId) return;
    if (d.type === 'ready') {
      readyResolve();
      return;
    }
    const req = pending.get(d.reqId);
    if (!req) return;
    if (d.type === 'log') {
      req.logs.push({ level: d.level, text: d.text });
    } else if (d.type === 'done') {
      pending.delete(d.reqId);
      req.resolve({ ok: d.ok, logs: req.logs, result: d.result, error: d.error });
    }
  }

  window.addEventListener('message', onMessage);

  iframe.srcdoc = `<!DOCTYPE html><html><body><script>
(function() {
  const sessionId = ${JSON.stringify(sessionId)};
  let activeReqId = null;

  function fmt(v) {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.name + ': ' + v.message;
    try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); }
  }

  ['log', 'info', 'warn', 'error'].forEach((lvl) => {
    const orig = console[lvl];
    console[lvl] = (...args) => {
      if (activeReqId) {
        parent.postMessage({ sessionId, reqId: activeReqId, type: 'log', level: lvl === 'log' ? 'stdout' : lvl, text: args.map(fmt).join(' ') }, '*');
      }
      if (orig) orig.apply(console, args);
    };
  });

  window.addEventListener('message', async (e) => {
    const d = e.data;
    if (!d || d.sessionId !== sessionId || d.type !== 'eval') return;
    activeReqId = d.reqId;
    try {
      const code = d.code.trim();
      // Rewrite top-level const/let into global assignment so variables persist across REPL lines
      const normalized = code.replace(/^\\s*(?:const|let)\\s+([A-Za-z_$][\\w$]*)\\s*=/, 'globalThis.$1 =');
      const res = (0, eval)(normalized);
      const awaited = (res && typeof res.then === 'function') ? await res : res;
      parent.postMessage({
        sessionId,
        reqId: d.reqId,
        type: 'done',
        ok: true,
        result: awaited === undefined ? undefined : fmt(awaited)
      }, '*');
    } catch (err) {
      parent.postMessage({
        sessionId,
        reqId: d.reqId,
        type: 'done',
        ok: false,
        error: err ? (err.name + ': ' + err.message) : String(err)
      }, '*');
    } finally {
      activeReqId = null;
    }
  });

  parent.postMessage({ sessionId, type: 'ready' }, '*');
})();
<\\/script></body></html>`;

  document.body.appendChild(iframe);

  return {
    async evalLine(code) {
      await readyPromise;
      const reqId = 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      return new Promise((resolve) => {
        pending.set(reqId, { logs: [], resolve });
        iframe.contentWindow.postMessage({ sessionId, reqId, type: 'eval', code }, '*');
      });
    },
    destroy() {
      window.removeEventListener('message', onMessage);
      iframe.remove();
      pending.clear();
    }
  };
}
