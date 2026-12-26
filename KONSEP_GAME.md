# Angkringan Tengah Malam (nama kerja)

> Dokumen konsep dan panduan pembangunan untuk Claude Code.
> Versi 0.1, 25 Desember 2026. Semua angka gameplay adalah **nilai awal untuk diuji**, bukan keputusan final.

## 1. Ringkasan

Game horor deduksi dan manajemen warung, sudut pandang orang pertama. Pemain menjaga angkringan sendirian pada malam hari. Setiap pembeli bisa manusia atau hantu. Pemain memeriksa petunjuk, lalu memutuskan: **layani, tolak, atau usir**.

Game dijual sebagai langganan kepada streamer. Saat live, penonton ikut memengaruhi malam lewat komentar, like, dan donasi. Uang donasi sepenuhnya milik streamer. Kita hanya menyediakan software.

| Hal | Keputusan |
|---|---|
| Genre | Horor deduksi + manajemen, run berulang |
| Pemain | 1 orang (streamer), penonton sebagai pengaruh |
| Platform awal | Windows 10/11 |
| Teknologi | Three.js + TypeScript, Rust, Tauri 2 |
| Durasi | 12-16 menit per malam, 90-120 menit per run (7 malam) |
| Bahasa awal | Indonesia, teks dipisah agar mudah diterjemahkan |
| Gaya visual | Semi-realistis dengan model detail dan material PBR, **bukan low-poly** |

## 2. Prinsip yang tidak boleh dilanggar

1. **Seru tanpa donasi.** Game harus lengkap dan menarik saat fitur live dimatikan.
2. **Setiap hantu bisa ditebak dengan adil.** Kekalahan harus terasa sebagai salah baca, bukan nasib buruk.
3. **Donasi tidak membeli kemenangan atau kekalahan.** Donasi mengubah situasi. Pemain tetap yang menentukan hasil.
4. **Takut dari suasana, bukan darah.** Tidak ada gore. Jumpscare jarang dan punya jeda.
5. **Tidak ada mekanik mirip judi.** Tidak ada undian, gacha, atau hadiah acak berbayar.
6. **Setiap donasi langsung diakui.** Nama donatur tampil segera, walaupun efeknya masih menunggu giliran.

Jika sebuah fitur bertentangan dengan prinsip di atas, fiturnya yang diubah.

## 3. Cerita

Paman pemain hilang dan meninggalkan sebuah angkringan beserta **Buku Utang**. Isinya bukan utang uang, melainkan janji kepada para penghuni malam. Selama 7 malam, mereka datang menagih.

- Cerita terungkap lewat Buku Utang, obrolan pembeli, dan pelanggan tetap.
- Pelanggan tetap punya alur sendiri yang berubah sesuai keputusan pemain.
- Malam ke-7 menghadirkan **Sang Penagih**, bos yang menguji semua yang sudah dipelajari.

Ending awal:

| Ending | Syarat |
|---|---|
| Lunas | Menyelesaikan malam 7 dan memenuhi janji utama di Buku Utang |
| Pewaris | Bertahan sampai akhir, tetapi janji belum dipenuhi |
| Hilang | Nyali habis atau warung ditutup |

## 4. Alur permainan

### Satu malam

1. **Persiapan (sekitar 2 menit):** belanja bahan, pilih menu, baca petunjuk Buku Utang, bawa maksimal 3 alat usir.
2. **Buka warung:** pembeli datang satu per satu.
3. **Kejadian malam:** hujan, lampu mati, atau tamu khusus.
4. **Tutup warung:** bayar setoran, baca Buku Utang, pilih satu peningkatan.

### Satu pembeli

1. Pembeli datang dan memesan.
2. Pemain memeriksa. Satu pemeriksaan memakan waktu 10 detik dan hanya memeriksa satu hal (lihat bagian 5).
3. Kesabaran pembeli berkurang: 70 detik pada malam 1, turun bertahap sampai 50 detik pada malam 7. Jika habis, pembeli pergi dan dihitung **ditolak**. Waktu pembeli berjalan ke bangku (4 detik) tidak mengurangi kesabaran, dan pemain belum bisa bertindak.
4. Pemain memutuskan.
5. Akibat ditampilkan jelas, dan jurnal mencatat petunjuk yang benar.

### Akibat keputusan

