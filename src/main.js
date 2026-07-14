import "./style.css";

const W = 1280;
const H = 720;
const TILE = 32;
const COLS = 36;
const ROWS = 18;
const MAZE_X = 64;
const MAZE_Y = 80;
const MAZE_W = COLS * TILE;
const MAZE_H = ROWS * TILE;
const STEP = 1 / 120;

const COLORS = {
  bg: "#03060c",
  floor: "#0a1422",
  wall: "#16293d",
  rim: "#24506b",
  cyan: "#46f0e0",
  plankton: "#b8f5c8",
  sonar: "#5ef2ff",
  amber: "#ffd166",
  violet: "#c46bff",
  orange: "#ff7a59",
  ink: "#0b0a1f",
  text: "#e6edf3",
  muted: "#8a94a6",
};

const FRAME = {
  floor: 16,
  fog: 17,
  gate: 18,
};

const DIRS = {
  up: { dx: 0, dy: -1, name: "up" },
  down: { dx: 0, dy: 1, name: "down" },
  left: { dx: -1, dy: 0, name: "left" },
  right: { dx: 1, dy: 0, name: "right" },
};
const DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];
const OPP = { up: "down", down: "up", left: "right", right: "left", none: "none" };

const app = document.querySelector("#app");
const canvas = document.createElement("canvas");
canvas.width = W;
canvas.height = H;
app.appendChild(canvas);
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

document.title = "Fathom";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOut(t) {
  return 1 - (1 - t) * (1 - t);
}

function tileId(c, r) {
  return r * COLS + c;
}

function tileCenter(c, r) {
  return {
    x: MAZE_X + c * TILE + TILE / 2,
    y: MAZE_Y + r * TILE + TILE / 2,
  };
}

function posToTile(x, y) {
  const c = Math.max(0, Math.min(COLS - 1, Math.floor((x - MAZE_X) / TILE)));
  const r = Math.max(0, Math.min(ROWS - 1, Math.floor((y - MAZE_Y) / TILE)));
  return { c, r };
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function choose(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function wrapX(x) {
  if (x < MAZE_X) return x + MAZE_W;
  if (x >= MAZE_X + MAZE_W) return x - MAZE_W;
  return x;
}

function loadFrames(folder, count) {
  return Array.from({ length: count }, (_, i) => new URL(`../assets/${folder}/${i}.png`, import.meta.url).href);
}

const SHEETS = {
  glimmerfin: loadFrames("glimmerfin", 8),
  lanternjaw: loadFrames("lanternjaw", 16),
  gloamfin: loadFrames("gloamfin", 8),
  flarefish: loadFrames("flarefish", 8),
  flareBloom: loadFrames("flare-bloom", 8),
  trench: loadFrames("trench-walls", 19),
};

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadAssets() {
  const out = {};
  for (const [sheet, frames] of Object.entries(SHEETS)) {
    out[sheet] = await Promise.all(frames.map(loadImage));
  }
  out.drifter = out.lanternjaw.slice(8, 16);
  return out;
}

function createMaze() {
  const playerOpen = new Array(COLS * ROWS).fill(false);
  const predatorOpen = new Array(COLS * ROWS).fill(false);
  const gate = tileId(17, 7);

  function openPlayer(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
    playerOpen[tileId(c, r)] = true;
  }

  function openPredator(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
    predatorOpen[tileId(c, r)] = true;
    playerOpen[tileId(c, r)] = true;
  }

  function addRect(left, right, top, bottom) {
    for (let c = left; c <= right; c += 1) {
      openPlayer(c, top);
      openPlayer(c, bottom);
      openPredator(c, top);
      openPredator(c, bottom);
    }
    for (let r = top; r <= bottom; r += 1) {
      openPlayer(left, r);
      openPlayer(right, r);
      openPredator(left, r);
      openPredator(right, r);
    }
  }

  function addLine(c1, r1, c2, r2, predatorsToo = false) {
    if (c1 === c2) {
      const [a, b] = r1 < r2 ? [r1, r2] : [r2, r1];
      for (let r = a; r <= b; r += 1) {
        openPlayer(c1, r);
        if (predatorsToo) openPredator(c1, r);
      }
    } else if (r1 === r2) {
      const [a, b] = c1 < c2 ? [c1, c2] : [c2, c1];
      for (let c = a; c <= b; c += 1) {
        openPlayer(c, r1);
        if (predatorsToo) openPredator(c, r1);
      }
    }
  }

  addRect(2, 33, 2, 15);
  addRect(5, 30, 4, 13);
  addRect(8, 27, 6, 11);
  addLine(0, 12, 35, 12, true);

  for (const c of [8, 13, 22, 27]) {
    addLine(c, 2, c, 4, true);
    addLine(c, 13, c, 15, true);
  }
  for (const c of [11, 16, 19, 24]) {
    addLine(c, 4, c, 6, true);
    addLine(c, 11, c, 13, true);
  }
  for (const c of [6, 11, 24, 29]) {
    addLine(c, 12, c, 13, true);
  }

  // Den chamber: open for predators, but blocked to the player.
  for (let c = 15; c <= 20; c += 1) {
    for (let r = 8; r <= 10; r += 1) {
      predatorOpen[tileId(c, r)] = true;
    }
  }
  predatorOpen[gate] = true;
  playerOpen[gate] = true;
  for (const c of [16, 17, 18]) {
    playerOpen[tileId(c, 7)] = true;
    predatorOpen[tileId(c, 7)] = true;
  }
  openPlayer(17, 6);
  openPredator(17, 6);

  // Smooth the center approach so the gate sits inside the top corridor.
  for (const c of [15, 16, 18, 19, 20]) {
    openPlayer(c, 7);
    openPredator(c, 7);
  }

  // Centerline start.
  const start = { c: 18, r: 13 };

  const maze = {
    playerOpen,
    predatorOpen,
    gate,
    start,
    wrapRow: 12,
    denTiles: new Set(),
    tileType(c, r, mode = "player") {
      const id = tileId(c, r);
      if (c === 17 && r === 7) return "gate";
      if (r >= 8 && r <= 10 && c >= 15 && c <= 20) return "den";
      return mode === "predator" ? (predatorOpen[id] ? "open" : "wall") : (playerOpen[id] ? "open" : "wall");
    },
    isPlayerOpen(c, r) {
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
      return playerOpen[tileId(c, r)];
    },
    isPredatorOpen(c, r) {
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
      return predatorOpen[tileId(c, r)];
    },
    neighbors(c, r, mode = "player") {
      const open = mode === "predator" ? this.isPredatorOpen.bind(this) : this.isPlayerOpen.bind(this);
      const out = [];
      for (const dir of DIR_LIST) {
        let nc = c + dir.dx;
        let nr = r + dir.dy;
        if (nr === this.wrapRow && (nc < 0 || nc >= COLS)) {
          nc = (nc + COLS) % COLS;
        }
        if (open(nc, nr)) out.push({ c: nc, r: nr, dir: dir.name });
      }
      return out;
    },
    validate() {
      const startIndex = tileId(start.c, start.r);
      const seen = new Set([startIndex]);
      const queue = [start];
      while (queue.length) {
        const cur = queue.shift();
        for (const n of this.neighbors(cur.c, cur.r, "player")) {
          const id = tileId(n.c, n.r);
          if (!seen.has(id)) {
            seen.add(id);
            queue.push(n);
          }
        }
      }
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const id = tileId(c, r);
          if (playerOpen[id] && !seen.has(id)) {
            throw new Error(`Maze validation failed: unreachable player tile ${c},${r}`);
          }
          if (playerOpen[id]) {
            const degree = this.neighbors(c, r, "player").length;
            if (degree < 2 && !(c === 17 && r === 7)) {
              throw new Error(`Maze validation failed: dead end at ${c},${r}`);
            }
          }
        }
      }
    },
  };

  maze.validate();
  return maze;
}

function makePathDistances(maze, startTile, mode = "player") {
  const key = (c, r) => `${c},${r}`;
  const dist = new Map();
  const parent = new Map();
  const q = [startTile];
  dist.set(key(startTile.c, startTile.r), 0);
  while (q.length) {
    const cur = q.shift();
    const curKey = key(cur.c, cur.r);
    const curDist = dist.get(curKey);
    for (const n of maze.neighbors(cur.c, cur.r, mode)) {
      const k = key(n.c, n.r);
      if (!dist.has(k)) {
        dist.set(k, curDist + 1);
        parent.set(k, cur);
        q.push(n);
      }
    }
  }
  return { dist, parent, key };
}

function lineOfSight(maze, a, b, mode = "player") {
  const open = mode === "predator" ? maze.isPredatorOpen.bind(maze) : maze.isPlayerOpen.bind(maze);
  let x0 = a.c;
  let y0 = a.r;
  const x1 = b.c;
  const y1 = b.r;
  const dx = Math.abs(x1 - x0);
  const sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0);
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (!(x0 === x1 && y0 === y1)) {
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
    if (x0 === x1 && y0 === y1) break;
    if (!open(x0, y0)) return false;
  }
  return true;
}

