# Kadence Research Intelligence Hub

Platform internal untuk menyimpan, menemukan, membandingkan, dan menganalisis laporan riset pasar dengan jejak bukti yang dapat diverifikasi.

## Status implementasi

PoC lokal mencakup autentikasi sesi, role dan akses workspace/dokumen, pustaka PDF dengan daftar akses per dokumen saat unggah dan pencarian terkait berbasis metadata, pemrosesan antrean, Docling dan fallback parser, OCR yang dapat dikonfigurasi, struktur halaman/tabel, chunking, retrieval hibrida, kebijakan provider, chat bersitasi, lensa perbandingan/tren/konflik/research gap, draft report yang dapat diedit dan diekspor, Evaluation Lab, dashboard metadata dan insight terbaru, serta audit dan pengelolaan anggota workspace. Status implementasi terhadap tiap kelompok PRD dicatat di [docs/prd-coverage.md](docs/prd-coverage.md). Tidak ada data contoh yang disajikan sebagai hasil nyata.

## Menjalankan secara lokal

1. Pasang Docker Desktop dan salin `.env.example` menjadi `.env`.
2. Ganti `INTERNAL_SERVICE_TOKEN` dan `BOOTSTRAP_ADMIN_PASSWORD` dengan nilai acak yang hanya digunakan lokal.
3. Jalankan `docker compose up --build`.
4. Buka [http://localhost:3000](http://localhost:3000) lalu masuk menggunakan akun bootstrap di `.env`.
5. Untuk pemrosesan AI lokal, jalankan `docker compose --profile local-ai up -d ollama`, lalu tarik model yang tertera pada `.env` menggunakan `docker compose exec ollama ollama pull qwen2.5:3b` dan `docker compose exec ollama ollama pull nomic-embed-text`.

Pengaturan default memakai Ollama untuk menghindari pengiriman isi riset ke provider eksternal. Model embedding harus tersedia sebelum indexing, dan model generation sebelum analisis AI dapat selesai. Qdrant, MongoDB, Redis, dan berkas disimpan pada volume lokal; port yang dipublikasikan hanya terikat ke loopback. MongoDB dapat diakses dari Windows melalui `localhost:27018`; komunikasi antarkontainer tetap memakai port `27017`.

Untuk provider Gemini, isi `GEMINI_API_KEY`, atur `LLM_PROVIDER=gemini` dan/atau `EMBEDDING_PROVIDER=gemini`, lalu tinjau daftar klasifikasi yang disetujui. Dokumen `CONFIDENTIAL` dan `HIGHLY_CONFIDENTIAL` diblokir dari provider eksternal. Jangan memasukkan laporan perusahaan nyata sebelum kebijakan organisasi mengizinkannya.

## Struktur layanan

- `frontend/`: Next.js App Router dan antarmuka berbahasa Indonesia.
- `backend/`: NestJS REST API, autentikasi, kontrol akses, antrean, retrieval, dan audit.
- `document-processor/`: layanan Python untuk parsing, normalisasi, OCR selektif, dan chunking PDF.
- `storage/`: lokasi lokal non-public yang dipakai melalui adapter penyimpanan.
- `docs/`: keputusan arsitektur dan kontrak API.

## Keamanan dan batas implementasi

Unggahan PDF divalidasi dari ekstensi, MIME, signature, ukuran, checksum, dan jumlah halaman. Konten PDF diperlakukan sebagai data tidak tepercaya. Filter workspace dan dokumen diotorisasi di backend sebelum evidence masuk ke konteks. Session cookie memakai `HttpOnly`, `SameSite=Strict`, dan `Secure` dapat diaktifkan melalui konfigurasi HTTPS. Mutasi API mensyaratkan token CSRF.

Parser menghasilkan artefak JSON dan Markdown dengan referensi halaman. Dukungan tabel dan OCR bergantung pada kualitas serta layout sumber. Angka grafik tetap memerlukan verifikasi visual. Reranking awal memakai penggabungan reciprocal rank dan skor leksikal; benchmark terhadap corpus nyata diperlukan sebelum mengklaim target kualitas PRD.

Evaluation Lab saat ini mengukur F1 token sebagai proxy jawaban, precision/recall retrieval pada tingkat dokumen berlabel, precision sitasi, token, latency, dan review manusia. Faithfulness otomatis dan metrik semantik belum dihitung. Workflow multi-langkah dengan approval, undangan/pembuatan akun baru, pemahaman visual chart, related-document ranking berbasis semantic/vector similarity, saved research collections, dan estimasi biaya provider belum termasuk implementasi PoC saat ini.

## Versi runtime

Runtime container dan dependency utama dikunci pada versi yang ditinjau saat setup. Mesin pengembangan lokal memerlukan Docker; Node.js lokal mengikuti `.nvmrc`.

Dependency Python langsung tercantum di `document-processor/requirements.txt`; `requirements.lock` mengunci seluruh dependency Linux x86_64 dan hash untuk image processor.
