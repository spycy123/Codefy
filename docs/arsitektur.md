# Arsitektur & Struktur Proyek Codefy

Codefy dirancang tanpa bundler agar mudah dipelajari, cepat dimuat di jaringan mobile, dan bisa langsung di-host di layanan statis gratis mana pun.

---

## Struktur Direktori

```text
pocket-code/
├── index.html              # Kerangka workbench UI (semantik, aksesibel, responsif)
├── manifest.json           # Konfigurasi PWA (install ke Home Screen HP)
├── sw.js                   # Service Worker (cache offline untuk app shell)
├── vercel.json             # Header COOP/COEP untuk WebContainers di Vercel
├── _headers                # Header COOP/COEP untuk Cloudflare Pages & Netlify
├── supabase-schema.sql     # Skema tabel & RLS Supabase untuk Cloud Sync
├── README.md               # Ringkasan utama proyek
├── docs/                   # Dokumentasi lengkap & panduan pemakaian
│   ├── README.md
│   ├── cara-menjalankan.md
│   ├── panduan-fitur.md
│   ├── github-dan-cloud.md
│   └── arsitektur.md
├── css/
│   └── style.css           # Token tema Gelap/Terang (WCAG AA) & layout 3 breakpoint
└── js/
    ├── app.js              # Controller utama workbench, event, modal, undo/redo
    ├── vfs.js              # Virtual Filesystem (tree, CRUD, path normalize, search)
    ├── storage.js          # Persistensi localStorage + migrasi otomatis v1 ke v2
    ├── languages.js        # Deteksi bahasa per ekstensi & isi starter file baru
    ├── highlighter.js      # Syntax highlighter multi-bahasa (HTML/CSS/JS/TS/PY/SQL/JSON/MD/SH)
    ├── formatter.js        # Perapi kode (HTML, CSS, JS/TS, JSON)
    ├── diagnostics.js      # Pemeriksaan masalah sintaks & referensi HTML lokal
    ├── preview.js          # Bundler HTML multi-file, Markdown/SVG renderer, Console bridge
    ├── shell-parser.js     # Parser shell (pipe |, chain &&/||/;, $VAR, glob *, redir >)
    ├── js-runtime.js       # Sandbox JS/TS (require() lokal, fs, path, Buffer, JS REPL)
    ├── terminal.js         # Multi-sesi TerminalController, 45+ perintah, REPL & Pyodide/pip
    ├── sql-runner.js       # Runtime SQLite on-demand & SQL REPL via sql.js WebAssembly
    ├── webcontainer.js     # Integrasi WebContainer API untuk Node.js & npm penuh
    ├── github.js           # Klien GitHub REST & Git Data API (Clone, Diff, Commit, Push)
    ├── cloud.js            # Share Link gzip (#share=...) & klien Supabase Auth/PostgREST
    └── templates.js        # 6 template proyek starter siap pakai
```

---

## Alur Data & Penyimpanan

1. **Model Proyek VFS (`storage.js` & `vfs.js`):**
   Setiap proyek disimpan sebagai objek berisi:
   - `files`: peta `{ "path/relatif": "isi teks" }`
   - `folders`: daftar folder eksplisit (termasuk folder kosong)
   - `openTabs` dan `activeFile`: status tab editor
   - `github`: metadata opsional (`owner`, `repo`, `branch`, `baseCommitSha`, `snapshot`) untuk menghitung diff perubahan
2. **Migrasi Otomatis:**
   Pengguna versi lama (`__pocketcode_projects_v1` dengan 3 field `html`, `css`, `js`) otomatis dimigrasikan ke format multi-file `__pocketcode_projects_v2` tanpa kehilangan kode.
3. **Pemuatan Runtime On-Demand:**
   Runtime berat (`Pyodide` untuk Python, `sql.js` untuk SQLite, `@webcontainer/api` untuk `npm`) tidak dimuat di `<head>`, melainkan hanya diunduh ketika pengguna benar-benar menjalankan perintah terkait sehingga halaman awal tetap cepat dibuka di HP.
