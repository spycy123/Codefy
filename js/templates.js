export const TEMPLATES = [
  {
    id: 'starter-web',
    badge: 'Multi-File',
    name: 'Starter Web Studio',
    description: 'Struktur proyek web lengkap dengan folder css, js, data JSON, dan README.',
    defaultFile: 'index.html',
    folders: ['css', 'js', 'data'],
    files: {
      'index.html': `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Starter Studio</title>
  <link rel="stylesheet" href="css/style.css" />
</head>
<body>
  <main class="card">
    <p class="kicker">CODEFY STUDIO</p>
    <h1>Halo dari <em>Browser HP.</em></h1>
    <p class="desc">
      Buat file baru di panel Explorer, edit HTML/CSS/JS, lalu coba ketik
      <code>ls</code> atau <code>node js/info.js</code> di Terminal bawah.
    </p>

    <div class="counter-box">
      <button id="btn-minus" type="button" aria-label="Kurangi">-</button>
      <span id="count">0</span>
      <button id="btn-plus" type="button" aria-label="Tambah">+</button>
    </div>

    <button id="btn-greet" type="button" class="action-btn">Kirim Pesan ke Console</button>
  </main>

  <script src="js/main.js"></script>
</body>
</html>`,
      'css/style.css': `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
  font-family: system-ui, -apple-system, sans-serif;
  background: #f5f1e8;
  color: #24221c;
}

.card {
  width: 100%;
  max-width: 400px;
  background: #faf8f2;
  border: 1px solid #d4cbbd;
  padding: 28px 24px;
  text-align: center;
}

.kicker {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1.4px;
  color: #9c3822;
  margin-bottom: 12px;
}

h1 {
  font-family: Georgia, serif;
  font-size: 1.8rem;
  font-weight: 600;
  line-height: 1.2;
  margin-bottom: 12px;
}

h1 em {
  color: #9c3822;
  font-style: italic;
}

.desc {
  font-size: 0.9rem;
  line-height: 1.6;
  color: #595449;
  margin-bottom: 22px;
}

.desc code {
  background: #e9e2d4;
  padding: 2px 5px;
  font-size: 0.85em;
}

.counter-box {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 16px 0;
  margin-bottom: 20px;
  border-top: 1px solid #d4cbbd;
  border-bottom: 1px solid #d4cbbd;
}

.counter-box button {
  width: 44px;
  height: 44px;
  border: 1px solid #8b8374;
  background: #f5f1e8;
  color: #24221c;
  font-size: 1.25rem;
  cursor: pointer;
}

.counter-box button:hover {
  border-color: #9c3822;
  color: #9c3822;
}

#count {
  font-family: Georgia, serif;
  font-size: 2rem;
  font-weight: 600;
  min-width: 48px;
}

.action-btn {
  width: 100%;
  min-height: 44px;
  padding: 12px;
  border: 1px solid #24221c;
  background: #24221c;
  color: #f5f1e8;
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
}

.action-btn:hover {
  background: #9c3822;
  border-color: #9c3822;
}`,
      'js/main.js': `let count = 0;

const countEl = document.getElementById('count');
const btnPlus = document.getElementById('btn-plus');
const btnMinus = document.getElementById('btn-minus');
const btnGreet = document.getElementById('btn-greet');

function updateCount() {
  countEl.textContent = count;
}

btnPlus.addEventListener('click', () => {
  count++;
  updateCount();
  console.log('Counter naik:', count);
});

btnMinus.addEventListener('click', () => {
  count--;
  updateCount();
  console.log('Counter turun:', count);
});

btnGreet.addEventListener('click', () => {
  console.log('Halo! Output ini muncul di tab Console.');
  btnGreet.textContent = 'Terkirim ke Console';
  setTimeout(() => {
    btnGreet.textContent = 'Kirim Pesan ke Console';
  }, 1400);
});

console.log('Live Preview siap dipakai.');`,
      'js/info.js': `// Jalankan file ini di Terminal dengan perintah: node js/info.js
const config = JSON.parse(fs.readFileSync('data/config.json'));

console.log('Nama proyek:', config.nama);
console.log('Versi:', config.versi);
console.log('File di folder js:', fs.readdirSync('js').join(', '));
`,
      'data/config.json': `{
  "nama": "Starter Web Studio",
  "versi": "2.0.0",
  "bahasa": ["HTML", "CSS", "JavaScript", "JSON", "Python", "SQL"]
}`,
      'README.md': `# Starter Web Studio

Proyek starter multi-file untuk belajar membuat web langsung dari HP di Codefy.

## Struktur Folder
- \`index.html\` halaman utama
- \`css/style.css\` tampilan halaman
- \`js/main.js\` interaksi browser
- \`js/info.js\` contoh skrip yang bisa dijalankan lewat \`node js/info.js\` di Terminal
- \`data/config.json\` contoh file data JSON

## Perintah Terminal yang Bisa Dicoba
\`\`\`bash
ls
tree
cat data/config.json
node js/info.js
\`\`\`
`
    }
  },
  {
    id: 'js-terminal',
    badge: 'JavaScript',
    name: 'Latihan JS & Terminal',
    description: 'Belajar logika JavaScript, baca file JSON, dan jalankan langsung dengan perintah node.',
    defaultFile: 'index.js',
    folders: ['data'],
    files: {
      'index.js': `// Jalankan di Terminal: node index.js
const raw = fs.readFileSync('data/nilai.json');
const daftar = JSON.parse(raw);

let total = 0;
for (const item of daftar) {
  total += item.skor;
  const status = item.skor >= 75 ? 'Lulus' : 'Remedial';
  console.log(\`\${item.nama}: \${item.skor} (\${status})\`);
}

const rata = (total / daftar.length).toFixed(1);
console.log('---');
console.log('Rata-rata kelas:', rata);
`,
      'data/nilai.json': `[
  { "nama": "Andi", "skor": 88 },
  { "nama": "Budi", "skor": 72 },
  { "nama": "Citra", "skor": 95 },
  { "nama": "Dina", "skor": 81 }
]`,
      'README.md': `# Latihan JavaScript & Terminal

Buka panel **Terminal** lalu jalankan:

\`\`\`bash
node index.js
\`\`\`

Kamu juga bisa mengecek JSON dengan perintah \`json data/nilai.json\`.
`
    }
  },
  {
    id: 'python-starter',
    badge: 'Python',
    name: 'Latihan Python Dasar',
    description: 'Tulis dan jalankan kode Python 3 asli di Terminal lewat Pyodide WebAssembly.',
    defaultFile: 'main.py',
    folders: [],
    files: {
      'main.py': `# Jalankan di Terminal dengan perintah: python main.py

def hitung_persegi_panjang(panjang, lebar):
    luas = panjang * lebar
    keliling = 2 * (panjang + lebar)
    return luas, keliling

p, l = 12, 5
luas, keliling = hitung_persegi_panjang(p, l)

print("Halo dari Python di browser!")
print(f"Ukuran: {p} x {l}")
print(f"Luas: {luas}")
print(f"Keliling: {keliling}")
`,
      'README.md': `# Latihan Python Dasar

Buka panel **Terminal** dan ketik:

\`\`\`bash
python main.py
\`\`\`

Runtime Python (Pyodide WebAssembly) akan diunduh sekali saat perintah \`python\` pertama kali dijalankan.
`
    }
  },
  {
    id: 'sql-starter',
    badge: 'SQLite',
    name: 'Latihan SQL & Database',
    description: 'Belajar CREATE TABLE, INSERT, SELECT, dan agregasi SQL langsung di SQLite WebAssembly.',
    defaultFile: 'queries.sql',
    folders: [],
    files: {
      'queries.sql': `-- Klik tombol Run SQL atau ketik di Terminal: sql queries.sql

CREATE TABLE mahasiswa (
  id INTEGER PRIMARY KEY,
  nama TEXT NOT NULL,
  jurusan TEXT NOT NULL,
  ipk REAL NOT NULL
);

INSERT INTO mahasiswa (nama, jurusan, ipk) VALUES
  ('Raka Pratama', 'Informatika', 3.72),
  ('Nadia Putri', 'Sistem Informasi', 3.85),
  ('Bagas Saputra', 'Informatika', 3.40),
  ('Siti Rahma', 'Sistem Informasi', 3.91);

SELECT nama, jurusan, ipk
FROM mahasiswa
WHERE ipk >= 3.50
ORDER BY ipk DESC;

SELECT jurusan, COUNT(*) AS jumlah, ROUND(AVG(ipk), 2) AS rata_ipk
FROM mahasiswa
GROUP BY jurusan;
`,
      'README.md': `# Latihan SQL & SQLite

Klik **Run SQL** di bagian atas atau jalankan di Terminal:

\`\`\`bash
sql queries.sql
\`\`\`

Hasil query akan tampil rapi dalam bentuk tabel langsung di Terminal.
`
    }
  },
  {
    id: 'calculator',
    badge: 'Web App',
    name: 'Kalkulator Mobile',
    description: 'Kalkulator responsif untuk belajar event click dan DOM JavaScript.',
    defaultFile: 'index.html',
    folders: [],
    files: {
      'index.html': `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kalkulator Mobile</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div class="calc">
    <div class="display">
      <div class="expr" id="expr"></div>
      <div class="result" id="result">0</div>
    </div>
    <div class="keys">
      <button class="fn" type="button" data-val="C">C</button>
      <button class="fn" type="button" data-val="DEL">Hps</button>
      <button class="op" type="button" data-val="%">%</button>
      <button class="op" type="button" data-val="/">/</button>

      <button type="button" data-val="7">7</button>
      <button type="button" data-val="8">8</button>
      <button type="button" data-val="9">9</button>
      <button class="op" type="button" data-val="*">x</button>

      <button type="button" data-val="4">4</button>
      <button type="button" data-val="5">5</button>
      <button type="button" data-val="6">6</button>
      <button class="op" type="button" data-val="-">-</button>

      <button type="button" data-val="1">1</button>
      <button type="button" data-val="2">2</button>
      <button type="button" data-val="3">3</button>
      <button class="op" type="button" data-val="+">+</button>

      <button class="zero" type="button" data-val="0">0</button>
      <button type="button" data-val=".">.</button>
      <button class="eq" type="button" data-val="=">=</button>
    </div>
  </div>
  <script src="app.js"></script>
</body>
</html>`,
      'style.css': `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 16px;
  background: #171613;
  font-family: system-ui, sans-serif;
}

.calc {
  width: 100%;
  max-width: 320px;
  background: #22201b;
  border: 1px solid #3d382f;
  border-radius: 12px;
  padding: 18px;
}

.display {
  text-align: right;
  padding: 16px 8px 20px;
  color: #efeae0;
}

.expr {
  min-height: 22px;
  font-size: 14px;
  color: #a8a090;
  word-break: break-all;
}

.result {
  font-size: 34px;
  font-weight: 700;
  margin-top: 4px;
  word-break: break-all;
}

.keys {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

button {
  height: 54px;
  border: 1px solid #3d382f;
  border-radius: 8px;
  background: #2c2923;
  color: #efeae0;
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
}

button:active {
  transform: scale(0.96);
}

.fn { background: #3a362e; color: #d6cfc2; }
.op { background: #334a59; color: #f0f6fa; }
.eq { background: #e88468; color: #171613; border-color: #e88468; }
.zero { grid-column: span 2; }`,
      'app.js': `const exprEl = document.getElementById('expr');
const resultEl = document.getElementById('result');
let expression = '';

document.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.val;

    if (val === 'C') {
      expression = '';
      exprEl.textContent = '';
      resultEl.textContent = '0';
      return;
    }

    if (val === 'DEL') {
      expression = expression.slice(0, -1);
      resultEl.textContent = expression || '0';
      return;
    }

    if (val === '=') {
      if (!expression) return;
      try {
        const sanitized = expression.replace(/[^0-9+\\-*/.%()]/g, '');
        const answer = Function('"use strict"; return (' + sanitized + ')')();
        exprEl.textContent = expression + ' =';
        expression = String(Number(answer.toFixed(8)));
        resultEl.textContent = expression;
      } catch (err) {
        resultEl.textContent = 'Error';
        console.error('Ekspresi tidak valid:', expression);
      }
      return;
    }

    expression += val;
    resultEl.textContent = expression;
  });
});`
    }
  },
  {
    id: 'todo',
    badge: 'Web App',
    name: 'Daftar Tugas (To-Do)',
    description: 'Aplikasi daftar tugas harian yang tersimpan otomatis di browser.',
    defaultFile: 'index.html',
    folders: [],
    files: {
      'index.html': `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Daftar Tugas</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="app">
    <h1>Daftar Tugas</h1>
    <form id="todo-form" class="input-row">
      <label for="todo-input" class="sr-only">Tugas baru</label>
      <input id="todo-input" type="text" placeholder="Tulis tugas baru..." required />
      <button type="submit">Tambah</button>
    </form>
    <ul id="todo-list" class="list"></ul>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
      'style.css': `* { box-sizing: border-box; }

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

body {
  margin: 0;
  padding: 20px;
  min-height: 100vh;
  background: #f5f1e8;
  color: #24221c;
  font-family: system-ui, sans-serif;
}

.app {
  max-width: 440px;
  margin: 0 auto;
  background: #faf8f2;
  padding: 22px;
  border: 1px solid #d4cbbd;
  border-radius: 8px;
}

h1 {
  margin: 0 0 16px;
  font-size: 1.35rem;
}

.input-row {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

input {
  flex: 1;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid #8b8374;
  border-radius: 6px;
  background: #ffffff;
  font-size: 14px;
}

button {
  min-height: 44px;
  padding: 0 16px;
  border: none;
  border-radius: 6px;
  background: #9c3822;
  color: #ffffff;
  font-weight: 600;
  cursor: pointer;
}

.list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: #f5f1e8;
  border: 1px solid #d4cbbd;
  border-radius: 6px;
  gap: 10px;
}

.item.done .todo-toggle {
  text-decoration: line-through;
  color: #595449;
}

.todo-toggle {
  flex: 1;
  text-align: left;
  background: none;
  color: inherit;
  padding: 0;
  font-weight: 400;
}

.del-btn {
  background: #a61b1b;
  color: #ffffff;
  min-height: 36px;
  padding: 6px 10px;
  font-size: 12px;
}`,
      'app.js': `const STORAGE_KEY = 'demo_todo_items_v2';
const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const list = document.getElementById('todo-list');

let todos = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
if (todos.length === 0) {
  todos = [
    { text: 'Belajar struktur folder web', done: true },
    { text: 'Coba perintah ls dan node di Terminal', done: false }
  ];
}

function render() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  list.innerHTML = '';

  todos.forEach((todo, index) => {
    const li = document.createElement('li');
    li.className = 'item' + (todo.done ? ' done' : '');

    const textBtn = document.createElement('button');
    textBtn.type = 'button';
    textBtn.className = 'todo-toggle';
    textBtn.textContent = todo.text;
    textBtn.onclick = () => {
      todos[index].done = !todos[index].done;
      render();
    };

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del-btn';
    del.textContent = 'Hapus';
    del.onclick = () => {
      todos.splice(index, 1);
      render();
    };

    li.append(textBtn, del);
    list.appendChild(li);
  });
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  todos.unshift({ text: value, done: false });
  input.value = '';
  render();
});

render();`
    }
  },
  {
    id: 'blank',
    badge: 'Kosong',
    name: 'Proyek Kosong',
    description: 'Ruang kerja bersih dengan satu file index.html siap tambah file apa saja.',
    defaultFile: 'index.html',
    folders: [],
    files: {
      'index.html': `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Proyek Baru</title>
</head>
<body>
  <h1>Mulai menulis kode di sini</h1>
</body>
</html>
`
    }
  }
];
