# Panduan Fitur & Terminal Codefy

Panduan ringkas cara memanfaatkan seluruh fitur Codefy baik di HP, tablet, maupun desktop.

---

## 1. Mengelola File & Folder (Explorer)

- **Buat File Baru:** Klik tombol **+ File** di bagian atas panel Explorer. Kamu bisa langsung menulis path bertingkat seperti `src/utils/format.js`, `main.py`, `queries.sql`, atau `catatan.md`; folder induk akan dibuat otomatis.
- **Buat Folder Baru:** Klik tombol **+ Folder** untuk membuat folder atau subfolder (`components/ui`).
- **Ganti Nama / Pindah Lokasi:** Klik ikon pensil di samping nama file atau folder. Mengubah awalan folder (misal dari `app.js` ke `js/app.js`) otomatis memindahkan file.
- **Unggah File Lokal:** Klik ikon unggah di Explorer untuk memasukkan file kode dari penyimpanan HP atau PC ke proyek aktif.
- **Hapus File / Folder:** Klik tombol `×` lalu konfirmasi pada dialog.

---

## 2. Navigasi di Layar HP (Mobile)

Pada layar di bawah `640px`, Codefy beralih ke mode workbench mobile dengan bilah navigasi bawah:
- **File:** Membuka panel penuh Explorer, Cari di Proyek, GitHub, dan Daftar Proyek.
- **Kode:** Area editor penuh lengkap dengan tombol **Undo/Redo** dan **Bar Pintasan Simbol** (`Tab`, `<>`, `{}`, `()`, `[]`, `""`, `=>`, `${}`, `//`) di bagian bawah editor.
- **Terminal:** Panel Terminal, Console, dan Masalah layar penuh lengkap dengan tombol cepat perintah (`ls`, `tree`, `node`, `python`, `sql`, `git status`, `Prev`, `Tab`).
- **Live:** Hasil Live Preview layar penuh.

### Memasang Codefy sebagai Aplikasi (PWA) di HP
1. Buka alamat Codefy yang sudah di-deploy (HTTPS) di Chrome Android atau Safari iOS.
2. Pilih menu browser lalu ketik/ketuk **Add to Home Screen** atau **Install App**.
3. Ikon Codefy akan muncul di layar utama dan bisa dibuka layar penuh.

---

## 3. Pintasan Keyboard (Desktop / Keyboard Eksternal)

