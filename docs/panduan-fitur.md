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

## 4. Daftar Perintah Terminal

Terminal Codefy terhubung langsung ke sistem file proyek (VFS). Mendukung tombol panah `Atas`/`Bawah` untuk riwayat perintah, `Tab` untuk melengkapi nama perintah/file, serta pengalihan output `>` dan `>>`.

### Perintah File & Folder
- `ls`, `ls -l [folder]` : tampilkan isi folder
- `cd <folder>`, `cd ..`, `cd ~` : pindah folder kerja
- `pwd` : tampilkan folder kerja saat ini
- `tree [folder]` : tampilkan struktur proyek berbentuk pohon
- `mkdir <folder>` : buat folder baru
- `touch <file>` : buat file kosong baru
- `cat <file>` : tampilkan isi file
- `head [-n N] <file>`, `tail [-n N] <file>` : lihat baris awal atau akhir file
- `wc <file>` : hitung baris, kata, dan karakter
- `echo "teks" > file.txt` : tulis teks ke file (`>>` untuk menambah di akhir)
- `mv <asal> <tujuan>` : pindahkan atau ganti nama
- `cp <asal> <tujuan>` : salin file
- `rm [-r] <path>` : hapus file atau folder (`-r` untuk folder)
- `grep <kata> [file]` : cari teks di seluruh proyek atau satu file
- `find [kata]` : cari file berdasarkan nama

### Menjalankan Kode & Integrasi IDE
- `code <file>` : buka file di editor (otomatis dibuat jika belum ada)
- `format [file]` : rapikan format kode
- `run` / `preview` : muat ulang dan tampilkan Live Preview
- `node <file.js>` / `node -e "<kode>"` : jalankan JavaScript di sandbox dengan `fs` virtual (`readFileSync`, `writeFileSync`, `readdirSync`, `existsSync`)
- `python <file.py>` / `python -c "<kode>"` : jalankan Python 3 asli via Pyodide WebAssembly (memerlukan internet saat muat pertama)
- `sql <file.sql>` / `sql -e "<query>"` : jalankan query SQLite via `sql.js` WebAssembly dan tampilkan hasil tabel
- `json <file.json>` : validasi dan cetak JSON rapi
- `npm <perintah>` / `npx <perintah>` : jalankan via WebContainer (aktif saat di-deploy di Vercel / Cloudflare Pages)
- `git status` : cek file yang ditambah, diubah, atau dihapus terhadap repo GitHub
- `git clone <owner/repo> [branch]` : clone repositori publik ke proyek baru
- `runtime` : cek status semua runtime di browser
- `clear`, `history`, `date`, `help` : utilitas terminal

---

## 5. Live Preview, Console, dan Masalah

- **Live Preview:** Otomatis menggabungkan `<link rel="stylesheet" href="...">` dan `<script src="...">` lokal dari proyek. Jika file aktif berakhiran `.md` atau `.svg`, Preview otomatis merender tampilan Markdown atau gambar SVG.
- **Console:** Menampilkan semua `console.log`, `console.warn`, `console.error`, dan runtime error dari Live Preview. Kamu juga bisa mengetik ekspresi JavaScript langsung di baris input `JS >`.
- **Masalah:** Memeriksa sintaks JSON yang tidak valid, kurung/kurawal belum tertutup di JS/CSS, dan referensi file HTML lokal yang belum ada. Klik baris masalah untuk langsung lompat ke file dan baris terkait.
