# Cara Menjalankan & Deploy Codefy

Codefy dibangun dengan HTML, CSS, dan JavaScript ES Modules murni tanpa proses build (`npm run build` tidak diperlukan). Karena memakai `<script type="module">`, aplikasi harus dibuka lewat **HTTP server lokal**, bukan dengan klik dua kali file `index.html` (`file://`).

---

## 1. Menjalankan Secara Lokal

Buka terminal (PowerShell / Command Prompt / Terminal) di folder proyek `pocket-code`, lalu pilih salah satu cara berikut:

### Opsi A: Memakai Python (Paling Cepat)
```bash
cd S:\gabut\pocket-code
python -m http.server 8080
```
*(Di Linux/macOS, gunakan `python3 -m http.server 8080`.)*

Setelah jalan, buka browser dan kunjungi:
`http://localhost:8080`

### Opsi B: Memakai Node.js (`npx serve`)
```bash
cd S:\gabut\pocket-code
npx serve -l 8080
```
Lalu buka `http://localhost:8080`.

### Opsi C: Memakai Ekstensi Live Server di VS Code
1. Buka folder `pocket-code` di VS Code.
2. Klik kanan file `index.html`.
3. Pilih **Open with Live Server**.

---

## 2. Membuka Server Lokal dari HP (Satu Jaringan Wi-Fi)

Kamu bisa mengetes Codefy langsung di browser HP tanpa perlu deploy dulu:

1. Pastikan PC dan HP terhubung ke jaringan Wi-Fi yang sama.
2. Jalankan server agar menerima koneksi dari jaringan lokal:
   ```bash
   python -m http.server 8080 --bind 0.0.0.0
   ```
3. Cek alamat IP lokal PC kamu:
   - Windows: jalankan `ipconfig`, lihat bagian **IPv4 Address** (contoh: `192.168.1.15`).
   - Linux/macOS: jalankan `ifconfig` atau `ip addr`.
4. Buka browser di HP lalu ketik `http://192.168.1.15:8080` (ganti dengan IP PC kamu).

---

## 3. Deploy Gratis ke Internet (Rp 0)

### Opsi A: Vercel (Disarankan agar WebContainer `npm` Aktif)
File `vercel.json` sudah disiapkan di root proyek agar header `Cross-Origin-Opener-Policy` dan `Cross-Origin-Embedder-Policy` aktif otomatis.

1. Masuk ke [vercel.com](https://vercel.com) menggunakan akun GitHub.
2. Klik **Add New > Project**, lalu pilih repositori `Codefy`.
3. Pengaturan build:
   - **Framework Preset:** Other
   - **Build Command:** biarkan kosong
   - **Output Directory:** `.` (atau biarkan default)
4. Klik **Deploy**.

### Opsi B: Cloudflare Pages / Netlify (Juga Mendukung WebContainer `npm`)
File `_headers` sudah tersedia di root proyek untuk mengaktifkan isolasi cross-origin otomatis.

1. Masuk ke dashboard Cloudflare Pages atau Netlify.
2. Hubungkan repositori `Codefy`.
3. Kosongkan build command dan arahkan publish/output directory ke root (`.`).
4. Klik **Deploy**.

### Opsi C: GitHub Pages
1. Buka repositori `Codefy` di GitHub.
2. Masuk ke **Settings > Pages**.
3. Pada **Build and deployment > Source**, pilih **Deploy from a branch**.
4. Pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
5. Tunggu 1 sampai 2 menit hingga alamat `https://<username>.github.io/Codefy/` aktif.

> **Catatan tentang GitHub Pages:** GitHub Pages belum mendukung custom HTTP header `COOP/COEP`. Semua fitur (Explorer multi-file, Editor, HTML/CSS/JS, Python Pyodide, SQLite, GitHub Clone/Push, Bagikan Tautan, Supabase Cloud Sync) tetap berjalan normal, kecuali perintah `npm` berbasis WebContainer yang membutuhkan deploy via Vercel atau Cloudflare Pages.
