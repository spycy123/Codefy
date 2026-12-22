# PocketCode — Live HTML, CSS & JS Studio

Web IDE ringan dan *mobile-first* untuk menulis kode **HTML**, **CSS**, dan **JavaScript** lengkap dengan **Live Preview** dan **Console bawaan** langsung di browser—dirancang khusus agar tetap nyaman dipakai belajar atau membuat proyek web dari HP tanpa perlu laptop/PC.

## Fitur Utama

- **Editor HTML, CSS & JS** dengan *syntax highlighting*, nomor baris, *auto-indent*, dan *auto-close* tanda kurung/kutip.
- **Bar Pintasan Simbol Khusus HP** (`Tab`, `<>`, `/`, `=`, `""`, `{}`, `()`, `[]`, `;`, `:`, `=>`, `${}`) supaya tidak repot gonta-ganti papan ketik di layar sentuh.
- **Live Server Preview Instan** dengan mode **Auto-Reload** otomatis saat mengetik maupun tombol **Run** manual.
- **Tampilan Fleksibel** (*Kode*, *Split*, dan *Live*) + pilihan ukuran layar preview (*Full*, *HP 375px*, *Tablet 768px*) serta buka preview di tab baru.
- **Console Bawaan** untuk melihat hasil `console.log()`, `console.warn()`, dan *error* JavaScript tanpa perlu DevTools desktop.
- **Manajemen Multi-Proyek & Auto-Save** otomatis tersimpan di `localStorage` browser.
- **Template Siap Pakai**: Starter Studio, Proyek Kosong, Kalkulator Mobile, Daftar Tugas (To-Do), dan Kartu Bio / Linktree.
- **Ekspor & Backup**: Unduh 1 file `.html` lengkap, unduh terpisah (`index.html`, `style.css`, `script.js`), atau backup/import `.json`.
- **Tema Gelap & Terang**, pengatur ukuran font, *word wrap*, dan tombol **Rapikan Kode**.

## Menjalankan Secara Lokal

Karena memakai HTML, CSS, dan ES Modules murni tanpa proses build, cukup jalankan server statis sederhana:

```bash
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Deploy Gratis ke GitHub Pages

1. Push repositori ini ke GitHub.
2. Buka **Settings → Pages** di repositori GitHub.
3. Pada **Source**, pilih **Deploy from a branch** → pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
4. Dalam 1–2 menit, web editor langsung bisa diakses dari HP mana saja!
