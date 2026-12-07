# Evaluasi AI dan status label

## Dataset

`scripts/evaluation/mood-evaluation-dataset.json` berisi 100 contoh sintetis Bahasa Indonesia informal, termasuk slang/campuran bahasa, input ambigu, variasi `ACCOMPANY` dan `TRANSFORM`, rentang emosi, serta kasus distress.

**Status label: draft, belum divalidasi manusia.** Label dalam file adalah usulan awal untuk ditinjau independen. Jangan melaporkan metriknya sebagai akurasi terhadap ground truth sebelum anotator manusia memeriksa/menyetujui label dan metadata validasi diperbarui. Dataset tidak berasal dari percakapan privat.

## Menjalankan

```sh
npm run evaluate:ai
```

Perintah di atas hanya memvalidasi dan melaporkan metadata dataset; tidak membuat request eksternal atau mengakses database. Evaluasi live membutuhkan persetujuan penggunaan kuota Gemini dan akses database:

```sh
npm run evaluate:ai -- --live [--limit N] [--delay-ms N]
```

Live evaluation berjalan sekuensial, tidak menulis database, tidak mencetak teks contoh, dan menyertakan request gagal dalam denominator. Default menunggu 1 detik antara sampel. Jalankan hanya setelah dataset/label dan penggunaan API disepakati.

## Definisi metrik

- **Emotion understanding:** kategori `currentEmotion` dibandingkan label kategori draft dengan matcher aturan sederhana yang dijelaskan di script. Target proyek: `>= 75%` setelah label divalidasi manusia.
- **Structured JSON:** keberhasilan output schema Gemini pada percobaan pertama dibanding semua sampel non-guardrail dilaporkan sebagai `structuredJsonInitialValidity`. Hasil tervalidasi setelah retry dilaporkan terpisah. Request gagal tidak dihapus dari denominator. Target: `>= 98%`.
- **Catalog hallucination:** referensi track final pada playlist/penjelasan dibanding ID hasil retrieval katalog eligible. Script memeriksa hanya response akhir; fallback aman tetap dihitung sebagai response final dan jumlah fallback ikut dilaporkan. Target: `0%`.
- **Latency p95:** waktu per sampel meliputi analisis, retrieval/ranking katalog, dan penjelasan; termasuk kegagalan. HTTP transport dan transaksi persistence tidak termasuk karena evaluasi ini read-only. Target proyek `< 10 detik`, tetapi target end-to-end penuh belum terukur.
- **Tambahan diagnostik:** akurasi intent/risk flag, katalog kosong, fallback, jumlah gagal, konfigurasi model, dan ukuran sampel.

## Status hasil

Belum ada hasil live yang diukur. Dataset label masih menunggu validasi manusia; karena itu belum ada klaim target tercapai. Pengukuran saat ini tidak mencakup write latency, rate limiter deployment, atau user study relevansi playlist.