function makeAudio() {
  let ctxA = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctxA) return ctxA;
    ctxA = new (window.AudioContext || window.webkitAudioContext)();
    master = ctxA.createGain();
    master.gain.value = 0.28;
    master.connect(ctxA.destination);
    return ctxA;
  }

  function env(node, gainNode, t, attack, decay, peak = 1, sustain = 0) {
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + attack + decay);
  }

  function blip({ type = "sine", freq = 440, when = 0, dur = 0.18, peak = 0.8, end = 0.0001, detune = 0 }) {
    if (muted) return;
    const ac = ensure();
    const t = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    osc.connect(gain);
    gain.connect(master);
    env(osc, gain, t, 0.01, dur, peak, end);
    osc.start(t);
    osc.stop(t + dur + 0.15);
  }

  function noise({ when = 0, dur = 0.25, peak = 0.6, low = 300, high = 1000 }) {
    if (muted) return;
    const ac = ensure();
    const t = ac.currentTime + when;
    const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ac.createBufferSource();
    const filt = ac.createBiquadFilter();
    const gain = ac.createGain();
    src.buffer = buffer;
    filt.type = "bandpass";
    filt.frequency.value = (low + high) * 0.5;
    filt.Q.value = 0.8;
    src.connect(filt);
    filt.connect(gain);
    gain.connect(master);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  return {
    start() {
      if (muted) return;
      ensure().resume();
    },
    toggleMute() {
      ensure();
      muted = !muted;
      master.gain.value = muted ? 0 : 0.28;
    },
    isMuted() {
      return muted;
    },
    eat() {
      blip({ type: "triangle", freq: 920, dur: 0.09, peak: 0.35, end: 0.0001 });
      blip({ type: "sine", freq: 1240, dur: 0.12, peak: 0.18, end: 0.0001, detune: 18 });
    },
    sonar() {
      blip({ type: "sawtooth", freq: 180, dur: 0.12, peak: 0.28, end: 0.0001 });
      blip({ type: "sine", freq: 520, dur: 0.16, peak: 0.22, end: 0.0001 });
    },
    ink() {
      noise({ dur: 0.24, peak: 0.12, low: 100, high: 400 });
      blip({ type: "triangle", freq: 130, dur: 0.2, peak: 0.12, end: 0.0001 });
    },
    ping() {
      blip({ type: "square", freq: 340, dur: 0.08, peak: 0.15, end: 0.0001 });
      blip({ type: "sine", freq: 1100, dur: 0.08, peak: 0.08, end: 0.0001 });
    },
    flare() {
      blip({ type: "triangle", freq: 240, dur: 0.12, peak: 0.17, end: 0.0001 });
      blip({ type: "sine", freq: 760, dur: 0.2, peak: 0.1, end: 0.0001 });
    },
    caught() {
      noise({ dur: 0.28, peak: 0.15, low: 60, high: 220 });
      blip({ type: "sawtooth", freq: 82, dur: 0.35, peak: 0.12, end: 0.0001 });
    },
    descend() {
      blip({ type: "triangle", freq: 240, dur: 0.1, peak: 0.18, end: 0.0001 });
      blip({ type: "triangle", freq: 360, dur: 0.16, peak: 0.12, end: 0.0001, detune: -7 });
      blip({ type: "sine", freq: 540, dur: 0.2, peak: 0.08, end: 0.0001 });
    },
  };
}

class Game {
  constructor(assets) {
    this.assets = assets;
    this.audio = makeAudio();
    this.maze = createMaze();
    this.state = "loading";
    this.menuIndex = 0;
    this.howIndex = 0;
    this.pauseIndex = 0;
    this.gameOverIndex = 0;
    this.score = 0;
    this.depth = 1;
    this.lives = 3;
    this.modeLabel = "KINDLE";
    this.loadingProgress = 0;
    this.loadingDone = false;
    this.flashMessage = "";
    this.flashUntil = 0;
    this.time = 0;
    this.rewind();
    this.installInput();
  }

