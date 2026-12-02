# POS Kasir — Laravel API + Next.js (Static Export)

Aplikasi **Point of Sales** untuk toko/UMKM: kasir (barcode, diskon, pajak, split payment, hold, struk 58/80mm), shift kasir, master data, manajemen stok (pembelian, penyesuaian, stock opname, kartu stok), **master Satuan dinamis dengan konversi (Kg = 1000 gr)**, **Data Komposisi bahan & kalkulator resep/HPP** (dengan log versi resep dan produksi), void & retur, dashboard, laporan (Excel/PDF), role & permission dinamis, log aktivitas, dan backup.

Dirancang untuk **shared hosting cPanel tanpa Node.js**:

- `backend/` — Laravel 12 REST API (`/api/v1`), Sanctum Bearer token. Tidak memakai Redis, queue worker, Supervisor, Octane, atau symlink.
- `frontend/` — Next.js 16 (App Router) + Tailwind CSS 4, di-*build* menjadi file statis (`out/`) yang tinggal diupload.

---

## Daftar Isi

1. [Persyaratan](#1-persyaratan)
2. [Menjalankan di komputer lokal](#2-menjalankan-di-komputer-lokal)
3. [Contoh file environment](#3-contoh-file-environment)
4. [Panduan deploy ke cPanel](#4-panduan-deploy-ke-cpanel)
   - [4.6 Cron job (scheduler & perintah tanpa Terminal)](#46-cron-job-scheduler--perintah-artisan-tanpa-terminal)
   - [4.9 Ringkasan deploy TANPA Terminal/SSH](#49-ringkasan-deploy-tanpa-terminalssh-alur-yang-dipakai-di-hosting-ini)
   - [4.10 Deploy fitur baru / update aplikasi](#410-deploy-fitur-baru--update-aplikasi-manual-step-by-step)
   - [4.11 Cara pakai Komposisi & Resep](#411-cara-pakai-fitur-komposisi--resep-revisi-20-11-2026)
   - [4.12 Printer struk Bluetooth (print langsung, manual/otomatis)](#412-printer-struk-bluetooth-print-langsung-manualotomatis)
5. [Checklist keamanan produksi](#5-checklist-keamanan-produksi)
6. [Troubleshooting](#6-troubleshooting)
7. [Akun & role bawaan](#7-akun--role-bawaan)
8. [Arsitektur, struktur folder & API](#8-arsitektur-struktur-folder--api)
9. [Keputusan & asumsi](#9-keputusan--asumsi)

---

## 1. Persyaratan

| Komponen | Versi |
|---|---|
| PHP | **8.2 – 8.4** (pilih di *cPanel → Select PHP Version*) |
| Composer | 2.x |
| MySQL / MariaDB | MySQL 5.7+/8.0 atau MariaDB 10.4+ |
| Node.js | **20.9+** (disarankan 22 LTS) — **hanya di komputer lokal** untuk build frontend |

**Ekstensi PHP yang wajib aktif** (cPanel → Select PHP Version → Extensions):
`bcmath`, `ctype`, `curl`, `dom`, `fileinfo`, `gd`, `iconv`, `intl`, `mbstring`, `openssl`, `pdo`, `pdo_mysql`, `tokenizer`, `xml`, `xmlwriter`, `zip`, `simplexml`.
(`gd` + `zip` + `xml*` dibutuhkan untuk import/export Excel, `gd`/`mbstring` untuk PDF.)

---

## 2. Menjalankan di komputer lokal

### Backend

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
# Buat database MySQL "pos_db" lalu sesuaikan DB_* di .env
#   (atau untuk uji cepat: DB_CONNECTION=sqlite lalu buat file database/database.sqlite)
php artisan migrate --seed        # skema + role/permission + akun + data demo
php artisan serve                 # http://localhost:8000
```

Menjalankan test:

```bash
php artisan test
```

Test memakai SQLite in-memory dan mencakup login & rate limit, checkout (termasuk stok tidak cukup, tanpa shift, kurang bayar, split payment, pajak & diskon), void/retur, serta otorisasi per role.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env.local        # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                       # http://localhost:3000
```

> Pastikan `FRONTEND_URL` di `backend/.env` sama dengan origin frontend (`http://localhost:3000`), kalau tidak, browser akan memblokir request karena CORS.

---

## 3. Contoh file environment

### `backend/.env` (produksi)

```dotenv
APP_NAME="POS Kasir"
APP_ENV=production
APP_KEY=base64:xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx=   # php artisan key:generate
APP_DEBUG=false
APP_TIMEZONE=Asia/Jakarta
APP_URL=https://api.pos-orvion.orvionspace.com
FRONTEND_URL=https://app.pos-orvion.orvionspace.com      # boleh beberapa, pisahkan koma

APP_LOCALE=id
APP_FALLBACK_LOCALE=en
APP_FAKER_LOCALE=id_ID

LOG_CHANNEL=daily
LOG_LEVEL=error

DB_CONNECTION=mysql
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=cpaneluser_pos
DB_USERNAME=cpaneluser_pos
DB_PASSWORD=PasswordDatabaseYangKuat
DB_TIMEZONE=+07:00

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=sync
FILESYSTEM_DISK=local
UPLOAD_DISK=public_uploads          # gambar langsung ke public/uploads, tanpa storage:link
# PUBLIC_UPLOAD_PATH=/home/USER/api.pos-orvion.orvionspace.com/uploads   # hanya untuk struktur "split"

SANCTUM_TOKEN_EXPIRATION=10080      # menit (7 hari)
INSTALL_TOKEN=                      # isi SEMENTARA hanya bila tidak ada SSH (lihat 4.5)

MAIL_MAILER=log
```

### `frontend/.env.production.local`

```dotenv
NEXT_PUBLIC_API_URL=https://api.pos-orvion.orvionspace.com
NEXT_PUBLIC_APP_NAME="POS Kasir"
```

`NEXT_PUBLIC_API_URL` **ditanam saat build**. Jika URL API berubah, build ulang frontend.

---

## 4. Panduan deploy ke cPanel

Contoh di bawah memakai `api.pos-orvion.orvionspace.com` (backend) dan `app.pos-orvion.orvionspace.com` (frontend). Frontend juga boleh dipasang di domain utama (`public_html`).

### 4.1 Membuat subdomain

1. cPanel → **Domains** (atau *Subdomains*) → **Create A New Domain**.
2. Buat `api.pos-orvion.orvionspace.com`. Pada kolom **Document Root** isi: `pos-backend/public`
   (folder `pos-backend` akan berisi aplikasi Laravel; document root diarahkan ke `public`).
3. Buat `app.pos-orvion.orvionspace.com` dengan document root `app.pos-orvion.orvionspace.com` (atau pakai `public_html` untuk domain utama).

### 4.2 Membuat database MySQL

1. cPanel → **MySQL® Database Wizard**.
2. Buat database (mis. `cpaneluser_pos`), user, dan password kuat.
3. Beri user tersebut **ALL PRIVILEGES** pada database.

### 4.3 Upload backend

**Di komputer lokal:**

```bash
cd backend
composer install --no-dev --optimize-autoloader
```

Lalu kompres folder `backend` menjadi `backend.zip` (sertakan `vendor/`, **jangan** sertakan `.env` lokal, `database/database.sqlite`, dan `storage/logs/*`).

**Di cPanel → File Manager:**

1. Upload `backend.zip` ke `/home/USER/`, extract, lalu ganti nama foldernya menjadi `pos-backend`.
2. Salin `pos-backend/.env.example` → `pos-backend/.env`, edit sesuai [contoh produksi](#backendenv-produksi).
3. Atur permission folder (klik kanan → *Change Permissions*):
   - `pos-backend/storage` dan seluruh isinya → **775** (folder) / **664** (file)
   - `pos-backend/bootstrap/cache` → **775**
   - `pos-backend/public/uploads` → **775**

> Bila Terminal cPanel tersedia, upload tanpa `vendor/` lalu jalankan `composer install --no-dev --optimize-autoloader` di server.

**Alternatif bila document root TIDAK bisa diubah ("struktur split"):**

```
/home/USER/pos-backend/            ← semua isi backend KECUALI folder public/
/home/USER/api.pos-orvion.orvionspace.com/     ← isi backend/public/ (index.php, .htaccess, uploads/)
```

1. Pindahkan isi `pos-backend/public/` ke document root subdomain.
2. Timpa `index.php` di document root dengan `pos-backend/deploy/index.split.php` (sesuaikan `$backend` bila nama folder berbeda).
3. Tambahkan `PUBLIC_UPLOAD_PATH=/home/USER/api.pos-orvion.orvionspace.com/uploads` di `.env`.

Alternatif terakhir (kurang dianjurkan): upload seluruh backend **ke dalam** document root. File `backend/.htaccess` meneruskan semua request ke `public/` dan memblokir akses ke `.env`, `vendor`, `storage`, dll.

### 4.4 Generate APP_KEY, migrate & seed (via Terminal cPanel / SSH)

```bash
cd ~/pos-backend
php artisan key:generate --force
php artisan migrate --force
php artisan db:seed --class=ProductionSeeder --force   # role, permission, akun Owner, satuan dasar
# (opsional, untuk demo) php artisan db:seed --force    # + data demo lengkap
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

> Jika `php` di Terminal bukan versi yang dipilih, gunakan path lengkap, misal `/usr/local/bin/ea-php83 artisan ...` atau `/opt/cpanel/ea-php83/root/usr/bin/php artisan ...`.

### 4.5 Alternatif TANPA SSH: installer sekali pakai

1. Isi `APP_KEY` di `.env` secara manual (generate di komputer lokal dengan `php artisan key:generate --show`).
2. Isi `INSTALL_TOKEN` dengan string acak panjang, misal `INSTALL_TOKEN=7f3c9a...` (minimal 32 karakter).
3. Panggil endpoint installer **sekali** (dari komputer Anda):

   ```bash
   curl -X POST https://api.pos-orvion.orvionspace.com/api/v1/system/install \
        -H "Accept: application/json" \
        -H "X-Install-Token: 7f3c9a..."
   # tambahkan  ?demo=1  di URL untuk ikut mengisi data demo
   ```

   Endpoint menjalankan `migrate --force` dan `db:seed` (hanya bila tabel users masih kosong).
4. **WAJIB:** setelah berhasil, **kosongkan kembali `INSTALL_TOKEN=`** di `.env`. Bila token kosong, endpoint membalas 404.

### 4.6 Cron job (scheduler & perintah artisan tanpa Terminal)

Aplikasi ini **tidak butuh** proses yang berjalan terus-menerus (worker, Supervisor). Cukup **satu cron permanen**. Cron lain hanya dipakai **sekali** sebagai pengganti Terminal bila hosting tidak menyediakannya.

Semua cron dibuat di cPanel → **Cron Jobs** → *Add New Cron Job*. Ganti `USER` dengan username cPanel (contoh hosting ini: `orvionsp`).

#### A. Cron WAJIB (permanen): scheduler Laravel

| Jadwal | Command |
|---|---|
| *Once Per Minute* (`* * * * *`) | `/usr/local/bin/php /home/USER/pos-backend/artisan schedule:run >> /dev/null 2>&1` |

Yang dikerjakan scheduler ([routes/console.php](backend/routes/console.php)):

| Tugas | Frekuensi |
|---|---|
| Hapus token login yang sudah kedaluwarsa (`sanctum:prune-expired`) | harian |
| Hapus log aktivitas lebih dari 1 tahun | mingguan |
| Proses antrean, hanya bila `QUEUE_CONNECTION=database` (default `sync` → tidak jalan) | tiap menit |

Aturan:

- Buat **satu kali saja**. Dua cron `schedule:run` = tugas dobel.
- Jalankan **setiap menit**; Laravel sendiri yang mengatur tugas mana yang harian/mingguan.
- Versi PHP cron harus **8.2+**. `/usr/local/bin/php` mengikuti versi di *Select PHP Version* (CloudLinux). Jika ternyata masih versi lama, pakai path lengkap, misalnya `/opt/alt/php83/usr/bin/php` atau `/opt/cpanel/ea-php83/root/usr/bin/php`.
- **Verifikasi pertama kali:** sementara arahkan output ke file log, bukan `/dev/null`:

  ```bash
  /usr/local/bin/php /home/USER/pos-backend/artisan schedule:run >> /home/USER/pos-backend/storage/logs/cron.log 2>&1
  ```

  Setelah 1–2 menit buka `storage/logs/cron.log` lewat File Manager. Isinya `No scheduled commands are ready to run.` atau daftar tugas yang dijalankan = **berhasil**. Jika berisi error (mis. *"require a PHP version >= 8.2"*), ganti path PHP. Setelah beres, kembalikan ke `>> /dev/null 2>&1` dan hapus `cron.log`.

#### B. Cron SEKALI PAKAI (pengganti Terminal)

Pakai bila perlu menjalankan perintah `artisan` tetapi tidak ada Terminal/SSH. **Tidak perlu dibuat sekarang**, hanya saat dibutuhkan.

Langkah untuk setiap command di bawah:

1. cPanel → **Cron Jobs** → *Add New Cron Job* → *Common Settings*: **Once Per Minute**.
2. Salin command yang dibutuhkan ke kolom *Command* apa adanya, lalu **Add New Cron Job**.
3. Tunggu 1–2 menit, buka `pos-backend/storage/logs/cron-once.log` lewat File Manager dan cocokkan dengan kolom "Tanda berhasil".
4. **Segera HAPUS cron tersebut** di *Current Cron Jobs*, lalu hapus file `cron-once.log`.

> Command di bawah memakai path hosting ini (`/home/orvionsp/pos-backend`). Untuk hosting lain, ganti `orvionsp` dengan username cPanel.

##### B1. Update aplikasi (paling sering dipakai)

Setelah meng-upload versi backend baru: jalankan migrasi database, sinkronkan permission baru, lalu bersihkan cache.

```
cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan migrate --force && /usr/local/bin/php artisan db:seed --class=RolePermissionSeeder --force && /usr/local/bin/php artisan optimize:clear; } >> storage/logs/cron-once.log 2>&1
```

Tanda berhasil: Ada baris `DONE` untuk tiap migrasi baru (atau `Nothing to migrate`), `Seeding database`, dan `Caches cleared successfully`.

##### B2. Migrasi database saja

Bila hanya ada perubahan tabel.

```
cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan migrate --force; } >> storage/logs/cron-once.log 2>&1
```

Tanda berhasil: `DONE` per migrasi, atau `Nothing to migrate`.

##### B3. Sinkronkan permission saja

Bila versi baru hanya menambah hak akses (permission) baru. Role selain Owner tidak diubah; centang manual di menu Role & Permission.

```
cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan db:seed --class=RolePermissionSeeder --force; } >> storage/logs/cron-once.log 2>&1
```

Tanda berhasil: `Seeding database` tanpa error.

##### B4. Aktifkan cache (opsional)

Sedikit mempercepat API. **Setelah ini, setiap perubahan `.env` wajib diikuti B5 atau B4 lagi.**

```
cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan config:cache && /usr/local/bin/php artisan route:cache; } >> storage/logs/cron-once.log 2>&1
```

Tanda berhasil: `Configuration cached successfully` dan `Routes cached successfully`.

##### B5. Matikan / bersihkan semua cache

Setelah mengubah `.env` saat cache aktif, atau bila perubahan tidak terlihat.

```
cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan optimize:clear; } >> storage/logs/cron-once.log 2>&1
```

Tanda berhasil: `Caches cleared successfully` (beberapa baris `DONE`).

##### B6. Cek status migrasi (hanya melihat, tidak mengubah apa pun)

Untuk memastikan semua migrasi sudah jalan.

```
cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan migrate:status; } >> storage/logs/cron-once.log 2>&1
```

Tanda berhasil: Tabel daftar migrasi; semua berstatus `Ran`.

Aturan:

- **Satu cron sekali pakai dalam satu waktu**, lalu hapus. Jangan pernah membiarkan `migrate` atau `db:seed` berjalan tiap menit.
- **Cron A (scheduler) jangan diubah/dihapus.**
- Jika cache aktif (setelah B4; file `bootstrap/cache/config.php` ada), **setiap perubahan `.env` tidak berlaku** sampai B5 (atau B4 lagi) dijalankan, atau file `bootstrap/cache/config.php` dihapus lewat File Manager.
- Tanpa cache (kondisi default setelah deploy tanpa Terminal), perubahan `.env` langsung berlaku. Aplikasi tetap aman; cache hanya optimasi kecepatan kecil.
- Jika `cron-once.log` berisi error, jangan ulangi berkali-kali. Hapus cron-nya dulu, lalu periksa pesan error-nya.

### 4.7 Build & upload frontend

**Di komputer lokal:**

```bash
cd frontend
cp .env.production.example .env.production.local   # isi NEXT_PUBLIC_API_URL=https://api.pos-orvion.orvionspace.com
npm ci
npm run build                                      # menghasilkan folder out/ (butuh Node 20.9+)
```

> Pakai **`.env.production.local`**, bukan `.env.production`: Next.js memprioritaskan `.env.local` (berisi `localhost:8000`) di atas `.env.production`, sehingga build bisa diam-diam mengarah ke localhost. Cek hasilnya: `@(Get-ChildItem out -Recurse -File | Select-String "localhost:8000" -List).Count` (PowerShell) harus `0`.

**Upload:** kompres **isi** folder `out/` (termasuk file tersembunyi `.htaccess`), upload ke document root `app.pos-orvion.orvionspace.com` (atau `public_html`), lalu extract.

`.htaccess` frontend menangani:
- refresh halaman seperti `/produk/edit/?id=12` tidak 404 (diarahkan ke `index.html` yang sesuai),
- halaman 404 aplikasi,
- cache aset `_next/static` 1 tahun, HTML selalu dicek ulang.

> Di File Manager, aktifkan *Settings → Show Hidden Files* agar `.htaccess` terlihat.

> Jika document root sudah berisi `.htaccess` buatan cPanel (blok `# BEGIN cPanel-generated php ini directives … # END …`), **salin blok itu ke bagian bawah** `.htaccess` frontend sebelum menimpanya, agar pengaturan PHP/error log dari cPanel tidak hilang.

### 4.8 CORS, HTTPS/SSL

1. cPanel → **SSL/TLS Status** → *Run AutoSSL* untuk `api.` dan `app.`.
2. Setelah SSL aktif, buka komentar blok "Paksa HTTPS" di `.htaccess` frontend.
3. Pastikan `APP_URL` & `FRONTEND_URL` di `.env` memakai `https://` dan **tanpa** garis miring di akhir.
4. Jika cache config aktif, setiap mengubah `.env` di produksi jalankan `php artisan config:cache` (atau hapus `bootstrap/cache/config.php` lewat File Manager). Tanpa Terminal: lihat [4.6 B](#b-cron-sekali-pakai-pengganti-terminal) (B4/B5).

### 4.9 Ringkasan: deploy TANPA Terminal/SSH (alur yang dipakai di hosting ini)

Urutan lengkap bila cPanel tidak menyediakan Terminal. Semua dikerjakan lewat browser (cPanel) kecuali build di komputer lokal.

**Di komputer lokal**

1. Backend: `cd backend && composer install --no-dev --optimize-autoloader`, lalu kompres folder `backend` menjadi `backend.zip`. **Jangan sertakan** `.env` lokal, `database/database.sqlite`, `storage/logs/*.log`, `tests/`, `.phpunit.result.cache`.
2. Frontend: buat `frontend/.env.production.local` (lihat [bagian 3](#3-contoh-file-environment)), jalankan `npm ci && npm run build` dengan **Node 20.9+** (bila memakai nvm dan versi aktif lebih lama, jalankan `nvm use 24` dulu), lalu kompres **isi** folder `out/` (termasuk `.htaccess`).
3. Setelah semua beres di server, jalankan lagi `composer install` (tanpa `--no-dev`) di lokal agar `php artisan test` kembali bisa dipakai.

**Di cPanel**

| # | Langkah | Menu cPanel | Cek berhasil |
|---|---|---|---|
| 1 | Buat subdomain `api.` dengan document root `pos-backend/public`, dan `app.` | Domains | - |
| 2 | Buat database + user, beri ALL PRIVILEGES | MySQL® Database Wizard | - |
| 3 | Set PHP **8.3** + centang ekstensi (`xmlwriter`, `zip`, `gd`, `intl`, `bcmath`, `pdo_mysql`, `mbstring`, `fileinfo`) | Select PHP Version (+ MultiPHP Manager bila ada) | - |
| 4 | Upload `backend.zip` ke `/home/USER/pos-backend`, klik kanan → **Extract**, hapus zip | File Manager | Folder `vendor/` ada |
| 5 | Buat `pos-backend/.env` dari [contoh produksi](#backendenv-produksi): isi `APP_KEY` (dari `php artisan key:generate --show` di lokal), DB, URL `https://`, `APP_DEBUG=false`, dan `INSTALL_TOKEN` acak sementara | File Manager → Edit | - |
| 6 | Jalankan installer (migrate + seed), lihat [4.5](#45-alternatif-tanpa-ssh-installer-sekali-pakai) | - (curl dari komputer) | Balasan `Instalasi selesai` |
| 7 | **Kosongkan `INSTALL_TOKEN=`** di `.env` | File Manager → Edit | Installer membalas 404 |
| 8 | Buka `https://api.DOMAIN/api/v1/health` | Browser | `"status":"ok","database":true` |
| 9 | Upload isi `out/` ke document root `app.`, Extract, hapus zip. **Gabungkan** blok `# BEGIN cPanel-generated php ini directives` dari `.htaccess` lama ke bagian bawah `.htaccess` frontend (jangan dibuang) | File Manager | Halaman login tampil |
| 10 | Buat cron scheduler, lihat [4.6 A](#a-cron-wajib-permanen-scheduler-laravel) | Cron Jobs | `cron.log` berisi `No scheduled commands are ready to run.` |
| 11 | Login `owner@toko.com`, **ganti password** | Aplikasi → Profil Saya | - |
| 12 | Jalankan [checklist keamanan](#5-checklist-keamanan-produksi) | - | - |

> Upload lewat FTP sering terputus untuk file besar bila koneksi upload lambat/tidak stabil. Pakai **File Manager → Upload** dari jaringan yang stabil, atau upload zip lalu Extract di server (jauh lebih cepat daripada ribuan file `vendor/` satu per satu).

### 4.10 Deploy fitur baru / update aplikasi (manual, step by step)

Panduan ini untuk meng-update aplikasi yang **sudah online**. Semua dikerjakan sendiri: membuat paket di komputer lokal, lalu upload lewat cPanel **File Manager** (tanpa Terminal di hosting).

Prinsipnya: **hanya file backend yang berubah** yang diupload, frontend di-build ulang dan diupload utuh, sedangkan `.env` & `vendor/` di server **tidak disentuh**.

**Ringkasan urutan:**

| # | Tahap | Di mana |
|---|---|---|
| 0 | Uji perubahan di komputer lokal | Komputer (PowerShell + browser) |
| 1 | Backup database & file | Aplikasi + cPanel |
| 2 | Commit perubahan ke Git | Komputer (PowerShell) |
| 3 | Tentukan **BASE commit** (versi yang sedang online) | Komputer (PowerShell) |
| 4 | Buat paket backend (`backend-update.zip`) | Komputer (PowerShell) |
| 5 | Buat paket frontend (`frontend-upload.zip`) | Komputer (PowerShell) |
| 6 | Upload & extract backend | cPanel File Manager |
| 7 | Jalankan migrasi & sinkron permission (cron B1) | cPanel Cron Jobs |
| 8 | Upload & extract frontend | cPanel File Manager |
| 9 | Cek hasil & atur permission | Browser |
| 10 | Tandai versi yang sudah online (tag Git) | Komputer (PowerShell) |

> **Waktu deploy:** lakukan saat toko **tutup / sepi** (tidak ada kasir yang sedang transaksi). Selama Tahap 6–8 aplikasi bisa sebentar error atau tampil campuran versi lama-baru. Siapkan waktu ± 30–60 menit.

#### Persiapan (sekali saja)

- **PowerShell** (bawaan Windows / terminal VS Code). Jalankan perintah **satu per satu**, tunggu selesai, baru perintah berikutnya. Jangan tutup jendela PowerShell di tengah tahap 3–4, karena variabel `$BASE` dan `$files` hilang bila jendela ditutup (bila terlanjur, ulangi dari tahap 3).
- **Git** terpasang: `git --version` harus menampilkan versi.
- **Node.js 20.9+** untuk build frontend: `node -v`. Bila lebih lama dan memakai nvm: `nvm use 24`.
- File `frontend/.env.production.local` berisi `NEXT_PUBLIC_API_URL=https://api.pos-orvion.orvionspace.com` (lihat [bagian 3](#3-contoh-file-environment)).
- File [`deploy/app-htaccess-cpanel.txt`](deploy/app-htaccess-cpanel.txt) berisi blok `.htaccess` bawaan cPanel untuk folder frontend (sudah tersedia di repo).

#### Tahap 0 — Uji perubahan di komputer lokal

Jangan deploy sebelum perubahan dicoba di komputer sendiri.

1. Nyalakan **XAMPP** → *Start* **MySQL** (database lokal `pos_db`).
2. Masuk ke folder backend.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales\backend
   ```

3. Pasang dependensi lengkap (termasuk untuk test). Perlu dijalankan bila sebelumnya pernah `composer install --no-dev`.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   composer install
   ```

4. Jalankan migrasi database lokal (bila ada tabel baru).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   php artisan migrate
   ```

5. Sinkronkan permission baru di database lokal.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   php artisan db:seed --class=RolePermissionSeeder
   ```

6. Jalankan test otomatis. Harus berakhir dengan `Tests: ... passed` tanpa `failed`.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   php artisan test
   ```

7. Jalankan backend lokal (biarkan jendela ini terbuka).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   php artisan serve
   ```

8. Buka **jendela PowerShell baru**, jalankan frontend lokal (biarkan terbuka).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales\frontend
   ```

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   npm run dev
   ```

9. Buka `http://localhost:3000` di browser → login → coba semua fitur yang diubah, termasuk dengan akun kasir.
10. Selesai menguji: tekan **Ctrl+C** di kedua jendela untuk menghentikan server lokal.

#### Tahap 1 — Backup

1. Login aplikasi sebagai Owner → *Pengaturan → Backup* → **Unduh Backup Sekarang** → simpan file `.sql`.
2. cPanel → **File Manager** → klik kanan folder `pos-backend` → **Compress** → *Zip Archive* → simpan (atau download) zip-nya sebagai cadangan file.

#### Tahap 2 — Commit perubahan ke Git

Paket backend dibuat dari selisih Git, jadi semua perubahan **harus di-commit**. File baru yang belum di-commit **tidak ikut** paket.

1. Masuk ke folder project.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales
   ```

2. Lihat file yang berubah. Kolom kiri: `M` = diubah, `??` = file baru, `D` = dihapus.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git status --short
   ```

3. Tandai semua perubahan.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git add -A
   ```

4. Simpan (commit). Ganti teks di dalam tanda kutip sesuai revisinya.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git commit -m "Revisi 20-11-2026: komposisi, resep & HPP"
   ```

5. Pastikan sudah bersih (tidak ada output = semua sudah di-commit).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git status --short
   ```

#### Tahap 3 — Tentukan BASE commit (versi yang sedang online)

**BASE** = commit yang **sedang berjalan di server**. Paket backend berisi file yang berubah **antara BASE dan HEAD** (HEAD = commit terbaru di komputer Anda).

Setiap kali deploy selesai, commit yang di-deploy diberi **tag** `deploy-YYYYMMDD` (Tahap 10). Jadi BASE = **tag `deploy-...` yang paling baru**.

1. Masuk ke folder project (bila belum).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales
   ```

2. Tampilkan riwayat commit beserta tag-nya (paling atas = terbaru).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git log --oneline --decorate -15
   ```

   Contoh hasil:

   ```
   a1b2c3d (HEAD -> main) Revisi 20-11-2026: komposisi, resep & HPP     <- akan di-deploy (HEAD)
   dce889d (tag: deploy-20261120) initial commit                            <- sedang online (BASE)
   ```

   Kode di kolom kiri (`a1b2c3d`, `dce889d`) adalah **hash commit**. Tulisan `tag: deploy-...` menandai versi yang pernah di-deploy.

3. Tampilkan BASE secara otomatis (tag `deploy-...` terbaru):

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git describe --tags --abbrev=0 --match "deploy-*"
   ```

   - Bila tampil nama tag (mis. `deploy-20261120`) → itulah BASE, lanjut ke langkah 5.
   - Bila muncul error `fatal: No names found` → belum pernah ada tag, lakukan langkah 4.

4. **Hanya bila belum ada tag** (deploy update pertama). Tandai commit yang sedang online.
   Untuk project ini, versi yang online sejak 20-11-2026 adalah commit **`dce889d`** ("initial commit"):

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git tag deploy-20261120 dce889d
   ```

   Lalu ulangi langkah 3 → harus tampil `deploy-20261120`.

   > Untuk project/hosting lain: lihat `git log --oneline` dan pilih commit yang **sama dengan isi server** saat ini (biasanya commit terakhir sebelum perubahan baru).

5. Simpan BASE ke variabel:

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $BASE = git describe --tags --abbrev=0 --match "deploy-*"
   ```

6. Cek isinya (harus tampil nama tag, tidak boleh kosong):

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $BASE
   ```

7. Pastikan BASE **berbeda** dengan HEAD. Bila kedua hash sama, berarti belum ada commit baru (ulangi Tahap 2) atau versi ini sudah online.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git log -1 --format="%h  %s" $BASE
   ```

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git log -1 --format="%h  %s" HEAD
   ```

#### Tahap 4 — Buat paket backend (hanya file yang berubah)

> Lanjutkan di jendela PowerShell yang sama dengan Tahap 3 (variabel `$BASE` masih dipakai).

1. Masuk ke folder backend.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales\backend
   ```

2. Lihat daftar file yang berubah / baru.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git diff --name-only --relative --diff-filter=AMR $BASE HEAD -- .
   ```

   > Jika **tidak ada output**: perubahan belum di-commit (Tahap 2) atau `$BASE` kosong / sama dengan HEAD (Tahap 3).

3. Cek file yang **dihapus**. Bila ada output, **catat**: file tersebut harus dihapus juga di server pada Tahap 6.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git diff --name-only --relative --diff-filter=D $BASE HEAD -- .
   ```

4. Cek apakah dependensi berubah. Bila **ada output**, baca catatan di akhir tahap ini.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git diff --name-only $BASE HEAD -- composer.json composer.lock
   ```

5. Cek apakah ada migrasi baru. Bila ada output, Tahap 7 (cron B1) **wajib**.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git diff --name-only --relative --diff-filter=A $BASE HEAD -- database/migrations
   ```

6. Simpan daftar file yang berubah ke variabel (tanpa folder `tests/`). Salin **persis**, termasuk `@(` di awal dan `)` di akhir — tanpa itu, bila hanya 1 file yang berubah, zip gagal.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $files = @(git diff --name-only --relative --diff-filter=AMR $BASE HEAD -- . | Where-Object { $_ -notlike "tests/*" })
   ```

7. Cek jumlahnya (harus lebih dari 0).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $files.Count
   ```

8. Hapus zip lama (bila ada).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   Remove-Item ..\backend-update.zip -ErrorAction SilentlyContinue
   ```

9. Buat zip.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   tar.exe -a -c -f ..\backend-update.zip @files
   ```

10. Cek isi zip (daftar file harus sama dengan langkah 2, tanpa `tests/`).

    **▶ Jalankan di terminal (PowerShell):**
    ```powershell
    tar.exe -tf ..\backend-update.zip
    ```

Hasil: `d:\Kerja\orvion\project\umk\point-of-sales\backend-update.zip`.

> - Pakai `tar.exe` (bukan `Compress-Archive`): `Compress-Archive` di PowerShell 5.1 menyimpan path dengan `\` sehingga folder bisa rusak saat di-extract di cPanel (Linux).
> - Bila langkah 4 ada output (`composer.lock` berubah): jalankan `composer install --no-dev --optimize-autoloader`, upload backend **lengkap** (dengan `vendor/`, **tanpa** `.env`) seperti [4.9](#49-ringkasan-deploy-tanpa-terminalssh-alur-yang-dipakai-di-hosting-ini), lalu jalankan `composer install` lagi di lokal agar test bisa dipakai.
> - `.env` tidak pernah ikut (tidak dilacak Git). Bila revisi butuh variabel `.env` baru, tambahkan manual di server (File Manager → `pos-backend/.env` → Edit).

#### Tahap 5 — Buat paket frontend

1. Masuk ke folder frontend.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales\frontend
   ```

2. Cek versi Node (harus **v20.9 atau lebih baru**). Bila lebih lama: `nvm use 24`, lalu cek lagi.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   node -v
   ```

3. Pastikan URL API produksi benar (`NEXT_PUBLIC_API_URL=https://api.pos-orvion.orvionspace.com`).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   Get-Content .env.production.local
   ```

4. Cek apakah ada library baru (bila **ada output**, jalankan `npm ci` dan tunggu selesai).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git diff --name-only $BASE HEAD -- package-lock.json
   ```

5. Hapus hasil build lama.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   Remove-Item out -Recurse -Force -ErrorAction SilentlyContinue
   ```

6. Build (± 1–2 menit). Berhasil bila muncul `✓ Compiled successfully` dan daftar halaman.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   npm run build
   ```

7. Pastikan tidak ada alamat `localhost` (hasil harus **0**).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   @(Get-ChildItem out -Recurse -File | Select-String "localhost:8000" -List).Count
   ```

8. Gabungkan `.htaccess` (aktifkan paksa HTTPS + tambahkan blok cPanel). Jalankan **4 baris berikut satu per satu**:

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $h = [IO.File]::ReadAllText("$PWD\out\.htaccess")
   ```

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $h = $h.Replace("    # RewriteCond %{HTTPS} !=on", "    RewriteCond %{HTTPS} !=on").Replace("    # RewriteRule ^ https://", "    RewriteRule ^ https://")
   ```

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   $h += [IO.File]::ReadAllText("$PWD\..\deploy\app-htaccess-cpanel.txt")
   ```

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   [IO.File]::WriteAllText("$PWD\out\.htaccess", $h, (New-Object Text.UTF8Encoding $false))
   ```

9. Cek hasilnya: harus tampil baris `RewriteCond %{HTTPS} !=on` **dan** `# END cPanel-generated ...`.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   Select-String -Path out\.htaccess -Pattern "RewriteCond %\{HTTPS\}|END cPanel"
   ```

   > Jangan memakai `Set-Content`/`Out-File` untuk `.htaccess`: di PowerShell 5.1 keduanya menambah BOM di awal file yang bisa membuat Apache error 500.

10. Hapus zip lama (bila ada).

    **▶ Jalankan di terminal (PowerShell):**
    ```powershell
    Remove-Item ..\frontend-upload.zip -ErrorAction SilentlyContinue
    ```

11. Zip **isi** folder `out` (bukan folder frontend).

    **▶ Jalankan di terminal (PowerShell):**
    ```powershell
    tar.exe -a -c -f ..\frontend-upload.zip -C out .
    ```

Hasil: `d:\Kerja\orvion\project\umk\point-of-sales\frontend-upload.zip`.

#### Tahap 6 — Upload backend

1. cPanel → **File Manager** → buka folder **`pos-backend`** (`/home/orvionsp/pos-backend`).
2. Klik **Upload** → pilih `backend-update.zip` → tunggu 100% → kembali ke folder.
3. Klik kanan `backend-update.zip` → **Extract** → tujuan `/home/orvionsp/pos-backend` → **Extract File(s)**. File lama akan tertimpa.
4. Klik kanan `backend-update.zip` → **Delete**.
5. Bila Tahap 4 langkah 3 menampilkan file yang dihapus, hapus juga file tersebut di `pos-backend`.

#### Tahap 7 — Migrasi & sinkron permission (cron B1)

1. cPanel → **Cron Jobs** → *Add New Cron Job* → *Common Settings*: **Once Per Minute**.
2. Isi kolom *Command* dengan baris berikut (salin utuh, satu baris) → **Add New Cron Job**:

   ```
   cd /home/orvionsp/pos-backend && { /usr/local/bin/php artisan migrate --force && /usr/local/bin/php artisan db:seed --class=RolePermissionSeeder --force && /usr/local/bin/php artisan optimize:clear; } >> storage/logs/cron-once.log 2>&1
   ```

3. Tunggu 1–2 menit → File Manager → buka `pos-backend/storage/logs/cron-once.log` (klik kanan → View). Berhasil bila ada:
   - `DONE` untuk tiap migrasi baru (atau `Nothing to migrate`),
   - `Seeding database`,
   - `Caches cleared successfully`.
4. **Segera hapus cron tersebut** (Cron Jobs → *Current Cron Jobs* → Delete). Jangan hapus cron `schedule:run`.
5. Hapus file `cron-once.log`.
6. Buka `https://api.pos-orvion.orvionspace.com/api/v1/health` → harus `"status":"ok","database":true`.

> Tahap ini aman dijalankan walau tidak ada migrasi/permission baru (hasilnya `Nothing to migrate`).

#### Tahap 8 — Upload frontend

1. File Manager → buka folder **`app.pos-orvion.orvionspace.com`**.
2. **Upload** `frontend-upload.zip` → tunggu 100% → kembali ke folder.
3. Klik kanan zip → **Extract** → tujuan folder yang sama (`/home/orvionsp/app.pos-orvion.orvionspace.com`) → file lama tertimpa.
4. Hapus `frontend-upload.zip`.

#### Tahap 9 — Cek hasil

1. Buka `https://app.pos-orvion.orvionspace.com` → tekan **Ctrl+Shift+R** (muat ulang tanpa cache).
2. Login Owner → coba fitur baru. Revisi 20-11-2026: menu **Produksi → Data Komposisi** dan **Resep & HPP** muncul.
3. Bila revisi menambah permission: *Pengaturan → Role & Akses* → centang permission baru untuk role lain (Owner otomatis punya semua). Revisi 20-11-2026: `Lihat Harga Beli, HPP & Laba`, `Data Komposisi (Bahan)`, `Resep & Kalkulator HPP` untuk Admin/Manajer bila perlu — **jangan** untuk Kasir. Revisi 23-11-2026 (Satuan dinamis): migrasi otomatis mencabut akses CRUD Satuan dari role Manajer & Kasir; Owner & Admin tetap.
4. Login dengan akun kasir → pastikan menu & data manajemen tidak terlihat.

#### Tahap 10 — Tandai versi yang sudah online

Wajib, agar deploy berikutnya otomatis memakai versi ini sebagai BASE (Tahap 3).

1. Masuk ke folder project.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   cd d:\Kerja\orvion\project\umk\point-of-sales
   ```

2. Buat tag dengan tanggal hari ini (mis. `deploy-20261121`).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git tag "deploy-$(Get-Date -Format yyyyMMdd)"
   ```

   > Bila deploy dua kali di hari yang sama, tag kedua ditolak (`already exists`); pakai `git tag "deploy-$(Get-Date -Format yyyyMMdd-HHmm)"`.

3. Cek: tag baru harus menempel di commit terbaru (HEAD).

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git log --oneline --decorate -3
   ```

4. (Disarankan) Kirim commit & tag ke repository online (GitHub/GitLab) sebagai cadangan kode. Lewati bila tidak memakai repository online.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git push
   ```

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   git push --tags
   ```

5. (Opsional) Hapus paket zip di komputer agar tidak tertukar dengan paket berikutnya.

   **▶ Jalankan di terminal (PowerShell):**
   ```powershell
   Remove-Item backend-update.zip, frontend-upload.zip -ErrorAction SilentlyContinue
   ```

#### Bila terjadi masalah

| Gejala | Tindakan |
|---|---|
| Tahap 4 langkah 2 tidak ada output | Perubahan belum di-commit (Tahap 2), atau `$BASE` kosong karena jendela PowerShell sempat ditutup (ulangi Tahap 3). |
| `fatal: No names found` di Tahap 3 | Belum ada tag deploy: lakukan Tahap 3 langkah 4. |
| `tar.exe: Couldn't visit directory` di Tahap 4 | Perintah `$files = ...` tidak memakai `@( ... )`. Ulangi Tahap 4 langkah 6 persis seperti tertulis, lalu langkah 8–9. |
| `php artisan test` gagal di Tahap 0 karena PHPUnit tidak ada | Jalankan `composer install` (tanpa `--no-dev`) di folder backend. |
| `nvm use 24` gagal / akses ditolak | Buka PowerShell **Run as Administrator**, jalankan `nvm use 24`, lalu tutup dan buka lagi PowerShell biasa. |
| API error 500 setelah upload backend | Buka `pos-backend/storage/logs/laravel-*.log` (baris `ERROR` terakhir). Bila mendesak, extract kembali zip cadangan dari Tahap 1 untuk mengembalikan file lama. |
| `cron-once.log` berisi error migrasi | Hapus cron-nya dulu, jangan diulang terus. Data bisa dikembalikan dari file `.sql` Tahap 1 lewat phpMyAdmin → pilih database → Import (file backup sudah berisi `DROP TABLE IF EXISTS`, jadi tabel lama ditimpa). Tabel **baru** dari migrasi revisi tidak ikut terhapus: hapus manual di phpMyAdmin (centang → Drop) agar migrasi berikutnya tidak gagal "table already exists". |
| Halaman frontend masih versi lama | Ctrl+Shift+R; pastikan zip di-extract di folder `app.` (bukan subfolder). |
| Menu baru tidak muncul | Cron B1 belum dijalankan (permission belum ada) atau role belum dicentang; logout lalu login lagi. |
| Error 500 di frontend setelah upload | `.htaccess` rusak/ada BOM: ulangi Tahap 5 langkah 8–11 persis seperti tertulis. |
| Login gagal / CORS setelah update | Pastikan `.env` server tidak tertimpa (`FRONTEND_URL`, `APP_URL` tetap https). |

### 4.11 Cara pakai fitur Komposisi & Resep (revisi 20-11-2026)

0. *Master Data → Satuan* (Owner/Admin) → atur satuan sendiri. **Satuan dasar** berdiri sendiri (Gram, Mililiter, Pcs, Botol, …); **satuan turunan** adalah kelipatan satuan dasar dengan nilai konversi, mis. **Kilogram = 1000 Gram**, **Ons = 100 Gram**, **Liter = 1000 Mililiter**, **Lusin = 12 Pcs**. Satuan yang masih dipakai produk/bahan atau punya turunan tidak bisa dihapus; satuan dasar yang dipakai bahan tidak bisa diubah menjadi turunan.
1. *Produksi → Data Komposisi* → pilih **satuan dasar** bahan dari master Satuan; jumlah (isi kemasan, stok, resep) bisa diisi memakai satuan dasar atau turunannya (gr / Ons / Kg). Tambah bahan sesuai kemasan yang dibeli, mis. **Cabai 1 kg Rp 26.000** → otomatis **Rp 26/gr**; **Penyedap 100 gr Rp 4.400** → **Rp 44/gr**. Isi stok awal bila ada. Tombol **Stok** untuk tambah/kurangi/atur stok bahan (bisa sekaligus perbarui harga kemasan); ikon riwayat untuk melihat semua perubahan stok & harga.
2. *Produksi → Resep & HPP* → klik produk (mis. *Sambal Terasi*) → tambah bahan + jumlah (Cabai 100 gr, Garam 12 gr, Penyedap 10 gr, …) dan "hasil 1 resep" (mis. 2 botol). HPP per unit, margin, saran harga jual, dan jumlah yang bisa dibuat dari stok bahan dihitung langsung.
3. **Simpan** → tersimpan sebagai versi (v1, v2, …). Semua versi ada di **Log Resep** dan bisa **dipulihkan**; menghapus resep tidak menghapus log-nya.
4. **Saran harga jual**: isi target margin → klik **Terapkan sebagai harga jual** untuk langsung mengubah harga jual produk (tercatat di log aktivitas). Harga jual **tetap bisa diubah manual** di *Master Data → Produk*; yang terakhir disimpan yang berlaku.
5. Opsional: **Terapkan HPP ke harga beli** (mengisi harga beli produk dari HPP resep) dan **Catat Produksi** (stok bahan berkurang, stok produk bertambah, tercatat di Riwayat Produksi & kartu stok).

### 4.12 Printer struk Bluetooth (print langsung, manual/otomatis)

Menu **Pengaturan → Printer Struk** (bisa dibuka semua user yang bisa transaksi, termasuk Kasir). Pengaturan disimpan **per perangkat/browser**, jadi tiap komputer/HP kasir diatur sekali sendiri-sendiri.

**Mode cetak**

| Mode | Perilaku |
|---|---|
| **Print Manual** (default) | Struk dicetak saat tombol **Cetak Struk** ditekan (layar transaksi berhasil, Riwayat Transaksi, Detail Transaksi). |
| **Print Otomatis** | Struk langsung dicetak begitu pembayaran berhasil, tanpa klik. Tombol berubah menjadi **Cetak Ulang Struk**. |

**Metode koneksi** (contoh printer: **Nuprint MP58-Lite**, kertas 58 mm, ESC/POS)

| Perangkat | Metode | Hasil |
|---|---|---|
| Komputer/laptop, **Chrome atau Edge** | **Langsung – Bluetooth/USB (komputer)** (Web Serial) | Pilih printer sekali, izin diingat → 1 klik / otomatis. |
| HP Android, **Chrome** | **Lewat aplikasi RawBT** | 1 klik; RawBT muncul sekilas lalu struk keluar. |
| Chrome, printer yang mendukung **BLE** | **Langsung – Bluetooth BLE** | 1 klik; setelah halaman dimuat ulang kadang perlu klik **Hubungkan** lagi. |
| Semua perangkat (iPhone, Firefox, dll.) | **Dialog print browser** | Cara lama: jendela struk + dialog print. |

Metode yang tidak didukung perangkat ditandai *"Tidak didukung di sini"*. Fitur cetak langsung butuh **HTTPS** (sudah, di `https://app.pos-orvion.orvionspace.com`).

**Menyiapkan di komputer (Windows + Chrome/Edge)**

1. Nyalakan printer → Windows **Settings → Bluetooth & devices → Add device → Bluetooth** → pilih **MP58** (PIN biasanya `0000` atau `1234`).
2. Buka aplikasi POS → **Pengaturan → Printer Struk** → Metode **Langsung – Bluetooth/USB (komputer)**.
3. Klik **Pilih Printer** → pilih printer Bluetooth-nya (atau port *"Standard Serial over Bluetooth link (COMx)"*) → **Connect**.
   Bila daftar kosong: **Control Panel → Devices and Printers → klik kanan printer → Properties → tab Services** → centang **Serial Port (SPP)** → ulangi.
4. Klik **Tes Print** → struk tes keluar.
5. Pilih **Print Manual** atau **Print Otomatis**. Selesai.

**Menyiapkan di HP Android (Chrome)**

1. Pairing printer di **Pengaturan HP → Bluetooth** (PIN `0000`/`1234`).
2. Install **RawBT** dari Play Store (gratis) → buka → **Settings → Connection method: Bluetooth** → pilih printer **MP58**; driver **ESC/POS**, kertas **58 mm**. Aktifkan opsi cetak tanpa pratinjau/konfirmasi.
3. Buka aplikasi POS di Chrome → **Pengaturan → Printer Struk** → Metode **Lewat aplikasi RawBT** → **Tes Print**. Bila Chrome bertanya "Buka dengan RawBT?", pilih **Selalu**.
4. Pilih **Print Manual** atau **Print Otomatis**.

**Opsi lain**: ukuran kertas (ikut Profil Toko / 58 / 80 mm), jumlah salinan, baris kosong di akhir struk, cetak logo (logo harus aktif di *Profil Toko*), potong kertas (hanya printer dengan auto-cutter; MP58 tidak punya).

**Bila gagal mencetak** (printer mati / di luar jangkauan): muncul pesan dengan tombol **Coba lagi** (atau **Hubungkan**) dan **Lewat dialog**, jadi transaksi tidak terhambat. Struk lama bisa dicetak ulang dari **Riwayat Transaksi**.

**Deploy fitur ini**: ikuti 4.10. Yang berubah: frontend (Tahap 5 & 8) dan satu file backend `public/uploads/.htaccess` (header CORS agar logo bisa dicetak ke printer; ikut paket Tahap 4). Fitur printer sendiri tidak butuh migrasi database, tetapi **jangan lewati Tahap 7 (cron B1)** bila paket yang sama juga membawa perubahan lain yang punya migrasi (mis. revisi Satuan 23-11-2026). Bila logo tidak ikut tercetak, struk tetap dicetak tanpa logo.

---

## 5. Checklist keamanan produksi

- [ ] `APP_ENV=production` dan `APP_DEBUG=false`
- [ ] `APP_KEY` sudah di-generate dan tidak dibagikan
- [ ] **Ganti password akun Owner default** segera setelah login pertama (menu *Profil Saya*); hapus/nonaktifkan akun demo bila memakai seeder demo
- [ ] `FRONTEND_URL` hanya berisi domain frontend Anda (jangan `*`)
- [ ] `INSTALL_TOKEN` dikosongkan setelah instalasi
- [ ] HTTPS aktif di backend & frontend
- [ ] Document root backend mengarah ke `public/` (bukan root Laravel)
- [ ] Permission `storage/`, `bootstrap/cache/`, `public/uploads/` = 775, file `.env` = 640/600
- [ ] Cron job scheduler berjalan, dan tidak ada cron "sekali pakai" (4.6 B) yang tertinggal
- [ ] Password database **bukan** sama dengan nama user/database; bila diganti, perbarui `DB_PASSWORD` di `.env`
- [ ] Akun FTP sementara untuk deploy **dihapus** (atau password diganti) setelah selesai
- [ ] Tidak ada file/skrip sisa deploy: `*.zip`, skrip `.php` sementara di `public/`, folder subdomain lama yang tidak dipakai, `storage/logs/cron*.log`
- [ ] `.env` di server adalah versi produksi, **bukan** `.env` lokal yang ikut terupload
- [ ] Backup rutin: menu *Pengaturan → Backup* (file .sql) + backup folder `public/uploads` + fitur Backup cPanel
- [ ] Batasi role: beri permission seminimal mungkin (role Kasir hanya kasir & transaksinya sendiri)

---

## 6. Troubleshooting

| Gejala | Penyebab & solusi |
|---|---|
| **Error 500** di API | Cek `pos-backend/storage/logs/laravel-*.log`. Penyebab umum: permission `storage`/`bootstrap/cache` bukan 775, `APP_KEY` kosong, `vendor/` tidak terupload, versi PHP < 8.2, ekstensi PHP belum aktif. Sementara set `APP_DEBUG=true` untuk melihat pesan lalu kembalikan ke `false`. |
| **CORS error** di console browser | `FRONTEND_URL` harus persis sama dengan origin frontend (skema + domain, tanpa `/` di akhir). Setelah ubah `.env`, jalankan `php artisan config:clear`. Pastikan URL API di frontend benar (build ulang bila `NEXT_PUBLIC_API_URL` berubah). |
| **401 terus / login langsung ter-logout** | Header `Authorization` dibuang server. `public/.htaccess` sudah berisi aturan `HTTP_AUTHORIZATION`; pastikan file itu ikut terupload. Cek juga jam server dan `SANCTUM_TOKEN_EXPIRATION`. |
| **404 saat refresh halaman** frontend | `.htaccess` dari `out/` tidak ikut terupload (file tersembunyi) atau `mod_rewrite` nonaktif. |
| **Gambar produk/logo tidak muncul** | Pastikan `UPLOAD_DISK=public_uploads`, folder `public/uploads` ada dan 775, `APP_URL` benar. Untuk struktur split, isi `PUBLIC_UPLOAD_PATH`. Bila memakai `UPLOAD_DISK=public`, wajib `php artisan storage:link`. |
| **Import Excel gagal** | Aktifkan ekstensi `zip`, `gd`, `xml`, `xmlwriter`. Untuk file besar naikkan `upload_max_filesize`, `post_max_size` (MultiPHP INI Editor). |
| **PDF laporan error / timeout** | Persempit rentang tanggal; naikkan `memory_limit` (256M) & `max_execution_time` di MultiPHP INI Editor. |
| **Jam transaksi selisih 7 jam** | Pastikan `APP_TIMEZONE=Asia/Jakarta` dan `DB_TIMEZONE=+07:00`, lalu `php artisan config:cache`. |
| **"Too Many Attempts" saat login** | Rate limit 5x/menit per email+IP. Tunggu 1 menit. |
| **Perubahan .env tidak berpengaruh** | Config ter-cache: `php artisan config:clear` (atau hapus `bootstrap/cache/config.php`). Tanpa Terminal: cron [4.6 B5](#b5-matikan--bersihkan-semua-cache). |
| **Error 500 + log berisi** *"Composer detected issues… require a PHP version >= 8.2"* | Versi PHP domain masih lama. cPanel → **Select PHP Version** → pilih 8.3 → *Set as current* (dan cek MultiPHP Manager). Cek di `public/error_log`. |
| **`APP_DEBUG=true` / URL `localhost` di server** | `.env` lokal ikut terupload di dalam zip. Ganti isinya dengan [contoh produksi](#backendenv-produksi). Jangan sertakan `.env` saat membuat zip. |
| **Installer membalas 404** | Normal bila `INSTALL_TOKEN` kosong (sudah terkunci). Untuk instalasi pertama, isi token sementara di `.env`. |
| **Upload FTP terputus di tengah jalan** | Koneksi upload lambat/tidak stabil. Upload sebagai zip lewat File Manager dari jaringan lain, lalu Extract di server. |
| **`cron.log` tidak pernah muncul** | Cron belum tersimpan (klik **Edit Line** setelah Edit) atau cron belum aktif di akun. Tes dengan command `date >> /home/USER/pos-backend/storage/logs/cron-test.log`; bila tetap tidak muncul, hubungi support hosting. Command yang berakhiran `>> /dev/null 2>&1` memang tidak membuat file. |
| **Frontend: build ternyata memanggil `localhost:8000`** | `.env.local` mengalahkan `.env.production`. Pakai `.env.production.local`, build ulang, cek `@(Get-ChildItem out -Recurse -File \| Select-String "localhost:8000" -List).Count` (PowerShell) harus `0`. |

---

## 7. Akun & role bawaan

Dibuat oleh seeder. **Wajib ganti password setelah deploy.**

| Role | Email | Password | Seeder |
|---|---|---|---|
| **Owner** | `owner@toko.com` | `Owner12345` | `ProductionSeeder` (selalu) |
| Admin | `admin@toko.com` | `Admin12345` | `DemoSeeder` (demo) |
| Manajer | `manajer@toko.com` | `Manajer12345` | `DemoSeeder` (demo) |
| Kasir | `kasir@toko.com` | `Kasir12345` | `DemoSeeder` (demo) |
| Kasir | `kasir2@toko.com` | `Kasir12345` | `DemoSeeder` (demo) |

| Role | Hak akses |
|---|---|
| **Owner** | Semua akses, termasuk pengaturan toko, manajemen role, backup. Tidak dapat dibatasi (`Gate::before`). |
| **Admin** | Master data (termasuk **Satuan**), user, laporan, log aktivitas (lihat & export), pembelian, Data Komposisi & Resep, lihat harga beli/HPP/laba. |
| **Manajer** | Produk (memilih satuan, tanpa kelola master Satuan), stok (pembelian, penyesuaian, opname), Data Komposisi & Resep, laporan, void & retur, kasir, lihat harga beli/HPP/laba. |
| **Kasir** | Halaman kasir, buka/tutup shift, riwayat transaksi miliknya. **Tidak** dapat melihat harga beli, HPP, laba, supplier, maupun resep. |

**Data manajemen (harga beli / HPP / laba)** dilindungi permission `products.view-cost` ("Lihat Harga Beli, HPP & Laba"). Tanpa izin ini: API mengirim `purchase_price: null`, kolom HPP/laba hilang dari laporan & export, laporan Laba Rugi ditolak (403), laba di dashboard disembunyikan, dan harga beli tidak dapat diubah/ter-reset lewat form maupun import produk.

> Seeder tidak mengubah role yang **sudah ada** (kecuali Owner). Setelah update, centang permission baru (`products.view-cost`, `ingredients.*`, `recipes.*`) untuk Admin/Manajer di *Role & Akses* bila diperlukan.

Role baru dapat dibuat di *Pengaturan → Role & Akses* dengan mencentang permission per modul. Permission ditegakkan di **setiap endpoint** backend (middleware `permission:` + Policy), menu frontend hanya menyesuaikan tampilan.

---

## 8. Arsitektur, struktur folder & API

```
point-of-sales/
├── backend/                     Laravel 12 API
│   ├── app/Enums                PaymentMethod, SaleStatus, StockMovementType
│   ├── app/Exceptions           BusinessException (422/409 berbahasa Indonesia)
│   ├── app/Exports, Imports     Excel (maatwebsite/excel)
│   ├── app/Http/Controllers/Api/V1   controller tipis
│   ├── app/Http/Requests        validasi (Form Request)
│   ├── app/Http/Resources       format response (API Resource)
│   ├── app/Policies             SalePolicy, UserPolicy
│   ├── app/Services             CheckoutService, StockService, SaleReversalService (void/retur),
│   │                            InventoryService (pembelian/penyesuaian/opname), ShiftService,
│   │                            ReportService, DocumentNumberService, SettingService,
│   │                            ActivityLogger, DatabaseBackupService
│   ├── app/Support              ApiResponse, Permissions (daftar permission & role), Money, Uploads
│   ├── database/migrations, seeders
│   ├── deploy/index.split.php   index.php untuk struktur split cPanel
│   ├── lang/id/validation.php   pesan validasi Bahasa Indonesia
│   ├── resources/views/reports/pdf.blade.php
│   ├── routes/api.php           /api/v1/*
│   └── tests/Feature            Auth, Checkout, VoidReturn, Authorization
└── frontend/                    Next.js 16 static export
    ├── public/.htaccess
    └── src/
        ├── app/                 login, struk, (app)/dashboard, kasir, shift, transaksi, retur, produk,
        │                        kategori, satuan, pelanggan, supplier, stok/*, laporan, pengaturan/*, profil
        ├── components/ui        button, form, dialog (modal, drawer, konfirmasi), data-table, misc
        ├── components/layout    app-shell (sidebar, navbar, guard), page-header (breadcrumb), nav
        ├── components/pos       payment-modal, pos-modals, shift-gate
        ├── hooks, lib (api axios, format Rupiah/tanggal), stores (auth, cart — Zustand + localStorage)
        └── types
```

**Format response:** `{ "data": ..., "message": "...", "meta": { current_page, per_page, total, last_page } }`
**Error:** `{ "message": "...", "errors": { "field": ["..."] } }` (401, 403, 404, 409, 422, 429, 500)

**Endpoint utama (`/api/v1`):**

| Modul | Endpoint |
|---|---|
| Publik | `GET health`, `GET settings/public`, `POST auth/login` (throttle), `POST system/install` |
| Auth | `POST auth/logout`, `GET auth/me`, `POST auth/profile`, `PUT auth/password` |
| Dashboard | `GET dashboard/{summary,sales-chart,top-products,payment-methods,recent-sales,low-stock}` |
| Master | `GET/POST categories`, `GET/PUT/DELETE categories/{id}`, `GET categories/options` — sama untuk `units`, `customers`, `suppliers`. Satuan: `GET units?type=base\|derived`, `GET units/options?base=1` (satuan dasar + konversinya) |
| Produk | CRUD `products`, `POST/DELETE products/{id}/image`, `GET products/options`, `POST products/import`, `GET products/import-template`, `GET products/export` |
| Kasir | `GET pos/products`, `GET pos/products/lookup?code=`, `GET pos/categories`, `GET/POST pos/customers`, `GET/POST/DELETE pos/held-sales`, `POST pos/checkout` |
| Shift | `GET shifts/current`, `POST shifts/open`, `POST shifts/{id}/close`, `GET shifts`, `GET shifts/{id}` |
| Transaksi | `GET sales`, `GET sales/{id}`, `GET sales/{id}/receipt`, `POST sales/{id}/void`, `POST sales/{id}/returns`, `GET returns` |
| Stok | `GET stock/movements`, `GET stock/low`, `GET/POST stock/adjustments`, `GET stock/adjustments/{id}`, `POST stock/opnames`, `GET/POST purchases`, `GET purchases/{id}` |
| Komposisi | `GET ingredients`, `GET ingredients/options`, `POST ingredients`, `GET/PUT/DELETE ingredients/{id}`, `POST ingredients/{id}/stock` (mode `in\|out\|set`), `GET ingredients/{id}/movements` |
| Resep & HPP | `GET recipes`, `GET/PUT/DELETE recipes/{productId}`, `GET recipes/{productId}/logs`, `POST recipes/{productId}/logs/{logId}/restore`, `POST recipes/{productId}/apply-cost`, `POST recipes/{productId}/apply-price`, `POST recipes/{productId}/produce`, `GET recipe-logs`, `GET productions` |
| Laporan | `GET reports/{type}`, `GET reports/{type}/export?format=xlsx\|pdf` — type: `sales-daily, sales-monthly, products, categories, cashiers, payment-methods, profit-loss, stock, shifts` |
| Pengaturan | `GET/PUT settings`, `POST/DELETE settings/logo` |
| User & Role | CRUD `users`, `PATCH users/{id}/status`, `POST users/{id}/reset-password`, `GET users/options`, CRUD `roles`, `GET permissions`, `GET roles-list` |
| Sistem | `GET activity-logs`, `GET activity-logs/export` (CSV), `DELETE activity-logs` (hapus semua), `GET backup/database` |

**Skema database (ringkas):** `users`, tabel spatie (`roles`, `permissions`, …), `personal_access_tokens`, `settings`, `document_sequences`, `activity_logs`, `categories`, `units`, `products` (varian via `parent_id`), `customers`, `suppliers`, `shifts`, `sales`, `sale_items`, `sale_payments`, `held_sales`, `sale_returns`, `sale_return_items`, `purchases`, `purchase_items`, `stock_adjustments`, `stock_adjustment_items`, `stock_movements`, plus `cache`, `sessions`, `jobs` (driver database). Master data memakai *soft delete*; foreign key `restrict`; index pada SKU, barcode, tanggal transaksi, status.

**Keamanan transaksi:** checkout, void, retur, pembelian, dan penyesuaian berjalan di dalam `DB::transaction` dengan `SELECT … FOR UPDATE` pada baris produk (diurutkan berdasarkan id untuk mencegah deadlock), sehingga stok tidak bisa minus walau dua kasir checkout bersamaan. Nomor dokumen `INV-YYYYMMDD-0001` diambil dari tabel `document_sequences` yang juga dikunci. Semua total dihitung ulang di server; harga dari klien diabaikan.

**Shortcut kasir:** `F2` cari produk · `F4` kolom scan · `F7` pelanggan · `F8` tahan · `F9` bayar · `Esc` batal/kosongkan. Barcode scanner USB (mode keyboard) langsung terbaca karena ketikan di luar input otomatis diarahkan ke kolom scan.

---

## 9. Keputusan & asumsi

- **Laravel 12** (bukan 13) karena kompatibel dengan PHP 8.2 yang umum di cPanel; jalan juga di PHP 8.3/8.4.
- **Qty bilangan bulat.** Produk timbang dicatat dalam satuan terkecil (gram).
- **Uang** disimpan sebagai integer Rupiah (tanpa sen); format tampilan `Rp 1.234.567`.
- **Varian sederhana**: setiap varian = 1 baris produk dengan `parent_id` (stok, harga, barcode sendiri).
- **HPP** = harga beli saat transaksi (snapshot). Pembelian dapat memperbarui harga beli produk (opsi, default aktif).
- **Pajak** dihitung setelah diskon total; mendukung harga *termasuk* atau *belum termasuk* pajak.
- **Void** hanya untuk transaksi tanpa retur; **retur** sebagian per item, nilai refund proporsional terhadap diskon total & pajak.
- **Kembalian** hanya dari tunai; pembayaran non-tunai tidak boleh melebihi total.
- **Transaksi ditahan (hold)** disimpan di server; keranjang aktif disimpan di `localStorage`.
- **Upload** langsung ke `public/uploads` (tanpa symlink). Opsi `UPLOAD_DISK=public` tetap tersedia.
- **Backup** memakai dump SQL berbasis PHP (tanpa `mysqldump`); untuk database besar gunakan phpMyAdmin.
- **TanStack Table v8** dipakai untuk tabel server-side. Komponen UI dibuat dengan gaya shadcn/ui memakai Radix (`radix-ui`), aman untuk static export.
