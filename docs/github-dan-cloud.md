# Panduan GitHub Source Control & Cloud Sync

Codefy menyediakan tiga cara gratis (Rp 0) untuk menyimpan, memindahkan, dan mempublikasikan proyekmu tanpa laptop atau PC.

---

## 1. Integrasi GitHub (Clone, Diff, Commit & Push)

Buka ikon **GitHub Source Control** di Activity Bar (di HP: tap **File > tab GitHub**).

### A. Clone Repositori Publik (Tanpa Token)
1. Masukkan `owner/nama-repo` atau URL lengkap (contoh: `spycy123/Codefy`) pada kolom **Clone Repositori**.
2. Kosongkan kolom branch untuk otomatis mengambil default branch, atau isi nama branch tertentu.
3. Klik **Clone ke Proyek Baru**. File teks/kode akan diunduh ke proyek baru di Codefy (file biner seperti gambar/zip dan folder `node_modules` dilewati otomatis).

### B. Menghubungkan Personal Access Token (Untuk Push & Repo Privat)
1. Buka GitHub di browser, masuk ke **Settings > Developer settings > Personal access tokens > Tokens (classic)**.
2. Klik **Generate new token (classic)**, beri nama (misal `Codefy HP`), centang scope **`repo`**, lalu klik **Generate token**.
3. Salin token (`ghp_...`), tempel ke kolom **Personal Access Token** di Codefy, lalu klik **Hubungkan Token**.
4. Token disimpan lokal hanya di browser perangkatmu dan bisa diputus kapan saja lewat tombol **Putus Token**.

### C. Commit & Push dari HP
- Setelah terhubung ke repo (lewat Clone atau tombol **Buat Repo GitHub & Hubungkan**), setiap file yang berubah akan tampil dengan penanda:
  - `A` : file baru ditambahkan
  - `M` : file dimodifikasi
  - `D` : file dihapus
- Isi **Pesan Commit**, lalu klik **Commit & Push ke GitHub**.

---

## 2. Bagikan Tautan Instan (Gratis, Tanpa Akun)

Cocok untuk mengirim tugas atau demo cepat ke teman lewat WhatsApp/Telegram:

1. Klik ikon **Cloud** di topbar atau sidebar.
2. Klik **Buat & Salin Tautan Proyek**.
3. Codefy mengompres seluruh file proyek ke dalam parameter `#share=...` di URL dan menyalinnya ke clipboard.
4. Siapa pun yang membuka tautan tersebut di browser HP atau PC akan langsung memuat proyek tersebut di Codefy.

*(Untuk proyek yang ukurannya besar melebihi batas URL, gunakan **Ekspor > Cadangkan Seluruh Proyek (.json)** atau Supabase Cloud Sync.)*

---

## 3. Supabase Cloud Sync (Login & Sinkronisasi Antar Perangkat)

Jika ingin login akun dan menyimpan proyek di cloud menggunakan **Supabase Free Tier**:

1. Buat proyek gratis di [supabase.com](https://supabase.com).
2. Buka menu **SQL Editor** di dashboard Supabase.
3. Salin seluruh isi file `supabase-schema.sql` dari root proyek ini, lalu jalankan (*Run*). Skrip ini membuat tabel `codefy_projects` lengkap dengan aturan keamanan Row Level Security (RLS) sehingga tiap pengguna hanya bisa mengakses proyek miliknya sendiri.
4. Di dashboard Supabase, buka **Project Settings > API**, lalu salin:
   - **Project URL** (contoh: `https://xxxx.supabase.co`)
   - **anon public key**
5. Buka jendela **Cloud** di Codefy, isi **Konfigurasi Proyek Supabase**, klik **Simpan Konfigurasi Supabase**.
6. Daftar atau masuk dengan email dan kata sandi, lalu klik **Simpan Proyek Aktif ke Cloud** atau **Muat Daftar Cloud** di perangkat lain.
