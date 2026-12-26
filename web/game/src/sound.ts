// Semua suara dibuat dengan rumus, tanpa berkas rekaman.
// Suara kedatangan selalu sama untuk setiap pembeli. Yang berbeda hanya hasil pemeriksaan dan akibat keputusan.

const chance = (n: number) => {
  const s = Math.sin(n * 78.233 + 3.1) * 43758.5453;
  return s - Math.floor(s);
};

type Play = (at: number, place: number) => void;

/** Memasang seluruh suara ke `context`. Dipisah dari tombolnya supaya bisa diukur tanpa pengeras suara. */
export function createMix(context: BaseAudioContext) {
  const rate = context.sampleRate;
  const out = context.createGain();
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 8;
  out.connect(limit).connect(context.destination);

  function buffer(length: number, fill: (t: number, i: number) => number) {
    const b = context.createBuffer(1, Math.ceil(length * rate), rate);
    const data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = fill(i / rate, i);
    return b;
  }
  const hiss = buffer(3, () => Math.random() * 2 - 1);

  const gain = (value: number, to: AudioNode) => {
    const g = context.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  function filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode) {
    const f = context.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  }
  function pan(place: number, to: AudioNode) {
    const p = context.createStereoPanner();
    p.pan.value = place;
    p.connect(to);
    return p;
  }
  function loop(b: AudioBuffer, to: AudioNode, offset = 0) {
    const source = context.createBufferSource();
    source.buffer = b;
    source.loop = true;
    source.connect(to);
    source.start(0, offset);
  }

  // Gema jalan kosong, dipakai untuk suara yang terdengar jauh.
  const street = context.createConvolver();
  street.buffer = buffer(2.2, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * (t < 0.03 ? 0 : 1));
  street.connect(gain(0.5, out));

  // ---------- Latar ----------
  const wind = filter('lowpass', 240, 0.4, gain(0.16, out));
  loop(hiss, wind, 0.4);
  const gust = context.createOscillator();
  gust.frequency.value = 0.07;
  const depth = context.createGain();
  depth.gain.value = 90;
  gust.connect(depth).connect(wind.frequency);
  gust.start();

  // Tempat malam ini: hujan, angin kencang, atau burung hantu. Yang tidak dipakai volumenya nol.
  const weather = { rain: gain(0, out), grove: gain(0, out), owl: gain(0, out) };
  loop(hiss, filter('lowpass', 900, 0.3, gain(0.13, weather.rain)), 0.9);
  loop(hiss, filter('bandpass', 3400, 0.4, gain(0.05, weather.rain)), 1.7);
  // Tetes di terpal: ketukan pendek yang rapat dan tidak teratur.
  loop(
    buffer(5, (t) => {
      const slot = Math.floor(t / 0.019);
      const x = t - slot * 0.019;
      return chance(slot + 900) > 0.55 ? Math.sin(2 * Math.PI * (380 + 900 * chance(slot)) * x) * Math.exp(-x * 420) * chance(slot + 50) : 0;
    }),
    gain(0.2, weather.rain),
  );
  const rustle = filter('bandpass', 1900, 0.5, gain(0.1, weather.grove));
  loop(hiss, rustle, 0.2);
  // Batang bambu saling bergesek: derit rendah beberapa kali dalam 13 detik.
  loop(
    buffer(13, (t) => {
      let sum = 0;
      for (const [at, length, pitch] of [[1.2, 1.1, 190], [4.9, 0.8, 240], [5.8, 1.3, 170], [10.4, 0.9, 215]]) {
        const u = (t - at) / length;
        if (u > 0 && u < 1) sum += Math.sin(2 * Math.PI * pitch * (t - at) * (1 + 0.12 * u)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 27 * t)) * Math.sin(Math.PI * u) ** 2;
      }
      return sum;
    }),
    pan(-0.4, gain(0.05, weather.grove)),
  );
  loop(
    buffer(19, (t) => {
      let sum = 0;
      for (const [at, length] of [[3, 0.28], [3.45, 0.75], [12.6, 0.26], [13.0, 0.7]]) {
        const u = (t - at) / length;
        if (u > 0 && u < 1) sum += Math.sin(2 * Math.PI * (365 - 26 * u) * (t - at)) * Math.sin(Math.PI * u) ** 0.8;
      }
      return sum;
    }),
    pan(-0.6, gain(0.11, weather.owl)),
  );

  const night = gain(1, out);
  const insects = gain(1, night);
  // Dua jangkrik dengan irama dan nada berbeda, supaya ulangannya tidak terdengar.
  const cricket = (pitch: number, gap: number, seed: number) =>
    buffer(gap * 9, (t) => {
      const turn = Math.floor(t / gap);
      const x = t - turn * gap;
      if (chance(turn + seed) < 0.22) return 0;
      const pulse = Math.floor(x / 0.026);
      if (pulse > 4) return 0;
      const y = (x - pulse * 0.026) / 0.017;
      return y > 1 ? 0 : Math.sin(Math.PI * y) ** 2 * Math.sin(2 * Math.PI * pitch * t) * (0.7 + 0.3 * chance(turn));
    });
  loop(cricket(4310, 0.61, 4), pan(-0.7, gain(0.018, insects)));
  loop(cricket(4780, 0.83, 9), pan(0.55, gain(0.012, insects)), 1.3);

  // Petromaks mendesis, ceret bergumam, dan arang sesekali meletik.
  loop(hiss, filter('bandpass', 5200, 0.7, pan(-0.35, gain(0.016, out))), 1.1);
  loop(
    buffer(4, (t) => {
      const bubble = Math.floor(t / 0.043);
      const x = t - bubble * 0.043;
      return Math.sin(2 * Math.PI * (210 + 260 * chance(bubble)) * x * (1 + x * 14)) * Math.exp(-x * 90) * chance(bubble + 40) ** 2;
    }),
    pan(-0.5, gain(0.045, out)),
  );
  loop(
    buffer(7, (t) => {
      const slot = Math.floor(t / 0.09);
      const x = t - slot * 0.09;
      return chance(slot + 300) > 0.86 ? (Math.random() * 2 - 1) * Math.exp(-x * 900) : 0;
    }),
    filter('highpass', 1400, 0.5, pan(-0.45, gain(0.06, out))),
  );

  // ---------- Kejadian ----------
  /** Potongan derau yang muncul lalu hilang. */
  function puff(at: number, length: number, level: number, to: AudioNode, attack = 0.005) {
    const source = context.createBufferSource();
    source.buffer = hiss;
    const g = gain(0, to);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(g);
    source.start(at, Math.random() * 2, length + 0.05);
  }
  function ring(at: number, pitch: number, length: number, level: number, to: AudioNode, glide = pitch, type: OscillatorType = 'sine') {
    const tone = context.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(pitch, at);
    tone.frequency.exponentialRampToValueAtTime(glide, at + length);
    const g = gain(0, to);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(g);
    tone.start(at);
    tone.stop(at + length + 0.02);
  }

  /** Derit kayu: gesekan lengket yang iramanya melambat. */
  const creak = buffer(0.7, (t) => {
    const phase = 34 * t - 17 * t * t + 0.5 * Math.sin(t * 31);
    const x = phase - Math.floor(phase);
    return Math.exp(-x * 9) * Math.sin(x * 46) * Math.sin(Math.PI * Math.min(1, t / 0.7)) ** 0.7;
  });
  function wood(at: number, speed: number, level: number) {
    const source = context.createBufferSource();
    source.buffer = creak;
    source.playbackRate.value = speed;
    source.connect(filter('bandpass', 620 * speed, 1.1, gain(level, out)));
    source.start(at);
  }

  let speaker = 0;
  /** Gumaman tanpa kata: pita suara melewati dua rongga mulut yang berubah tiap suku kata. */
  function mumble(at: number, to: AudioNode) {
    const pitch = 98 + 70 * chance(speaker);
    const cords = context.createOscillator();
    cords.type = 'sawtooth';
    const soft = filter('lowpass', 2400, 0.3, to);
    const first = filter('bandpass', 500, 5, soft);
    const second = filter('bandpass', 1300, 7, gain(0.55, soft));
    const level = gain(0, first);
    level.connect(second);
    cords.connect(level);
    level.gain.setValueAtTime(0, at);
    let t = at;
    for (let i = 0; i < 8; i++) {
      const n = speaker * 10 + i;
      const length = 0.13 + 0.12 * chance(n + 0.5);
      cords.frequency.setTargetAtTime(pitch * (1.12 - i * 0.03 + 0.12 * chance(n)), t, 0.03);
      first.frequency.setTargetAtTime(300 + 480 * chance(n + 0.2), t, 0.025);
      second.frequency.setTargetAtTime(850 + 1150 * chance(n + 0.7), t, 0.025);
      level.gain.setTargetAtTime(0.75, t, 0.02);
      level.gain.setTargetAtTime(0.02, t + length * 0.72, 0.022);
      t += length + (i === 3 ? 0.22 : 0.015);
    }
    cords.start(at);
    cords.stop(t + 0.3);
  }

  const events: Record<string, Play> = {
    sit: (at) => {
      wood(at, 1, 1.1);
      puff(at + 0.05, 0.22, 0.16, filter('lowpass', 260, 0.6, out));
    },
    rise: (at) => wood(at, 1.25, 1),
    sip: (at) => {
      const mouth = filter('bandpass', 1500, 2.2, gain(1, out));
      mouth.frequency.setValueAtTime(1300, at);
      mouth.frequency.linearRampToValueAtTime(3100, at + 0.42);
      for (let i = 0; i < 9; i++) puff(at + i * 0.045, 0.06, 0.34 + 0.3 * chance(i), mouth, 0.012);
      ring(at + 0.62, 190, 0.09, 0.16, out, 95);
    },
    put: (at) => {
      ring(at, 2240, 0.24, 0.075, out);
      ring(at, 3650, 0.15, 0.045, out);
      ring(at, 170, 0.09, 0.32, out, 90);
    },
    plate: (at) => {
      ring(at + 0.5, 1480, 0.3, 0.07, out);
      ring(at + 0.5, 2570, 0.2, 0.04, out);
      ring(at + 0.5, 150, 0.08, 0.26, out, 90);
    },
    bite: (at) => {
      for (let i = 0; i < 4; i++) puff(at + i * 0.27, 0.08, 0.8, filter('bandpass', 900 + 260 * chance(i), 1.2, out));
    },
    push: (at) => {
      puff(at, 0.6, 1.1, filter('bandpass', 1150, 2.6, out), 0.12);
      ring(at + 0.02, 1480, 0.22, 0.035, out);
    },
    money: (at) => {
      for (let i = 0; i < 7; i++) puff(at + i * 0.06 + 0.03 * chance(i), 0.07, 0.2, filter('highpass', 2600, 0.5, out), 0.01);
      for (let i = 0; i < 3; i++) {
        ring(at + 0.5 + i * 0.085, 4150 + 640 * chance(i + 3), 0.32, 0.09, out);
        ring(at + 0.5 + i * 0.085, 6900 + 500 * chance(i + 6), 0.18, 0.025, out);
      }
    },
    voiceNear: (at) => mumble(at + 0.1, pan(0.05, gain(1.3, out))),
    voiceFar: (at) => {
      const thin = filter('highpass', 420, 0.6, filter('lowpass', 1250, 0.5, pan(-0.75, street)));
      mumble(at + 0.35, gain(5, thin));
    },
    storyClear: (at) => mumble(at + 0.1, pan(0.02, gain(1.25, out))),
    // Cerita yang sama diulang dengan nada lain, seperti orang yang berbeda.
    storyOdd: (at) => {
      mumble(at + 0.1, pan(0.02, gain(1.25, out)));
      const own = speaker;
      speaker = own + 431;
      mumble(at + 1.9, pan(-0.12, gain(1.1, out)));
      speaker = own;
    },
    step: (at, place) => {
      const side = pan(-0.7 + 0.7 * place, gain(2.2 + 1.6 * place, out));
      puff(at, 0.1, 0.7, filter('lowpass', 300, 0.8, side));
      puff(at + 0.035, 0.13, 0.13, filter('bandpass', 1700, 1.4, side), 0.02);
    },
    leave: (at) => puff(at + 0.7, 0.9, 0.4, filter('bandpass', 700, 0.8, out), 0.3),
    vanish: (at) => {
      const air = filter('bandpass', 400, 1.3, out);
      air.frequency.setValueAtTime(300, at);
      air.frequency.exponentialRampToValueAtTime(3800, at + 0.42);
      puff(at, 0.55, 0.6, air, 0.4);
      ring(at + 0.4, 92, 1.5, 0.5, out, 34);
      puff(at + 0.42, 1.2, 0.35, street, 0.01);
    },
    dread: (at) => {
      for (const p of [55, 58.4, 87.6, 116.9]) {
        const tone = context.createOscillator();
        tone.type = 'triangle';
        tone.frequency.setValueAtTime(p, at);
        tone.frequency.linearRampToValueAtTime(p * 0.93, at + 2.6);
        const g = gain(0, filter('lowpass', 520, 0.7, out));
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.17, at + 0.9);
        g.gain.linearRampToValueAtTime(0, at + 2.6);
        tone.connect(g);
        tone.start(at);
        tone.stop(at + 2.7);
      }
    },
    // Layar pembuka
    lampOff: (at) => {
      ring(at, 300, 0.05, 0.25, out, 170);
      puff(at + 0.03, 0.7, 0.45, filter('lowpass', 1100, 0.6, out), 0.04);
    },
    lampOn: (at) => {
      for (let i = 0; i < 2; i++) puff(at + i * 0.13, 0.12, 0.4, filter('bandpass', 1500, 1.1, out), 0.03);
      puff(at + 0.27, 0.8, 0.5, filter('bandpass', 3000, 0.6, out), 0.12);
    },
    // Embusan kencang yang memadamkan petromaks.
    gust: (at) => {
      puff(at, 1.7, 0.75, filter('lowpass', 620, 0.8, out), 0.45);
      ring(at + 0.5, 300, 0.05, 0.25, out, 170);
    },
    whistle: (at) => {
      puff(at, 1.8, 0.35, filter('bandpass', 4200, 0.8, out), 0.6);
      ring(at + 0.35, 1750, 1.3, 0.07, out, 1980);
    },
    // Suara antarmuka
    hover: (at) => ring(at, 1250, 0.035, 0.03, out),
    tap: (at) => {
      ring(at, 260, 0.06, 0.3, out, 150);
      puff(at, 0.03, 0.2, filter('bandpass', 1900, 1.2, out));
    },
    page: (at) => {
      const leaf = filter('bandpass', 2300, 0.9, out);
      leaf.frequency.setValueAtTime(1500, at);
      leaf.frequency.linearRampToValueAtTime(4200, at + 0.22);
      puff(at, 0.3, 0.42, leaf, 0.1);
    },
    scribble: (at) => {
      for (let i = 0; i < 4; i++) puff(at + i * 0.075, 0.09, 0.42, filter('bandpass', 2900 + (i % 2) * 900, 2.2, out), 0.025);
    },
    stamp: (at) => {
      ring(at, 120, 0.16, 0.55, out, 58);
      puff(at, 0.07, 0.5, filter('lowpass', 900, 0.7, out));
    },
    beat: (at) => {
      ring(at, 72, 0.17, 0.42, out, 42);
      ring(at + 0.21, 64, 0.17, 0.27, out, 38);
    },
  };

  return {
    out,
    events: Object.keys(events),
    play(name: string, place = 0, at = context.currentTime + 0.005) {
      events[name]?.(at, place);
    },
    /** Warna suara pembeli mengikuti nomornya, bukan jati dirinya. */
    setSpeaker(seed: number) {
      speaker = seed;
    },
    /** Suasana tempat malam ini. */
    place(id: string) {
      const now = context.currentTime;
      const [rain, grove, owl, chirps] = { hujan: [1, 0, 0, 0.1], kabut: [0, 0, 0, 0.3], makam: [0, 0.12, 1, 0.6], bambu: [0, 1, 0, 0.5] }[id] ?? [0, 0, 0, 1];
      weather.rain.gain.setTargetAtTime(rain, now, 0.6);
      weather.grove.gain.setTargetAtTime(grove, now, 0.6);
      weather.owl.gain.setTargetAtTime(owl, now, 0.6);
      insects.gain.setTargetAtTime(chirps, now, 0.6);
    },
    /** Jangkrik mendadak pelan saat siapa pun mendekat. */
    hush(quiet: boolean) {
      night.gain.setTargetAtTime(quiet ? 0.12 : 1, context.currentTime, quiet ? 0.5 : 1.4);
    },
  };
}

const KEY = 'angkringan-suara';

export function createSound() {
  let context: AudioContext | null = null;
  let mix: ReturnType<typeof createMix> | null = null;
  let where = 'jalan';
  let on = localStorage.getItem(KEY) !== 'mati';
  const level = () => {
    if (context && mix) mix.out.gain.setTargetAtTime(on ? 0.9 : 0, context.currentTime, 0.05);
  };
  return {
    get on() {
      return on;
    },
    /** Dipanggil dari klik pertama, karena suara tidak boleh menyala sendiri sebelum itu. */
    start() {
      if (!context) {
        context = new AudioContext();
        mix = createMix(context);
        mix.place(where);
        level();
      }
      void context.resume();
    },
    toggle() {
      on = !on;
      localStorage.setItem(KEY, on ? 'nyala' : 'mati');
      level();
    },
    play: (name: string, place?: number) => mix?.play(name, place),
    setSpeaker: (seed: number) => mix?.setSpeaker(seed),
    place(id: string) {
      where = id;
      mix?.place(id);
    },
    hush: (quiet: boolean) => mix?.hush(quiet),
  };
}
