#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use protocol::{Command, Game, GuideGhost, Snapshot};
use sim::content::Content;
use sim::rng::Rng;
use std::sync::Mutex;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::State;

struct Running {
    game: Game,
    last_update: Instant,
}

struct App {
    content: Content,
    running: Mutex<Option<Running>>,
}

impl App {
    /// Memajukan jam sampai sekarang, lalu menjalankan `action` pada permainan.
    fn update(
        &self,
        action: impl FnOnce(&mut Game) -> Result<(), String>,
    ) -> Result<Snapshot, String> {
        let mut guard = self.running.lock().map_err(|e| e.to_string())?;
        let running = guard.as_mut().ok_or("permainan belum dimulai")?;
        let now = Instant::now();
        running.game.advance(now - running.last_update);
        running.last_update = now;
        action(&mut running.game)?;
        Ok(running.game.snapshot())
    }
}

/// Seed acak enam angka, supaya mudah dibagikan. Stage-nya selalu berbeda dari malam sebelumnya.
fn random_seed(content: &Content, last_stage: Option<&str>) -> u64 {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos() as u64);
    let mut rng = Rng::new(now);
    loop {
        let seed = rng.index(1_000_000) as u64;
        if content.stages.len() < 2 || last_stage != Some(content.stage(seed).id.as_str()) {
            return seed;
        }
    }
}

/// Memulai malam baru. Seed kosong berarti dipilih acak.
#[tauri::command]
fn new_game(app: State<App>, seed: Option<String>) -> Result<Snapshot, String> {
    let mut running = app.running.lock().map_err(|e| e.to_string())?;
    let last_stage = running.as_ref().map(|r| r.game.snapshot().stage.id);
    let seed = match seed.as_deref().map(str::trim) {
        None | Some("") => random_seed(&app.content, last_stage.as_deref()),
        Some(text) => text
            .parse()
            .map_err(|_| "seed harus berupa angka bulat tanpa tanda minus".to_string())?,
    };
    let game = Game::new(app.content.clone(), seed);
    let snapshot = game.snapshot();
    *running = Some(Running {
        game,
        last_update: Instant::now(),
    });
    Ok(snapshot)
}

/// Memulai jam dari sekarang, supaya waktu membaca kartu pembuka malam tidak dihitung.
#[tauri::command]
fn resume(app: State<App>) -> Result<Snapshot, String> {
    let mut guard = app.running.lock().map_err(|e| e.to_string())?;
    let running = guard.as_mut().ok_or("permainan belum dimulai")?;
    running.last_update = Instant::now();
    Ok(running.game.snapshot())
}

/// Keadaan terbaru. Tampilan memanggil ini berkala, sekaligus menjalankan jam.
#[tauri::command]
fn poll(app: State<App>) -> Result<Snapshot, String> {
    app.update(|_| Ok(()))
}

#[tauri::command]
fn act(app: State<App>, command: Command) -> Result<Snapshot, String> {
    app.update(|game| game.act(command).map_err(|e| e.to_string()))
}

#[tauri::command]
fn guide(app: State<App>) -> Vec<GuideGhost> {
    protocol::guide(&app.content)
}

fn main() {
    let content = Content::builtin().unwrap_or_else(|e| panic!("{e}"));
    tauri::Builder::default()
        .manage(App {
            content,
            running: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![new_game, resume, poll, act, guide])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan aplikasi");
}
