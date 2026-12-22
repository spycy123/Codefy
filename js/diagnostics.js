import { getLanguageInfo } from './languages.js';
import { fileExists, resolveRelativePath } from './vfs.js';

function checkBrackets(code, path) {
  const issues = [];
  const stack = [];
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const closers = new Set([')', ']', '}']);

  let line = 1;
  let col = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    if (ch === '\n') {
      line++;
      col = 0;
      inLineComment = false;
      continue;
    }
    col++;

    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
        col++;
      }
      continue;
    }

    if (inSingle) {
      if (ch === '\\') { i++; col++; continue; }
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') { i++; col++; continue; }
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '\\') { i++; col++; continue; }
      if (ch === '`') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') { inLineComment = true; i++; col++; continue; }
    if (ch === '/' && next === '*') { inBlockComment = true; i++; col++; continue; }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '`') { inTemplate = true; continue; }

    if (pairs[ch]) {
      stack.push({ open: ch, expected: pairs[ch], line, col });
    } else if (closers.has(ch)) {
      const top = stack.pop();
      if (!top) {
        issues.push({
          severity: 'error',
          path,
          line,
          col,
          message: `Tanda penutup "${ch}" tidak memiliki pasangan pembuka.`
        });
      } else if (top.expected !== ch) {
        issues.push({
          severity: 'error',
          path,
          line,
          col,
          message: `Mengharapkan "${top.expected}" (dibuka di baris ${top.line}), tetapi menemukan "${ch}".`
        });
      }
    }
  }

  for (const unclosed of stack) {
    issues.push({
      severity: 'error',
      path,
      line: unclosed.line,
      col: unclosed.col,
      message: `Tanda "${unclosed.open}" belum ditutup.`
    });
  }

  return issues;
}

function checkJSON(code, path) {
  if (!code.trim()) return [];
  try {
    JSON.parse(code);
    return [];
  } catch (err) {
    return [
      {
        severity: 'error',
        path,
        line: 1,
        col: 1,
        message: `JSON tidak valid: ${err.message}`
      }
    ];
  }
}

function checkHtmlLinks(code, path, project) {
  const issues = [];
  const lines = code.split('\n');
  const refRe = /<(?:link[^>]+href|script[^>]+src)\s*=\s*["']([^"']+)["']/gi;

  lines.forEach((lineText, idx) => {
    let m;
    refRe.lastIndex = 0;
    while ((m = refRe.exec(lineText)) !== null) {
      const target = resolveRelativePath(path, m[1]);
      if (target && !fileExists(project, target)) {
        issues.push({
          severity: 'warn',
          path,
          line: idx + 1,
          col: m.index + 1,
          message: `File referensi "${m[1]}" belum ditemukan di proyek.`
        });
      }
    }
  });

  return issues;
}

export function analyzeProject(project) {
  const problems = [];
  const paths = Object.keys(project.files || {}).sort();

  for (const path of paths) {
    const content = project.files[path] || '';
    const lang = getLanguageInfo(path).id;

    if (lang === 'json') {
      problems.push(...checkJSON(content, path));
    } else if (lang === 'js' || lang === 'css') {
      problems.push(...checkBrackets(content, path));
    } else if (lang === 'html') {
      problems.push(...checkHtmlLinks(content, path, project));
    }
  }

  return problems;
}
