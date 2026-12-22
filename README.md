# CodingTanpaPC (PocketCode)

Studio kode berbasis web untuk belajar dan membuat proyek langsung dari HP tanpa perlu laptop atau PC. Menyediakan Explorer multi-file dan folder, editor dengan syntax highlighting untuk berbagai bahasa, Live Preview, serta Terminal interaktif di dalam browser.

## Fitur Utama

- **Explorer Multi-File & Folder**: Buat, ganti nama, hapus, dan unggah file maupun folder bertingkat (`.html`, `.css`, `.js`, `.ts`, `.py`, `.json`, `.md`, `.sql`, `.svg`, `.txt`, dan lainnya).
- **Editor Kode Mobile & Desktop**: Tab multi-file, breadcrumbs, nomor baris, syntax highlighting, auto-indent, auto-close tanda kurung/kutip, Cari & Ganti (`Ctrl+F`), Cari di seluruh proyek (`Ctrl+Shift+F`), Command Palette (`Ctrl+P`), dan bar pintasan simbol layar sentuh.
- **Terminal Interaktif**: Mendukung perintah filesystem (`ls`, `cd`, `pwd`, `tree`, `mkdir`, `touch`, `cat`, `rm`, `mv`, `cp`, `echo >`, `grep`, `find`), menjalankan JavaScript (`node file.js` dengan `fs` virtual), validasi JSON (`json file.json`), serta menjalankan Python 3 (`python file.py` via Pyodide WebAssembly saat dibutuhkan).
- **Live Preview Multi-File**: Otomatis menggabungkan file CSS dan JS lokal yang ditautkan di HTML, mendukung preview Markdown dan SVG, pilihan layar Full/HP/Tablet, Console bawaan dengan evaluasi JS, dan panel Masalah untuk mengecek error sintaks.
- **Tema Gelap & Terang**: Mode gelap tinta dan terang kertas yang mudah diganti kapan saja.
- **Auto-Save & Ekspor**: Tersimpan otomatis di `localStorage` browser, bisa unduh file aktif, 1 file HTML gabungan, atau cadangan proyek `.json`.

## Menjalankan Secara Lokal

Karena menggunakan HTML, CSS, dan ES Modules murni tanpa proses build, jalankan server statis sederhana:

```bash
python -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Deploy Gratis ke GitHub Pages

1. Push repositori ini ke GitHub.
2. Buka **Settings > Pages** di repositori GitHub.
3. Pada **Source**, pilih **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
