V8 — BACKEND MANDIRI (BACA PANDUAN-ONLINE-ID.txt)
- server.js ditulis ulang: tanpa PostgreSQL dan tanpa npm install; data di data/db.json.
- Akun (dengan durasi), login, create panel, daftar server tersinkron di semua perangkat
  yang tersambung ke server yang sama.
- Catatan lama di bawah yang menyebut PostgreSQL/DATABASE_URL/JWT_SECRET sudah tidak berlaku.

AZKASIKECILXZZ CREATE PANEL — CENTRAL V6.1 (PTERODACTYL 1.x)
======================================================

FITUR KODE
- Akun customer terpusat di PostgreSQL, password bcrypt, JWT 12 jam.
- Owner bootstrap dari environment; Owner membuat Reseller/Customer. Reseller membuat Customer.
- Daftar akun reseller hanya menampilkan akun yang dibuat reseller tersebut.
- Pembuatan user dan server Pterodactyl melalui Application API (PTLA).
- Daftar server dipisahkan berdasarkan pemilik akun.
- PTLC diverifikasi terhadap Client API, dienkripsi AES-256-GCM di database.
- Start/Stop/Restart, resource, dan pengiriman console command memakai PTLC customer.
- Kredensial awal Pterodactyl customer dapat dilihat oleh customer yang login melalui endpoint aman.
- Health check menguji database dan endpoint Application API Pterodactyl.
- Rate limiting dan pemeriksaan kepemilikan server.

DEPLOY BACKEND
1. Siapkan Node.js 18+ (disarankan Node 20), PostgreSQL, domain, dan HTTPS.
2. Salin .env.example menjadi .env pada server. Jangan commit atau bagikan .env.
3. Isi DATABASE_URL, JWT_SECRET, APP_ENCRYPTION_SECRET, PTERO_URL, PTERO_APPLICATION_KEY,
   PTERO_NEST_ID, PTERO_EGG_ID, PTERO_LOCATION_ID, PTERO_ALLOCATION_ID, PTERO_EMAIL_DOMAIN,
   OWNER_USERNAME, OWNER_PASSWORD. Isi PTERO_ENV_JSON sesuai variable Egg yang dipilih.
4. APP_ENCRYPTION_SECRET wajib rahasia acak minimal 32 karakter; backup secret dengan aman.
5. CORS_ORIGINS diisi origin APK/web jika frontend berbeda domain dari backend.
6. Jalankan npm install lalu npm start.
7. Buka /api/health; ready=true berarti database, konfigurasi, dan PTLA berhasil terhubung.
8. Isi meta name=azka-api-base di index.html dengan URL backend pusat sebelum build APK
   jika APK memuat HTML lokal. Jika halaman di-host pada domain backend yang sama, biarkan kosong.

ALUR CUSTOMER
1. Customer daftar/login pada aplikasi.
2. Customer membuat server; backend membuat user Pterodactyl khusus customer dan server.
3. Customer buka menu Daftar Server > Lihat kredensial Pterodactyl saya, lalu login ke panel.
4. Customer membuat Client API Key (PTLC) di akun Pterodactyl tersebut.
5. Customer kembali ke aplikasi dan pilih Hubungkan PTLC. Token diverifikasi dan dienkripsi.
6. Start/Stop/Restart, Resource, dan Console command tersedia untuk server milik akun itu.

BATASAN SEBELUM DIJUAL
- Console command tersedia, tetapi WebSocket console live (stream log real-time) belum dibuat.
- Payment gateway, invoice, refund, lisensi APK komersial, dan saldo reseller belum diimplementasi.
- Menu Upgrade Role masih mengarahkan customer ke WhatsApp admin, bukan pembayaran otomatis.
- Harus diuji pada Egg, image, startup, environment, node, dan allocation milikmu.
- APK belum dibuild atau diuji di perangkat Android.
- Fitur eksternal (misalnya notifikasi/tools yang masih berupa placeholder di UI) perlu audit lanjutan.

