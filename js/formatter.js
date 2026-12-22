const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
]);

function formatHTML(code) {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let indent = 0;
  const formatted = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      formatted.push('');
      continue;
    }

    const isClosingStart = /^<\/[a-zA-Z]/.test(trimmed);
    if (isClosingStart) {
      indent = Math.max(0, indent - 1);
    }

    formatted.push('  '.repeat(indent) + trimmed);

    const openMatch = trimmed.match(/^<([a-zA-Z][\w:-]*)(?:\s[^>]*)?>$/);
    if (openMatch) {
      const tag = openMatch[1].toLowerCase();
      if (!VOID_HTML_TAGS.has(tag) && !trimmed.endsWith('/>')) {
        indent++;
      }
    }
  }

  return formatted.join('\n').trim() + '\n';
}

function formatBraced(code) {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let indent = 0;
  const formatted = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      formatted.push('');
      continue;
    }

    const startsWithClose = /^[}\])]/.test(trimmed);
    if (startsWithClose) {
      indent = Math.max(0, indent - 1);
    }

    formatted.push('  '.repeat(indent) + trimmed);

    const stripped = trimmed
      .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '')
      .replace(/\/\/.*$/, '');
    const opens = (stripped.match(/[{\[(]/g) || []).length;
    const closes = (stripped.match(/[}\])]/g) || []).length;
    const delta = opens - closes + (startsWithClose ? 1 : 0);
    indent = Math.max(0, indent + delta);
  }

  return formatted.join('\n').trim() + '\n';
}

function formatJSON(code) {
  try {
    return JSON.stringify(JSON.parse(code), null, 2) + '\n';
  } catch (err) {
    return code;
  }
}

export function formatCode(code, lang) {
  if (!code || !code.trim()) return code;
  if (lang === 'html') return formatHTML(code);
  if (lang === 'json') return formatJSON(code);
  if (lang === 'css' || lang === 'js' || lang === 'ts') return formatBraced(code);
  return code
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n');
}
