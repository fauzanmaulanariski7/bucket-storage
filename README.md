# Bucket Storage - UAS Cloud Computing

Aplikasi simulasi Bucket Storage berbasis web (HTML + CSS + JavaScript, tanpa backend/instalasi).
Data tersimpan di IndexedDB browser. Berisi 5 bucket, folder, dan 3-4 file contoh per bucket (PDF/DOCX/XLSX/JPG).

Fitur: buat/hapus bucket, buat/hapus folder, unggah file (tombol & drag-drop), pratinjau, unduh, hapus, cari file berdasarkan nama.

## Menjalankan lokal
Buka `index.html` di browser.

## Deploy (contoh)
- Vercel: `npx vercel --prod` di folder ini (static site).
- Cloudflare Pages / Netlify: upload folder ini, build command kosong, output directory `/`.
- Web server (Nginx/Apache/Cloudways): salin semua file ke direktori web (mis. /var/www/html).
