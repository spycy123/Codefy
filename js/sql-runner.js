// On-demand SQLite WebAssembly runner powered by sql.js
// Loaded lazily only when user runs a SQL file or `sql` command (zero initial load cost).

let sqlJsModule = null;
let sqlJsLoading = null;

async function ensureSqlJs(onStatus) {
  if (sqlJsModule) return sqlJsModule;
  if (sqlJsLoading) return sqlJsLoading;

  if (onStatus) {
    onStatus('Memuat runtime SQLite (sql.js WebAssembly)...', 'info');
  }

  sqlJsLoading = new Promise((resolve, reject) => {
    const finish = async () => {
      try {
        if (typeof window.initSqlJs !== 'function') {
          throw new Error('initSqlJs tidak tersedia.');
        }
        sqlJsModule = await window.initSqlJs({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/${file}`
        });
        resolve(sqlJsModule);
      } catch (err) {
        sqlJsLoading = null;
        reject(err);
      }
    };

    const existing = document.querySelector('script[data-sqljs-loader]');
    if (existing && typeof window.initSqlJs === 'function') {
      finish();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/sql-wasm.js';
    script.async = true;
    script.dataset.sqljsLoader = '1';
    script.onload = finish;
    script.onerror = () => {
      sqlJsLoading = null;
      reject(new Error('Gagal mengunduh runtime SQLite. Periksa koneksi internet kamu.'));
    };
    document.head.appendChild(script);
  });

  return sqlJsLoading;
}

export function formatSqlTable(columns, values) {
  const rows = [columns.map(String), ...values.map((r) => r.map((v) => (v === null || v === undefined ? 'NULL' : String(v))))];
  const widths = columns.map((_, idx) => Math.max(...rows.map((r) => (r[idx] || '').length), 3));

  const border = '+' + widths.map((w) => '-'.repeat(w + 2)).join('+') + '+';
  const renderRow = (r) => '| ' + widths.map((w, i) => (r[i] || '').padEnd(w, ' ')).join(' | ') + ' |';

  const lines = [border, renderRow(rows[0]), border];
  for (let i = 1; i < rows.length; i++) {
    lines.push(renderRow(rows[i]));
  }
  lines.push(border);
  return lines.join('\n');
}

export async function runSqlScript(sqlText, onStatus) {
  const SQL = await ensureSqlJs(onStatus);
  const db = new SQL.Database();
  try {
    const results = db.exec(sqlText);
    if (!results || results.length === 0) {
      const modified = db.getRowsModified();
      return {
        tables: [],
        summary: modified > 0
          ? `Query SQL selesai dijalankan (${modified} baris terpengaruh).`
          : 'Query SQL selesai dijalankan tanpa output tabel.'
      };
    }
    const tables = results.map((res) => ({
      columns: res.columns,
      values: res.values,
      ascii: formatSqlTable(res.columns, res.values)
    }));
    return { tables, summary: `${tables.length} hasil tabel ditampilkan.` };
  } finally {
    db.close();
  }
}
