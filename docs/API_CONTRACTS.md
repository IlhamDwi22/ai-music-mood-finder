# Kontrak API Backend Playlist

Dokumen ini mengikuti DTO bersama backend yang ada dan alur frontend yang mengirim `{ "text": "..." }`. Success response dikirim sebagai DTO pada root JSON agar `playlistId` dan `riskFlag` tetap tersedia bagi hook frontend yang sudah diperiksa. Error memakai bentuk `ApiErrorResponse` yang sudah digunakan backend.

## `POST /api/playlist/generate`

Request `Content-Type: application/json`:

```json
{ "text": "<cerita mood, maksimal 500 karakter>" }
```

Teks divalidasi dan disanitasi oleh `MoodInputSchema`. Teks dipakai selama request untuk analisis, tidak disimpan di database atau log.

Response `200` untuk playlist yang dibuat:

```json
{
  "playlistId": "<UUID playlist>",
  "moodSessionId": "<UUID sesi mood>",
  "title": "<judul dari Gemini atau fallback>",
  "description": "<deskripsi grounded atau fallback>",
  "mood": {
    "schemaVersion": "1.0",
    "currentEmotion": "<hasil analisis tervalidasi>",
    "targetState": "<hasil analisis tervalidasi>",
    "intent": "TRANSFORM",
    "valenceCurrent": 0,
    "arousalCurrent": 0,
    "valenceTarget": 0,
    "arousalTarget": 0,
    "moodTags": ["<tag mood pertama>", "<tag mood kedua>"],
    "languageNotes": null,
    "riskFlag": false
  },
  "musicTarget": {
    "energy": 0,
    "valence": 0,
    "tempoBpm": 0,
    "acousticness": 0,
    "nuanceLabels": { "energy": "Rendah", "tempo": "Pelan", "atmosphere": "Netral" }
  },
  "tracks": [
    {
      "position": 1,
      "songId": "<UUID lagu di katalog>",
      "title": "<metadata katalog>",
      "artist": "<metadata katalog>",
      "album": null,
      "durationSeconds": null,
      "youtubeVideoId": "<ID YouTube terverifikasi>",
      "youtubeUrl": "<URL dari katalog>",
      "explanation": "<alasan dari metadata katalog>",
      "attribution": null
    }
  ],
  "createdAt": "<ISO timestamp>",
  "riskFlag": false,
  "safetyNotice": null
}
```

Nilai dalam kurung sudut adalah placeholder dokumentasi, bukan data katalog sungguhan. Angka mood/music target dan label di atas menunjukkan tipe field, bukan rekomendasi aktual. `tracks` selalu memuat paling banyak ukuran target playlist; bila katalog eligible hanya memiliki sebagian kandidat, API mengembalikan jumlah yang tersedia tanpa mengarang lagu. `youtubeVerified` tidak diekspos, tetapi setiap item divalidasi agar statusnya `READY`, terverifikasi, dan mempunyai ID serta URL.

Jika analisis menandai distres berat, route mengembalikan `200` dengan safety response berikut dan **tidak membuat record database atau daftar lagu**:

```json
{
  "playlistId": null,
  "riskFlag": true,
  "mood": {
    "schemaVersion": "1.0",
    "currentEmotion": "<emosi tervalidasi>",
    "targetState": "<target tervalidasi>",
    "intent": "TRANSFORM",
    "valenceCurrent": -0.8,
    "arousalCurrent": 0.3,
    "valenceTarget": 0.1,
    "arousalTarget": -0.6,
    "moodTags": ["<tag pertama>", "<tag kedua>"],
    "languageNotes": null,
    "riskFlag": true
  },
  "safetyNotice": {
    "triggered": true,
    "title": "<pesan empatik non-medis>",
    "message": "<pesan dukungan>",
    "supportNote": "<saran mencari dukungan>"
  }
}
```

Status error:

| HTTP | Kode | Kondisi |
|---|---|---|
| 400 | `VALIDATION_ERROR` / `INVALID_JSON` | Request kosong, format salah, atau teks di luar batas |
| 422 | `UNPROCESSABLE_ENTITY` | Tidak ada track eligible atau hasil catalog berubah sebelum simpan |
| 429 | `RATE_LIMIT_EXCEEDED` | Batas request IP tercapai; `Retry-After` tersedia |
| 500 | `INTERNAL_SERVER_ERROR` | Kesalahan database atau internal; detail tidak dikirim ke client |

Fallback Gemini untuk analisis/penjelasan menghasilkan response playlist normal ketika pipeline masih dapat dilanjutkan. Request tetap menghormati retry dan timeout yang sudah ada.

## `GET /api/playlist/[id]`

Contoh: `GET /api/playlist/<UUID>`.

Response `200` menggunakan shape yang sama dengan response generation (termasuk `riskFlag`, `safetyNotice`, `musicTarget`, urutan, playback fields, dan atribusi). `musicTarget` dihitung ulang dari mood tersimpan. Item disusun berdasarkan `position`. Jika track yang pernah disimpan tidak lagi lolos validasi eligibility/playback, endpoint mengembalikan `422` dan tidak mengirim item tidak valid.

| HTTP | Kode | Kondisi |
|---|---|---|
| 400 | `VALIDATION_ERROR` | ID bukan UUID |
| 404 | `NOT_FOUND` | Playlist tidak ada |
| 422 | `UNPROCESSABLE_ENTITY` | Track tersimpan tidak lagi memenuhi syarat katalog/playback |
| 500 | `INTERNAL_SERVER_ERROR` | Kesalahan internal/database |

## Keterbatasan integrasi yang harus diselesaikan integrator

Repository memiliki `app/api/mood/analyze/route.ts` di root dan halaman/route katalog di `src/app`. Dokumentasi Next.js lokal untuk versi repository menyatakan `src/app` diabaikan jika root `app` ada. Sesuai batas tugas, implementasi playlist dibuat di `src/app/api/` dan route mood tidak dipindahkan. Akibatnya route baru dapat ter-typecheck tetapi belum tentu terdaftar Next.js sampai integrator menyatukan App Router tree. Lihat juga perbedaan shared type branch frontend yang dicatat pada hasil audit.
