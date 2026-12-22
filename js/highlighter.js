function escapeHtml(text) {
  return text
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
  'of', 'void', 'delete', 'true', 'false', 'null', 'undefined'
]);

function highlightJS(code) {
  const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_$][\w$]*\b)(?=\s*\()|(\b[a-zA-Z_$][\w$]*\b)/g;
  let out = '';
  let last = 0;

  code.replace(tokenRe, (match, comment, str, num, fnCall, ident, offset) => {
    out += escapeHtml(code.slice(last, offset));

    if (comment) {
      out += span('tok-comment', comment);
    } else if (str) {
      out += span('tok-string', str);
    } else if (num) {
      out += span('tok-number', num);
    } else if (fnCall) {
      out += JS_KEYWORDS.has(fnCall) ? span('tok-keyword', fnCall) : span('tok-func', fnCall);
    } else if (ident) {
      out += JS_KEYWORDS.has(ident) ? span('tok-keyword', ident) : escapeHtml(ident);
    } else {
      out += escapeHtml(match);
    }

    last = offset + match.length;
    return match;
  });

  out += escapeHtml(code.slice(last));
  return out;
}

export function highlightCode(code, lang) {
  // Trailing space ensures the final empty newline renders identically to textarea
  const suffix = code.endsWith('\n') ? ' ' : '';
  if (lang === 'html') return highlightHTML(code) + suffix;
  if (lang === 'css') return highlightCSS(code) + suffix;
  if (lang === 'js') return highlightJS(code) + suffix;
  return escapeHtml(code) + suffix;
}
