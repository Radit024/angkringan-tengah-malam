use sim::content::Content;

const CLUES: &str = include_str!("../../../content/clues.toml");
const GHOSTS: &str = include_str!("../../../content/ghosts.toml");
const BALANCE: &str = include_str!("../../../content/balance.toml");
const STAGES: &str = include_str!("../../../content/stages.toml");

/// Mengganti satu potongan data, lalu mengembalikan pesan kesalahannya.
fn broken(file: &str, from: &str, to: &str) -> String {
    let edit = |name: &str, text: &str| {
        if name == file {
            assert!(text.contains(from), "\"{from}\" tidak ditemukan di {file}");
            text.replacen(from, to, 1)
        } else {
            text.to_string()
        }
    };
    Content::parse(
        &edit("clues", CLUES),
        &edit("ghosts", GHOSTS),
        &edit("balance", BALANCE),
        &edit("stages", STAGES),
    )
    .expect_err("data rusak seharusnya ditolak")
    .to_string()
}

#[track_caller]
fn rejects(file: &str, from: &str, to: &str, message: &str) {
    let error = broken(file, from, to);
    assert!(error.contains(message), "pesan tidak sesuai:\n{error}");
}

#[test]
fn builtin_content_is_valid() {
    if let Err(e) = Content::builtin() {
        panic!("{e}");
    }
}

#[test]
fn ghosts_match_the_concept_document() {
    let content = Content::builtin().unwrap();
    let actual: Vec<_> = content
        .ghosts
        .iter()
        .map(|g| {
            let tool = content.tools.iter().find(|t| t.id == g.tool).unwrap();
            (g.name.as_str(), g.clues.join(","), tool.name.as_str())
        })
        .collect();
    let expected = [
        ("Kuntilanak", "T2,T3,T5", "Paku"),
        ("Pocong", "T4,T7,T9", "Gunting"),
        ("Genderuwo", "T1,T4,T5", "Daun kelor"),
        ("Tuyul", "T1,T6,T9", "Kelereng"),
        ("Si Kembar", "T1,T2,T8", "Cermin"),
        ("Arwah Tersesat", "T3,T7,T8", "Lilin"),
    ]
    .map(|(n, c, t)| (n, c.to_string(), t));
    assert_eq!(actual, expected);
}

#[test]
fn pay_follows_reputation_tiers() {
    let content = Content::builtin().unwrap();
    let pay = [0, 29, 30, 70, 71, 100].map(|r| content.pay_for(r));
    assert_eq!(pay, [8000, 8000, 10000, 10000, 12000, 12000]);
}

#[test]
fn rejects_ghosts_sharing_two_clues() {
    rejects(
        "ghosts",
        r#"["T1", "T6", "T9"]"#,
        r#"["T1", "T5", "T9"]"#,
        "\"genderuwo\" dan \"tuyul\" berbagi 2 petunjuk (T1, T5)",
    );
}

#[test]
fn rejects_ghost_with_two_smells() {
    rejects(
        "ghosts",
        r#"["T2", "T3", "T5"]"#,
        r#"["T2", "T3", "T4"]"#,
        "dua petunjuk pada pemeriksaan \"smell\"",
    );
}

#[test]
fn rejects_too_few_or_repeated_clues() {
    rejects(
        "ghosts",
        r#"["T2", "T3", "T5"]"#,
        r#"["T2"]"#,
        "butuh minimal 2 petunjuk",
    );
    rejects(
        "ghosts",
        r#"["T2", "T3", "T5"]"#,
        r#"["T2", "T2", "T3"]"#,
        "lebih dari sekali",
    );
}

#[test]
fn rejects_unknown_references() {
    rejects(
        "ghosts",
        "\"T6\"",
        "\"T99\"",
        "petunjuk \"T99\" yang tidak ada",
    );
    rejects(
        "ghosts",
        "tool = \"marble\"",
        "tool = \"batu\"",
        "alat \"batu\" yang tidak ada",
    );
    rejects(
        "clues",
        "check = \"money\"",
        "check = \"dompet\"",
        "pemeriksaan \"dompet\" yang tidak ada",
    );
    rejects(
        "balance",
        "\"pocong\"",
        "\"naga\"",
        "hantu \"naga\" di active_ghosts tidak ada",
    );
}

