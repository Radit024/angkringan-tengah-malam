//! Laporan keseimbangan: `cargo run -p bots -- [jumlah malam]`.

use bots::{Strategy, measure};
use sim::content::Content;

fn main() {
    let nights = match std::env::args().nth(1).map(|n| n.parse::<u64>()) {
        None => 10_000,
        Some(Ok(n)) if n > 0 => n,
        Some(_) => {
            eprintln!("jumlah malam harus berupa angka lebih dari 0");
            std::process::exit(2);
        }
    };
    let content = Content::builtin().unwrap_or_else(|e| {
        eprintln!("{e}");
        std::process::exit(1);
    });
    println!("{nights} malam per cara bermain\n");
    report(&content, nights);
    for stage in &content.stages {
        println!("\n{}: {}\n", stage.name, stage.rule);
        let mut only = content.clone();
        only.stages = vec![stage.clone()];
        report(&only, nights / content.stages.len() as u64);
    }
}

fn report(content: &Content, nights: u64) {
    println!(
        "| Cara bermain | Benar | Manusia dilayani | Hantu diusir | Hantu dilayani | Malam sempurna | Cek/pembeli | Uang | Nyali | Reputasi |"
    );
    println!("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
    let reports = std::thread::scope(|scope| {
        Strategy::REPORT
            .map(|(name, strategy)| {
                (
                    name,
                    scope.spawn(move || measure(content, strategy, nights)),
                )
            })
            .map(|(name, thread)| (name, thread.join().expect("bot berhenti karena kesalahan")))
    });
    for (name, r) in reports {
        println!(
            "| {name} | {:.1}% | {:.1}% | {:.1}% | {:.1}% | {:.1}% | {:.2} | {:.0} | {:.1} | {:.1} |",
            r.correct,
            r.humans_served,
            r.ghosts_expelled,
            r.ghosts_served,
            r.perfect_nights,
            r.checks,
            r.money,
            r.nerve,
            r.reputation
        );
    }
}
