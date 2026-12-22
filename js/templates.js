export const TEMPLATES = [
  {
    id: 'starter',
    badge: 'Rekomendasi',
    name: 'Starter Studio',
    description: 'Halaman interaktif pertama dengan tombol counter dan output console.',
    html: `<main class="card">
  <span class="badge">LIVE SERVER · NO. 001</span>
  <h1>Halo dari <em>CodingTanpaPC.</em></h1>
  <p>Edit kode HTML, CSS, atau JavaScript di editor dan lihat hasilnya langsung di sini—tanpa perlu laptop.</p>

  <div class="counter-box">
    <button id="btn-minus" aria-label="Kurangi">−</button>
    <span id="count">0</span>
    <button id="btn-plus" aria-label="Tambah">+</button>
  </div>

  <button id="btn-greet" class="action-btn">↗ Uji Console.log()</button>
</main>`,
    css: `* {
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
  background: #f4f0e7;
  color: #292820;
}

.card {
  width: 100%;
  max-width: 390px;
  background: #faf7f1;
  border: 1px solid #d8d0c3;
  padding: 32px 26px;
  text-align: center;
}

.badge {
  display: inline-block;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.5px;
  color: #a34832;
  margin-bottom: 14px;
}

h1 {
  font-family: Georgia, serif;
  font-size: 1.85rem;
  font-weight: 500;
  line-height: 1.15;
  margin-bottom: 12px;
}

h1 em {
  color: #a34832;
  font-style: italic;
}

p {
  font-size: 0.88rem;
  line-height: 1.65;
  color: #69665c;
  margin-bottom: 24px;
}

.counter-box {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 16px 0;
  margin-bottom: 20px;
  border-top: 1px solid #d8d0c3;
  border-bottom: 1px solid #d8d0c3;
}

.counter-box button {
  width: 42px;
  height: 42px;
  border: 1px solid #d8d0c3;
  background: #f4f0e7;
  color: #292820;
  font-size: 1.3rem;
  cursor: pointer;
}

.counter-box button:hover {
  border-color: #a34832;
  color: #a34832;
}

#count {
  font-family: Georgia, serif;
  font-size: 2rem;
  font-weight: 600;
  min-width: 48px;
}

.action-btn {
  width: 100%;
  padding: 12px;
  border: 1px solid #292820;
  background: #292820;
  color: #f4f0e7;
  font-weight: 600;
  font-size: 0.88rem;
  cursor: pointer;
}

.action-btn:hover {
  background: #a34832;
  border-color: #a34832;
}`,
    js: `let count = 0;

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
  console.log('Halo! Buka panel Console untuk melihat pesan ini.');
  btnGreet.textContent = '✓ Terkirim ke Console';
  setTimeout(() => {
    btnGreet.textContent = '↗ Uji Console.log()';
  }, 1500);
});

console.log('CodingTanpaPC Live Server siap digunakan!');`
  },
  {
    id: 'blank',
    badge: 'Minimalis',
    name: 'Proyek Kosong',
    description: 'Mulai dari nol dengan struktur dasar HTML, CSS, dan JS.',
    html: `<div class="container">
  <h1>Halo Dunia!</h1>
  <p>Mulai tulis kode kamu di sini.</p>
</div>`,
    css: `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 24px;
  background: #ffffff;
  color: #111827;
}

.container {
  max-width: 600px;
  margin: 0 auto;
}`,
    js: `// Tulis kode JavaScript kamu di sini
console.log('Siap ngoding!');`
  },
  {
    id: 'calculator',
    badge: 'Interaktif',
    name: 'Kalkulator Mobile',
    description: 'Kalkulator modern responsif yang nyaman dipakai di layar HP.',
    html: `<div class="calc">
  <div class="display">
    <div class="expr" id="expr"></div>
    <div class="result" id="result">0</div>
  </div>
  <div class="keys">
    <button class="fn" data-val="C">C</button>
    <button class="fn" data-val="DEL">⌫</button>
    <button class="op" data-val="%">%</button>
    <button class="op" data-val="/">÷</button>

    <button data-val="7">7</button>
    <button data-val="8">8</button>
    <button data-val="9">9</button>
    <button class="op" data-val="*">×</button>

    <button data-val="4">4</button>
    <button data-val="5">5</button>
    <button data-val="6">6</button>
    <button class="op" data-val="-">−</button>

    <button data-val="1">1</button>
    <button data-val="2">2</button>
    <button data-val="3">3</button>
    <button class="op" data-val="+">+</button>

    <button class="zero" data-val="0">0</button>
    <button data-val=".">.</button>
    <button class="eq" data-val="=">=</button>
  </div>
</div>`,
    css: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 16px;
  background: #090d16;
  font-family: system-ui, sans-serif;
}

.calc {
  width: 100%;
  max-width: 320px;
  background: #131b2e;
  border-radius: 24px;
  padding: 18px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
}

.display {
  text-align: right;
  padding: 16px 10px 20px;
  color: #fff;
}

.expr {
  min-height: 22px;
  font-size: 14px;
  color: #94a3b8;
  word-break: break-all;
}

.result {
  font-size: 36px;
  font-weight: 700;
  margin-top: 4px;
  word-break: break-all;
}

.keys {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

button {
  height: 56px;
  border: none;
  border-radius: 14px;
  background: #1e293b;
  color: #f8fafc;
  font-size: 20px;
  font-weight: 600;
  cursor: pointer;
}

button:active {
  transform: scale(0.94);
}

.fn { background: #334155; color: #cbd5e1; }
.op { background: #0284c7; color: #fff; }
.eq { background: #22c55e; color: #052e16; }
.zero { grid-column: span 2; }`,
    js: `const exprEl = document.getElementById('expr');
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
  },
  {
    id: 'todo',
    badge: 'Aplikasi',
    name: 'Daftar Tugas (To-Do)',
    description: 'Aplikasi catatan tugas harian dengan simpan otomatis.',
    html: `<div class="app">
  <h1>Daftar Tugas</h1>
  <form id="todo-form" class="input-row">
    <input id="todo-input" type="text" placeholder="Tulis tugas baru..." required />
    <button type="submit">Tambah</button>
  </form>
  <ul id="todo-list" class="list"></ul>
</div>`,
    css: `* { box-sizing: border-box; }

body {
  margin: 0;
  padding: 20px;
  min-height: 100vh;
  background: #f1f5f9;
  color: #0f172a;
  font-family: system-ui, sans-serif;
}

.app {
  max-width: 440px;
  margin: 0 auto;
  background: #fff;
  padding: 22px;
  border-radius: 18px;
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
}

h1 {
  margin: 0 0 16px;
  font-size: 1.4rem;
}

.input-row {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

input {
  flex: 1;
  padding: 11px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  font-size: 14px;
}

button {
  padding: 0 16px;
  border: none;
  border-radius: 10px;
  background: #2563eb;
  color: #fff;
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
  padding: 11px 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  gap: 10px;
}

.item.done span {
  text-decoration: line-through;
  color: #94a3b8;
}

.item span {
  flex: 1;
  cursor: pointer;
}

.del-btn {
  background: #fee2e2;
  color: #dc2626;
  padding: 6px 10px;
  font-size: 12px;
}`,
    js: `const STORAGE_KEY = 'demo_todo_items';
const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const list = document.getElementById('todo-list');

let todos = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
if (todos.length === 0) {
  todos = [
    { text: 'Belajar dasar HTML & CSS', done: true },
    { text: 'Bikin proyek web pertama dari HP', done: false }
  ];
}

function render() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  list.innerHTML = '';

  todos.forEach((todo, index) => {
    const li = document.createElement('li');
    li.className = 'item' + (todo.done ? ' done' : '');

    const text = document.createElement('span');
    text.textContent = todo.text;
    text.onclick = () => {
      todos[index].done = !todos[index].done;
      render();
    };

    const del = document.createElement('button');
    del.className = 'del-btn';
    del.textContent = 'Hapus';
    del.onclick = () => {
      todos.splice(index, 1);
      render();
    };

    li.append(text, del);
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
  },
  {
    id: 'bio-link',
    badge: 'Desain',
    name: 'Kartu Bio / Linktree',
    description: 'Halaman profil & tautan sosial media bergaya glassmorphism.',
    html: `<section class="profile">
  <div class="avatar">Z</div>
  <h1>Zulaikha Dev</h1>
  <p class="bio">Web Creator • Ngoding HTML, CSS &amp; JS langsung dari browser</p>

  <nav class="links">
    <a href="#" onclick="openLink('GitHub')">GitHub Portfolio</a>
    <a href="#" onclick="openLink('Instagram')">Instagram</a>
    <a href="#" onclick="openLink('YouTube')">Channel YouTube</a>
    <a href="#" onclick="openLink('Kontak')">Hubungi Saya</a>
  </nav>
</section>`,
    css: `* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  font-family: system-ui, sans-serif;
  background: radial-gradient(circle at top, #312e81, #0f172a 70%);
  color: #fff;
}

.profile {
  width: 100%;
  max-width: 360px;
  text-align: center;
}

.avatar {
  width: 84px;
  height: 84px;
  margin: 0 auto 14px;
  border-radius: 50%;
  background: linear-gradient(135deg, #38bdf8, #a855f7);
  display: grid;
  place-items: center;
  font-size: 34px;
  font-weight: 800;
  box-shadow: 0 10px 30px rgba(168, 85, 247, 0.4);
}

h1 { font-size: 1.45rem; margin-bottom: 6px; }

.bio {
  font-size: 0.9rem;
  color: #cbd5e1;
  margin-bottom: 24px;
}

.links {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.links a {
  display: block;
  padding: 14px 18px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #fff;
  text-decoration: none;
  font-weight: 600;
  backdrop-filter: blur(8px);
  transition: transform 0.15s, background 0.15s;
}

.links a:hover {
  background: rgba(255, 255, 255, 0.16);
  transform: translateY(-2px);
}`,
    js: `function openLink(name) {
  console.log('Membuka tautan:', name);
}`
  }
];
