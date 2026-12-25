# Angkringan Tengah Malam

Game horor deduksi: Anda menjaga warung angkringan pada malam hari. Sebagian pembeli bukan manusia. Periksa mereka, lalu layani, tolak, atau usir.

Aturan dan rencana lengkap ada di [KONSEP_GAME.md](KONSEP_GAME.md), arah gambar di [ACUAN_VISUAL.md](ACUAN_VISUAL.md).

## Isi

| Folder | Isi |
|---|---|
| `crates/sim` | Aturan game, tanpa grafik |
| `crates/bots` | Bot penguji keseimbangan |
| `crates/protocol` | Data yang dikirim ke tampilan |
| `src-tauri` | Aplikasi Windows |
| `content` | Hantu, petunjuk, stage, dan angka keseimbangan |
| `web/game` | Tampilan Three.js |
| `web/graybox` | Pembuat tekstur dan bentuk pembeli |

## Menjalankan

Perlu Node.js, Rust, dan Visual Studio Build Tools (C++).

```powershell
npm install
npx tauri build --no-bundle
```

Hasilnya `target/release/angkringan.exe`.

## Menguji

```powershell
cargo test
cargo run --release -p bots
```

## Mengubah pembeli atau tekstur

```powershell
node web/graybox/bake.mjs
node web/graybox/people.mjs
node web/graybox/pack.mjs
```