| Keputusan | Jika manusia | Jika hantu |
|---|---|---|
| **Layani** | Dapat bayaran, reputasi +2 | Nyali -30 dan terjadi gangguan |
| **Tolak** | Reputasi -4, tidak dapat uang | Pergi, tetapi menyimpan **dendam** dan bisa kembali lebih sulit |
| **Usir, alat benar** | - | Hantu pergi, dapat Rp5.000 |
| **Usir, alat salah** | Reputasi -10, alat rusak | Nyali -20, alat rusak, hantu pergi menyimpan **dendam** |

Manusia tidak punya alat yang benar, jadi mengusir manusia selalu dihitung alat salah.

Tidak boleh ada strategi yang selalu aman. Menolak semua orang harus berakhir dengan gagal membayar setoran.

### Alat usir

- Harga Rp5.000 per alat, berlaku untuk satu malam, maksimal 3 alat.
- Alat bisa dipakai berulang pada malam itu, tetapi **rusak jika salah sasaran**.
- Malam 1-2 berisi maksimal 3 jenis hantu, dan Buku Utang menyebut semuanya.
- Mulai malam 3 ada maksimal 4 jenis hantu, dan Buku Utang hanya memastikan 2. Slot ketiga adalah pertaruhan pemain.
- Jika alat yang tepat tidak dibawa, pilihan amannya adalah menolak, dengan risiko dendam.

### Dendam

- Hantu yang ditolak atau diusir dengan alat salah bisa kembali pada malam lain.
- Maksimal satu hantu dendam per malam, menggantikan jatah hantu biasa pada malam itu.
- Hantu dendam menampilkan tepat 2 petunjuk khasnya, sehingga tetap bisa ditebak.
- Jika dilayani: Nyali -40. Jika diusir dengan alat benar: Rp10.000.

### Sumber daya

| Sumber daya | Awal | Fungsi |
|---|---|---|
| Uang | Rp20.000 | Bahan, alat, setoran |
| Nyali | 100 | Habis berarti kalah. Pulih +10 antar malam |
| Reputasi | 50 dari 100 | Memengaruhi jenis dan bayaran pembeli |

| Reputasi | Bayaran per manusia |
|---|---:|
| Di bawah 30 | Rp8.000 |
| 30-70 | Rp10.000 |
| Di atas 70 | Rp12.000 |

Gagal membayar setoran dua kali berarti warung ditutup.

### Tingkat kesulitan per malam

| Malam | Pembeli | Di antaranya hantu | Setoran |
|---:|---:|---:|---:|
| 1 | 8 | 2 | Rp30.000 |
| 2 | 8 | 3 | Rp30.000 |
| 3 | 9 | 3 | Rp35.000 |
| 4 | 10 | 4 | Rp35.000 |
| 5 | 10 | 4 | Rp40.000 |
| 6 | 11 | 5 | Rp40.000 |
| 7 | 12 | 5, lalu bos | Rp45.000 |

Bayaran manusia mengikuti tabel reputasi di atas. Bos tidak dihitung dalam 12 pembeli.

## 5. Sistem deduksi

Ini inti game dan harus dibuat serta diuji paling awal.

### Daftar petunjuk

| ID | Petunjuk | Cara memeriksa |
|---|---|---|
| T1 | Bayangan tidak cocok dengan tubuh | Amati |
| T2 | Pantulan di gelas berbeda | Amati |
| T3 | Bau melati | Hirup |
| T4 | Bau tanah basah | Hirup |
| T5 | Suara terdengar jauh padahal dekat | Tanya |
| T6 | Ada daun di antara uangnya | Minta bayar di muka |
| T7 | Menolak makanan bergaram | Beri cicip |
| T8 | Ceritanya bertentangan | Tanya |
| T9 | Melangkah tanpa suara atau jejak | Amati |

Petunjuk bau ditampilkan lewat teks dan efek visual halus.

### Pilihan pemeriksaan

Satu pemeriksaan = 10 detik = satu pilihan di tabel ini. Totalnya ada 8 pilihan.

| Cara | Pilihan |
|---|---|
| Amati | Bayangan (T1), pantulan gelas (T2), langkah (T9) |
| Hirup | Bau (T3 atau T4) |
| Tanya | Suara (T5), cerita (T8) |
| Beri cicip | Garam (T7) |
| Minta bayar | Uang (T6) |

