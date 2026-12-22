const EXTENSION_MAP = {
  html: { id: 'html', label: 'HTML', badge: 'HTM', comment: '//', runnable: 'web' },
  htm: { id: 'html', label: 'HTML', badge: 'HTM', comment: '//', runnable: 'web' },
  css: { id: 'css', label: 'CSS', badge: 'CSS', comment: '/*', runnable: 'web' },
  scss: { id: 'css', label: 'SCSS', badge: 'SCS', comment: '//', runnable: 'none' },
  js: { id: 'js', label: 'JavaScript', badge: 'JS', comment: '//', runnable: 'js' },
  mjs: { id: 'js', label: 'JavaScript', badge: 'MJS', comment: '//', runnable: 'js' },
  cjs: { id: 'js', label: 'JavaScript', badge: 'CJS', comment: '//', runnable: 'js' },
  jsx: { id: 'js', label: 'JSX', badge: 'JSX', comment: '//', runnable: 'js' },
  ts: { id: 'ts', label: 'TypeScript', badge: 'TS', comment: '//', runnable: 'js' },
  tsx: { id: 'ts', label: 'TSX', badge: 'TSX', comment: '//', runnable: 'js' },
  json: { id: 'json', label: 'JSON', badge: 'JSN', comment: '', runnable: 'json' },
  md: { id: 'md', label: 'Markdown', badge: 'MD', comment: '', runnable: 'markdown' },
  markdown: { id: 'md', label: 'Markdown', badge: 'MD', comment: '', runnable: 'markdown' },
  py: { id: 'py', label: 'Python', badge: 'PY', comment: '#', runnable: 'python' },
  sql: { id: 'sql', label: 'SQL', badge: 'SQL', comment: '--', runnable: 'sql' },
  sh: { id: 'sh', label: 'Shell', badge: 'SH', comment: '#', runnable: 'none' },
  bash: { id: 'sh', label: 'Shell', badge: 'SH', comment: '#', runnable: 'none' },
  svg: { id: 'html', label: 'SVG', badge: 'SVG', comment: '', runnable: 'svg' },
  xml: { id: 'html', label: 'XML', badge: 'XML', comment: '', runnable: 'none' },
  txt: { id: 'text', label: 'Teks', badge: 'TXT', comment: '', runnable: 'none' },
  env: { id: 'sh', label: 'Env', badge: 'ENV', comment: '#', runnable: 'none' }
};

const FALLBACK_LANG = {
  id: 'text',
  label: 'Teks',
  badge: 'TXT',
  comment: '',
  runnable: 'none'
};

export function getExtension(path) {
  const name = (path || '').split('/').pop() || '';
  if (name.startsWith('.') && !name.slice(1).includes('.')) {
    return name.slice(1).toLowerCase();
  }
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return '';
  return name.slice(idx + 1).toLowerCase();
}

export function getLanguageInfo(path) {
  const ext = getExtension(path);
  return EXTENSION_MAP[ext] || FALLBACK_LANG;
}

export function getStarterContentForFile(path) {
  const ext = getExtension(path);
  const name = (path || '').split('/').pop() || 'file';
  switch (ext) {
    case 'html':
    case 'htm':
      return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name.replace(/\.[^.]+$/, '')}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main>
    <h1>Halo dari ${name}</h1>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
    case 'css':
      return `/* ${name} */
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
`;
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'ts':
      return `// ${name}
console.log('File ${name} berhasil dijalankan.');
`;
    case 'py':
      return `# ${name}
print("Halo dari ${name}")
`;
    case 'json':
      return `{
  "nama": "${name.replace(/\.[^.]+$/, '')}",
  "aktif": true
}
`;
    case 'md':
      return `# ${name.replace(/\.[^.]+$/, '')}

Tulis catatan atau dokumentasi di sini.
`;
    case 'svg':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <rect width="120" height="120" fill="#f5f1e8" stroke="#9c3822" stroke-width="4" />
  <circle cx="60" cy="60" r="28" fill="#9c3822" />
</svg>
`;
    case 'sql':
      return `-- ${name}
CREATE TABLE catatan (id INTEGER PRIMARY KEY, judul TEXT);
INSERT INTO catatan (judul) VALUES ('Belajar SQL dari HP');
SELECT * FROM catatan;
`;
    default:
      return '';
  }
}