| Pintasan | Fungsi |
| :--- | :--- |
| `Ctrl+P` | Quick Open (cari file cepat atau ketik `>` untuk perintah) |
| `Ctrl+Shift+P` | Buka Command Palette |
| `Ctrl+S` | Simpan perubahan segera |
| `Ctrl+Enter` | Jalankan file aktif (Preview / `node` / `python` / `sql` / `json`) |
| `Ctrl+F` | Cari dan Ganti di file aktif |
| `Ctrl+Shift+F` | Cari teks di seluruh file proyek |
| `Ctrl+B` | Buka atau tutup Sidebar |
| ``Ctrl+` `` | Buka atau tutup panel Terminal |
| `Ctrl+/` | Toggle komentar baris |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo perubahan |
| `Shift+Alt+F` | Rapikan format kode file aktif |
| `Escape` | Tutup modal, panel cari, atau drawer |

---

## 4. Daftar Perintah Terminal (Power Shell)

Terminal Codefy mendukung **multi-sesi tab** (`+ Shell`), filter pencarian output, tombol salin output, perbesar/kembalikan tinggi panel, riwayat persisten lintas reload, saran pelengkapan otomatis sekali ketuk, tautan `path:line` yang bisa diklik langsung ke editor, `Ctrl+L` (bersihkan), dan `Ctrl+C` (batalkan / keluar REPL).

### Komposisi Shell (Pipe, Chain, Variabel, Glob, Alias, Script)
- **Pipe (`|`):** `cat js/main.js | grep count | wc -l`
- **Chaining (`&&`, `||`, `;`):** `mkdir demo && cd demo && touch app.js`
- **Redirection (`>`, `>>`):** `echo "baris 1" > log.txt && echo "baris 2" >> log.txt`
- **Variabel Lingkungan (`export`, `unset`, `env`):** `export NAMA=Codefy && echo "Halo $NAMA"`
- **Glob (`*`, `?`):** `ls js/*.js` atau `wc data/*.json`
- **Alias (`alias`, `unalias`):** `ll` (`ls -l`), `la` (`ls -la`), `..` (`cd ..`), atau buat sendiri `alias hi="echo halo"`
- **Eksekusi Script Shell:** `sh build.sh` (atau klik tombol **Run Shell** saat membuka file `.sh`)

### Perintah File, Folder & Pengolah Teks (Siap Pipe)
- `ls`, `ls -l [folder]`, `cd`, `pwd`, `tree`, `mkdir`, `touch`, `cat`, `head [-n N]`, `tail [-n N]`, `wc [-l|-w|-c]`
- `rm [-rf]`, `mv`, `cp`, `stat <file>`, `du`, `diff <file1> <file2>`, `find [kata]`
- `echo`, `grep [-i|-n|-v|-c] <pola> [file]`, `sort [-r|-u|-n]`, `uniq [-c]`, `cut -d <sep> -f <kol>`, `tr <a-z> <A-Z>`, `sed "s/lama/baru/g"`, `nl`, `rev`

### Runtime, Interactive REPL & Alat Developer
- `node` (tanpa argumen): masuk ke **JavaScript REPL** interaktif (variabel tersimpan antar baris; `.exit` atau **Keluar REPL** untuk keluar)
- `node <file.js>` / `node -e "<kode>"`: menjalankan JS di sandbox dengan **`require('./file-lokal.js')`**, `require('./data.json')`, `fs`, `path`, `Buffer`, dan `process`
- `ts <file.ts>`: menjalankan TypeScript dasar di sandbox
- `python` (tanpa argumen): masuk ke **Python 3 REPL** interaktif (Pyodide WebAssembly)
- `python <file.py>` / `python -c "<kode>"`: menjalankan Python 3 asli dengan sinkronisasi file proyek
- `pip install <paket>`: memasang paket pure-Python lewat `micropip` Pyodide
- `sql` (tanpa argumen): masuk ke **SQLite REPL** persisten (mendukung `.tables`, `.schema`, `.exit`)
- `sql <file.sql>` / `sql -e "<query>"`: menjalankan SQLite via `sql.js` WebAssembly dengan hasil tabel
- `json <file.json> [key.subkey]`: validasi, cetak rapi, atau ambil nilai kunci tertentu (bisa juga lewat pipe)
- `curl [-X METHOD] [-H "Header: Val"] [-d "body"] [-i] <url>`: uji endpoint HTTP/REST API langsung dari terminal (selama server tujuan mengizinkan CORS)
- `sha256 <teks|file>`, `base64 [-d] <teks|file>`, `calc "<rumus>"`
- `npm <perintah>` / `npx <perintah>`: berjalan via WebContainer saat di-deploy di Vercel / Cloudflare Pages
- `code <file>`, `format [file]`, `run`, `git status`, `git clone <owner/repo>`, `which <cmd>`, `runtime`, `history`, `clear`, `help [pipe]`

---

## 5. Live Preview, Console, dan Masalah

- **Live Preview:** Otomatis menggabungkan `<link rel="stylesheet" href="...">` dan `<script src="...">` lokal dari proyek. Jika file aktif berakhiran `.md` atau `.svg`, Preview otomatis merender tampilan Markdown atau gambar SVG.
- **Console:** Menampilkan semua `console.log`, `console.warn`, `console.error`, dan runtime error dari Live Preview. Kamu juga bisa mengetik ekspresi JavaScript langsung di baris input `JS >`.
- **Masalah:** Memeriksa sintaks JSON yang tidak valid, kurung/kurawal belum tertutup di JS/CSS, dan referensi file HTML lokal yang belum ada. Klik baris masalah untuk langsung lompat ke file dan baris terkait.