Pemain tidak sempat memeriksa semuanya. Petunjuk pertama harus mengarahkan pemeriksaan berikutnya.

### Petunjuk pada manusia

Petunjuk ditulis sebagai **hasil pengamatan**, bukan kesimpulan. Penjelasan pada manusia baru muncul di jurnal setelah keputusan dibuat.

| Petunjuk | Alasan pada manusia |
|---|---|
| T1 | Membawa barang besar |
| T2 | Gelas buram |
| T3 | Pulang dari hajatan |
| T4 | Petani kehujanan |
| T5 | Sedang serak |
| T6 | Ada daun terselip di uangnya |
| T7 | Darah tinggi |
| T8 | Malu, jadi berbohong |
| T9 | Memakai sandal karet tipis |

### Hantu versi pertama

| Hantu | Petunjuk khas | Alat usir |
|---|---|---|
| Kuntilanak | T2, T3, T5 | Paku |
| Pocong | T4, T7, T9 | Gunting |
| Genderuwo | T1, T4, T5 | Daun kelor |
| Tuyul | T1, T6, T9 | Kelereng |
| Si Kembar (peniru pelanggan) | T1, T2, T8 | Cermin |
| Arwah Tersesat | T3, T7, T8 | Lilin |

Ciri dan alat ini adalah aturan fiksi game, boleh berbeda dari cerita rakyat.

**Yang aktif sekarang (26 Desember 2026):** lima hantu, yaitu Kuntilanak, Pocong, Genderuwo, Tuyul, dan Si Kembar. Tiap malam memakai tiga di antaranya, diundi dari seed dan diumumkan di kartu pembuka malam.

- **Kenapa tiga:** jika kelimanya aktif bersamaan, lima pemeriksaan tidak selalu cukup untuk memastikan jawabannya.
- **Trio yang dilarang:** Genderuwo, Tuyul, dan Si Kembar. Trio ini hanya bisa dipecahkan pada 95,8% pembeli. Sembilan trio lain selalu bisa.
- **Pemeriksaan yang tampil** hanya yang berguna malam itu, 5 sampai 7 pilihan.
- Daftarnya ada di `content/balance.toml`.

### Aturan keadilan

- Dua hantu berbeda hanya boleh berbagi **maksimal 1** petunjuk khas.
- Hantu selalu menampilkan **minimal 2** petunjuk khasnya yang bisa ditemukan sebelum kesabaran habis.
- Manusia menampilkan **maksimal 1** petunjuk khas hantu, dan hanya dari petunjuk milik jenis hantu yang aktif malam itu. Jika tidak, petunjuk tersebut langsung membuktikan ia manusia.
- Akibatnya, satu petunjuk hanya menimbulkan curiga, sedangkan dua petunjuk khas yang cocok memastikan jenis hantu.
- Manusia boleh punya keanehan netral, seperti gugup atau basah kuyup, yang tidak tercatat sebagai petunjuk khas.
- Petunjuk yang ditampilkan tidak pernah bohong. Yang menipu adalah tafsirnya.

Saat menambah hantu, aturan ini wajib tetap lolos tes otomatis.

## 6. Alasan bermain lagi

### Stage

Tiap malam bertempat di salah satu dari lima stage, diundi dari seed: Jalan Sepi, Malam Hujan, Kabut Tebal, Dekat Makam, dan Kebun Bambu. Malam acak tidak pernah memakai stage yang sama dua kali berturut-turut.

- Undian stage terpisah dari undian hantu, jadi tempat tidak membocorkan siapa yang datang.
- Tiap stage punya satu aturan khusus. Aturannya tertulis di kartu pembuka malam dan di Buku Utang.

| Stage | Aturan |
|---|---|
| Jalan Sepi | Pembeli sabar 65 detik, tetapi bayaran tiap manusia berkurang Rp2.000 |
| Malam Hujan | Memeriksa suara 15 detik, memeriksa langkah 5 detik |
| Kabut Tebal | Satu petunjuk sudah terbaca saat pembeli mendekat, tetapi sabarnya 50 detik |
| Dekat Makam | Tiga hantu dan lima manusia, bayaran tiap manusia bertambah Rp4.000 |
| Kebun Bambu | Angin memadamkan petromaks untuk empat pembeli. Dalam gelap hanya bau, suara, dan cerita yang bisa diperiksa. Menyalakannya 3 detik |