#[test]
fn rejects_duplicates_and_empty_text() {
    rejects(
        "clues",
        "id = \"T2\"",
        "id = \"T1\"",
        "petunjuk \"T1\" ditulis lebih dari sekali",
    );
    rejects(
        "ghosts",
        "tool = \"scissors\"",
        "tool = \"nail\"",
        "alat milik hantu \"nail\" ditulis lebih dari sekali",
    );
    rejects(
        "clues",
        "Tercium bau melati.",
        " ",
        "petunjuk \"T3\": observation kosong",
    );
}

#[test]
fn rejects_clue_on_hidden_check() {
    rejects(
        "balance",
        "\"salt\", ",
        "",
        "petunjuk \"T7\" milik \"pocong\" butuh pemeriksaan \"salt\" yang disembunyikan",
    );
}

#[test]
fn rejects_bad_numbers() {
    rejects(
        "balance",
        "humans_with_clue = 3",
        "humans_with_clue = 7",
        "melebihi humans",
    );
    rejects(
        "balance",
        "patience_seconds = 55",
        "patience_seconds = 19",
        "hanya cukup untuk 1 pemeriksaan",
    );
    rejects(
        "balance",
        "check_seconds = 10",
        "check_seconds = 0",
        "check_seconds harus lebih dari 0",
    );
    rejects(
        "balance",
        "nerve = 100",
        "nerve = 0",
        "start.nerve harus 1-100",
    );
    rejects(
        "balance",
        "serve_ghost_nerve = -30",
        "serve_ghost_nerve = 30",
        "serve_ghost_nerve tidak boleh positif",
    );
    rejects(
        "balance",
        "min_reputation = 71",
        "min_reputation = 20",
        "harus urut naik",
    );
}

#[test]
fn rejects_typos_with_file_name() {
    rejects(
        "balance",
        "patience_seconds",
        "patience_second",
        "balance.toml:",
    );
    rejects("clues", "human_reason = ", "human_reson = ", "human_reson");
}

#[test]
fn reports_all_problems_at_once() {
    let ghosts = GHOSTS.replacen("\"T6\"", "\"T99\"", 1);
    let balance = BALANCE.replacen("nerve = 100", "nerve = 0", 1);
    let error = Content::parse(CLUES, &ghosts, &balance, STAGES).unwrap_err();
    assert_eq!(error.problems.len(), 2, "{error}");
}

#[test]
fn rejects_bad_stages_and_ghost_sets() {
    rejects(
        "stages",
        "id = \"hujan\"",
        "id = \"jalan\"",
        "stage \"jalan\" ditulis lebih dari sekali",
    );
    rejects(
        "stages",
        "name = \"Kabut Tebal\"",
        "name = \"\"",
        "stage \"kabut\": name kosong",
    );
    for (from, to, message) in [
        ("rule = \"Hujan", "rule = \"\" # \"", "rule kosong"),
        (
            "voice = 15",
            "suara = 15",
            "pemeriksaan \"suara\" yang tidak ada",
        ),
        (
            "voice = 15",
            "voice = 99",
            "check_seconds harus 1 sampai 55",
        ),
        (
            "humans = 5",
            "humans = 2",
            "humans kurang dari humans_with_clue",
        ),
        ("customers = 4", "customers = 9", "melebihi jumlah pembeli"),
        ("[8, 30]", "[8, 54]", "angin harus datang sebelum"),
        (
            "patience_seconds = 50",
            "patience_seconds = 10",
            "tidak cukup untuk 2",
        ),
    ] {
        rejects("stages", from, to, message);
    }
    rejects(
        "balance",
        "[\"kuntilanak\", \"pocong\", \"genderuwo\"]",
        "[\"arwah_tersesat\"]",
        "\"arwah_tersesat\" yang tidak ada di active_ghosts",
    );
}
