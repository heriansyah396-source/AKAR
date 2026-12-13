# Panduan Menjalankan AKAR (Versi PHP & MySQL) di Laragon

Folder `php-laragon/` berisi implementasi lengkap aplikasi **AKAR** menggunakan **PHP 8+, MySQL (`akar_db`), PDO Prepared Statements, Bootstrap 5, proteksi CSRF, dan `password_hash`/`password_verify`**.

## Langkah Menjalankan di Laragon (Windows)

1. **Salin Folder Proyek**
   - Salin seluruh isi folder `php-laragon/` ke direktori root web Laragon, misalnya:
     `C:\laragon\www\akar\`

2. **Aktifkan Laragon (Apache/Nginx & MySQL)**
   - Buka aplikasi **Laragon**, klik **Start All**.

3. **Buat dan Impor Database `akar_db`**
   - Klik tombol **Database** di Laragon (HeidiSQL) atau buka `http://localhost/phpmyadmin`.
   - Impor berkas `database/akar_db.sql` untuk membuat database `akar_db` beserta seluruh 7 tabel (`users`, `schools`, `teachers`, `monitoring`, `monitoring_details`, `evidence`, `follow_ups`).

4. **Sesuaikan Konfigurasi Database (Jika Perlu)**
   - Buka `config/database.php`. Pengaturan bawaan Laragon menggunakan:
     - Host: `127.0.0.1`
     - Database: `akar_db`
     - User: `root`
     - Password: *(kosong)*

5. **Jalankan di Browser**
   - Buka `http://akar.test` (jika fitur Auto Virtual Hosts Laragon aktif) atau `http://localhost/akar`.
   - Pada akses pertama kali, sistem otomatis menampilkan halaman **Aktivasi Akun Pengawas Pertama** untuk membuat akun Pengawas Sekolah utama secara aman.