- Bot memastikan setiap stage, dengan setiap kelompok hantu, selalu bisa diselesaikan tanpa salah.
- Angin diundi terpisah dari pembeli, dan sosok yang menunggu di kabut sama untuk semua orang. Keduanya tidak memberi petunjuk.
- Meja, petromaks, dan tembok bayangan sama di semua stage, supaya petunjuk tetap terbaca.
- Data di `content/stages.toml`, wujudnya di `web/game/src/warung/stages.js`.

### Yang membuat malam berbeda

- **Pengacakan:** pembeli, hantu, petunjuk, cuaca, dan kejadian dibuat dari seed.
- **Dendam:** hantu yang hanya ditolak bisa kembali pada malam lain.
- **Pilihan peningkatan:** contohnya lampu lebih terang, kursi tambahan, atau menu baru. Setiap pilihan mengubah cara bermain.
- **Kemajuan permanen:** jurnal, menu, lokasi, dan cerita. Jangan menjual atau memberi kekuatan yang membuat deduksi tidak perlu.
- **Mode tantangan:** kesulitan lebih tinggi dan malam khusus mingguan dengan seed yang sama untuk semua pemain.
- **Konten musiman untuk pelanggan:** hantu, lokasi, kejadian, dan cerita baru.

## 7. Interaksi penonton

### Peran

| Aksi | Efek |
|---|---|
| Komentar | Ikut voting: manusia atau hantu |
| Like | Mengisi Berkah Warung, bonus kecil bersama |
| Donasi kecil | Donatur menjadi pembeli bernama |
| Donasi sedang | Memilih bantuan atau gangguan |
| Donasi besar | Memicu kejadian malam, bernama donatur |

Bantuan dan gangguan harus tersedia pada tingkat harga yang sama. Streamer mengatur sendiri nilai tiap tingkat.

### Contoh efek

| Tingkat | Bantuan | Gangguan |
|---|---|---|
| Kecil | Pembeli manusia dengan uang tip | Pembeli dengan pesanan rumit |
| Sedang | Pulihkan 10 Nyali, tambah waktu periksa | Lampu redup, suara dari belakang |
| Besar | Satu alat usir tambahan | Malam Keramat: kabut dan antrean lebih ramai |

Donatur kecil tidak menentukan sendiri apakah karakternya manusia atau hantu, kecuali ia memilih efek yang jelas tertulis.

### Bisikan penonton

- Overlay siaran sesekali menampilkan **satu petunjuk benar** yang tidak ada di layar pemain.
- Satu petunjuk tidak cukup untuk memastikan jawaban.
- Tanpa penonton, fungsi ini digantikan barang **Kemenyan**.
- Voting berlangsung 25 detik karena siaran punya delay. Jangan membuat interaksi yang menuntut reaksi cepat dari penonton.

### Sutradara Malam

Semua efek donasi melewati sistem Rust bernama Sutradara Malam. Tugasnya:

1. Menolak event ganda berdasarkan ID.
2. Menggabungkan gift beruntun dari orang yang sama.
3. Langsung menampilkan nama donatur.
4. Memasukkan efek ke antrean dan menjalankannya pada waktu yang tepat.
5. Membatasi gangguan: awalnya 3 sedang dan 1 besar per malam. Kelebihan disimpan untuk malam berikutnya.
6. Memberi jeda minimal 45 detik antar jumpscare.
7. Memastikan gangguan donasi tidak menurunkan Nyali di bawah 15.
8. Menunda efek saat pemain berada di menu, jeda, atau adegan penting.
9. Menampilkan antrean kepada streamer dan menyediakan tombol darurat untuk menghentikan semua efek.

Nama penonton wajib disaring, dibatasi panjangnya, dan ditampilkan sebagai teks biasa. Streamer bisa mengganti atau memblokir nama.

## 8. Visual, suara, dan kenyamanan

- **Lokasi pertama:** satu gerobak angkringan, bangku, lampu petromaks, jalan sepi, dan pohon besar.
- **Visual:** semi-realistis, bukan low-poly. Model detail, material PBR, kabut, palet gelap dengan cahaya hangat dari warung.
- **Suara:** jangkrik, radio, langkah, air mendidih, dan suara posisi 3D. Suara adalah petunjuk, bukan hiasan.
- **Kamera:** duduk atau berdiri di belakang gerobak dengan gerak terbatas. Belum ada eksplorasi bebas.
- **Keterbacaan:** teks penting harus jelas di layar HP penonton.
- **Pilihan kenyamanan:** kurangi jumpscare, kilatan, dan guncangan kamera. Sediakan teks untuk petunjuk suara.
- **Hak cipta:** semua karakter, musik, dan aset harus buatan sendiri atau berlisensi jelas. Catat sumbernya di `ASSETS.md`.

