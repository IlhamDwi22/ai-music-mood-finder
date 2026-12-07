# Panduan Workflow & Tugas Awal Tim Frontend — SingSong (AI Music Mood Finder)

Dokumen ini menjadi acuan kerja tim Frontend agar pengembangan fitur **MVP** berjalan rapi, responsif, dan minim konflik antar-branch.

---

## 1. Fokus Ruang Lingkup MVP (Prioritas PRD)

Tim Frontend memprioritaskan fitur **MVP** terlebih dahulu sebelum masuk ke Tahap 2/3:

- **Termasuk MVP:**
  - **Layar 1 (`/`):** Input cerita perasaan bebas (maks. 500 karakter + penghitung karakter live), validasi input, catatan privasi (*"Ceritamu tetap milikmu"*), tombol **"Temukan musikku"**, serta template pengisi teks cepat (`QuickMoodTemplates.tsx`).
  - **Layar 2 (State Proses di `/`):** Tahapan proses meracik playlist, tampilan **Safety Notice** empatik non-medis jika `riskFlag = true` (`FR-13`), serta pesan error ramah + tombol **"Coba lagi"** (`FR-14`).
  - **Layar 3 (`/playlist/[id]`):** Judul & deskripsi playlist, daftar lagu dengan alasan pemilihan, panel **Mood yang kami tangkap** dan **Nuansa musik pilihan**, serta pemutaran via **YouTube IFrame Embed** (termasuk fallback jika video tidak dapat diputar).
- **Tidak Termasuk / Ditunda dari MVP:**
  - Tidak ada **Auth / Login / Akun pengguna** dan **Pengaturan**.
  - Tidak ada **Input suara (Voice)** dan **Koleksi mood** (Tahap 3).
  - Fitur Tahap 2 yang ditunda hingga alur inti MVP selesai: re-ranking alur energi (`FR-06`), *Racik ulang* (`FR-10`), *Simpan playlist* (`FR-11`), *Batalkan proses* (`FR-12`), dan feedback *Pas banget / Belum* (`FR-09`).

---

## 2. Peta Folder Frontend (Anti Merge Conflict)

| Direktori / File | Fungsi | Status Init & Kepemilikan |
| :--- | :--- | :--- |
| `src/app/layout.tsx` & `src/app/globals.css` | Root shell (`Navbar`, `Footer`, `BottomPlayerBar`, `PlayerProvider`, Font, Warna) | Sudah siap — ubah hanya jika disepakati bersama |
| `src/app/page.tsx` | Halaman utama (`HomeWorkspace` + `FAQs`) | Sudah siap — integrasi submit di `HomeWorkspace.tsx` oleh Frontend 1 |
| `src/app/playlist/[id]/page.tsx` | Halaman hasil playlist & detail lagu | Placeholder — dikerjakan Frontend 2 |
| `src/components/home/` | `HomeWorkspace.tsx` (Hero + Cara Kerja) & `FAQs.tsx` | UI awal selesai — integrasi API submit di `HomeWorkspace.tsx` oleh Frontend 1 |
| `src/components/layout/` | `Navbar.tsx` (scroll-spy & mobile menu) & `Footer.tsx` | Sudah siap — Shared |
| `src/components/mood-input/` | `MoodInput.tsx` & `QuickMoodTemplates.tsx` sudah siap; tambah state proses Layar 2, safety notice, error state | UI Layar 1 selesai — Layar 2 & guardrail oleh Frontend 1 |
| `src/components/playlist/` | Daftar lagu, panel mood, panel nuansa musik | Masih kosong (`.gitkeep`) — dikerjakan Frontend 2 |
| `src/components/music-player/` | `PlayerContext.tsx` & kerangka `BottomPlayerBar.tsx` sudah siap; tambah YouTube IFrame Embed & fallback | Fondasi selesai — YouTube Embed oleh Frontend 3 |
| `src/components/ui/` | Komponen UI kecil yang dipakai ulang (Button, Badge, Card) | Masih kosong (`.gitkeep`) — Shared (koordinasi sebelum edit) |
| `src/types/mood.ts` | Kontrak tipe data Frontend ↔ API Backend | Sudah siap — ubah hanya jika kontrak API berubah |

> **Aturan penting:** Jangan memodifikasi folder `prisma/`, `src/lib/prisma.ts`, `src/services/`, atau `src/app/api/` di branch Frontend kecuali sudah disepakati dengan tim Backend. Jika endpoint Backend belum siap, gunakan **mock data** lokal yang mengikuti tipe di `src/types/mood.ts`.

---

## 3. Konvensi Design System & Responsiveness

Seluruh komponen wajib menggunakan token Tailwind v4 yang sudah terdaftar di `src/app/globals.css`:

- **Tipografi:**
  - Heading besar / judul utama: `font-display` (*Space Grotesk*)
  - Teks isi, label, tombol: `font-sans` (*DM Sans*, default `body`)
- **Palet Warna:**
  - Latar utama (krem): `bg-cream` (`#F7F7F3`)
  - Permukaan sekunder / abu halus: `bg-surface` (`#F3F4F6`)
  - Kartu: `bg-card` (`#FFFFFF`)
  - Teks utama & sekunder: `text-ink` (`#18181B`), `text-ink-muted` (`#6B7280`)
  - Border halus: `border-border-subtle` (`#E5E7EB`)
  - Aksen warna: `brand-blue` (`#3859C7`), `brand-red` (`#D96254`), `brand-yellow` (`#EBC65E`)
