import { getLanguageInfo } from './languages.js';
import { fileExists, readFile, resolveRelativePath } from './vfs.js';

const CONSOLE_BRIDGE_SCRIPT = `<script>
(function() {
  function serialize(val, depth) {
    if (depth > 3) return '[Objek]';
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'string') return val;
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (typeof val === 'function') return '[Function ' + (val.name || 'anonymous') + ']';
    if (val instanceof Error) return (val.name || 'Error') + ': ' + val.message;
    if (Array.isArray(val)) {
      return '[' + val.map(function(v) { return serialize(v, (depth || 0) + 1); }).join(', ') + ']';
    }
    if (typeof val === 'object') {
      try { return JSON.stringify(val); } catch (e) { return String(val); }
    }
    return String(val);
  }

  function post(type, args) {
    try {
      parent.postMessage({
        source: 'codingtanpapc-console',
        type: type,
        message: args.map(function(a) { return serialize(a, 0); }).join(' ')
      }, '*');
    } catch (e) {}
  }

  ['log', 'info', 'warn', 'error'].forEach(function(level) {
    var orig = console[level];
    console[level] = function() {
      var args = Array.prototype.slice.call(arguments);
      post(level, args);
      if (orig) orig.apply(console, args);
    };
  });

  window.addEventListener('error', function(e) {
    var loc = e.lineno ? ' (baris ' + e.lineno + ')' : '';
    post('error', [e.message + loc]);
  });

  window.addEventListener('unhandledrejection', function(e) {
    post('error', ['Unhandled Promise Rejection:', e.reason]);
  });

  window.addEventListener('message', function(e) {
    if (!e.data || e.data.source !== 'codingtanpapc-eval') return;
    try {
      var result = (0, eval)(e.data.code);
      post('info', ['=>', result]);
    } catch (err) {
      post('error', [err]);
    }
  });
})();
<\\/script>`;

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderMarkdownToHtml(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let inCode = false;
  let codeBuf = [];
  let inList = false;

  function flushList() {
    if (inList) {
      html += '</ul>\n';
      inList = false;
    }
  }

  function inline(text) {
    return escapeHtml(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      flushList();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        inCode = false;
        html += `<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>\n`;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      flushList();
      const lvl = hMatch[1].length;
      html += `<h${lvl}>${inline(hMatch[2])}</h${lvl}>\n`;
      continue;
    }
    const liMatch = line.match(/^\s*[-*+]\s+(.*)$/);
    if (liMatch) {
      if (!inList) {
        html += '<ul>\n';
        inList = true;
      }
      html += `<li>${inline(liMatch[1])}</li>\n`;
      continue;
    }
    flushList();
    if (!line.trim()) {
      continue;
    }
    html += `<p>${inline(line)}</p>\n`;
  }
  flushList();
  return html;
}

function buildMarkdownDocument(mdContent, fileName, theme) {
  const isDark = theme === 'dark';
  const bg = isDark ? '#171613' : '#f5f1e8';
  const ink = isDark ? '#efeae0' : '#24221c';
  const surface = isDark ? '#22201b' : '#faf8f2';
  const border = isDark ? '#3a352c' : '#d4cbbd';
  const accent = isDark ? '#e88468' : '#9c3822';
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(fileName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px 24px; background: ${bg}; color: ${ink}; font-family: system-ui, -apple-system, sans-serif; line-height: 1.65; max-width: 720px; margin-inline: auto; }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.4em; margin-bottom: 0.5em; }
    h1 { border-bottom: 1px solid ${border}; padding-bottom: 8px; }
    code { background: ${surface}; border: 1px solid ${border}; padding: 1px 5px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 0.9em; }
    pre { background: ${surface}; border: 1px solid ${border}; padding: 14px; border-radius: 6px; overflow-x: auto; }
    pre code { border: none; padding: 0; background: none; }
    a { color: ${accent}; }
    ul { padding-left: 20px; }
    li { margin-bottom: 6px; }
  </style>
</head>
<body>${renderMarkdownToHtml(mdContent)}</body>
</html>`;
}

function buildSvgDocument(svgContent, fileName, theme) {
  const bg = theme === 'dark' ? '#171613' : '#f5f1e8';
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(fileName)}</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: ${bg}; padding: 24px; }
    svg { max-width: 100%; height: auto; }
  </style>
</head>
<body>${svgContent}</body>
</html>`;
}