### Arah seni

Suasana mengambil inspirasi dari Hollow Knight: warna dingin, kabut berlapis, dan sedikit cahaya hangat. Yang diambil hanya prinsipnya. Dunia game tetap 3D semi-realistis. **Gaya gambar tangan hanya dipakai di Buku Utang dan jurnal.**

| Warna | Kode awal | Peran |
|---|---|---|
| Putih gading | `#E4EAF0` | Teks penting, uap, cahaya bulan |
| Biru hujan | `#5B7F9E` | Kabut jalan, siluet pohon. Bukan untuk teks kecil |
| Biru gelap | `#1F344D` | Malam di luar warung, panel UI |
| Oranye hangat | `#DF7E2E` | Petromaks, bara arang, tombol aktif |

- **Makna warna:** hangat berarti aman di dalam warung, biru dingin berarti tidak dikenal.
- **Siluet:** pembeli harus terbaca jelas di depan kabut, termasuk di layar HP penonton.
- **Kabut berlapis:** gerobak tajam, jalan samar, pohon hampir hilang. Area duduk pembeli bebas kabut tebal agar bayangan dan pantulan gelas terbaca.
- **Warna hangat dibatasi** di sekitar warung supaya menjadi pusat perhatian.
- **Partikel halus:** debu, uap, dan bara.
- **UI:** panel gelap, garis tipis, dan ornamen kecil dari motif batik, anyaman, atau ukiran gerobak.
- **Tidak membocorkan jawaban:** hantu dan manusia mendapat pencahayaan dan perlakuan warna yang sama. Perbedaan hanya muncul lewat petunjuk di bagian 5.
- **Tidak meniru aset Hollow Knight:** karakter, topeng bertanduk, logo, dan ornamennya tidak boleh dipakai atau ditiru.

### Wajah pembeli

- **Wajah separuh tertutup** topi, sarung, kerudung, atau bayangan petromaks. Tidak ada wajah penuh dari dekat.
- **Karakter muncul lewat** siluet, tangan, pakaian, dan cara duduk.
- **Berlaku sama untuk manusia dan hantu.** Jenis penutup, pakaian, dan cara duduk tidak boleh berkaitan dengan jati diri pembeli.
- Penutup wajah tidak boleh menghalangi petunjuk visual, yaitu bayangan dan pantulan gelas.

### Cara mengerjakan grafik

Berlaku mulai Tahap 1. Tujuannya mencegah hasil yang terlihat polos, seperti plastik, atau seperti template.

1. **Daftar detail nyata.** Sebelum membuat adegan, tulis 8 hal yang membuat aslinya terasa nyata. Contoh awal: jelaga di ceret, terpal kusut, gelas berembun, nasi bungkus koran, bangku aus.
2. **Kotak abu-abu dan kamera.** Susunan harus sudah menarik tanpa warna dan detail.
3. **Cahaya, lalu material, lalu detail kecil.**
4. **Gambar diam dulu.** Satu gambar warung disetujui sebelum ada animasi.
5. **Setengah tenaga untuk objek utama:** gerobak dan petromaks, karena selalu ada di layar.
6. **Periksa 3 titik acak pada perbesaran 200%.** Bagian yang tampak seperti plastik dibuat ulang.
7. **Gerak meniru benda nyata.** Pakai rekaman uap, api, atau kain sebagai acuan.
8. **Revisi dengan catatan jelas:** apa yang ditambah, dibuang, dan dibiarkan. Bandingkan versi lama dan baru berdampingan, lalu kembalikan bagian lama yang lebih baik.

Tekstur dan model berlisensi jelas boleh dipakai. Path tracing tidak dipakai saat game berjalan, karena target 60 FPS bersama OBS.

## 9. Arsitektur

**Rust memegang kebenaran game. Three.js hanya menampilkan keadaan dan mengirim aksi pemain.**

