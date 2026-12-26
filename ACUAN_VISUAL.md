# Acuan Visual Angkringan

Bahan untuk langkah 1 di "Cara mengerjakan grafik" (`KONSEP_GAME.md` bagian 8). Foto hanya untuk diamati, bukan untuk dijadikan tekstur. Jika suatu saat fotonya dipakai langsung, ikuti lisensinya dan catat di `ASSETS.md`.

## Gaya yang dikunci (disetujui 25 Desember 2026)

Tiga gambar ini adalah acuan tetap. Hasil berikutnya dibandingkan berdampingan dengannya, dan tidak diganti tanpa persetujuan.

| Pembeli | Gambar |
|---|---|
| Bertopi, sarung menutup mulut | [pembeli-topi.png](web/graybox/acuan/pembeli-topi.png) |
| Bercaping, jaket berkerah | [pembeli-caping.png](web/graybox/acuan/pembeli-caping.png) |
| Berkerudung, bermasker | [pembeli-kerudung.png](web/graybox/acuan/pembeli-kerudung.png) |

- **Kamera:** berdiri di balik gerobak, lurus ke pembeli, sudut pandang 54 derajat.
- **Cahaya:** petromaks kiri atas satu-satunya sumber bayangan. Hangat hanya dari warung, biru dingin dari luar.
- **Bayangan pembeli** jatuh di tembok kanan. Area itu tidak boleh ditutupi benda atau panel.
- **Material:** tidak ada permukaan bersih dan rata. Kayu kusam, logam berjelaga dan berkarat, kain berlipat.
- **Wajah:** selalu separuh tertutup.

### Sepuluh pembeli

Tiga pembeli di atas tetap menjadi acuan. Tujuh lainnya mengikuti gaya yang sama: berpeci dan berkacamata, bertudung jaket, nenek bersanggul, tukang ojek berhelm, perempuan berambut panjang, bapak berhanduk, dan pemancing bertopi rimba.

- Delapan pembeli dalam satu malam selalu berbeda bentuk. Urutannya dari seed, tidak pernah dari jati dirinya.
- Badannya diatur di `web/graybox/people.mjs`, bahan dan pasangannya di `web/game/src/warung/characters.js`.

### Aturan gerak

- Telapak kaki yang menumpu diam di tanah sampai diangkat lagi. Ayunan lengan, pinggul, dan kain sarung mengikuti langkah.
- Gerakan yang terpotong, seperti seruput, diturunkan pelan dan tidak pernah melompat.

- Bayangan memakai rumus gerak yang sama dengan tubuh. Bayangan yang berbeda hanya boleh muncul sebagai petunjuk T1.
- Pola gerak ditentukan nomor urut pembeli, **tidak pernah jati dirinya**, supaya gerakan tidak membocorkan hantu.
- Uap hanya tampak saat kena cahaya, dan uap teh tidak boleh menutupi pembeli atau pantulannya.
- Petromaks menyala mantap. Perubahan terang dibuat halus, tanpa kedipan.
- Gerak uap dan bara belum dibandingkan dengan rekaman asli. Rekaman angkringan masih dibutuhkan.

## 8 detail nyata

| # | Detail yang terlihat | Cara menampilkannya | Foto |
|---:|---|---|---|
| 1 | **Ceret hitam di bawah, abu-abu terang di atas.** Jelaga paling tebal dekat api dan memudar ke bahu ceret. Ada goresan dan lelehan tegak. | Gradasi jelaga dari bawah, bukan satu warna logam rata | A |
| 2 | **Bara terlihat di sela arang, abu putih berserakan.** Abu jatuh ke bawah tungku dan menempel di papan. | Bara hanya di celah, lapisan abu di permukaan sekitar | A |
| 3 | **Kayu gerobak tidak seragam.** Papan beda warna, tepi terkelupas dan gosong dekat tungku, meja lebih gelap daripada badan gerobak. | Variasi warna tiap papan, tepi aus, meja sedikit mengilap | A, B, C |
| 4 | **Terpal melorot dan kusut.** Diikat ke batang bambu, tepinya tidak lurus, warna sisi luar dan dalam bisa berbeda. | Lengkung di antara ikatan, lipatan, tali terlihat | C, D |
| 5 | **Bagian atas gerobak penuh gantungan.** Renceng saset, kantong plastik, dan kerupuk menggantung di tiang dan palang. | Bingkai alami di tepi pandangan pemain, tidak menutupi pembeli | C, D |
| 6 | **Bungkusan nasi berbentuk kerucut dan tidak rapi.** Kertas cokelat atau koran, ada noda minyak, ditumpuk di nampan plastik warna mencolok. | Tiap bungkus sedikit berbeda, noda minyak lebih gelap | B, C, E |
| 7 | **Gelas kaca tebal bergagang.** Permukaannya bermotif, isinya teh cokelat kemerahan, dengan sendok atau sedotan di dalam. | Kaca tebal yang membiaskan cahaya, isi terlihat jelas | B, E |
| 8 | **Terang hanya di dalam gerobak.** Pembeli di bangku menjadi siluet dari belakang, bayangannya panjang ke trotoar, dan lantai basah memantulkan cahaya. | Sumber cahaya kecil di bawah atap, luar cepat gelap | C, D |

