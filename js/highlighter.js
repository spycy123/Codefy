function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function span(cls, raw) {
  return `<span class="${cls}">${escapeHtml(raw)}</span>`;
}

function highlightHTML(code) {
  const tokenRe = /(<!--[\s\S]*?-->)|(<!DOCTYPE[^>]*>)|(<\/?)([a-zA-Z][\w:-]*)([\s\S]*?)(\/?>)/gi;
  let result = '';
  let lastIndex = 0;

  code.replace(tokenRe, (match, comment, doctype, open, tagName, attrs, close, offset) => {
    result += escapeHtml(code.slice(lastIndex, offset));

    if (comment) {
      result += span('tok-comment', comment);
    } else if (doctype) {
      result += span('tok-punct', doctype);
    } else {
      const highlightedAttrs = highlightHtmlAttrs(attrs || '');
      result +=
        span('tok-punct', open) +
        span('tok-tag', tagName) +
        highlightedAttrs +
        span('tok-punct', close);
    }

    lastIndex = offset + match.length;
    return match;
  });

  result += escapeHtml(code.slice(lastIndex));
  return result;
}

function highlightHtmlAttrs(attrText) {
  const attrRe = /([a-zA-Z_:][\w:.-]*)(\s*=\s*)?("[^"]*"|'[^']*'|[^\s"'=<>`]+)?/g;
  let out = '';
  let last = 0;

  attrText.replace(attrRe, (match, name, eq, val, offset) => {
    out += escapeHtml(attrText.slice(last, offset));
    out += span('tok-attr', name);
    if (eq) out += span('tok-punct', eq);
    if (val) out += span('tok-string', val);
    last = offset + match.length;
    return match;
  });

  out += escapeHtml(attrText.slice(last));
  return out;
}

function highlightCSS(code) {
  const tokenRe = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[a-zA-Z-]+)|([a-zA-Z-]+)(?=\s*:)|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|dvh|s|ms|deg|fr)?\b)|([{}();:])/g;
  let out = '';
  let last = 0;

  code.replace(tokenRe, (match, comment, str, atRule, prop, num, punct, offset) => {
    out += escapeHtml(code.slice(last, offset));

    if (comment) out += span('tok-comment', comment);
    else if (str) out += span('tok-string', str);
    else if (atRule) out += span('tok-keyword', atRule);
    else if (prop) out += span('tok-prop', prop);
    else if (num) out += span('tok-number', num);
    else if (punct) out += span('tok-punct', punct);
    else out += escapeHtml(match);

    last = offset + match.length;
    return match;
  });

  out += escapeHtml(code.slice(last));
  return out;
}

const JS_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
  'do', 'switch', 'case', 'break', 'continue', 'default', 'try', 'catch',
  'finally', 'throw', 'new', 'class', 'extends', 'super', 'this', 'import',
  'export', 'from', 'as', 'async', 'await', 'typeof', 'instanceof', 'in',
  'of', 'void', 'delete', 'true', 'false', 'null', 'undefined',
  'interface', 'type', 'enum', 'implements', 'private', 'public', 'protected', 'readonly'
]);

function highlightJS(code) {
  const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_$][\w$]*\b)(?=\s*\()|(\b[a-zA-Z_$][\w$]*\b)/g;
  let out = '';
  let last = 0;

  code.replace(tokenRe, (match, comment, str, num, fnCall, ident, offset) => {
    out += escapeHtml(code.slice(last, offset));

    if (comment) out += span('tok-comment', comment);
    else if (str) out += span('tok-string', str);
    else if (num) out += span('tok-number', num);
    else if (fnCall) out += JS_KEYWORDS.has(fnCall) ? span('tok-keyword', fnCall) : span('tok-func', fnCall);
    else if (ident) out += JS_KEYWORDS.has(ident) ? span('tok-keyword', ident) : escapeHtml(ident);
    else out += escapeHtml(match);

    last = offset + match.length;
    return match;
  });

  out += escapeHtml(code.slice(last));
  return out;
}

function highlightJSON(code) {
  const tokenRe = /("(?:\\.|[^"\\])*")(\s*:)?|(\btrue\b|\bfalse\b|\bnull\b)|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([{}[\],:])/g;
  let out = '';
  let last = 0;

  code.replace(tokenRe, (match, str, colon, lit, num, punct, offset) => {
    out += escapeHtml(code.slice(last, offset));

    if (str) {
      out += colon ? span('tok-prop', str) + span('tok-punct', colon) : span('tok-string', str);
    } else if (lit) {
      out += span('tok-keyword', lit);
    } else if (num) {
      out += span('tok-number', num);
    } else if (punct) {
      out += span('tok-punct', punct);
    } else {
      out += escapeHtml(match);
    }

    last = offset + match.length;
    return match;
  });

  out += escapeHtml(code.slice(last));
  return out;
}