function buildEmptyPreviewDocument(message, theme) {
  const isDark = theme === 'dark';
  const bg = isDark ? '#171613' : '#f5f1e8';
  const ink = isDark ? '#efeae0' : '#24221c';
  const muted = isDark ? '#a8a090' : '#595449';
  const border = isDark ? '#3a352c' : '#d4cbbd';
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Live Preview</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: ${bg}; color: ${ink}; font-family: system-ui, sans-serif; }
    .box { max-width: 380px; border: 1px solid ${border}; padding: 20px; border-radius: 6px; text-align: center; }
    h1 { font-size: 1rem; margin: 0 0 8px; }
    p { font-size: 0.875rem; color: ${muted}; margin: 0; line-height: 1.55; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Tidak ada file HTML untuk ditampilkan</h1>
    <p>${escapeHtml(message)}</p>
  </div>
</body>
</html>`;
}

export function pickPreviewEntry(project, activeFile) {
  const activeLang = getLanguageInfo(activeFile);
  if (activeFile && fileExists(project, activeFile)) {
    if (activeLang.runnable === 'markdown' || activeLang.runnable === 'svg') {
      return { path: activeFile, mode: activeLang.runnable };
    }
    if (activeLang.id === 'html') {
      return { path: activeFile, mode: 'html' };
    }
  }
  if (fileExists(project, 'index.html')) {
    return { path: 'index.html', mode: 'html' };
  }
  const anyHtml = Object.keys(project.files).sort().find((p) => getLanguageInfo(p).id === 'html');
  if (anyHtml) {
    return { path: anyHtml, mode: 'html' };
  }
  return { path: activeFile || '', mode: 'none' };
}

export function buildBundledHtml(project, htmlPath, options = {}) {
  const includeConsoleBridge = options.includeConsoleBridge !== false;
  let html = readFile(project, htmlPath) || '';
  const safeBridge = CONSOLE_BRIDGE_SCRIPT.replace('<\\/script>', '</' + 'script>');

  // Inline local <link rel="stylesheet" href="...">
  html = html.replace(
    /<link\b([^>]*?)href=["']([^"']+)["']([^>]*?)\/?>/gi,
    (full, before, href, after) => {
      if (!/rel=["']stylesheet["']/i.test(before + after)) return full;
      const target = resolveRelativePath(htmlPath, href);
      if (target && fileExists(project, target)) {
        const css = readFile(project, target) || '';
        return `<style data-vfs="${escapeHtml(target)}">\n${css}\n</style>`;
      }
      return full;
    }
  );

  // Inline local <script src="..."></script>
  html = html.replace(
    /<script\b([^>]*?)src=["']([^"']+)["']([^>]*?)>\s*<\/script>/gi,
    (full, before, src, after) => {
      const target = resolveRelativePath(htmlPath, src);
      if (target && fileExists(project, target)) {
        const js = (readFile(project, target) || '').replace(/<\/script>/gi, '<\\/script>');
        return `<script${before}${after} data-vfs="${escapeHtml(target)}">\n${js}\n</` + `script>`;
      }
      return full;
    }
  );

  // Wrap partial HTML fragments cleanly
  if (!/<html[\s>]/i.test(html)) {
    html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(project.name || 'Preview')}</title>
  ${includeConsoleBridge ? safeBridge : ''}
</head>
<body>
${html}
</body>
</html>`;
    return html;
  }

  if (includeConsoleBridge) {
    if (/<head[\s>]/i.test(html)) {
      html = html.replace(/<head([^>]*)>/i, `<head$1>\n${safeBridge}`);
    } else {
      html = safeBridge + '\n' + html;
    }
  }

  return html;
}

export function buildPreviewDocument(project, activeFile, theme = 'dark') {
  const entry = pickPreviewEntry(project, activeFile);
  if (entry.mode === 'html') {
    return {
      entryPath: entry.path,
      mode: 'html',
      html: buildBundledHtml(project, entry.path, { includeConsoleBridge: true })
    };
  }
  if (entry.mode === 'markdown') {
    return {
      entryPath: entry.path,
      mode: 'markdown',
      html: buildMarkdownDocument(readFile(project, entry.path) || '', entry.path, theme)
    };
  }
  if (entry.mode === 'svg') {
    return {
      entryPath: entry.path,
      mode: 'svg',
      html: buildSvgDocument(readFile(project, entry.path) || '', entry.path, theme)
    };
  }
  return {
    entryPath: '',
    mode: 'none',
    html: buildEmptyPreviewDocument(
      'Buat file index.html untuk melihat tampilan web, atau jalankan file JS dan Python lewat tab Terminal.',
      theme
    )
  };
}