KEAMANAN
Jangan masukkan PTLA, DEV_PIN, JWT_SECRET, APP_ENCRYPTION_SECRET, atau password Owner ke APK.
Jangan gunakan satu PTLC milik Owner untuk seluruh customer.


V6.9 — KONFIGURASI PTERODACTYL TERPUSAT
- Menu Developer hanya menampilkan Domain, PTLA, dan PTLC.
- Domain/PTLA/PTLC disimpan oleh backend pusat (PostgreSQL; token dienkripsi AES-256-GCM), bukan localStorage perangkat.
- Agar semua perangkat memakai konfigurasi yang sama, setiap APK/browser harus diarahkan ke URL backend pusat yang sama melalui azka-api-base atau Atur Backend.
- Jangan menjalankan Mode Mandiri jika membutuhkan sinkronisasi antarperangkat; Mode Mandiri menyimpan data hanya pada perangkat tersebut.
- Nest/Egg/Location dan nilai environment tetap dikonfigurasi di environment backend pusat (.env), bukan melalui form perangkat.


V6.9 — KONFIGURASI PTERODACTYL LENGKAP (DOMAIN / PTLA / PTLC / NEST)
-------------------------------------------------------------------
Menu Developer > Konfigurasi Pterodactyl sekarang menyediakan:
- Domain panel, PTLA Application API Key, dan PTLC Client API Key.
- Nest ID, Egg ID, Location ID, dan Allocation ID.
- Domain email customer, Docker image, dan startup command.

Tombol "Verifikasi & Simpan" menguji:
1. PTLA ke Application API (users).
2. Nest dan Egg ke endpoint Application API.
3. Location ke Application API.
4. Allocation melalui daftar allocations pada node.
5. PTLC ke Client API account.

Konfigurasi baru hanya disimpan setelah semua pemeriksaan berhasil. ID Nest/Egg/Location/Allocation disimpan di database pusat dan dipakai saat membuat server; email domain dipakai saat membuat akun Pterodactyl customer. PTLA/PTLC disimpan terenkripsi.

PENTING UNTUK PEMBARUAN:
- Deploy ulang backend menggunakan server.js baru dan install dependencies sesuai package.json.
- Ganti index.html yang di-host dengan index.html dari ZIP ini.
- Jika memakai APK yang membungkus HTML lokal, rebuild APK dari HTML terbaru atau arahkan APK ke website terbaru; tutup paksa aplikasi/bersihkan cache webview jika halaman lama masih tampil.
- Isi ID Nest/Egg/Location/Allocation dari panel Pterodactyl yang sama. Egg harus berada di Nest yang dipilih.
- PTERO_ENV_JSON tetap diatur pada environment backend karena variable environment berbeda untuk setiap Egg dan dapat berisi rahasia.
- Jangan pernah menaruh PTLA/PTLC di source frontend atau membagikan token melalui screenshot.


V7.1 — CREATE AKUN BERDURASI
- Menu Create Akun (username, password, role, durasi) menyimpan akun beserta masa aktifnya.
- Akun langsung bisa login. Setelah durasi habis, login ditolak: "Masa aktif akun sudah habis".
- Durasi Permanent tidak pernah kadaluarsa.
- Daftar Akun menampilkan sisa waktu / Kadaluarsa.
- Membuat ulang username yang sudah kadaluarsa/nonaktif = perpanjang (password, role, durasi diperbarui).
- Agar akun bisa login dari HP lain, backend pusat HARUS tersambung (Atur Backend / azka-api-base).
  Tanpa backend (Mode Mandiri) akun hanya tersimpan di HP pembuatnya.


V8.1 — MENU KHUSUS DEVELOPER
- Login Developer (PIN) kini tampil sebagai role "Developer" di beranda dan profil.
- Developer Dashboard (khusus Developer, juga dijaga di backend):
  * melihat semua akun: role, masa aktif, terakhir online, jumlah server milik akun
  * menghapus akun role apa pun (termasuk Owner) beserta server Pterodactyl miliknya
  * Login Sebagai: masuk ke akun lain tanpa password; muncul bar "Kembali ke Developer"
  * Reset Password