const PY_KEYWORDS = new Set([
  'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not',
  'and', 'or', 'is', 'None', 'True', 'False', 'import', 'from', 'as', 'try',
  'except', 'finally', 'raise', 'with', 'pass', 'break', 'continue', 'lambda',
  'yield', 'global', 'nonlocal', 'assert', 'del', 'async', 'await'
]);

function highlightPython(code) {
  const tokenRe = /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|f?"(?:\\.|[^"\\])*"|f?'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_]\w*\b)(?=\s*\()|(\b[a-zA-Z_]\w*\b)/g;
  let out = '';
  let last = 0;

  code.replace(tokenRe, (match, comment, str, num, fnCall, ident, offset) => {
    out += escapeHtml(code.slice(last, offset));

    if (comment) out += span('tok-comment', comment);
    else if (str) out += span('tok-string', str);
    else if (num) out += span('tok-number', num);
    else if (fnCall) out += PY_KEYWORDS.has(fnCall) ? span('tok-keyword', fnCall) : span('tok-func', fnCall);
    else if (ident) out += PY_KEYWORDS.has(ident) ? span('tok-keyword', ident) : escapeHtml(ident);
    else out += escapeHtml(match);

    last = offset + match.length;
    return match;
  });

  out += escapeHtml(code.slice(last));
  return out;
}

function highlightMarkdown(code) {
  const lines = code.split('\n');
  let inFence = false;
  return lines
    .map((line) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return span('tok-punct', line);
      }
      if (inFence) return span('tok-string', line);
      if (/^\s*#{1,6}\s/.test(line)) return span('tok-keyword', line);
      if (/^\s*[-*+]\s/.test(line)) {
        return line.replace(/^(\s*[-*+]\s)(.*)$/, (_, bullet, rest) => span('tok-punct', bullet) + highlightInlineMd(rest));
      }
      return highlightInlineMd(line);
    })
    .join('\n');
}

function highlightInlineMd(text) {
  const tokenRe = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/g;
  let out = '';
  let last = 0;
  text.replace(tokenRe, (match, codeSpan, bold, link, offset) => {
    out += escapeHtml(text.slice(last, offset));
    if (codeSpan) out += span('tok-string', codeSpan);
    else if (bold) out += span('tok-attr', bold);
    else if (link) out += span('tok-func', link);
    last = offset + match.length;
    return match;
  });
  out += escapeHtml(text.slice(last));
  return out;
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'CREATE', 'TABLE', 'DROP', 'ALTER', 'JOIN', 'LEFT', 'RIGHT',
  'INNER', 'ON', 'AS', 'AND', 'OR', 'NOT', 'ORDER', 'BY', 'GROUP', 'LIMIT',
  'PRIMARY', 'KEY', 'NULL', 'INT', 'TEXT', 'VARCHAR', 'BOOLEAN', 'DISTINCT'
]);

function highlightSQL(code) {
  const tokenRe = /(--[^\n]*)|('(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_]\w*\b)/g;
  let out = '';
  let last = 0;
  code.replace(tokenRe, (match, comment, str, num, ident, offset) => {
    out += escapeHtml(code.slice(last, offset));
    if (comment) out += span('tok-comment', comment);
    else if (str) out += span('tok-string', str);
    else if (num) out += span('tok-number', num);
    else if (ident) out += SQL_KEYWORDS.has(ident.toUpperCase()) ? span('tok-keyword', ident) : escapeHtml(ident);
    last = offset + match.length;
    return match;
  });
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightShell(code) {
  const tokenRe = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\$[a-zA-Z_]\w*|\$\{[^}]+\})|(\b(?:echo|cd|ls|mkdir|touch|cat|rm|mv|cp|grep|node|python|export|if|then|fi|for|do|done)\b)/g;
  let out = '';
  let last = 0;
  code.replace(tokenRe, (match, comment, str, variable, cmd, offset) => {
    out += escapeHtml(code.slice(last, offset));
    if (comment) out += span('tok-comment', comment);
    else if (str) out += span('tok-string', str);
    else if (variable) out += span('tok-attr', variable);
    else if (cmd) out += span('tok-keyword', cmd);
    last = offset + match.length;
    return match;
  });
  out += escapeHtml(code.slice(last));
  return out;
}

export function highlightCode(code, lang) {
  const safe = String(code || '');
  const suffix = safe.endsWith('\n') ? ' ' : '';
  switch (lang) {
    case 'html':
      return highlightHTML(safe) + suffix;
    case 'css':
      return highlightCSS(safe) + suffix;
    case 'js':
    case 'ts':
      return highlightJS(safe) + suffix;
    case 'json':
      return highlightJSON(safe) + suffix;
    case 'py':
      return highlightPython(safe) + suffix;
    case 'md':
      return highlightMarkdown(safe) + suffix;
    case 'sql':
      return highlightSQL(safe) + suffix;
    case 'sh':
      return highlightShell(safe) + suffix;
    default:
      return escapeHtml(safe) + suffix;
  }
}