```text
Platform live / Simulator
          |
          v
     Adapter Rust
          |
          v
   Sutradara Malam ---> Simulasi game Rust <--- aksi pemain
                              |
                     snapshot dan event
                       |             |
                       v             v
               Game Three.js    Overlay OBS
```

### Struktur folder

```text
/
|-- CLAUDE.md
|-- KONSEP_GAME.md
|-- ASSETS.md
|-- Cargo.toml
|-- crates/
|   |-- sim/          # aturan game murni, tanpa jaringan atau UI
|   |-- director/     # antrean dan pembatas efek penonton
|   |-- protocol/     # tipe data bersama
|   |-- bots/         # pemain otomatis untuk laporan keseimbangan
|   `-- adapters/     # simulator dan platform live
|-- src-tauri/        # aplikasi desktop, save, lisensi
|-- web/
|   |-- game/         # Three.js
|   |-- overlay/      # tampilan untuk OBS
|   `-- control/      # panel streamer dan simulator
`-- content/          # hantu, pembeli, dialog, kejadian
```

### Aturan teknis

- `sim` harus deterministik: seed dan urutan aksi yang sama menghasilkan hasil yang sama.
- Three.js tidak boleh menerima jenis asli pembeli sebelum keputusan dibuat. Kirim hanya petunjuk yang sudah ditemukan.
- Konten disimpan sebagai data yang divalidasi, bukan ditulis langsung di kode.
- Overlay berjalan di `127.0.0.1` dan memakai token acak.
- Token platform disimpan di penyimpanan kredensial Windows, bukan di file atau log.
- Save memakai nomor versi dan ditulis secara aman agar tidak rusak saat game tertutup mendadak.
- Koneksi live yang putus tidak boleh menghentikan game.
- Target awal: 60 FPS pada 1080p saat OBS berjalan. Spesifikasi PC minimum ditentukan setelah tes.

### Format event penonton

Semua platform diubah menjadi format yang sama:

```json
{
  "id": "simulator:000123",
  "platform": "simulator",
  "kind": "donation",
  "viewer": { "id": "viewer-42", "name": "Budi" },
  "value": { "amount": 10000, "unit": "IDR" },
  "count": 1,
  "message": "Semangat bang",
  "receivedAt": "2026-12-25T18:00:00+07:00"
}
```

- `kind`: `donation`, `comment`, `like`, atau `follow`.
- `unit` bisa berbeda per platform. Jangan mengonversi koin ke rupiah secara diam-diam.
- Tingkat efek ditentukan oleh pengaturan streamer.

## 10. Sambungan platform

Kerjakan setelah game terbukti seru dengan simulator.

| Urutan | Sumber | Catatan |
|---:|---|---|
| 1 | Simulator | Wajib. Bisa membuat gift tunggal, beruntun, ganda, dan koneksi putus |
| 2 | TikTok lewat TikFinity | Aplikasi lain memakai WebSocket lokal, port bawaan 21213. Periksa format event sebelum dipakai |
| 3 | YouTube | Ada API resmi untuk event Super Chat dan gift. Perlu login kanal |
| 4 | Saweria | Memakai webhook bertanda tangan. Kemungkinan perlu server perantara |
| 5 | Trakteer | Punya jalur WebSocket per kreator |

**Risiko:** koneksi pembaca event TikTok bersifat tidak resmi dan bisa putus saat TikTok berubah. Library Rust `tiktoklive` terakhir dirilis Maret 2025, jadi jangan dijadikan satu-satunya jalur. Periksa dokumentasi, izin penggunaan komersial, dan aturan terbaru setiap platform sebelum rilis.

## 11. Tahap pengerjaan

### Tahap 0: Prototipe deduksi

- [ ] Satu warung dari bentuk sederhana
- [ ] 8 pembeli: 6 manusia dan 2 hantu dari 3 jenis (Pocong, Genderuwo, Tuyul)
- [ ] Lima cara memeriksa dengan 6 pilihan: bayangan, langkah, bau, suara, garam, uang. Pantulan gelas dan cerita disembunyikan
- [ ] Kesabaran 55 detik, khusus prototipe ini. Waktu berhenti saat hasil pemeriksaan ditampilkan
- [ ] 3 dari 6 manusia membawa satu petunjuk, sisanya bersih
- [ ] Dendam hanya dicatat di layar hasil
- [ ] Ketiga alat usir tersedia gratis
- [ ] Layani, tolak, usir, beserta akibatnya
- [ ] Jurnal petunjuk dan layar hasil malam
- [ ] Seed bisa diisi manual
- [ ] Tes otomatis aturan keadilan

**Belum ada:** donasi, akun, cerita, lisensi, dan aset final.

**Lulus jika:** minimal 5 orang mencoba, bisa menjelaskan alasan tebakannya, dan minimal 3 ingin bermain lagi tanpa diminta. Jika gagal, perbaiki deduksi sebelum lanjut.

### Tahap 1: Satu malam yang matang

- [ ] Visual, suara, dan animasi malam pertama
- [ ] Setoran, belanja, dan peningkatan
- [ ] Sutradara Malam, simulator donasi, dan overlay OBS
- [ ] Panel streamer dengan tombol darurat

**Lulus jika:** 2-3 streamer menyelesaikan sesi uji, game tetap seru dengan donasi mati, dan gift beruntun tidak merusak permainan.

### Tahap 2: Satu run penuh

- [ ] 7 malam, 6 hantu, dan bos
- [ ] Dendam, pelanggan tetap, dan 3 ending
- [ ] Save dan lanjutkan run
- [ ] Penyeimbangan lewat simulasi otomatis dan tes pemain

**Lulus jika:** pemain ingin memulai run kedua dan tidak ada strategi yang selalu menang.

### Tahap 3: Siap dijual

- [ ] Satu platform live asli, lalu platform kedua
- [ ] Lisensi langganan dengan masa tenggang saat internet putus
- [ ] Installer, pembaruan, dan laporan error atas izin pengguna
- [ ] Peringatan konten horor dan kebijakan privasi

## 12. Tes wajib

- Semua pasangan hantu hanya berbagi maksimal 1 petunjuk khas.
- 10.000 malam acak: setiap hantu punya minimal 2 petunjuk khas yang bisa ditemukan, dan manusia maksimal 1 dari jenis hantu yang aktif.
- Hantu dendam selalu menampilkan tepat 2 petunjuk khas, dan maksimal muncul satu per malam.
- Seed dan aksi yang sama selalu menghasilkan akhir yang sama.
- Strategi "layani semua", "tolak semua", dan "usir semua" tidak bisa menyelesaikan run.
- Event ganda hanya diproses sekali.
- 500 donasi dalam 10 detik tidak membuat game macet atau melanggar batas gangguan.
- Koneksi putus lalu tersambung kembali tanpa mengganggu malam yang berjalan.
- Nama berisi HTML, emoji, atau teks sangat panjang tetap aman.

## 13. Aturan kerja untuk Claude Code

1. Baca dokumen ini sebelum mengubah kode.
2. Kerjakan **satu tahap saja**. Jangan menambahkan fitur dari tahap berikutnya.
3. Mulai dari `sim` dan tesnya, lalu tampilannya.
4. Jika ada aturan yang tidak jelas atau bertentangan, tanyakan dulu.
5. Simpan angka keseimbangan di file konfigurasi.
6. Periksa versi dan dokumentasi terbaru sebelum menambah dependensi.
7. Jangan menyimpan token, kunci API, atau data donatur di repo.
8. Setelah selesai, jalankan tes dan laporkan apa yang lulus, gagal, dan belum dikerjakan.

### Prompt pertama

```text
Baca KONSEP_GAME.md sampai selesai. Kerjakan Tahap 0 saja.

Sebelum menulis kode:
1. Ringkas inti game dan aturan keadilannya.
2. Sebutkan hal yang belum jelas atau bertentangan.
3. Buat rencana kerja kecil dengan cara mengujinya.

Tunggu persetujuanku. Setelah itu, buat crate sim beserta tesnya
terlebih dahulu, baru tampilan Three.js sederhana di Tauri.
Jangan membuat fitur donasi, lisensi, atau koneksi platform dulu.
```

## 14. Yang belum diputuskan

- [ ] Jumlah anggota tim, keahlian 3D, dan waktu kerja per minggu
- [ ] Nama final game
- [ ] Harga dan masa langganan
- [ ] Platform live pertama yang dipakai calon pembeli
- [ ] Spesifikasi PC minimum
- [ ] Aset dibuat sendiri, dibeli, atau campuran

Dokumen ini mengasumsikan tim kecil. Jika tim hanya 1-2 orang, versi jual pertama cukup memakai 4 hantu dan 5 malam.
