# Persiapan deployment backend ke Vercel

## Environment production

Set variabel berikut melalui pengaturan environment Vercel untuk environment yang sesuai. Jangan menyimpan nilainya dalam repository atau mengeksposnya melalui `NEXT_PUBLIC_`:

| Nama | Penggunaan |
|---|---|
| `DATABASE_URL` | Koneksi runtime Prisma melalui PostgreSQL adapter |
| `DIRECT_URL` | Koneksi Prisma CLI/migrasi |
| `GEMINI_API_KEY` | Gemini server-side |
| `NEXT_PUBLIC_APP_URL` | URL publik aplikasi |

`NEXT_PUBLIC_APP_URL` merupakan satu-satunya variabel di daftar ini yang boleh tersedia di bundle browser. File `.env.example` hanya berisi placeholder.

## Build dan migrasi

1. Pastikan target database/environment dan riwayat migrasi telah disetujui tim.
2. Generate Prisma Client dengan `npx prisma generate` menggunakan dependency lockfile yang disetujui.
3. Jalankan `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` pada revision release.
4. Untuk deploy database yang telah disetujui, gunakan `npx prisma migrate deploy` terhadap environment yang tepat. Jangan gunakan `prisma db push` atau `migrate reset` pada database bersama.
5. Deploy aplikasi melalui pipeline Vercel tim setelah konfigurasi rahasia tersedia.

Dokumen ini hanya menjelaskan prosedur; audit/implementasi ini tidak menjalankan migrasi atau deployment.

## Smoke test backend setelah deploy

- Kirim request valid ke `POST /api/playlist/generate` dengan contoh sintetis; pastikan response mempunyai track katalog dan playback fields.
- Pastikan invalid request menghasilkan 400 dan playlist ID yang tidak ada menghasilkan 404.
- Pastikan pengiriman berulang di atas batas memberi 429 dan `Retry-After`.
- Periksa response/log untuk memastikan tidak ada teks mood mentah, prompt, key, atau database URL.
- Buka `GET /api/playlist/[id]` untuk ID yang dibuat dan bandingkan bentuk track/order dengan response generate.
- Jalankan smoke test hanya pada environment yang disetujui, bukan database production secara destruktif.

## Rate limiting dan batas serverless

Limiter backend saat ini menyimpan counter per proses, dengan batas 8 request generate dan 15 analisis mood per IP dalam 60 detik. Di Vercel serverless, instance dapat berbeda, berubah, atau berjalan bersamaan; counter tidak konsisten secara global dan dapat hilang saat instance berhenti. Ini adalah perlindungan best-effort, bukan kuota global atau perlindungan DDoS. Jangan mengklaim distribusi rate limit global tanpa storage/proxy bersama yang disetujui.

Pada deployment langsung di Vercel, IP diambil dari `x-forwarded-for` yang Vercel timpa dengan IP publik client; nilai berantai yang ambigu ditolak. Jika Vercel berada di belakang proxy lain, Vercel tidak meneruskan IP eksternal secara default. Di luar Vercel, limiter tidak mempercayai header forwarded dan menolak request production jika tidak ada identitas klien tepercaya. Jangan menambahkan parsing header spoofable tanpa konfigurasi reverse proxy tepercaya.

## Blocker integrasi App Router

Dokumentasi Next.js lokal versi repository menyatakan `src/app` diabaikan bila folder `app` root ada. Repository masih memiliki route mood di root `app/`, sementara route baru dan UI berada di `src/app/`. Integrator harus menyepakati konsolidasi tree dan memverifikasi route hasil build sebelum deployment. File frontend dan route mood tidak dipindahkan sebagai bagian pekerjaan backend ini.