- Sesi "Login Sebagai" berlaku maksimal 2 jam dan tidak memberi akses Developer.


V8.2 — TAMPILAN PEMBUKA (INTRO)
- Saat aplikasi dibuka: kilatan putih -> bola energi ungu -> petir -> ledakan -> judul
  "AZKASIKECILXZZ" bergaya glitch, lalu otomatis masuk ke menu Login (sekitar 6 detik).
- Ketuk layar untuk mempercepat, tombol LEWATI untuk langsung ke Login.
- Pengguna yang mengaktifkan "kurangi animasi" di HP langsung masuk ke Login tanpa intro.


V8.3 — SIAP JALAN
- Tambah start.sh (Termux/Linux), start.bat (Windows), CARA-JALANKAN-ID.txt.
- Server menampilkan alamat akses untuk perangkat lain saat menyala dan menyala ulang otomatis jika berhenti.


V8.4 — SEMUA PERANGKAT
- Mode mandiri dihapus: akun & data selalu di server, tidak bisa lagi tersimpan di satu HP saja.
- Layar login punya tombol "⚙ Server" (status terhubung/tidak) dan kotak alamat server muncul otomatis bila belum tersambung.
- Port Pterodactyl (SERVER_PORT) dipakai otomatis; CORS untuk APK diperbaiki.


V8.5 — Konfigurasi Pterodactyl (Domain/PTLA/PTLC/Nest/Egg) tersimpan di server & berlaku untuk semua akun/perangkat. Nilai contoh di ENV.txt dianggap belum diisi.


V8.6 — PANEL MUSIK
- Menu baru "🎵 Panel Musik" (drawer + kartu di Beranda).
- Cari lagu (cuplikan 30 detik), putar file musik dari HP, atau tempel link YouTube / YouTube Music / Spotify / SoundCloud / file audio langsung.
- Antrean, acak, ulangi, volume, geser waktu, mini player saat pindah menu, kontrol layar kunci.
- Musik berhenti saat logout.


V8.7 — Pengaturan server khusus Developer (Login Dev -> Atur Server, atau Developer Dashboard). Layar login hanya menampilkan status koneksi. PIN Developer bisa diganti lewat DEV_PIN.


V8.8
- Banner "YOUR SERVER, YOUR RULES." diganti video di sisi kanan (login & Beranda). Video tertanam di index.html
  dan identik byte-per-byte dengan file asli (tidak diubah/di-encode ulang). Tombol 🔇/🔊 kecil untuk suara.
- Musik: pencarian kini LAGU PENUH (via YouTube), bukan cuplikan 30 detik. Kontrol putar/jeda, geser waktu,
  volume, dan lanjut otomatis ke lagu berikutnya berlaku juga untuk lagu YouTube.


V8.9 — Video memenuhi seluruh banner merah (login & Beranda) dan ditampilkan TEGAK (diputar 90° lewat tampilan; file video tidak diubah, tetap identik dengan aslinya). Pemutaran otomatis diperkuat untuk WebView/APK (mulai juga saat layar pertama kali disentuh).


V8.10 — MASA AKTIF SERVER PTERODACTYL
- Halaman Create: pilihan Masa aktif = Permanen (bawaan), 7, 30, atau 90 hari.
- Server Permanen tidak pernah kadaluarsa. Server berdurasi, saat habis, otomatis di-SUSPEND di Pterodactyl (tidak dihapus) dan tidak bisa Start/Stop/Console.
- Developer Dashboard -> daftar server: tombol "Jadikan Permanen" dan "+30 Hari" (mengaktifkan kembali server yang disuspend).
- Server yang sudah dibuat sebelum versi ini otomatis dianggap Permanen.