## Tambahan untuk objek utama: petromaks (foto F)

- Tudung lebar: luar gelap, dalam putih, cat terkelupas.
- Tabung kaca dilindungi batang logam tipis, dengan deretan lubang udara di atas dan bawahnya.
- Tangki logam berbintik karat, dengan kenop merah kecil sebagai satu-satunya warna cerah.

## Yang berbeda dari konsep kita

- **Lampu.** Angkringan malam di foto C dan D memakai lampu listrik, bukan petromaks. Petromaks tetap pilihan game ini, bukan ciri yang terbukti dari foto.
- **Posisi kamera.** Foto G paling dekat dengan sudut pandang pemain, tetapi diambil dari atas dan agak menyamping, bukan lurus ke arah pembeli.
- **Nampan dan plastik warna cerah** nyata, tetapi bisa menyaingi oranye sebagai pusat perhatian. Pakai sedikit dan redupkan.
- **Gelas berembun** ada di contoh awal `KONSEP_GAME.md`, tetapi tidak terlihat jelas di foto mana pun.

## Sudut pandang pemain (foto G dan H)

- **Ceret mengisi sudut kiri bawah**, sangat dekat dengan mata. Makanan di tengah, pembeli di sisi seberang meja.
- **Satu lampu menggantung rendah** di atas meja. Meja terang, latar di belakangnya hampir hitam.
- **Kepala pembeli berada di batas cahaya**, sedangkan tangan dan gelasnya terang. Ini mendukung aturan wajah separuh tertutup.
- **Tiang dan palang gerobak membingkai pandangan.** Papan atas memotong bagian atas gambar.
- **Pembeli bersandar dengan siku di meja**, jaraknya hanya selebar meja dari penjual.

## Petromaks menyala (foto I)

- Inti cahaya hampir putih, lalu kuning, lalu jingga di dinding. Jadi `#DF7E2E` cocok untuk pantulannya, bukan untuk sumber cahayanya.
- **Tudung memotong cahaya dengan garis tegas:** bawah terang, atas gelap.
- Warna foto mungkin sudah diedit, jadi pakai sebagai arah, bukan ukuran pasti.

## Gelas dan tangan (foto J)

- Gelas bergagang dengan cekungan segi enam di bagian bawah. Teh tampak jingga saat cahaya datang dari belakang.
- Pembeli duduk rapat dan menyamping ke meja. Meja basah dan tergores.

## Belum ditemukan

- Pandangan malam yang lurus dari belakang gerobak ke arah pembeli dan jalan.
- Tangan memegang gelas dari dekat pada malam hari. Foto H dan J hanya menunjukkannya dari jauh.

## Wujud petunjuk di warung

Semua ini baru tampil setelah pemain memeriksa. Cara datang, duduk, dan minum sama untuk manusia dan hantu.

| Pemeriksaan | Biasa | Janggal |
|---|---|---|
| Bayangan | Mengikuti tubuh | Kepala bayangan bergeser |
| Pantulan | Penjual menunduk, wajah terlihat di permukaan teh | Wajahnya berbayang ganda |
| Cerita | Mengangguk dan bergumam | Berpaling, menggeleng, lalu gumamannya berganti nada |
| Langkah | Jejak basah di jalan dan bunyi langkah | Jalan disorot, tanpa jejak dan bunyi |
| Bau | Tidak ada perubahan | Melati: asap pucat dan bunga. Tanah basah: asap kehijauan dan remah tanah |
| Suara | Gumaman dan napas di dekat mulut | Gumaman bergema dan napas di ujung jalan |
| Garam | Telur asin dimakan | Piring didorong menjauh |
| Uang | Uang kertas dan koin | Ada daun di antaranya |

