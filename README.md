# Codefy

Studio kode multi-file dan terminal interaktif berbasis browser untuk orang yang ingin belajar atau membuat proyek kode langsung dari HP tanpa perlu laptop atau PC.

## Fitur Utama

- **Explorer Multi-File & Folder:** Buat, ganti nama, pindahkan, hapus, dan unggah file maupun folder bertingkat (`.html`, `.css`, `.js`, `.ts`, `.py`, `.sql`, `.json`, `.md`, `.svg`, `.txt`, dan lainnya).
- **Editor Kode Mobile & Desktop:** Multi-tab, breadcrumbs, Undo/Redo khusus layar sentuh, syntax highlighting multi-bahasa, nomor baris, auto-indent, auto-close tanda kurung/kutip, toggle komentar (`Ctrl+/`), Rapikan kode (`Shift+Alt+F`), Cari & Ganti (`Ctrl+F`), Cari di seluruh proyek (`Ctrl+Shift+F`), Command Palette (`Ctrl+P`), dan bar simbol sentuh.
- **Terminal Interaktif & Multi-Runtime:**
  - Perintah filesystem: `ls`, `cd`, `pwd`, `tree`, `mkdir`, `touch`, `cat`, `head`, `tail`, `wc`, `rm`, `mv`, `cp`, `echo > / >>`, `grep`, `find`, `code`, `format`, `run`, `history`, `clear`, `runtime` + `Tab` autocomplete.
  - **JavaScript (`node`):** Menjalankan file `.js` di sandbox terisolasi lengkap dengan modul `fs` virtual.
  - **Python 3 (`python`):** Menjalankan Python 3 asli via Pyodide WebAssembly (dimuat on-demand saat dibutuhkan).
  - **SQLite (`sql`):** Menjalankan skrip `.sql` atau query satuan via `sql.js` WebAssembly dengan hasil berbentuk tabel.
  - **WebContainers (`npm` / `npx`):** Otomatis aktif ketika di-deploy ke host dengan header COOP/COEP (konfigurasi `vercel.json` dan `_headers` sudah disertakan).
- **GitHub Source Control:** Clone repositori publik langsung dari HP (`owner/repo`), hubungkan Personal Access Token untuk melihat daftar repo sendiri, lihat daftar perubahan (`A`, `M`, `D`), buat repo baru, lalu **Commit & Push** langsung dari browser.
- **Bagikan Tautan Instan & Supabase Cloud Sync:**
  - Bagikan proyek secara gratis tanpa akun lewat tautan URL terkompresi (`#share=...`).
  - Sinkronisasi akun dan proyek antar perangkat memakai **Supabase Free Tier** (skrip SQL siap pakai tersedia di `supabase-schema.sql`).
- **Live Preview Multi-File, Console, dan Masalah:** Otomatis menggabungkan CSS/JS lokal yang tertaut di HTML, preview Markdown dan SVG, evaluasi JS langsung di Console, dan pemeriksaan sintaks dasar.
- **PWA Siap Install di HP:** Bisa dipasang ke Home Screen Android/iOS melalui menu browser (*Add to Home Screen*) dengan cache offline untuk shell aplikasi.

## Menjalankan Secara Lokal

Karena Codefy memakai HTML, CSS, dan ES Modules murni tanpa proses build, jalankan server statis sederhana:

```bash
python -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Deploy Gratis (Rp 0)

### Opsi 1: Vercel / Cloudflare Pages (Disarankan agar WebContainer `npm` Aktif)
Repo ini sudah menyertakan `vercel.json` (untuk Vercel) dan `_headers` (untuk Cloudflare Pages / Netlify) berisi header `Cross-Origin-Opener-Policy` dan `Cross-Origin-Embedder-Policy`.
1. Hubungkan repo GitHub ini ke **Vercel** atau **Cloudflare Pages**.
2. Biarkan build command kosong dan output directory ke `.` (root).
3. Deploy selesai dalam hitungan detik.

### Opsi 2: GitHub Pages
1. Buka **Settings > Pages** di repositori GitHub.
2. Pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu **Save**.
*(Catatan: GitHub Pages tidak mendukung custom header COOP/COEP, sehingga fitur HTML/CSS/JS/Python/SQLite/GitHub tetap jalan penuh, sedangkan mode WebContainer `npm` hanya aktif di Vercel atau Cloudflare Pages.)*

## Mengaktifkan Cloud Sync dengan Supabase Free Tier
1. Buat proyek gratis di Supabase.
2. Buka **SQL Editor** di dashboard Supabase, salin isi file `supabase-schema.sql`, lalu jalankan.
3. Di Codefy, klik ikon **Cloud**, buka bagian **Konfigurasi Proyek Supabase**, masukkan **Project URL** dan **Anon Key**, lalu daftar atau masuk dengan email.

## Dokumentasi Lengkap

Panduan lebih rinci tersedia di folder [`docs/`](docs/README.md):
- [Cara Menjalankan & Deploy](docs/cara-menjalankan.md)
- [Panduan Fitur & Terminal](docs/panduan-fitur.md)
- [Panduan GitHub & Cloud Sync](docs/github-dan-cloud.md)
- [Arsitektur & Struktur Proyek](docs/arsitektur.md)
