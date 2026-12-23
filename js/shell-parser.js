// POSIX-style shell line parser supporting:
// - Command chains: `;`, `&&`, `||`
// - Pipelines: `cmd1 | cmd2 | cmd3`
// - Output redirection: `> file`, `>> file`
// - Single/double quotes, backslash escapes
// - Lazy per-stage environment variable expansion (`$VAR`, `${VAR}`, `$?`)
// - Lazy per-stage glob expansion (`*`, `?`) against VFS entries

import { normalizePath, listDir } from './vfs.js';

export function expandEnvVars(str, env = {}, singleQuoted = false) {
  if (singleQuoted) return str;
  return String(str).replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*|\?)/g, (_, braced, bare) => {
    const key = braced || bare;
    if (key === '?') return String(env['?'] ?? '0');
    return Object.prototype.hasOwnProperty.call(env, key) ? String(env[key]) : '';
  });
}

function globToRegex(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const regexStr = '^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
  return new RegExp(regexStr);
}

export function expandGlobToken(token, project, cwd) {
  if (!token || (!token.includes('*') && !token.includes('?'))) return [token];
  if (token.startsWith('http://') || token.startsWith('https://')) return [token];

  const slashIdx = token.lastIndexOf('/');
  const dirPart = slashIdx === -1 ? '' : token.slice(0, slashIdx);
  const patternPart = slashIdx === -1 ? token : token.slice(slashIdx + 1);
  const lookupDir = normalizePath(dirPart || '.', cwd);

  const entries = listDir(project, lookupDir);
  const re = globToRegex(patternPart);
  const matched = entries
    .filter((e) => re.test(e.name))
    .map((e) => (dirPart ? `${dirPart}/${e.name}` : e.name));

  return matched.length > 0 ? matched : [token];
}

export function lexShellLine(input) {
  const tokens = [];
  let current = '';
  let hasWord = false;
  let wasQuoted = false;
  let wasSingleQuoted = false;
  let quote = null;
  let escaped = false;

  const pushWord = () => {
    if (hasWord || current.length > 0) {
      tokens.push({
        type: 'word',
        value: current,
        quoted: wasQuoted,
        singleQuoted: wasSingleQuoted
      });
      current = '';
      hasWord = false;
      wasQuoted = false;
      wasSingleQuoted = false;
    }
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (escaped) {
      current += ch;
      hasWord = true;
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
      hasWord = true;
      continue;
    }

    if (ch === '#' && !hasWord && current.length === 0) {
      break;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      hasWord = true;
      wasQuoted = true;
      if (ch === "'") wasSingleQuoted = true;
      continue;
    }

    if (/\s/.test(ch)) {
      pushWord();
      continue;
    }

    if (ch === '&' && next === '&') {
      pushWord();
      tokens.push({ type: 'op', value: '&&' });
      i++;
      continue;
    }
    if (ch === '|' && next === '|') {
      pushWord();
      tokens.push({ type: 'op', value: '||' });
      i++;
      continue;
    }
    if (ch === '|') {
      pushWord();
      tokens.push({ type: 'pipe', value: '|' });
      continue;
    }
    if (ch === ';') {
      pushWord();
      tokens.push({ type: 'op', value: ';' });
      continue;
    }
    if (ch === '>' && next === '>') {
      pushWord();
      tokens.push({ type: 'redir', value: '>>' });
      i++;
      continue;
    }
    if (ch === '>') {
      pushWord();
      tokens.push({ type: 'redir', value: '>' });
      continue;
    }

    current += ch;
    hasWord = true;
  }

  pushWord();
  return tokens;
}

export function resolveStageTokens(rawWords, env = {}, project = null, cwd = '') {
  const argv = [];
  for (let i = 0; i < rawWords.length; i++) {
    const tok = rawWords[i];
    const expanded = expandEnvVars(tok.value, env, tok.singleQuoted);
    if (!tok.quoted && project && i > 0 && (expanded.includes('*') || expanded.includes('?'))) {
      argv.push(...expandGlobToken(expanded, project, cwd));
    } else {
      argv.push(expanded);
    }
  }
  return argv;
}

export function parseShellCommand(input) {
  const tokens = lexShellLine(input);
  if (tokens.length === 0) return [];

  const chains = [];
  let connector = null;
  let currentPipeline = [];
  let currentWords = [];
  let redirMode = null;
  let redirTargetTok = null;

  const flushStage = () => {
    if (currentWords.length > 0 || redirMode) {
      currentPipeline.push({
        rawWords: currentWords,
        redirMode,
        redirTargetTok
      });
      currentWords = [];
      redirMode = null;
      redirTargetTok = null;
    }
  };

  const flushChain = () => {
    flushStage();
    if (currentPipeline.length > 0) {
      chains.push({ connector, pipeline: currentPipeline });
      currentPipeline = [];
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'op') {
      flushChain();
      connector = tok.value;
    } else if (tok.type === 'pipe') {
      flushStage();
    } else if (tok.type === 'redir') {
      redirMode = tok.value;
      const nextTok = tokens[i + 1];
      if (!nextTok || nextTok.type !== 'word') {
        throw new Error(`Syntax error: file tujuan setelah "${tok.value}" belum ditentukan.`);
      }
      redirTargetTok = nextTok;
      i++;
    } else if (tok.type === 'word') {
      currentWords.push(tok);
    }
  }

  flushChain();
  return chains;
}