## Antarmuka

- **Layar pembuka** memakai warungnya sendiri tanpa panel. Judulnya cat tua di tembok, dan tiap menu adalah benda: Buku Utang, kertas cara bermain, dan radio untuk suara. Benda yang disorot terangkat, sedangkan kamera diam supaya tombol tidak lari dari kursor. Hanya **Buka warung** yang oranye. Tiap kali petromaks dipadamkan, satu sosok tampak makin dekat, lalu hilang saat terang. Sosok itu tidak berkaitan dengan pembeli malam itu.
- **Titik di warung** bisa diklik untuk memeriksa. Letaknya sama untuk semua pembeli, dan setiap titik punya tombol yang sama di panel bawah.
- **Kartu pembuka malam** menyebut stage dan tiga hantu yang dikabarkan datang. Jam baru berjalan setelah kartunya ditutup.
- **Pintasan:** 1-7 memeriksa, L melayani, T menolak, P menyalakan petromaks yang padam, B membuka buku, M mematikan suara. Alat usir sengaja tanpa pintasan, karena salah pakai merusaknya.
- **Dupa** menggambarkan kesabaran: batangnya memendek sampai pembeli pergi.
- **Buku Utang** hanya menandai petunjuk yang sudah diperiksa pemain. Kesimpulan dan coretan tetap milik pemain.
- **Gambar tangan** hanya ada di Buku Utang dan hasil keputusan. Panel lain memakai garis tipis dan pita kawung.
- **Gerak antarmuka** hanya menandai kejadian, tidak berulang, dan mati saat Windows meminta kurangi gerakan.

## Sumber foto

| Foto | Judul | Pembuat | Lisensi |
|---|---|---|---|
| A | [Anglo 140801-45201 slo](https://commons.wikimedia.org/wiki/File:Anglo_140801-45201_slo.JPG) | Wibowo Djatmiko (Wie146) | CC BY-SA 4.0 |
| B | [Seller at angkringan](https://commons.wikimedia.org/wiki/File:Seller_at_angkringan.jpg) | Crisco 1492 | CC BY-SA 3.0 |
| C | [Angkringan - a food stall on PB Sudirman Street Ngawi](https://commons.wikimedia.org/wiki/File:Angkringan_-_a_food_stall_on_PB_Sudirman_Street_Ngawi.jpg) | YT Arty | CC BY-SA 4.0 |
| D | [Angkringan Ngawi near Kartonyono Monument](https://commons.wikimedia.org/wiki/File:Angkringan_Ngawi_near_Kartonyono_Monument.jpg) | YT Arty | CC BY-SA 4.0 |
| E | [Makanan angkringan](https://commons.wikimedia.org/wiki/File:Makanan_angkringan.jpg) | Wiwik P | CC BY-SA 4.0 |
| F | [Vintage rusty kerosene pressure lantern Petromax on lace tablecloth](https://commons.wikimedia.org/wiki/File:Vintage_rusty_kerosene_pressure_lantern_Petromax_on_lace_tablecloth.jpg) | Undeka 11 | CC BY-SA 4.0 |

Foto A sampai F dari Wikimedia Commons, dilihat 25 Desember 2026.

Foto berikut berasal dari situs berita dan **tidak berlisensi bebas**. Hanya boleh dilihat sebagai acuan: jangan disalin, dijadikan tekstur, atau dijiplak susunannya. Berkasnya tidak disimpan di proyek ini.

| Foto | Isi | Halaman sumber |
|---|---|---|
| G | Meja dari sisi ceret, malam | [Kumparan](https://kumparan.com/muhammad-ridho-zul-maghribi/di-balik-kopi-panas-angkringan-ruang-sosial-yang-tak-pernah-kehilangan-cerita-26eZuCcqszE) |
| H | Penjual dan pembeli di bawah satu lampu | [Industry.co.id](https://www.industry.co.id/read/147336/kur-bri-jadi-penyelamat-usaha-angkringan-ini-bangkit-dan-bertumbuh) |
| I | Petromaks menyala | [Info Bekasi](https://infobekasi.co.id/2025/06/23/lampu-petromak-terang-di-tengah-gelapnya-malam-bekasi-tempo-dulu/) |
| J | Gelas teh di meja, siang | [Mojok](https://mojok.co/liputan/rahasia-racikan-teh-angkringan-cita-rasa-khas-tepi-jalan/) |