- **Responsive Design:**
  - Gunakan pendekatan *mobile-first* (`sm:`, `md:`, `lg:`).
  - Pastikan tampilan tetap nyaman dan tidak overflow di layar ponsel (`375px`) maupun desktop (`1280px+`).
  - Saat `BottomPlayerBar` aktif, beri jarak bawah (`pb-24`) pada konten halaman agar item paling bawah tidak tertutup player bar.

---

## 4. Pembagian Tugas Awal Tim Frontend (3 Orang)

### 1. Anggota 1 — Flow Layar 1–2 & Integrasi Mood Input (`src/components/mood-input/` & `src/components/home/HomeWorkspace.tsx`)
- [x] Form input cerita mood (`MoodInput.tsx`) batas 500 karakter, live counter (`0 / 500`), validasi tombol, catatan privasi (*"Ceritamu tetap milikmu."*), dan CTA **"Temukan musikku"**.
- [x] Template pengisi cepat (`QuickMoodTemplates.tsx`) dan layout Hero + Cara Kerja + FAQ di `/`.
- [x] Membuat tampilan state **Meracik playlist (Layar 2)** dengan tahapan proses yang jelas.
- [x] Membuat komponen **Safety Notice (`FR-13`)** apabila `riskFlag = true` (pesan empatik non-medis + saran dukungan profesional).
- [x] Membuat **Error + Retry state (`FR-14`)** saat API gagal/timeout.
- [x] Menghubungkan `handleSubmit()` di `HomeWorkspace.tsx` ke `POST /api/playlist/generate` (pakai mock sebelum API siap), lalu redirect ke `/playlist/[id]`.

### 2. Anggota 2 — Hasil Playlist & Panel Mood (`src/components/playlist/` & `src/app/playlist/[id]/page.tsx`)
- [x] Membuat header playlist (judul, deskripsi singkat, tag mood).
- [x] Membuat panel **Mood yang kami tangkap** dan **Nuansa musik pilihan** (energi, tempo, suasana).
- [x] Membuat daftar lagu terurut (`position`, judul, artis, album, durasi terformat, dan alasan singkat lagu terpilih) yang memicu `playTrack()` dari `PlayerContext` saat diklik.
- [x] Menangani state loading, playlist tidak ditemukan (`404`), dan integrasi ke `GET /api/playlist/[id]`.

### 3. Anggota 3 — YouTube Embed Player & QA Responsif (`src/components/music-player/`)
- [x] `PlayerContext.tsx` dan kerangka `BottomPlayerBar.tsx` (kontrol Previous / Next / Close & auto-hide saat kosong).
- [x] Mengintegrasikan **YouTube IFrame Embed** resmi di `BottomPlayerBar.tsx` / komponen player memakai `youtubeVideoId` dari `PlayerContext`.
- [x] Menambahkan indikator lagu yang sedang aktif pada pemutar.
- [x] Membuat fallback ramah jika video YouTube tidak tersedia atau menonaktifkan embed (pesan + tautan buka langsung di YouTube / lewati ke lagu berikutnya).
- [x] Menguji responsivitas seluruh halaman di desktop & mobile (`375px` & `1280px+`) serta aksesibilitas keyboard dasar.

---

## 5. Alur Kerja Git & Checklist Sebelum Pull Request

1. **Membuat branch fitur:**
   Pastikan branch `feat/frontend-init` sudah menggunakan versi terbaru, kemudian buat branch untuk setiap fitur yang dikerjakan.

   ```bash
   git checkout feat/frontend-init
   git pull origin feat/frontend-init
   git checkout -b feat/fe-nama-fitur
   ```

   Contoh: `feat/fe-mood-processing`, `feat/fe-playlist-result`, `feat/fe-youtube-player`.

2. **Keamanan:**
   - Dilarang melakukan commit file `.env` atau menyimpan API key/secret di kode klien.
   - `NEXT_PUBLIC_*` hanya boleh digunakan untuk informasi yang memang aman dipublikasikan, bukan untuk menyimpan secret atau API key privat.

3. **Checklist wajib setelah menyelesaikan fitur:**
   Sebelum melaporkan bahwa pekerjaan sudah selesai, setiap anggota tim frontend wajib memastikan seluruh pemeriksaan berikut berhasil tanpa error:

   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

   Ketiga pemeriksaan tersebut wajib lolos sebelum pekerjaan dinyatakan selesai.

4. **Pelaporan pekerjaan melalui WhatsApp:**
   Setelah fitur selesai dan seluruh pemeriksaan berhasil, setiap anggota tim wajib melaporkan pekerjaan melalui grup WhatsApp tim dengan menyertakan:

   - Nama fitur yang telah diselesaikan.
   - Nama branch yang digunakan.
   - Konfirmasi bahwa `tsc --noEmit`, `lint`, dan `build` berhasil dijalankan tanpa error.

   Contoh format laporan:

   ```text
   [Frontend Update]

   Fitur: Mood Processing
   Status: Selesai

   Branch: feat/fe-mood-processing

   Checklist:
   - [x] TypeScript (tsc --noEmit)
   - [x] Lint
   - [x] Build

   Semua pemeriksaan berhasil tanpa error.
   ```

   **Catatan:** Jangan melaporkan pekerjaan sebagai selesai sebelum ketiga pemeriksaan tersebut berhasil. Branch yang sudah dilaporkan akan menjadi acuan untuk proses review dan integrasi selanjutnya.