  rewind() {
    this.revealed = new Uint8Array(COLS * ROWS);
    this.plankton = new Set();
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const id = tileId(c, r);
        if (this.maze.isPlayerOpen(c, r) && !(r >= 8 && r <= 10 && c >= 15 && c <= 20)) {
          if (!(c === 0 || c === COLS - 1) || r !== 12) {
            if (!(c === 17 && r === 7 && false)) {
              this.plankton.add(id);
            }
          }
        }
      }
    }
    this.plankton.delete(tileId(17, 7));
    this.resetActors(true);
  }

  resetActors(full = false) {
    this.player = this.makePlayer();
    this.drifters = [];
    this.predators = [this.makeLanternjaw(), this.makeGloamfin(), this.makeFlarefish()];
    this.sonarReadyAt = 0;
    this.inkReadyAt = 0;
    this.diveUntil = this.time + 1.4;
    this.clearUntil = 0;
    this.paused = false;
    this.nextDrifterSpawnAt = this.time + 25;
    this.pendingCaught = false;
    this.pendingClear = false;
    this.playerInput = { desired: "up" };
    this.activeSonars = [];
    this.activeFlare = null;
    this.inkClouds = [];
    this.alerts = [];
    this.pendingGameOver = false;
    if (full) {
      this.brightnessHoldUntil = this.time + 1;
      this.brightness = 0;
    }
  }

  makePlayer() {
    const center = tileCenter(this.maze.start.c, this.maze.start.r);
    return {
      x: center.x,
      y: center.y,
      c: this.maze.start.c,
      r: this.maze.start.r,
      dir: "up",
      desired: "up",
      anim: 0,
      moving: true,
    };
  }

  makeLanternjaw() {
    return {
      kind: "lanternjaw",
      x: tileCenter(17, 8).x,
      y: tileCenter(17, 8).y,
      c: 17,
      r: 8,
      dir: "up",
      moving: false,
      state: "release",
      releaseAt: this.time,
      speed: 64,
      chaseSpeed: 116,
      fix: null,
      lastSeen: null,
      lostUntil: 0,
      anim: 0,
      bulbAlways: true,
      alertUntil: 0,
    };
  }

  makeGloamfin() {
    return {
      kind: "gloamfin",
      x: tileCenter(18, 9).x,
      y: tileCenter(18, 9).y,
      c: 18,
      r: 9,
      dir: "left",
      moving: false,
      state: "release",
      releaseAt: this.time + 5,
      speed: 116,
      fix: null,
      lastSeen: null,
      lostUntil: 0,
      pingAt: this.time + 6.5,
      searchAt: 0,
      searchStartedAt: 0,
      chaseSpeed: 134,
      cornerSlowUntil: 0,
      cornerAt: 0,
      anim: 0,
      hearingSilence: false,
      alertUntil: 0,
      pingColor: COLORS.violet,
      forcedLostPing: false,
      lastPingAt: 0,
      stateTimer: 0,
    };
  }

  makeFlarefish() {
    return {
      kind: "flarefish",
      x: tileCenter(16, 9).x,
      y: tileCenter(16, 9).y,
      c: 16,
      r: 9,
      dir: "right",
      moving: false,
      state: "release",
      releaseAt: this.time + 10,
      speed: 116,
      fix: null,
      lastSeen: null,
      lostUntil: 0,
      flareAt: this.time + 7,
      flareState: "idle",
      flareChargeUntil: 0,
      flareEndAt: 0,
      nextFlareAt: this.time + 7,
      chaseSpeed: 116,
      alertUntil: 0,
      anim: 0,
      flareBypass: false,
    };
  }

  installInput() {
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
  }

  onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    if (x > W - 170 && y < 60) {
      this.audio.toggleMute();
    }
  }

  beginGame() {
    this.score = 0;
    this.depth = 1;
    this.lives = 3;
    this.time = 0;
    this.flashMessage = "";
    this.flashUntil = 0;
    this.rewind();
    this.state = "dive";
  }

  onKeyDown(e) {
    const key = e.key.toLowerCase();
    const handled = [
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
      "w",
      "a",
      "s",
      "d",
      " ",
      "spacebar",
      "space",
      "escape",
      "p",
      "enter",
      "m",
    ].includes(key);
    if (handled) e.preventDefault();
    this.audio.start();
    if (key === "m") {
      this.audio.toggleMute();
      return;
    }

    if (this.state === "title") {
      if (key === "arrowup" || key === "w") this.menuIndex = (this.menuIndex + 1) % 2;
      if (key === "arrowdown" || key === "s") this.menuIndex = (this.menuIndex + 1) % 2;
      if (key === "enter" || key === " " || key === "spacebar" || key === "space") {
        if (this.menuIndex === 0) this.beginGame();
        else this.state = "howto";
      }
      return;
    }

    if (this.state === "howto") {
      if (key === "escape" || key === "enter" || key === " " || key === "spacebar" || key === "space") {
        this.state = "title";
      }
      return;
    }

    if (this.state === "gameover") {
      if (key === "arrowup" || key === "w") this.gameOverIndex = (this.gameOverIndex + 1) % 2;
      if (key === "arrowdown" || key === "s") this.gameOverIndex = (this.gameOverIndex + 1) % 2;
      if (key === "enter" || key === " " || key === "spacebar" || key === "space") {
        if (this.gameOverIndex === 0) this.beginGame();
        else this.state = "title";
      }
      return;
    }

    if (this.state === "pause") {
      if (key === "arrowup" || key === "w") this.pauseIndex = (this.pauseIndex + 2) % 3;
      if (key === "arrowdown" || key === "s") this.pauseIndex = (this.pauseIndex + 1) % 3;
      if (key === "enter" || key === " " || key === "spacebar" || key === "space") {
        if (this.pauseIndex === 0) this.state = "play";
        if (this.pauseIndex === 1) {
          this.rewind();
          this.state = "dive";
        }
        if (this.pauseIndex === 2) {
          this.state = "title";
        }
      }
      if (key === "escape" || key === "p") this.state = "play";
      return;
    }

    if (this.state === "dive") {
      return;
    }

    if (this.state !== "play") return;

    if (key === "escape" || key === "p") {
      this.state = "pause";
      return;
    }
    if (key === "arrowup" || key === "w") this.player.desired = "up";
    if (key === "arrowdown" || key === "s") this.player.desired = "down";
    if (key === "arrowleft" || key === "a") this.player.desired = "left";
    if (key === "arrowright" || key === "d") this.player.desired = "right";
    if (key === " " || key === "spacebar" || key === "space") {
      this.trySonar();
    }
    if (key === "shift") {
      this.tryInk();
    }
  }

  trySonar() {
    if (this.time < this.sonarReadyAt || this.state !== "play") return;
    this.sonarReadyAt = this.time + 1.5;
    this.audio.sonar();
    const origin = posToTile(this.player.x, this.player.y);
    const distances = makePathDistances(this.maze, origin, "player");
    this.activeSonars.push({
      kind: "player",
      color: COLORS.sonar,
      startedAt: this.time,
      duration: 0.78,
      markDuration: 1.5,
      origin,
      dist: distances,
      range: Math.max(5, 9 - (this.depth - 1)),
      alerted: new Set(),
    });
    for (const predator of this.predators) {
      if (predator.kind === "lanternjaw") continue;
      if (predator.kind === "flarefish") continue;
    }
  }

  tryInk() {
    if (this.time < this.inkReadyAt || this.state !== "play") return;
    this.inkReadyAt = this.time + 8;
    this.audio.ink();
    const cloud = {
      x: this.player.x,
      y: this.player.y,
      startedAt: this.time,
      duration: 3,
      radius: 80,
    };
    this.inkClouds.push(cloud);
    for (const predator of this.predators) {
      if (predator.kind === "gloamfin") continue;
      if (this.predatorWithinInk(predator, cloud)) {
        this.breakSightFix(predator);
      }
    }
  }

  predatorWithinInk(predator, cloud) {
    const d = Math.sqrt(dist2(predator.x, predator.y, cloud.x, cloud.y));
    return d <= cloud.radius + 8;
  }

  breakSightFix(predator) {
    if (predator.kind === "lanternjaw" || predator.kind === "flarefish") {
      predator.fix = null;
      predator.lastSeen = null;
      predator.lostUntil = this.time + 2;
      predator.state = "wander";
      predator.alertUntil = 0;
      if (predator.kind === "flarefish") {
        predator.nextFlareAt = this.time + 7;
        predator.flareState = "idle";
      }
    }
  }

  resetAttempt() {
    this.resetActors(false);
    this.diveUntil = this.time + 1.4;
    this.state = "dive";
  }

  loseLife() {
    if (this.state === "gameover") return;
    this.audio.caught();
    this.lives -= 1;
    if (this.lives <= 0) {
      this.state = "gameover";
      this.gameOverIndex = 0;
      return;
    }
    this.resetAttempt();
  }

  advanceState(dt) {
    this.time += dt;
    if (this.state === "loading") return;

    if (this.state === "title" || this.state === "howto" || this.state === "gameover" || this.state === "pause") {
      return;
    }

    if (this.state === "dive") {
      if (this.time >= this.diveUntil) this.state = "play";
      return;
    }

    if (this.state === "play") {
      this.updatePlay(dt);
    }
  }

  updatePlay(dt) {
    const player = this.player;
    const speed = 128;
    const currentTile = posToTile(player.x, player.y);
    const center = tileCenter(currentTile.c, currentTile.r);
    const atCenter = Math.abs(player.x - center.x) < 0.6 && Math.abs(player.y - center.y) < 0.6;
    if (player.dir && player.desired && OPP[player.dir] === player.desired) {
      player.dir = player.desired;
    }

    if (atCenter) {
      player.x = center.x;
      player.y = center.y;
      const desired = player.desired;
      const current = player.dir;
      const openNext = (dirName) => {
        const n = this.neighborFor("player", currentTile.c, currentTile.r, dirName);
        return n && this.maze.isPlayerOpen(n.c, n.r);
      };
      if (desired && openNext(desired)) {
        player.dir = desired;
      } else if (!openNext(current)) {
        player.dir = null;
      }
      if (!player.dir && desired && openNext(desired)) {
        player.dir = desired;
      }
    } else if (player.dir) {
      const dir = DIRS[player.dir];
      player.x += dir.dx * speed * dt;
      player.y += dir.dy * speed * dt;
      if (player.dir === "left" || player.dir === "right") player.x = wrapX(player.x);
      const nextTile = this.neighborFor("player", currentTile.c, currentTile.r, player.dir);
      if (!nextTile) {
        player.dir = null;
        player.x = center.x;
        player.y = center.y;
      } else {
        const nextCenter = tileCenter(nextTile.c, nextTile.r);
        const crossed =
          (player.dir === "right" && player.x >= nextCenter.x) ||
          (player.dir === "left" && player.x <= nextCenter.x) ||
          (player.dir === "down" && player.y >= nextCenter.y) ||
          (player.dir === "up" && player.y <= nextCenter.y);
        if (crossed) {
          player.x = nextCenter.x;
          player.y = nextCenter.y;
          player.c = nextTile.c;
          player.r = nextTile.r;
          const nextAfter = this.neighborFor("player", nextTile.c, nextTile.r, player.dir);
          if (!nextAfter && !this.canTurnAt(nextTile.c, nextTile.r, player.desired)) {
            player.dir = null;
          }
        }
      }
    } else {
      const desired = player.desired;
      if (desired && this.canTurnAt(currentTile.c, currentTile.r, desired)) {
        player.dir = desired;
      }
    }

    if (player.dir) {
      player.anim += dt;
    }
    ({ c: player.c, r: player.r } = posToTile(player.x, player.y));

    if (this.time >= this.nextDrifterSpawnAt && this.drifters.length < 2) {
      this.spawnDrifter();
      this.nextDrifterSpawnAt = this.time + 25;
    }

    this.updateDrifters(dt);
    this.updatePredators(dt);
    this.updateSensing(dt);
    this.checkPickupsAndContact();
    this.cleanupEffects();
    this.checkClear();
  }

  neighborFor(mode, c, r, dirName) {
    const dir = DIRS[dirName];
    let nc = c + dir.dx;
    let nr = r + dir.dy;
    if (r === this.maze.wrapRow && (nc < 0 || nc >= COLS)) {
      nc = (nc + COLS) % COLS;
    }
    return { c: nc, r: nr };
  }

  canTurnAt(c, r, dirName) {
    if (!dirName || !DIRS[dirName]) return false;
    const n = this.neighborFor("player", c, r, dirName);
    return this.maze.isPlayerOpen(n.c, n.r);
  }

  spawnDrifter() {
    const center = tileCenter(17, 7);
    this.drifters.push({
      x: center.x,
      y: center.y,
      c: 17,
      r: 7,
      dir: choose(["left", "right"]),
      anim: 0,
      speed: 64,
      kind: "drifter",
    });
  }

  updateDrifters(dt) {
    for (const drifter of this.drifters) {
      this.moveWanderer(drifter, dt, true);
    }
  }

  moveWanderer(ent, dt, canUseWrap = false, mode = "player") {
    const speed = ent.speed || 64;
    const current = posToTile(ent.x, ent.y);
    const center = tileCenter(current.c, current.r);
    if (Math.abs(ent.x - center.x) < 0.6 && Math.abs(ent.y - center.y) < 0.6) {
      ent.x = center.x;
      ent.y = center.y;
      ent.c = current.c;
      ent.r = current.r;
      const options = this.maze
        .neighbors(current.c, current.r, mode)
        .map((n) => n.dir)
        .filter((d) => d !== OPP[ent.dir]);
      const all = this.maze.neighbors(current.c, current.r, mode).map((n) => n.dir);
      ent.dir = options.length ? choose(options) : all.length ? choose(all) : ent.dir;
    }
    if (!ent.dir) return;
    const dir = DIRS[ent.dir];
    ent.x += dir.dx * speed * dt;
    ent.y += dir.dy * speed * dt;
    if (canUseWrap && (ent.dir === "left" || ent.dir === "right")) ent.x = wrapX(ent.x);
    const next = this.neighborFor(mode, current.c, current.r, ent.dir);
    if ((mode === "player" ? this.maze.isPlayerOpen(next.c, next.r) : this.maze.isPredatorOpen(next.c, next.r)) === false) {
      ent.x = center.x;
      ent.y = center.y;
      ent.dir = null;
    }
    ent.anim += dt;
    ({ c: ent.c, r: ent.r } = posToTile(ent.x, ent.y));
  }

  updatePredators(dt) {
    for (const predator of this.predators) {
      if (predator.kind === "lanternjaw") this.updateLanternjaw(predator, dt);
      if (predator.kind === "gloamfin") this.updateGloamfin(predator, dt);
      if (predator.kind === "flarefish") this.updateFlarefish(predator, dt);
    }
  }

  predatorBaseOpen(predator, c, r) {
    return this.maze.isPredatorOpen(c, r);
  }

  updateLanternjaw(p, dt) {
    if (p.releaseAt > this.time) return;
    if (p.state === "release") {
      p.state = "wander";
      p.dir = "up";
    }
    const playerTile = posToTile(this.player.x, this.player.y);
    const pTile = posToTile(p.x, p.y);
    const g = this.brightness;
    const senseRange = 128 + 192 * g;
    const sees = this.tileVisibleToPredator(p, playerTile, senseRange, true);
    if (sees && !this.playerInInk()) {
      p.fix = { c: playerTile.c, r: playerTile.r };
      p.lastSeen = { c: playerTile.c, r: playerTile.r };
      p.state = "chase";
      p.lostUntil = 0;
    } else if (p.fix) {
      if (!p.lastSeen) p.lastSeen = { ...p.fix };
      if (!p.lostUntil) p.lostUntil = this.time + 2;
      if (this.time >= p.lostUntil) {
        p.fix = null;
        p.lastSeen = null;
        p.state = "wander";
        p.lostUntil = 0;
      } else {
        p.state = "linger";
      }
    }
    if (p.state === "wander") {
      p.speed = 64;
      this.moveAI(p, dt, "predator", false, false, false);
    } else {
      p.speed = 116;
      this.moveTowardTile(p, p.fix || p.lastSeen || playerTile, dt, "predator", true);
    }
    p.anim += dt;
    if (p.state === "wander") {
      p.anim += dt * 0.6;
    }
    if (p.fix && dist2(p.x, p.y, this.player.x, this.player.y) < 26 * 26) {
      this.loseLife();
    }
  }

  updateGloamfin(p, dt) {
    if (p.releaseAt > this.time) return;
    if (p.state === "release") {
      p.state = "wander";
      p.dir = "left";
      p.pingAt = this.time + 4;
    }
    const playerTile = posToTile(this.player.x, this.player.y);
    const pTile = posToTile(p.x, p.y);
    const hearing = dist2(p.x, p.y, this.player.x, this.player.y) <= (64 * 2.1) * (64 * 2.1);
    if (hearing) {
      p.fix = { c: playerTile.c, r: playerTile.r };
      p.state = "chase";
      if (!p.alertUntil) {
        this.alertPredator(p, COLORS.violet);
      }
      p.pingAt = this.time + 3;
    }

    if (p.fix) {
      p.state = "chase";
      const target = p.fix;
      const path = makePathDistances(this.maze, target, "predator");
      const key = `${pTile.c},${pTile.r}`;
      const best = this.maze.neighbors(pTile.c, pTile.r, "predator")
        .filter((n) => path.dist.has(`${n.c},${n.r}`))
        .sort((a, b) => path.dist.get(`${a.c},${a.r}`) - path.dist.get(`${b.c},${b.r}`))[0];
      if (best) {
        if (p.dir && best.dir !== p.dir && OPP[p.dir] !== best.dir) {
          p.cornerAt = this.time;
        }
        p.dir = best.dir;
      }
      const chaseSpeed = this.gloamfinSpeed();
      p.speed = chaseSpeed;
      if (this.time - (p.cornerAt || 0) > 2) {
        p.speed = 134;
      } else {
        const t = clamp((this.time - p.cornerAt) / 2, 0, 1);
        p.speed = lerp(115, 134, easeOut(t));
      }
      this.moveAI(p, dt, "predator", true, false, true);
      if (this.time >= p.pingAt && !hearing && this.time - p.lastPingAt >= 3) {
        this.emitPing(p, COLORS.violet);
        p.lastPingAt = this.time;
        p.pingAt = this.time + 4;
      }
      if (pTile.c === target.c && pTile.r === target.r && !this.playerInInk()) {
        p.state = "search";
        p.searchStartedAt = this.time;
        p.searchUntil = this.time + 1.2;
        p.searchAt = this.time + 5;
        p.forcedLostPing = false;
      }
      if (dist2(p.x, p.y, this.player.x, this.player.y) < 26 * 26) {
        this.loseLife();
      }
      return;
    }

    if (p.state === "search") {
      const searchTile = p.fix || p.lastSeen || playerTile;
      const path = makePathDistances(this.maze, searchTile, "predator");
      const options = this.maze.neighbors(pTile.c, pTile.r, "predator")
        .filter((n) => path.dist.has(`${n.c},${n.r}`))
        .sort((a, b) => path.dist.get(`${a.c},${a.r}`) - path.dist.get(`${b.c},${b.r}`));
      if (options[0]) p.dir = options[0].dir;
      p.speed = 116;
      this.moveAI(p, dt, "predator", true, false, true);
      if (!p.forcedLostPing && this.time >= p.searchUntil) {
        this.emitPing(p, COLORS.orange);
        p.forcedLostPing = true;
        p.lastPingAt = this.time;
        p.pingAt = this.time + 3;
        p.searchUntil = this.time + 0.6;
      }
      if (this.time >= p.searchAt) {
        p.fix = null;
        p.lastSeen = null;
        p.state = "wander";
        p.forcedLostPing = false;
        p.searchStartedAt = 0;
      }
      if (dist2(p.x, p.y, this.player.x, this.player.y) < 26 * 26) {
        this.loseLife();
      }
      return;
    }

    if (p.state === "linger") {
      const target = p.lastSeen || playerTile;
      this.moveTowardTile(p, target, dt, "predator", true);
      if (this.time >= p.lostUntil) {
        p.fix = null;
        p.lastSeen = null;
        p.state = "wander";
      }
      return;
    }

    p.speed = 116;
    this.moveAI(p, dt, "predator", true, false, true);
    if (this.time >= p.pingAt && !hearing && this.time - p.lastPingAt >= 3) {
      this.emitPing(p, COLORS.violet);
      p.lastPingAt = this.time;
      p.pingAt = this.time + 4;
    }
    if (dist2(p.x, p.y, this.player.x, this.player.y) < 26 * 26) {
      this.loseLife();
    }
  }

  gloamfinSpeed() {
    return 134;
  }

  updateFlarefish(p, dt) {
    if (p.releaseAt > this.time) return;
    if (p.state === "release") {
      p.state = "wander";
      p.dir = "right";
      p.nextFlareAt = this.time + 7;
    }

    const playerTile = posToTile(this.player.x, this.player.y);
    const pTile = posToTile(p.x, p.y);
    const g = this.brightness;
    const senseRange = 128 + 192 * g;
    const sees = this.tileVisibleToPredator(p, playerTile, senseRange, true) && !this.playerInInk();
    if (p.flareState === "idle" && this.time >= p.nextFlareAt && !p.fix) {
      p.flareState = "charge";
      p.flareChargeUntil = this.time + 0.5;
      p.flareEndAt = this.time + 1.5;
      this.audio.flare();
      this.activeFlare = {
        predator: p,
        startedAt: this.time,
        chargeUntil: p.flareChargeUntil,
        endAt: p.flareEndAt,
        revealed: false,
      };
    }

    if (p.flareState === "charge" && this.time >= p.flareChargeUntil) {
      p.flareState = "bloom";
    }

    if (p.flareState === "bloom") {
      if (this.distanceToPredatorPlayer(p) <= 192 && !this.playerInInk()) {
        p.fix = { c: playerTile.c, r: playerTile.r };
        p.state = "chase";
        this.alertPredator(p, COLORS.orange);
        p.flareState = "idle";
        p.nextFlareAt = this.time + 7;
        this.activeFlare = null;
      }
      if (this.time >= p.flareEndAt) {
        p.flareState = "idle";
        p.nextFlareAt = this.time + 7;
        this.activeFlare = null;
      }
    }

    if (sees && !p.fix) {
      p.fix = { c: playerTile.c, r: playerTile.r };
      p.state = "chase";
      this.alertPredator(p, COLORS.orange);
      p.flareState = "idle";
      p.nextFlareAt = this.time + 7;
      this.activeFlare = null;
    }

    if (p.fix) {
      p.state = "chase";
      this.moveTowardTile(p, p.fix, dt, "predator", true, 116);
      if (!sees && !this.playerInInk()) {
        p.lostUntil = p.lostUntil || this.time + 2;
        if (this.time >= p.lostUntil) {
          p.fix = null;
          p.lastSeen = null;
          p.state = "wander";
          p.lostUntil = 0;
          p.nextFlareAt = this.time + 7;
        }
      } else {
        p.lostUntil = 0;
      }
    } else {
      if (p.flareState === "idle") {
        p.speed = 116;
        this.moveAI(p, dt, "predator", true, false, true);
      }
    }

    if (dist2(p.x, p.y, this.player.x, this.player.y) < 26 * 26) {
      this.loseLife();
    }
  }

  distanceToPredatorPlayer(p) {
    return Math.sqrt(dist2(p.x, p.y, this.player.x, this.player.y));
  }

  alertPredator(predator, color) {
    predator.alertUntil = this.time + 0.5;
    this.alerts.push({
      x: predator.x,
      y: predator.y,
      color,
      startedAt: this.time,
      until: this.time + 0.5,
    });
  }

  emitPing(predator, color) {
    const origin = posToTile(predator.x, predator.y);
    const distances = makePathDistances(this.maze, origin, "predator");
    this.activeSonars.push({
      kind: predator.kind === "gloamfin" ? "gloamfin" : "enemy",
      color,
      startedAt: this.time,
      duration: 0.95,
      markDuration: 0,
      origin,
      dist: distances,
      range: 10,
      predator,
      alerted: new Set(),
    });
  }

  moveAI(ent, dt, mode, useWrap = true, allowReverse = true, preferPath = false) {
    const openFn = mode === "predator" ? this.maze.isPredatorOpen.bind(this.maze) : this.maze.isPlayerOpen.bind(this.maze);
    const current = posToTile(ent.x, ent.y);
    const center = tileCenter(current.c, current.r);
    if (Math.abs(ent.x - center.x) < 0.6 && Math.abs(ent.y - center.y) < 0.6) {
      ent.x = center.x;
      ent.y = center.y;
      ent.c = current.c;
      ent.r = current.r;
      if (preferPath && ent.fix) {
        const path = makePathDistances(this.maze, ent.fix, mode);
        const best = this.maze.neighbors(current.c, current.r, mode)
          .filter((n) => path.dist.has(`${n.c},${n.r}`))
          .sort((a, b) => path.dist.get(`${a.c},${a.r}`) - path.dist.get(`${b.c},${b.r}`))[0];
        if (best) ent.dir = best.dir;
      } else {
        const options = this.maze.neighbors(current.c, current.r, mode).map((n) => n.dir);
        if (options.length) {
          const filtered = allowReverse ? options : options.filter((d) => d !== OPP[ent.dir]);
          ent.dir = choose(filtered.length ? filtered : options);
        }
      }
    }
    if (!ent.dir) return;
    const dir = DIRS[ent.dir];
    ent.x += dir.dx * ent.speed * dt;
    ent.y += dir.dy * ent.speed * dt;
    if (useWrap && (ent.dir === "left" || ent.dir === "right")) ent.x = wrapX(ent.x);
    const next = this.neighborFor(mode, current.c, current.r, ent.dir);
    if (!openFn(next.c, next.r)) {
      ent.x = center.x;
      ent.y = center.y;
      ent.dir = null;
    }
    ({ c: ent.c, r: ent.r } = posToTile(ent.x, ent.y));
    ent.anim += dt;
  }

  moveTowardTile(ent, targetTile, dt, mode = "predator", useWrap = true, speedOverride = null) {
    const openFn = mode === "predator" ? this.maze.isPredatorOpen.bind(this.maze) : this.maze.isPlayerOpen.bind(this.maze);
    const current = posToTile(ent.x, ent.y);
    const center = tileCenter(current.c, current.r);
    const path = makePathDistances(this.maze, targetTile, mode);
    if (Math.abs(ent.x - center.x) < 0.6 && Math.abs(ent.y - center.y) < 0.6) {
      ent.x = center.x;
      ent.y = center.y;
      ent.c = current.c;
      ent.r = current.r;
      const best = this.maze.neighbors(current.c, current.r, mode)
        .filter((n) => path.dist.has(`${n.c},${n.r}`))
        .sort((a, b) => path.dist.get(`${a.c},${a.r}`) - path.dist.get(`${b.c},${b.r}`))[0];
      if (best) ent.dir = best.dir;
    }
    if (!ent.dir) return;
    ent.speed = speedOverride ?? ent.speed;
    const dir = DIRS[ent.dir];
    ent.x += dir.dx * ent.speed * dt;
    ent.y += dir.dy * ent.speed * dt;
    if (useWrap && (ent.dir === "left" || ent.dir === "right")) ent.x = wrapX(ent.x);
    const next = this.neighborFor(mode, current.c, current.r, ent.dir);
    if (!openFn(next.c, next.r)) {
      ent.x = center.x;
      ent.y = center.y;
      ent.dir = null;
    }
    ({ c: ent.c, r: ent.r } = posToTile(ent.x, ent.y));
    ent.anim += dt;
  }

  playerInInk() {
    return this.inkClouds.some((cloud) => this.time >= cloud.startedAt && this.time <= cloud.startedAt + cloud.duration);
  }

  tileVisibleToPredator(predator, targetTile, range, lineSight = true) {
    const pTile = posToTile(predator.x, predator.y);
    const d = Math.hypot(targetTile.c - pTile.c, targetTile.r - pTile.r) * TILE;
    if (d > range) return false;
    if (!lineSight) return true;
    return lineOfSight(this.maze, pTile, targetTile, "predator");
  }

  updateSensing(dt) {
    const playerTile = posToTile(this.player.x, this.player.y);
    const g = this.brightness;
    const hold = this.time < this.brightnessHoldUntil;
    if (!hold) {
      this.brightness = clamp(this.brightness * Math.pow(0.5, dt / 0.9), 0, 1);
    }

    // Light reveals nearby tiles and makes the lanternjaw/flarefish visible when it can reach them.
    const litRadius = 96 + 64 * this.brightness;
    const revealRadius = 192 + 128 * this.brightness;
    const tilesToCheck = new Set();
    const addTile = (c, r) => {
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
      tilesToCheck.add(tileId(c, r));
    };
    const maxReach = Math.ceil(revealRadius / TILE) + 1;
    for (let dr = -maxReach; dr <= maxReach; dr += 1) {
      for (let dc = -maxReach; dc <= maxReach; dc += 1) {
        const c = playerTile.c + dc;
        const r = playerTile.r + dr;
        if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
        const center = tileCenter(c, r);
        const d = Math.hypot(center.x - this.player.x, center.y - this.player.y);
        if (d <= revealRadius + 20) addTile(c, r);
      }
    }
    for (const id of tilesToCheck) {
      const c = id % COLS;
      const r = Math.floor(id / COLS);
      const center = tileCenter(c, r);
      const dist = Math.hypot(center.x - this.player.x, center.y - this.player.y);
      if (dist <= litRadius && lineOfSight(this.maze, playerTile, { c, r }, "player")) {
        this.revealed[id] = 1;
      }
    }

    // Player eating plankton.
    for (const id of [...this.plankton]) {
      const c = id % COLS;
      const r = Math.floor(id / COLS);
      const center = tileCenter(c, r);
      if (Math.hypot(center.x - this.player.x, center.y - this.player.y) < 10) {
        this.plankton.delete(id);
        this.revealed[id] = 1;
        this.score += 10;
        this.brightness = clamp(this.brightness + 0.34, 0, 1);
        this.brightnessHoldUntil = this.time + 1;
        this.audio.eat();
      }
    }

    // Active sonar pulse propagation.
    for (const pulse of this.activeSonars) {
      const age = this.time - pulse.startedAt;
      const t = age / pulse.duration;
      const reach = clamp(t, 0, 1) * pulse.range;
      for (const [k, d] of pulse.dist.dist.entries()) {
        if (d <= reach) {
          const [c, r] = k.split(",").map(Number);
          const id = tileId(c, r);
          if (pulse.kind === "player") {
            this.revealed[id] = 1;
          }
          if (pulse.markDuration > 0 && d <= pulse.range) {
            const predator = this.predatorAtTile(c, r);
            if (predator && predator.kind !== "lanternjaw" && predator.kind !== "drifter") {
              predator.markUntil = this.time + pulse.markDuration;
            }
            if (predator && predator.kind === "gloamfin" && !pulse.alerted.has(predator)) {
              predator.fix = { c: playerTile.c, r: playerTile.r };
              predator.state = "chase";
              predator.alertUntil = this.time + 0.5;
              pulse.alerted.add(predator);
            }
          }
          if (k === `${playerTile.c},${playerTile.r}` && pulse.predator && pulse.predator.kind === "gloamfin") {
            pulse.predator.fix = { c: playerTile.c, r: playerTile.r };
            pulse.predator.state = "chase";
            pulse.predator.alertUntil = this.time + 0.5;
          }
          if (k === `${playerTile.c},${playerTile.r}` && pulse.kind === "gloamfin" && pulse.predator) {
            pulse.predator.fix = { c: playerTile.c, r: playerTile.r };
            pulse.predator.state = "chase";
            pulse.predator.alertUntil = this.time + 0.5;
          }
        }
      }
    }
    this.activeSonars = this.activeSonars.filter((pulse) => this.time - pulse.startedAt < pulse.duration + 1.6);

    // Flare reveal.
    if (this.activeFlare) {
      const flare = this.activeFlare;
      const predator = flare.predator;
      const age = this.time - flare.startedAt;
      const radius = 192;
      if (age >= 0 && age <= 1.6) {
        const maxTiles = Math.ceil(radius / TILE) + 1;
        for (let dr = -maxTiles; dr <= maxTiles; dr += 1) {
          for (let dc = -maxTiles; dc <= maxTiles; dc += 1) {
            const c = predator.c + dc;
            const r = predator.r + dr;
            if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
            const center = tileCenter(c, r);
            const d = Math.hypot(center.x - predator.x, center.y - predator.y);
            if (d <= radius) this.revealed[tileId(c, r)] = 1;
          }
        }
      }
      if (this.time >= flare.endAt) this.activeFlare = null;
    }

    // Ink clouds keep their area visible only as a dark veil.
    this.inkClouds = this.inkClouds.filter((cloud) => this.time - cloud.startedAt < cloud.duration + 0.1);

    // Predator alerts follow the body for the visible burst.
    for (const predator of this.predators) {
      if (predator.alertUntil && this.time > predator.alertUntil) predator.alertUntil = 0;
      if (predator.markUntil && this.time > predator.markUntil) predator.markUntil = 0;
    }
  }

  predatorAtTile(c, r) {
    for (const p of [...this.predators, ...this.drifters]) {
      const t = posToTile(p.x, p.y);
      if (t.c === c && t.r === r) return p;
    }
    return null;
  }

  checkPickupsAndContact() {
    const pTile = posToTile(this.player.x, this.player.y);
    // Bonus drifter.
    for (let i = this.drifters.length - 1; i >= 0; i -= 1) {
      const d = this.drifters[i];
      if (Math.hypot(d.x - this.player.x, d.y - this.player.y) < 16) {
        this.score += 200;
        this.drifters.splice(i, 1);
        this.audio.eat();
        this.nextDrifterSpawnAt = this.time + 25;
      }
    }
    // Predator contact.
    for (const predator of this.predators) {
      if (predator.alertUntil && this.time <= predator.alertUntil) {
        continue;
      }
      if (Math.hypot(predator.x - this.player.x, predator.y - this.player.y) < 20) {
        this.loseLife();
        break;
      }
    }
  }

  cleanupEffects() {
    this.alerts = this.alerts.filter((a) => this.time < a.until);
    if (this.time >= this.flashUntil) {
      this.flashMessage = "";
    }
  }

  checkClear() {
    if (this.plankton.size === 0 && this.state === "play" && !this.pendingClear) {
      this.pendingClear = true;
      this.audio.descend();
      this.score += 500;
      this.clearUntil = this.time + 1.4;
      this.state = "clear";
    }
    if (this.state === "clear" && this.time >= this.clearUntil) {
      this.depth += 1;
      this.maze = createMaze();
      this.rewind();
      this.state = "dive";
      this.diveUntil = this.time + 1.2;
      this.pendingClear = false;
      this.audio.descend();
    }
  }

  update(dt) {
    if (!this.loadingDone) return;
    const step = Math.min(dt, 0.05);
    this.acc = (this.acc || 0) + step;
    while (this.acc >= STEP) {
      this.advanceState(STEP);
      this.acc -= STEP;
    }
  }

  render(now = this.time) {
    ctx.clearRect(0, 0, W, H);
    this.drawBackground();
    if (!this.loadingDone) {
      this.drawLoading();
      return;
    }

    if (this.state === "title") {
      this.drawTitle();
      return;
    }
    if (this.state === "howto") {
      this.drawGameBackdrop(true);
      this.drawHowTo();
      return;
    }
    if (this.state === "gameover") {
      this.drawGameBackdrop(false);
      this.drawGameOver();
      return;
    }

    this.drawGameBackdrop(false);
    this.drawTerrain();
    this.drawSonarEffects();
    this.drawInk();
    this.drawDrifters();
    this.drawPredators();
    this.drawPlayer();
    this.drawHUD();

    if (this.state === "pause") {
      this.drawPausePanel();
    }
    if (this.state === "dive") {
      this.drawDiveOverlay();
    }
    if (this.state === "clear") {
      this.drawClearOverlay();
    }
  }

  drawBackground() {
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, 100, W * 0.5, H * 0.42, 900);
    grad.addColorStop(0, "#08101b");
    grad.addColorStop(1, COLORS.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  drawLoading() {
    ctx.fillStyle = COLORS.text;
    ctx.font = "700 28px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText("LOADING FATHOM", W / 2, H / 2 - 20);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 16px ui-monospace, monospace";
    ctx.fillText(`ASSETS ${Math.round(this.loadingProgress * 100)}%`, W / 2, H / 2 + 12);
  }

  drawTitle() {
    this.drawMazeBackdrop();
    ctx.fillStyle = "rgba(3, 6, 12, 0.82)";
    ctx.fillRect(0, 0, W, H);
    this.drawFaintMaze();
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "700 96px ui-monospace, monospace";
    ctx.shadowColor = "rgba(70, 240, 224, 0.55)";
    ctx.shadowBlur = 20;
    ctx.fillText("FATHOM", W / 2, 257);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 24px ui-monospace, monospace";
    ctx.fillText("HUNT IN THE DARK", W / 2, 305);
    this.drawMenuItems([
      { label: "DIVE", active: this.menuIndex === 0 },
      { label: "HOW TO PLAY", active: this.menuIndex === 1 },
    ], W / 2, 408);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 14px ui-monospace, monospace";
    ctx.fillText("ARROWS / W-S MOVE   ENTER SELECT   M MUTE", W / 2, 680);
  }

  drawHowTo() {
    this.drawPanel(235, 92, 810, 536);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "700 42px ui-monospace, monospace";
    ctx.fillText("HOW TO PLAY", W / 2, 156);
    ctx.fillStyle = COLORS.text;
    ctx.font = "500 21px ui-monospace, monospace";
    const lines = [
      "Move with arrows or WASD.",
      "Space emits sonar. Shift drops ink. Esc or P pauses.",
      "Sonar reveals the maze through corridors and can mark predators.",
      "Ink blinds the Lanternjaw and Flarefish, but not the Gloamfin.",
      "Eat plankton to score and grow brighter. Clear a trench to descend.",
      "The Lanternjaw hunts your light, the Gloamfin hunts your sound,",
      "and the Flarefish hunts in its own flare.",
    ];
    let y = 225;
    for (const line of lines) {
      ctx.fillText(line, W / 2, y);
      y += 36;
    }
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 15px ui-monospace, monospace";
    ctx.fillText("ESC OR ENTER TO RETURN", W / 2, 589);
  }

  drawGameOver() {
    this.drawPanel(360, 172, 560, 380);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 17px ui-monospace, monospace";
    ctx.fillText("LOST IN THE DARK", W / 2, 225);
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "700 52px ui-monospace, monospace";
    ctx.fillText("GAME OVER", W / 2, 286);
    ctx.fillStyle = COLORS.text;
    ctx.font = "500 30px ui-monospace, monospace";
    ctx.fillText(`SCORE ${String(this.score).padStart(5, "0")}`, W / 2, 340);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 18px ui-monospace, monospace";
    ctx.fillText(`REACHED DEPTH ${this.depth}`, W / 2, 378);
    this.drawMenuItems([
      { label: "PLAY AGAIN", active: this.gameOverIndex === 0 },
      { label: "MENU", active: this.gameOverIndex === 1 },
    ], W / 2, 426);
  }

  drawPausePanel() {
    this.drawPanel(380, 188, 520, 324);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "700 38px ui-monospace, monospace";
    ctx.fillText("PAUSED", W / 2, 246);
    this.drawMenuItems([
      { label: "RESUME", active: this.pauseIndex === 0 },
      { label: "RESTART", active: this.pauseIndex === 1 },
      { label: "QUIT TO MENU", active: this.pauseIndex === 2 },
    ], W / 2, 305);
  }

  drawDiveOverlay() {
    const remain = Math.max(0, Math.ceil(this.diveUntil - this.time));
    ctx.fillStyle = "rgba(3, 6, 12, 0.35)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.cyan;
    ctx.shadowColor = "rgba(70, 240, 224, 0.6)";
    ctx.shadowBlur = 18;
    ctx.font = "700 56px ui-monospace, monospace";
    ctx.fillText("DIVE", W / 2, 360);
    ctx.shadowBlur = 0;
    ctx.font = "500 24px ui-monospace, monospace";
    ctx.fillStyle = COLORS.text;
    ctx.fillText(String(remain), W / 2, 404);
  }

  drawClearOverlay() {
    ctx.fillStyle = "rgba(3, 6, 12, 0.38)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "700 38px ui-monospace, monospace";
    ctx.fillText(`DEPTH ${this.depth} CLEARED`, W / 2, 360);
  }

  drawPanel(x, y, w, h) {
    ctx.fillStyle = "rgba(8, 14, 24, 0.92)";
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(36,80,107,0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  drawMenuItems(items, cx, y) {
    ctx.font = "500 28px ui-monospace, monospace";
    ctx.textAlign = "center";
    let offset = 0;
    for (const item of items) {
      const active = item.active;
      ctx.fillStyle = active ? COLORS.text : COLORS.muted;
      ctx.shadowBlur = active ? 12 : 0;
      ctx.shadowColor = active ? "rgba(230, 237, 243, 0.28)" : "transparent";
      ctx.fillText(item.label, cx, y + offset);
      if (active) {
        ctx.fillStyle = COLORS.text;
        ctx.fillText("▶", cx - 168, y + offset);
        ctx.fillText("◀", cx + 168, y + offset);
      }
      ctx.shadowBlur = 0;
      offset += 50;
    }
  }

  drawMazeBackdrop() {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const type = this.maze.tileType(c, r, "player");
        const img = this.assets.trench[type === "wall" ? this.wallFrame(c, r) : type === "gate" ? FRAME.gate : FRAME.floor];
        const p = tileCenter(c, r);
        ctx.globalAlpha = 0.28;
        ctx.drawImage(img, p.x - 16, p.y - 16, 32, 32);
        ctx.globalAlpha = 1;
      }
    }
  }

  drawFaintMaze() {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const type = this.maze.tileType(c, r, "player");
        const p = tileCenter(c, r);
        ctx.globalAlpha = 0.16;
        if (type === "wall") {
          ctx.drawImage(this.assets.trench[this.wallFrame(c, r)], p.x - 16, p.y - 16, 32, 32);
        } else if (type === "gate") {
          ctx.drawImage(this.assets.trench[FRAME.gate], p.x - 16, p.y - 16, 32, 32);
        } else {
          ctx.drawImage(this.assets.trench[FRAME.floor], p.x - 16, p.y - 16, 32, 32);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  wallFrame(c, r) {
    let bits = 0;
    const checks = [
      [0, -1, 1],
      [1, 0, 2],
      [0, 1, 4],
      [-1, 0, 8],
    ];
    for (const [dx, dy, bit] of checks) {
      const nc = c + dx;
      const nr = r + dy;
      if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS) {
        if (!this.maze.isPlayerOpen(nc, nr)) bits |= bit;
      } else {
        bits |= bit;
      }
    }
    return bits;
  }

  drawTerrain() {
    const playerVision = 192 + 128 * this.brightness;
    const playerLight = 96 + 64 * this.brightness;
    const flare = this.activeFlare ? this.activeFlare.predator : null;
    const flareRadius = flare ? 192 : 0;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const center = tileCenter(c, r);
        const inPlayerVision = Math.hypot(center.x - this.player.x, center.y - this.player.y) <= playerVision;
        const inFlare = flare ? Math.hypot(center.x - flare.x, center.y - flare.y) <= flareRadius : false;
        if (!inPlayerVision && !inFlare) continue;
        const revealed = this.revealed[tileId(c, r)];
        const type = this.maze.tileType(c, r, "player");
        if (!revealed && !inFlare) {
          ctx.drawImage(this.assets.trench[FRAME.fog], center.x - 16, center.y - 16, 32, 32);
        } else {
          let alpha = 1;
          if (!inFlare) {
            alpha = Math.hypot(center.x - this.player.x, center.y - this.player.y) <= playerLight && lineOfSight(this.maze, posToTile(this.player.x, this.player.y), { c, r }, "player") ? 1 : 0.46;
          }
          ctx.globalAlpha = alpha;
          if (type === "wall") {
            ctx.drawImage(this.assets.trench[this.wallFrame(c, r)], center.x - 16, center.y - 16, 32, 32);
          } else if (type === "gate") {
            ctx.drawImage(this.assets.trench[FRAME.gate], center.x - 16, center.y - 16, 32, 32);
          } else if (type === "den") {
            ctx.drawImage(this.assets.trench[inFlare ? FRAME.floor : FRAME.fog], center.x - 16, center.y - 16, 32, 32);
          } else {
            ctx.drawImage(this.assets.trench[FRAME.floor], center.x - 16, center.y - 16, 32, 32);
          }
          ctx.globalAlpha = 1;
        }
        if (this.plankton.has(tileId(c, r)) && (revealed || inFlare)) {
          const plankAlpha = inFlare ? 0.95 : Math.hypot(center.x - this.player.x, center.y - this.player.y) <= playerLight ? 0.95 : 0.22;
          drawPlankton(ctx, center.x, center.y, COLORS.plankton, plankAlpha);
        }
      }
    }
    this.drawVisionGlow();
  }

  drawVisionGlow() {
    const g = this.brightness;
    const center = { x: this.player.x, y: this.player.y };
    const grad = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, 210 + 120 * g);
    grad.addColorStop(0, "rgba(70, 240, 224, 0.16)");
    grad.addColorStop(0.55, "rgba(70, 240, 224, 0.08)");
    grad.addColorStop(1, "rgba(3,6,12,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 210 + 120 * g, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSonarEffects() {
    for (const pulse of this.activeSonars) {
      const age = this.time - pulse.startedAt;
      const t = clamp(age / pulse.duration, 0, 1);
      const progress = t * pulse.range;
      const color = pulse.color;
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const key = `${c},${r}`;
          const d = pulse.dist.dist.get(key);
          if (d === undefined) continue;
          const ahead = d - progress;
          if (ahead < -0.55 || ahead > 0.9) continue;
          const center = tileCenter(c, r);
          const parent = pulse.dist.parent.get(key);
          const dir = parent ? directionFromTiles(parent, { c, r }) : null;
          const alpha = clamp(1 - Math.abs(ahead) / 0.95, 0, 1);
          drawWaveTile(ctx, center.x, center.y, color, alpha, dir, pulse.kind === "player");
        }
      }
    }

    for (const alert of this.alerts) {
      const age = this.time - alert.startedAt;
      const t = clamp(age / 0.5, 0, 1);
      const radius = lerp(12, 52, easeOut(t));
      const alpha = 1 - t;
      drawFlashBurst(ctx, alert.x, alert.y, alert.color, radius, alpha);
    }
  }

  drawInk() {
    for (const cloud of this.inkClouds) {
      const age = this.time - cloud.startedAt;
      const fade = age / cloud.duration;
      const alpha = 0.55 * (1 - clamp(fade, 0, 1));
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      const grad = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.radius);
      grad.addColorStop(0, `rgba(11, 10, 31, ${alpha})`);
      grad.addColorStop(1, "rgba(11, 10, 31, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawDrifters() {
    const flare = this.activeFlare ? this.activeFlare.predator : null;
    for (const d of this.drifters) {
      const inVision =
        Math.hypot(d.x - this.player.x, d.y - this.player.y) <= 192 + 128 * this.brightness ||
        (flare && Math.hypot(d.x - flare.x, d.y - flare.y) <= 192);
      if (!inVision) continue;
      const inFlare = flare && Math.hypot(d.x - flare.x, d.y - flare.y) <= 192;
      const lit = inFlare || lineOfSight(this.maze, posToTile(this.player.x, this.player.y), posToTile(d.x, d.y), "player");
      if (lit) {
        const frame = Math.floor(d.anim * 8) % 8;
        ctx.globalAlpha = inFlare ? 1 : 0.92;
        ctx.drawImage(this.assets.drifter[frame], d.x - 16, d.y - 16, 32, 32);
        ctx.globalAlpha = 1;
      }
      drawAmberGlow(ctx, d.x, d.y, 1.0);
    }
  }

  drawPredators() {
    const flare = this.activeFlare ? this.activeFlare.predator : null;
    for (const p of this.predators) {
      const inVision =
        Math.hypot(p.x - this.player.x, p.y - this.player.y) <= 192 + 128 * this.brightness ||
        (flare && Math.hypot(p.x - flare.x, p.y - flare.y) <= 192);
      const inFlare = flare ? Math.hypot(p.x - flare.x, p.y - flare.y) <= 192 : false;
      const lit = inVision && lineOfSight(this.maze, posToTile(this.player.x, this.player.y), posToTile(p.x, p.y), "player");
      const alert = p.alertUntil && this.time <= p.alertUntil;
      let shouldDraw = lit || alert || inFlare;
      if (p.kind === "lanternjaw") shouldDraw = lit || alert || inFlare;
      if (p.kind === "gloamfin" || p.kind === "flarefish") shouldDraw = lit || alert || inFlare || p.markUntil;
      if (!shouldDraw) {
        if (p.kind === "lanternjaw") {
          if (inVision) {
            drawAmberGlow(ctx, p.x, p.y, 1.0);
          }
        }
        continue;
      }
      const frame = this.predatorFrame(p);
      ctx.globalAlpha = alert ? 1 : 0.92;
      ctx.drawImage(frame, p.x - 16, p.y - 16, 32, 32);
      ctx.globalAlpha = 1;
      if (p.kind === "lanternjaw") {
        drawAmberGlow(ctx, p.x, p.y, 1.0);
      }
      if (p.kind === "flarefish" && p.flareState !== "idle") {
        this.drawFlareBloom(p);
      }
      if (alert) {
        drawPredatorAura(ctx, p.x, p.y, p.kind === "gloamfin" ? COLORS.violet : COLORS.orange);
      }
    }
  }

  predatorFrame(p) {
    const dirIndex = (() => {
      if (p.dir === "down") return 0;
      if (p.dir === "up") return 1;
      if (p.dir === "left") return 2;
      return 3;
    })();
    if (p.kind === "lanternjaw") {
      if (p.state === "wander" || p.state === "release") {
        return this.assets.lanternjaw[8 + (Math.floor(p.anim * 8) % 8)];
      }
      return this.assets.lanternjaw[dirIndex * 2 + (Math.floor(p.anim * 8) % 2)];
    }
    if (p.kind === "gloamfin") {
      return this.assets.gloamfin[dirIndex * 2 + (Math.floor(p.anim * 8) % 2)];
    }
    return this.assets.flarefish[dirIndex * 2 + (Math.floor(p.anim * 8) % 2)];
  }

  drawFlareBloom(p) {
    const age = this.time - (p.flareChargeUntil - 0.5);
    let frame = 0;
    if (age < 0.5) frame = Math.min(2, Math.floor(age / 0.166));
    else if (age < 1.5) frame = 3 + Math.min(2, Math.floor((age - 0.5) / 0.333));
    else frame = 6 + Math.min(1, Math.floor((age - 1.5) / 0.25));
    const img = this.assets.flareBloom[Math.max(0, Math.min(7, frame))];
    const scale = frame <= 2 ? 1.25 : frame <= 5 ? 3 : 1.7;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.9;
    ctx.drawImage(img, p.x - 64 * scale, p.y - 64 * scale, 128 * scale, 128 * scale);
    ctx.restore();
  }

  drawPlayer() {
    const p = this.player;
    const frame = this.playerFrame();
    ctx.globalAlpha = 1;
    drawPlayerGlow(ctx, p.x, p.y, this.brightness);
    ctx.drawImage(frame, p.x - 16, p.y - 16, 32, 32);
  }

  playerFrame() {
    const dir = this.player.dir || this.player.desired || "up";
    const pair = { down: 0, up: 2, left: 4, right: 6 }[dir];
    const moving = !!this.player.dir;
    const mouth = moving ? Math.floor(this.player.anim * 8) % 2 : 0;
    return this.assets.glimmerfin[pair + mouth];
  }

  drawHUD() {
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.text;
    ctx.font = "700 46px ui-monospace, monospace";
    ctx.fillText(String(this.score).padStart(5, "0"), 40, 58);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 20px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.fillText(this.modeLabel, W - 40, 44);
    this.drawLives();
    this.drawGauges();
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`DEPTH ${this.depth}`, W - 40, 694);
    ctx.fillStyle = this.audio.isMuted() ? COLORS.orange : COLORS.text;
    ctx.textAlign = "center";
    ctx.font = "500 14px ui-monospace, monospace";
    ctx.fillText(this.audio.isMuted() ? "MUTED" : "SOUND ON", W / 2, 708);
  }

  drawLives() {
    const y = 689;
    let x = 40;
    for (let i = 0; i < this.lives; i += 1) {
      ctx.drawImage(this.assets.glimmerfin[6], x, y - 12, 24, 24);
      x += 30;
    }
  }

  drawGauges() {
    const sonarRatio = clamp(1 - (this.sonarReadyAt - this.time) / 1.5, 0, 1);
    const inkRatio = clamp(1 - (this.inkReadyAt - this.time) / 8, 0, 1);
    drawGauge(ctx, 530, 676, 92, 8, sonarRatio, COLORS.sonar, "SONAR");
    drawGauge(ctx, 698, 676, 92, 8, inkRatio, "#a39cff", "INK");
  }

  drawGameBackdrop(clear) {
    this.drawMazeBackdrop();
    ctx.fillStyle = "rgba(3, 6, 12, 0.70)";
    ctx.fillRect(0, 0, W, H);
    if (clear) {
      this.drawFaintMaze();
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGauge(ctx, x, y, w, h, ratio, color, label) {
  ctx.fillStyle = "rgba(138, 148, 166, 0.18)";
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w * ratio, h, 4);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.stroke();
  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.muted;
  ctx.font = "500 15px ui-monospace, monospace";
  ctx.fillText(label, x - 12, y + h + 2);
}

function drawPlankton(ctx, x, y, color, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = hexToRgba(color, alpha);
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAmberGlow(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(x, y, 0, x, y, 18 * scale);
  grad.addColorStop(0, "rgba(255, 209, 102, 0.95)");
  grad.addColorStop(0.3, "rgba(255, 209, 102, 0.55)");
  grad.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, 18 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayerGlow(ctx, x, y, g) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const light = 96 + 64 * g;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, light * 1.15);
  grad.addColorStop(0, "rgba(70, 240, 224, 0.45)");
  grad.addColorStop(0.35, "rgba(70, 240, 224, 0.18)");
  grad.addColorStop(1, "rgba(70, 240, 224, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, light * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWaveTile(ctx, x, y, color, alpha, dir, origin = false) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = hexToRgba(color, 0.22 + alpha * 0.78);
  ctx.fillStyle = hexToRgba(color, 0.08 + alpha * 0.16);
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.shadowColor = hexToRgba(color, 0.45);
  ctx.shadowBlur = 14;
  ctx.beginPath();
  if (!dir) {
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const x1 = x + (dir === "left" ? 7 : dir === "right" ? -7 : 0);
    const y1 = y + (dir === "up" ? 7 : dir === "down" ? -7 : 0);
    const x2 = x + (dir === "left" ? -8 : dir === "right" ? 8 : 0);
    const y2 = y + (dir === "up" ? -8 : dir === "down" ? 8 : 0);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (origin) {
    ctx.beginPath();
    ctx.arc(x, y, 8.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFlashBurst(ctx, x, y, color, radius, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, hexToRgba(color, 0.95 * alpha));
  grad.addColorStop(0.22, hexToRgba(color, 0.45 * alpha));
  grad.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPredatorAura(ctx, x, y, color) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(x, y, 4, x, y, 34);
  grad.addColorStop(0, hexToRgba(color, 0.55));
  grad.addColorStop(0.35, hexToRgba(color, 0.25));
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function directionFromTiles(a, b) {
  const dx = b.c - a.c;
  const dy = b.r - a.r;
  if (dx === 1 || dx < -1) return "right";
  if (dx === -1 || dx > 1) return "left";
  if (dy === 1) return "down";
  if (dy === -1) return "up";
  return null;
}

function hexToRgba(hex, alpha) {
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const loadingPromise = loadAssets();
let game = null;

loadingPromise.then((assets) => {
  game = new Game(assets);
  game.loadingDone = true;
  game.state = "title";
  game.menuIndex = 0;
  window.__fathom = game;
  game.render();
});

function loop(now) {
  if (game) {
    game.update((now - (loop.last || now)) / 1000);
    game.render(now / 1000);
  }
  loop.last = now;
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
