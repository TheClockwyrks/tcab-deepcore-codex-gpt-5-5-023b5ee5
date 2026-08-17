import "./styles.css";
import { ParticleCanvasPlayer } from "@test-cabinet/particle-runtime/canvas";

const STAGE_W = 1280, STAGE_H = 720, HUD_H = 56, VIEW_H = 664, TILE = 80, COLS = 32, DT = 1 / 60;
const P = {
  void: "#05070a", sky: "#1b2536", camp: "#2c2620", tunnel: "#0a0d12", lip: "#171b22",
  text: "#e8eef5", sub: "#93a2b2", faint: "#5d6b7a", panel: "#141a20",
  fuel: "#ffcf4a", hull: "#46d6e6", cargo: "#c48a52", credits: "#ffd23a", danger: "#ff5a52",
  grid: "#ffffff14", lava: "#ff5220", core: "#ff6a2a", gas: "#9ad24a",
};
const ORES = {
  Ferron: [28, 10, 20, 0, 0.9], Marlite: [46, 14, 200, 0, 0.8], Cuprite: [65, 18, 475, 50, 0.85],
  Argenite: [150, 24, 900, 400, 0.85], Cobaltine: [240, 31, 1225, 700, 0.8], Voltite: [380, 39, 1525, 950, 0.8],
  Halcite: [560, 48, 1800, 1250, 0.65], Pyronium: [820, 58, 2175, 1600, 0.75],
  Cindrite: [1250, 70, 2350, 1900, 0.5], Adamite: [1900, 84, 2425, 2000, 0.18],
  Verdite: [450, 48, 900, 630, 0.035], Roselite: [1140, 78, 1525, 1200, 0.03], Aurite: [2460, 116, 2250, 1900, 0.03],
};
const UPG = {
  fuel: [100, 175, 275, 400, 550], cargo: [15, 25, 40, 70, 120], hull: [100, 150, 220, 320, 450],
  drill: [1, 1.5, 2.5, 3.5, 5], lift: [350, 1100, 2850, 7400, 12700],
  climb: [950, 1010, 1080, 1150, 1230], accel: [1200, 1270, 1350, 1440, 1540],
  radiator: [0, .25, .45, .65, .8], scanner: [0, 10, 32], price: [0, 300, 750, 1900, 4100],
};
const ITEMS = {
  "dynamite": ["Dynamite", 300], "plastic-explosives": ["Plastic Explosives", 1000],
  "quantum-teleporter": ["Quantum Teleporter", 1500], "matter-transmitter": ["Matter Transmitter", 8000],
  "nanobots": ["Regenerative Nanobots", 4000], "emergency-fuel": ["Emergency Fuel", 2000],
};
const ROCKET = [
  ["hull-frame", "Hull Frame", 4000, null], ["fuel-cells", "Fuel Cells", 7500, null],
  ["guidance", "Guidance Unit", 3000, "resonite"], ["thruster", "Thruster Assembly", 6000, "cryenite"],
  ["ignition", "Ignition Core", 5000, "coreSample"],
];
const BUILDINGS = [
  ["fuel-depot", 260], ["ore-market", 470], ["save-pad", 680], ["upgrade-shop", 890], ["supply-depot", 1100], ["launch-pad", 1310],
].map(([id, x]) => ({ id, x, y: 0, w: id === "launch-pad" ? 220 : 160, h: id === "launch-pad" ? 220 : 80 }));

const canvas = document.getElementById("game"), ctx = canvas.getContext("2d");
const fxCanvas = document.getElementById("fx"), fxCtx = fxCanvas.getContext("2d");
ctx.imageSmoothingEnabled = false;
fxCtx.imageSmoothingEnabled = false;
const imgUrls = import.meta.glob("../assets/**/*.png", { eager: true, query: "?url", import: "default" });
const jsonUrls = import.meta.glob("../assets/fx/*.json", { eager: true, query: "?url", import: "default" });
const audioUrls = import.meta.glob("../assets/audio/*.wav", { eager: true, query: "?url", import: "default" });
const images = {}, fxSystems = {}, audioBuffers = {};
for (const [k, u] of Object.entries(imgUrls)) {
  const img = new Image();
  img.src = u;
  images[k.replace("../assets/", "").replace(".png", "")] = img;
}

class Rng {
  constructor(seed = 1) { this.s = seed >>> 0 || 1; }
  next() { this.s = (1664525 * this.s + 1013904223) >>> 0; return this.s / 4294967296; }
  int(a, b) { return Math.floor(a + this.next() * (b - a + 1)); }
  pick(a) { return a[this.int(0, a.length - 1)]; }
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function bandFor(row, coreRow) {
  if (row <= 0) return "surface";
  const q = coreRow / 4;
  return row < q ? "topsoil" : row < q * 2 ? "rockbed" : row < q * 3 ? "deepstone" : row < coreRow ? "coreshell" : "core";
}
function hpFor(row, coreRow) { return { topsoil: 4, rockbed: 8, deepstone: 12, coreshell: 16 }[bandFor(row, coreRow)] || null; }
function oreAt(depth, rng, coreRow) {
  const scale = (coreRow * 5) / 2500, d = depth / scale;
  let choices = [];
  for (const [name, [, , peak, min, amp]] of Object.entries(ORES)) {
    if (d < min) continue;
    let f = d <= peak ? (d - min) / Math.max(1, peak - min) : Math.max(0, 1 - (d - peak) / 900);
    if (f > 0) choices.push([name, f * amp]);
  }
  const sum = choices.reduce((a, c) => a + c[1], 0);
  let r = rng.next() * sum;
  for (const c of choices) { r -= c[1]; if (r <= 0) return c[0]; }
  return "Ferron";
}
function tile(kind, row, coreRow, extra = {}) {
  const h = ["rock", "ore", "material", "gas", "lava"].includes(kind) ? hpFor(row, coreRow) : null;
  return { kind, ore: null, material: null, health: h, maxHealth: h, ...extra };
}

class Game {
  constructor() {
    this.seed = 12345; this.rng = new Rng(this.seed); this.keys = new Set(); this.autoStep = true; this.acc = 0;
    this.screen = "title"; this.panel = null; this.menu = 0; this.modePick = "standard"; this.muted = false; this.debug = false;
    this.hasSave = !!localStorage.getItem("deepcore-save"); this.effects = []; this.note = ""; this.noteT = 0; this.summary = null;
  }
  reset(opts = {}) {
    this.seed = opts.seed ?? 12345; this.rng = new Rng(this.seed); this.screen = "title"; this.panel = null; this.menu = 0;
    this.autoStep = false; this.summary = null; this.hasSave = !!localStorage.getItem("deepcore-save");
  }
  start(mode = "standard", size = "standard") {
    this.mode = mode; this.worldSize = size; this.scale = size === "quick" ? .5 : size === "marathon" ? 2 : 1;
    this.coreRow = Math.round(500 * this.scale); this.rows = this.coreRow + 1; this.worldH = this.rows * TILE;
    this.rng = new Rng(this.seed); this.makeWorld();
    this.tiers = { fuel: 1, drill: 1, cargo: 1, hull: 1, jetpack: 1, radiator: 1, scanner: 1 };
    this.credits = 0; this.creditsEarned = 0; this.cargo = {}; this.satchel = { resonite: 0, cryenite: 0, coreSample: false };
    this.items = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0])); this.rocket = [];
    this.miner = { x: 15.5 * TILE, y: 0, vx: 0, vy: 0, w: 56, h: 72, facing: "east", grounded: false, state: "idle", fuel: 100, hull: 100, hurt: 0, drilling: null, anim: 0 };
    this.camera = { x: 640, y: -180 }; this.simTime = 0; this.deepest = 0; this.coreTimer = null; this.coreGround = null; this.deathCause = null;
    this.screen = "in-mine"; this.panel = null; this.menu = 0; this.note = "NEW EXPEDITION"; this.noteT = 2; this.saveSnapshot = null;
  }
  makeWorld() {
    this.grid = Array.from({ length: this.rows }, (_, r) => Array.from({ length: COLS }, (_, c) => {
      if (c === 0 || c === COLS - 1 || r === this.coreRow) return tile(r === this.coreRow && c === 15 ? "core" : "bedrock", r, this.coreRow);
      if (r === 0) return tile("tunnel", r, this.coreRow);
      return tile("rock", r, this.coreRow);
    }));
    for (let r = 1; r < this.coreRow; r++) for (let c = 1; c < COLS - 1; c++) {
      const b = bandFor(r, this.coreRow), depth = r * 5;
      if (r > 3 && this.rng.next() < .145) this.grid[r][c] = tile("ore", r, this.coreRow, { ore: oreAt(depth, this.rng, this.coreRow) });
      if (b !== "topsoil" && this.rng.next() < .018 + r / this.coreRow * .035) this.grid[r][c] = tile("stone", r, this.coreRow);
      if (["rockbed", "deepstone", "coreshell"].includes(b) && this.rng.next() < .006 + r / this.coreRow * .012) this.grid[r][c] = tile("gas", r, this.coreRow);
      if (["deepstone", "coreshell"].includes(b) && this.rng.next() < .012 + r / this.coreRow * .025) this.grid[r][c] = tile("lava", r, this.coreRow);
    }
    this.materials = {};
    this.placeMaterial("resonite", Math.floor(this.coreRow * .29), Math.floor(this.coreRow * .48));
    this.placeMaterial("cryenite", Math.floor(this.coreRow * .54), Math.floor(this.coreRow * .73));
    for (let r = 1; r < this.coreRow; r++) this.grid[r][15] = tile("rock", r, this.coreRow);
    this.grid[1][15] = tile("tunnel", 1, this.coreRow);
    this.grid[this.coreRow][15] = tile("core", this.coreRow, this.coreRow);
  }
  placeMaterial(material, a, b) {
    const r = this.rng.int(a, b), c = this.rng.int(3, 28);
    this.grid[r][c] = tile("material", r, this.coreRow, { material });
    this.materials[material] = { col: c, row: r };
  }
  maxFuel() { return UPG.fuel[this.tiers.fuel - 1]; }
  maxHull() { return UPG.hull[this.tiers.hull - 1]; }
  cargoCap() { return UPG.cargo[this.tiers.cargo - 1]; }
  liftLimit() { return UPG.lift[this.tiers.jetpack - 1]; }
  loadKg() { return Object.entries(this.cargo).reduce((a, [o, n]) => a + (ORES[o]?.[1] || 0) * n, 0); }
  slots() { return Object.values(this.cargo).reduce((a, n) => a + n, 0); }
  tAt(c, r) { if (r < 0) return tile("tunnel", r, this.coreRow); if (r >= this.rows || c < 0 || c >= COLS) return tile("bedrock", r, this.coreRow); return this.grid[r][c]; }
  solid(c, r) { return ["rock", "ore", "material", "gas", "stone", "bedrock", "core"].includes(this.tAt(c, r).kind); }
  minable(t) { return ["rock", "ore", "material", "gas", "lava", "core"].includes(t.kind); }
  cellOf(x, y) { return { col: clamp(Math.floor((x + this.miner.w / 2) / TILE), 0, COLS - 1), row: Math.max(0, Math.floor((y + this.miner.h / 2) / TILE)) }; }
  step(n = 1) { if (!Number.isInteger(n) || n < 0) throw new Error("step(ticks) needs a non-negative integer"); this.autoStep = false; for (let i = 0; i < n; i++) this.tick(); }
  tick() {
    if (this.screen !== "in-mine" || this.panel || this.screen === "paused") return;
    const m = this.miner; this.simTime += DT; if (this.noteT > 0) this.noteT -= DT; m.anim += DT;
    if (this.coreTimer !== null) { this.coreTimer -= DT; if (this.coreTimer <= 0) this.coreBoom(); }
    const underground = m.y > 72;
    if (underground) m.fuel = Math.max(0, m.fuel - .4 * DT);
    if (m.fuel <= 0 && underground) return this.die("fuel-out");
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft"), right = this.keys.has("KeyD") || this.keys.has("ArrowRight");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown"), thrust = (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.keys.has("Space")) && m.fuel > 0;
    const feetRow = Math.floor((m.y + m.h + 2) / TILE), col = Math.floor((m.x + m.w / 2) / TILE);
    m.grounded = this.solid(col, feetRow) && m.vy >= 0 && m.y + m.h <= feetRow * TILE + 8;
    if (m.grounded) { if (m.vy > 720) this.impact(m.vy); m.vy = Math.min(0, m.vy); m.y = feetRow * TILE - m.h; }
    if (m.drilling) this.drillTick(); else if (m.grounded && down) this.startDrill("down"); else if (m.grounded && (left || right)) {
      m.facing = left ? "west" : "east"; const edge = left ? Math.floor(m.x / TILE) : Math.floor((m.x + m.w) / TILE);
      const tx = left ? edge : edge, side = left ? Math.floor((m.x - 1) / TILE) : Math.floor((m.x + m.w + 1) / TILE);
      if (Math.abs((left ? m.x : m.x + m.w) - tx * TILE) < 8 && this.minable(this.tAt(side, Math.floor((m.y + m.h / 2) / TILE)))) this.startDrill(left ? "left" : "right");
    }
    if (!m.drilling) {
      m.vx = (right ? 250 : 0) - (left ? 250 : 0);
      if (m.vx) m.facing = m.vx > 0 ? "east" : "west";
      if (thrust) {
        const frac = this.loadKg() / this.liftLimit(), cap = UPG.climb[this.tiers.jetpack - 1] * (1 - Math.min(1, frac) * .42);
        const acc = frac > 1 ? 0 : UPG.accel[this.tiers.jetpack - 1] * (1 - frac);
        m.vy -= acc * DT; m.vy = Math.max(m.vy, -cap);
        const burn = (Math.abs(m.vy) > 820 && frac < .35 ? 2 : 5) * (this.worldSize === "quick" ? 2 : this.worldSize === "marathon" ? .67 : 1);
        m.fuel = Math.max(0, m.fuel - burn * DT); this.spawnFx("jetpack-exhaust", m.x + 20, m.y + 62, true);
      } else m.vy += 1500 * DT;
      if (!m.grounded && m.vx) m.fuel = Math.max(0, m.fuel - 2 * DT);
      const term = 950 + clamp(this.loadKg() / this.liftLimit(), 0, 1) * 650; m.vy = Math.min(m.vy, term);
      this.move(m.vx * DT, m.vy * DT);
    }
    this.touchLava();
    const depth = Math.max(0, Math.floor((m.y + m.h) / TILE) * 5); this.deepest = Math.max(this.deepest, depth);
    this.camera.x = clamp(m.x + m.w / 2 - STAGE_W / 2, 0, COLS * TILE - STAGE_W);
    this.camera.y = clamp(m.y + m.h / 2 - VIEW_H / 2 + (m.vy > 80 ? -170 : m.vy < -80 ? 170 : 0), -260, this.worldH - VIEW_H);
    if (m.hull <= 0) this.die("hull-destroyed");
    this.updateAnimState();
  }
  move(dx, dy) {
    const m = this.miner; m.x = clamp(m.x + dx, TILE, (COLS - 1) * TILE - m.w);
    let ny = m.y + dy, c = Math.floor((m.x + m.w / 2) / TILE);
    if (dy > 0 && this.solid(c, Math.floor((ny + m.h) / TILE))) { const r = Math.floor((ny + m.h) / TILE); if (m.vy > 720) this.impact(m.vy); ny = r * TILE - m.h; m.vy = 0; }
    if (dy < 0 && this.solid(c, Math.floor(ny / TILE))) { ny = (Math.floor(ny / TILE) + 1) * TILE; m.vy = 0; }
    m.y = ny;
  }
  startDrill(dir) {
    const m = this.miner, c = Math.floor((m.x + m.w / 2) / TILE), r = Math.floor((m.y + m.h / 2) / TILE);
    const target = dir === "down" ? [c, Math.floor((m.y + m.h + 2) / TILE)] : [dir === "left" ? c - 1 : c + 1, r];
    const t = this.tAt(target[0], target[1]); if (!this.minable(t) || t.kind === "bedrock" || t.kind === "stone") return;
    m.drilling = { col: target[0], row: target[1], dir, timer: 0, progress: 1 - t.health / t.maxHealth };
  }
  drillTick() {
    const m = this.miner, d = m.drilling, t = this.tAt(d.col, d.row); m.vx = 0; m.vy = 0; d.timer += DT; this.spawnFx("drill-debris", d.col * TILE + 40, d.row * TILE + 40, true);
    if (d.timer >= .125) {
      d.timer = 0; t.health -= UPG.drill[this.tiers.drill - 1]; m.fuel = Math.max(0, m.fuel - .25); d.progress = clamp(1 - t.health / t.maxHealth, 0, 1);
      if (t.health <= 0) this.breakTile(d.col, d.row, d.dir);
    }
  }
  breakTile(c, r, dir) {
    const t = this.tAt(c, r), m = this.miner;
    if (t.kind === "gas") { this.grid[r][c] = tile("tunnel", r, this.coreRow); this.gasBlast(c, r); }
    else if (t.kind === "lava") { this.damage((bandFor(r, this.coreRow) === "coreshell" ? 100 : 60) * (1 - UPG.radiator[this.tiers.radiator - 1]), "lava"); this.grid[r][c] = tile("tunnel", r, this.coreRow); }
    else if (t.kind === "ore") { this.addCargo(t.ore, 1); this.spawnFx("ore-sparkle", c * TILE + 40, r * TILE + 40); this.play("pickup"); this.grid[r][c] = tile("tunnel", r, this.coreRow); }
    else if (t.kind === "material") { this.satchel[t.material]++; this.spawnFx("material-shimmer", c * TILE + 40, r * TILE + 40); this.play("material"); this.grid[r][c] = tile("tunnel", r, this.coreRow); }
    else if (t.kind === "core") this.spawnCoreSample();
    else this.grid[r][c] = tile("tunnel", r, this.coreRow);
    m.drilling = null;
    if (dir === "down") m.y += 8;
  }
  addCargo(ore, count) { for (let i = 0; i < count; i++) if (this.slots() < this.cargoCap()) this.cargo[ore] = (this.cargo[ore] || 0) + 1; else this.flash("CARGO FULL"); }
  damage(v, cause) { if (v <= 0) return; this.miner.hull = Math.max(0, this.miner.hull - v); this.miner.hurt = .4; this.play(cause === "lava" ? "lava" : "impact"); if (cause === "lava") this.spawnFx("lava-embers", this.miner.x + 30, this.miner.y + 55, true); }
  gasBlast(c, r) { const dmg = Math.max(60, 60 + .182 * ((r * 5 / this.scale) - 630)); this.spawnFx("gas-explosion", c * TILE + 40, r * TILE + 40); this.play("explosion"); this.shake = .4; this.damage(dmg, "gas"); this.miner.vx += c * TILE < this.miner.x ? 320 : -320; this.flash("GAS POCKET DETONATED"); }
  impact(v) { const dmg = Math.max(0, (v - 650) * .06); if (dmg) { this.damage(dmg, "impact"); this.spawnFx("impact-dust", this.miner.x + 28, this.miner.y + 70); } }
  touchLava() { const m = this.miner, c = Math.floor((m.x + m.w / 2) / TILE), r = Math.floor((m.y + m.h / 2) / TILE); if (this.tAt(c, r).kind === "lava") this.damage(32 * DT * (1 - UPG.radiator[this.tiers.radiator - 1]), "lava"); }
  coreBoom() {
    this.spawnFx("core-detonation", this.miner.x + 40, this.miner.y + 40); this.play("explosion"); this.coreTimer = null;
    if (this.satchel.coreSample || !this.coreGround) this.die("core-detonation");
    else { const p = this.cellOf(this.miner.x, this.miner.y); if (Math.hypot(p.col - this.coreGround.col, p.row - this.coreGround.row) <= 3) this.die("core-detonation"); this.coreGround = null; }
  }
  spawnCoreSample() { if (this.satchel.coreSample || this.coreGround) return; this.satchel.coreSample = true; this.coreTimer = 90; this.spawnFx("core-extraction", this.miner.x + 40, this.miner.y + 40); this.play("material"); this.flash("CORE SAMPLE UNSTABLE"); }
  jettison() { if (!this.satchel.coreSample) return; const p = this.cellOf(this.miner.x, this.miner.y); this.satchel.coreSample = false; this.coreGround = p; this.flash("CORE SAMPLE JETTISONED"); }
  die(cause) { if (this.screen === "game-over") return; this.deathCause = cause; this.play("death"); this.spawnFx("death-burst", this.miner.x + 40, this.miner.y + 40); if (this.mode === "hardcore") { localStorage.removeItem("deepcore-save"); this.hasSave = false; } this.summary = this.makeSummary(cause); this.screen = "game-over"; this.panel = null; }
  makeSummary(deathCause = null) { return { deepestDepthMeters: this.deepest, creditsEarned: this.creditsEarned, elapsedSeconds: this.simTime, mode: this.mode, componentsInstalled: this.rocket.length, deathCause }; }
  updateAnimState() {
    const m = this.miner; if (m.hurt > 0) { m.hurt -= DT; m.state = "hurt"; return; }
    if (m.fuel <= 0 && m.y > TILE) m.state = "fuel-out"; else if (m.drilling) m.state = m.drilling.dir === "down" ? "drill-down" : "drill-side";
    else if (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.keys.has("Space")) m.state = "jetpack";
    else if (!m.grounded) m.state = "fall"; else if (Math.abs(m.vx) > 5) m.state = "walk"; else m.state = "idle";
  }
  scanner() {
    if (this.tiers.scanner <= 1) return { locked: false, target: null, dirX: 0, dirY: 0, distanceTiles: null };
    const targets = []; if (!this.satchel.resonite && this.materials.resonite) targets.push(["resonite", this.materials.resonite]); if (!this.satchel.cryenite && this.materials.cryenite) targets.push(["cryenite", this.materials.cryenite]);
    const p = this.cellOf(this.miner.x, this.miner.y); let best = null;
    for (const [name, t] of targets) { const d = Math.hypot(t.col - p.col, t.row - p.row); if (d <= UPG.scanner[this.tiers.scanner - 1] && (!best || d < best.d)) best = { name, t, d }; }
    if (!best) return { locked: false, target: null, dirX: 0, dirY: 0, distanceTiles: null };
    const dx = best.t.col - p.col, dy = best.t.row - p.row, l = Math.hypot(dx, dy) || 1;
    return { locked: true, target: best.name, dirX: dx / l, dirY: dy / l, distanceTiles: Math.round(best.d) };
  }
  sell() { const total = Object.entries(this.cargo).reduce((a, [o, n]) => a + ORES[o][0] * n, 0); this.credits += total; this.creditsEarned += total; this.cargo = {}; this.play("confirm"); this.flash(`SOLD +${total} C`); }
  buyFuel(units) { const n = Math.min(units, this.maxFuel() - this.miner.fuel, this.credits); this.credits -= n; this.miner.fuel += n; this.play("confirm"); }
  buyRepair(points) { const n = Math.min(points, this.maxHull() - this.miner.hull, this.credits); this.credits -= n; this.miner.hull += n; this.play("confirm"); }
  buyUpgrade(track) {
    const max = track === "scanner" ? 3 : 5, t = this.tiers[track]; if (t >= max) return false;
    const price = UPG.price[t]; if (this.credits < price) return false; this.credits -= price; this.tiers[track]++;
    if (track === "fuel") this.miner.fuel += UPG.fuel[t] - UPG.fuel[t - 1]; if (track === "hull") this.miner.hull += UPG.hull[t] - UPG.hull[t - 1];
    this.play("confirm"); return true;
  }
  buyItem(id) { const p = ITEMS[id][1]; if (this.credits >= p) { this.credits -= p; this.items[id]++; this.play("confirm"); } }
  useItem(id) {
    if (!this.items[id]) return; const m = this.miner; const p = this.cellOf(m.x, m.y);
    if (id === "nanobots" && m.hull < this.maxHull()) { m.hull = Math.min(this.maxHull(), m.hull + 20); this.items[id]--; this.play("confirm"); }
    else if (id === "emergency-fuel" && m.fuel < this.maxFuel()) { m.fuel = Math.min(this.maxFuel(), m.fuel + 30); this.items[id]--; this.play("confirm"); }
    else if (id === "matter-transmitter" || id === "quantum-teleporter") { m.x = 15.5 * TILE; m.y = id === "quantum-teleporter" ? -this.rng.int(1, 8) * TILE : 0; m.vy = id === "quantum-teleporter" ? this.rng.int(150, 700) : 0; this.items[id]--; this.play("material"); }
    else if (id === "dynamite" || id === "plastic-explosives") { const rad = id === "dynamite" ? 1 : 2; for (let r = p.row - rad; r <= p.row + rad; r++) for (let c = p.col - rad; c <= p.col + rad; c++) if (!["bedrock", "material", "core"].includes(this.tAt(c, r).kind)) this.grid[r][c] = tile("tunnel", r, this.coreRow); this.items[id]--; this.spawnFx("gas-explosion", m.x + 40, m.y + 40); this.play("explosion"); }
  }
  fabricate() {
    const next = ROCKET[this.rocket.length]; if (!next) return; const [id,, cost, mat] = next;
    if (this.credits < cost) return; if (mat && (mat === "coreSample" ? !this.satchel.coreSample : !this.satchel[mat])) return;
    this.credits -= cost; if (mat === "coreSample") { this.satchel.coreSample = false; this.coreTimer = null; } else if (mat) this.satchel[mat]--;
    this.rocket.push(id); this.play("confirm"); this.flash(`${id.toUpperCase()} INSTALLED`);
  }
  launch() { if (this.rocket.length < 5) return; this.spawnFx("launch-exhaust", BUILDINGS[5].x + 105, 0, true); this.play("launch"); this.summary = this.makeSummary(null); localStorage.removeItem("deepcore-save"); this.hasSave = false; this.screen = "victory"; }
  save() { if (this.coreTimer !== null) return this.flash("SAVE BLOCKED: CORE LIVE"); localStorage.setItem("deepcore-save", JSON.stringify(this.serialize())); this.hasSave = true; this.flash("EXPEDITION SAVED"); }
  load() { const s = localStorage.getItem("deepcore-save"); if (!s) return; Object.assign(this, JSON.parse(s)); this.keys = new Set(); this.effects = []; this.screen = "in-mine"; this.panel = null; }
  serialize() { const o = { ...this, keys: [], effects: [], rng: null }; return o; }
  flash(s) { this.note = s; this.noteT = 2.2; }
  spawnFx(name, x, y, loop = false) {
    if (!fxSystems[name]) return; if (loop && this.effects.some(e => e.name === name && Math.hypot(e.x - x, e.y - y) < 20)) return;
    const off = document.createElement("canvas"); off.width = 180; off.height = 180; const oc = off.getContext("2d");
    this.effects.push({ name, x, y, canvas: off, life: loop ? .08 : 1.2, player: new ParticleCanvasPlayer(fxSystems[name], oc, { clear: true, seed: Math.floor(this.simTime * 1000) }) });
  }
  play(name, loop = false) { if (this.muted || !this.audioCtx || !audioBuffers[name]) return null; const s = this.audioCtx.createBufferSource(); s.buffer = audioBuffers[name]; s.loop = loop; s.connect(this.audioCtx.destination); s.start(); return s; }
  async audioUnlock() { if (this.audioCtx) return; this.audioCtx = new AudioContext(); for (const [k, u] of Object.entries(audioUrls)) { const name = k.split("/").pop().replace(".wav", ""); const b = await fetch(u).then(r => r.arrayBuffer()); audioBuffers[name] = await this.audioCtx.decodeAudioData(b); } this.music = this.play("descent", true); }
  keyDown(code) {
    this.audioUnlock(); if (code === "Backquote") { this.debug = !this.debug; return; } if (code === "KeyM") { this.muted = !this.muted; return; }
    this.keys.add(code); if (code === "Escape") return this.escape(); if (code === "KeyI") return this.panel = this.panel === "inventory" ? null : "inventory"; if (code === "KeyJ") return this.jettison();
    if (code.startsWith("Digit")) { const ids = Object.keys(ITEMS), id = ids[Number(code.slice(5)) - 1]; if (id) this.useItem(id); }
    if (["Enter", "Space"].includes(code)) this.activateMenu(); if (code === "ArrowDown") this.menu++; if (code === "ArrowUp") this.menu--;
    if (["KeyE", "Enter"].includes(code) && this.screen === "in-mine" && !this.panel) this.activateBuilding();
  }
  keyUp(code) { this.keys.delete(code); }
  press(code) { this.keyDown(code); this.keyUp(code); }
  escape() { if (this.panel) this.panel = null; else if (this.screen === "in-mine") this.screen = "paused"; else if (this.screen === "paused") this.screen = "in-mine"; else if (["mode-select", "how-to-play"].includes(this.screen)) this.screen = "title"; else if (this.screen === "size-select") this.screen = "mode-select"; }
  activateMenu() {
    if (this.screen === "title") { const items = this.hasSave ? ["continue", "new", "how"] : ["new", "how"]; const it = items[((this.menu % items.length) + items.length) % items.length]; if (it === "continue") this.load(); else if (it === "new") { this.screen = "mode-select"; this.menu = 0; } else this.screen = "how-to-play"; }
    else if (this.screen === "mode-select") { const items = ["standard", "hardcore", "back"], it = items[((this.menu % 3) + 3) % 3]; if (it === "back") this.screen = "title"; else { this.modePick = it; this.screen = "size-select"; this.menu = 0; } }
    else if (this.screen === "size-select") { const items = ["quick", "standard", "marathon", "back"], it = items[((this.menu % 4) + 4) % 4]; if (it === "back") this.screen = "mode-select"; else this.start(this.modePick, it); }
    else if (this.screen === "how-to-play") this.screen = "title";
    else if (this.screen === "paused") { const items = ["resume", "restart", "menu"], it = items[((this.menu % 3) + 3) % 3]; if (it === "resume") this.screen = "in-mine"; else if (it === "restart") this.start(this.mode, this.worldSize); else this.screen = "title"; }
    else if (this.screen === "game-over" || this.screen === "victory") { const items = ["play", "menu"], it = items[((this.menu % 2) + 2) % 2]; if (it === "menu") this.screen = "title"; else if (this.screen === "game-over" && this.mode === "standard" && this.hasSave) this.load(); else this.start(this.mode || "standard", this.worldSize || "standard"); }
  }
  activateBuilding() { const x = this.miner.x + this.miner.w / 2; const b = BUILDINGS.find(b => x >= b.x && x <= b.x + b.w && this.miner.y < TILE); if (!b) return; if (b.id === "save-pad") this.save(); else this.panel = b.id; }
  snapshot() {
    if (!this.miner) return { version: 1, screen: this.screen, panel: this.panel, mode: this.mode || "standard", worldSize: this.worldSize || "standard", autoStep: this.autoStep, muted: this.muted, simTime: 0, hasSave: this.hasSave, credits: 0, creditsEarned: 0, depthMeters: 0, deepestDepthMeters: 0, coreTimer: null, coreGround: null, camera: { x: 0, y: 0 }, miner: { x: 0, y: 0, vx: 0, vy: 0, col: 0, row: 0, facing: "east", state: "idle", grounded: false, fuel: 0, maxFuel: 100, hull: 0, maxHull: 100, overloaded: false, drilling: null }, cargo: { slotsUsed: 0, slotCap: 15, loadKg: 0, liftLimitKg: 350, ore: {} }, satchel: { resonite: 0, cryenite: 0, coreSample: false }, tiers: { fuel: 1, drill: 1, cargo: 1, hull: 1, jetpack: 1, radiator: 1, scanner: 1 }, items: Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0])), rocket: { installed: [], nextComponent: "hull-frame" }, scanner: { locked: false, target: null, dirX: 0, dirY: 0, distanceTiles: null }, summary: this.summary };
    const p = this.cellOf(this.miner.x, this.miner.y), scan = this.scanner(), drill = this.miner.drilling;
    return { version: 1, screen: this.screen, panel: this.panel, mode: this.mode, worldSize: this.worldSize, autoStep: this.autoStep, muted: this.muted, simTime: this.simTime || 0, hasSave: this.hasSave, credits: this.credits || 0, creditsEarned: this.creditsEarned || 0, depthMeters: Math.max(0, p.row * 5), deepestDepthMeters: this.deepest || 0, coreTimer: this.coreTimer, coreGround: this.coreGround, camera: this.camera || { x: 0, y: 0 }, miner: { x: this.miner?.x || 0, y: this.miner?.y || 0, vx: this.miner?.vx || 0, vy: this.miner?.vy || 0, col: p.col, row: p.row, facing: this.miner?.facing || "east", state: this.miner?.state || "idle", grounded: !!this.miner?.grounded, fuel: this.miner?.fuel || 0, maxFuel: this.maxFuel?.() || 100, hull: this.miner?.hull || 0, maxHull: this.maxHull?.() || 100, overloaded: this.loadKg() > this.liftLimit(), drilling: drill ? { col: drill.col, row: drill.row, dir: drill.dir, progress: drill.progress } : null }, cargo: { slotsUsed: this.slots(), slotCap: this.cargoCap?.() || 15, loadKg: this.loadKg(), liftLimitKg: this.liftLimit(), ore: { ...this.cargo } }, satchel: { ...this.satchel }, tiers: { ...this.tiers }, items: { ...this.items }, rocket: { installed: [...(this.rocket || [])], nextComponent: ROCKET[this.rocket?.length || 0]?.[0] || null }, scanner: scan, summary: this.summary };
  }
}

const game = new Game();
Promise.all(Object.entries(jsonUrls).map(async ([k, u]) => { fxSystems[k.split("/").pop().replace(".json", "")] = await fetch(u).then(r => r.json()); }));

function drawText(text, x, y, size = 18, color = P.text, align = "left") { ctx.fillStyle = color; ctx.font = `${size}px ui-monospace, Menlo, Consolas, monospace`; ctx.textAlign = align; ctx.fillText(text, x, y); }
function drawBar(label, x, y, w, frac, color, warn) { ctx.fillStyle = "#0c0f14"; ctx.fillRect(x, y, w, 15); ctx.fillStyle = warn ? P.danger : color; ctx.fillRect(x, y, w * clamp(frac, 0, 1), 15); drawText(label, x, y - 4, 13, P.sub); }
function draw() {
  ctx.clearRect(0, 0, STAGE_W, STAGE_H); fxCtx.clearRect(0, 0, STAGE_W, VIEW_H);
  if (game.screen === "in-mine" || game.screen === "paused") drawWorld(); else drawMenuScreen();
  if (game.panel) drawPanel(game.panel); if (game.screen === "paused") drawPause(); if (game.screen === "game-over" || game.screen === "victory") drawEnd();
  if (game.debug) drawDebug(); requestAnimationFrame(loop);
}
function drawWorld() {
  const cam = game.camera || { x: 0, y: -200 }; ctx.fillStyle = P.sky; ctx.fillRect(0, HUD_H, STAGE_W, VIEW_H);
  const y0 = HUD_H - cam.y; ctx.fillStyle = P.camp; ctx.fillRect(-cam.x, y0, COLS * TILE, TILE);
  drawImage("surface/cave-mouth", 15 * TILE - cam.x - 40, y0);
  for (const b of BUILDINGS) drawImage(`surface/${b.id}`, b.x - cam.x, y0 + TILE - b.h);
  drawImage(`rocket/stage-${game.rocket?.length || 0}`, BUILDINGS[5].x - cam.x + 20, y0 - 140);
  const r0 = Math.max(1, Math.floor(cam.y / TILE) - 1), r1 = Math.min(game.coreRow || 1, Math.ceil((cam.y + VIEW_H) / TILE) + 1);
  for (let r = r0; r <= r1; r++) for (let c = 0; c < COLS; c++) drawTile(c, r, cam);
  if (game.coreGround) { drawImage("materials/core-sample", game.coreGround.col * TILE - cam.x, HUD_H + game.coreGround.row * TILE - cam.y); drawText(Math.ceil(game.coreTimer), game.coreGround.col * TILE - cam.x + 40, HUD_H + game.coreGround.row * TILE - cam.y + 44, 18, P.danger, "center"); }
  drawMiner(cam); drawHud(); drawScanner(); drawNote();
  for (const e of game.effects) { e.player.update(DT); fxCtx.drawImage(e.canvas, e.x - cam.x - 90, e.y - cam.y - 90); e.life -= DT; }
  game.effects = game.effects.filter(e => e.life > 0);
}
function drawTile(c, r, cam) {
  const t = game.tAt(c, r), x = c * TILE - cam.x, y = HUD_H + r * TILE - cam.y, b = bandFor(r, game.coreRow);
  if (t.kind === "tunnel") { drawImage("tiles/tunnel", x, y); return; }
  if (t.kind === "bedrock" || t.kind === "core") drawImage("tiles/bedrock", x, y); else if (t.kind === "stone") drawImage(`tiles/stone-${(c + r) & 1}`, x, y); else drawImage(`tiles/${b}-${Math.abs((c * 31 + r * 17) % 3)}`, x, y);
  if (t.kind === "ore") drawImage(`ore/${t.ore}`, x, y); if (t.kind === "material") drawImage(`materials/${t.material}`, x, y);
  if (t.kind === "lava") drawImage(`miner/lava/0${Math.floor(performance.now() / 150) % 4}`, x, y);
  if (t.kind === "gas" && ((Math.floor(performance.now() / 500) + c + r) % 17 === 0)) game.spawnFx("gas-seep", c * TILE + 40, r * TILE + 40, true);
  if (t.kind === "core") drawImage("materials/core-sample", x, y - 18);
  if (t.maxHealth && t.health < t.maxHealth) drawImage(`miner/cracks/0${Math.min(3, Math.floor((1 - t.health / t.maxHealth) * 4))}`, x, y);
  ctx.strokeStyle = P.grid; ctx.strokeRect(x, y, TILE, TILE);
}
function drawImage(key, x, y, w, h) { const im = images[key]; if (im?.complete) ctx.drawImage(im, x, y, w || im.width, h || im.height); }
function drawMiner(cam) {
  const m = game.miner, frames = Object.keys(images).filter(k => k.startsWith(`miner/${m.state}/`)).length || 1;
  const key = `miner/${m.state}/${String(Math.floor(m.anim * (m.state.includes("drill") ? 12 : 7)) % frames).padStart(2, "0")}`;
  ctx.save(); const x = m.x - cam.x - 12, y = HUD_H + m.y - cam.y - 6; if (m.facing === "west") { ctx.translate(x + 80, y); ctx.scale(-1, 1); drawImage(key, 0, 0); } else drawImage(key, x, y); ctx.restore();
}
function drawHud() {
  const s = game.snapshot(); ctx.fillStyle = "#0c0f14"; ctx.fillRect(0, 0, STAGE_W, HUD_H);
  drawBar(`FUEL ${Math.floor(s.miner.fuel)}/${s.miner.maxFuel}`, 18, 27, 170, s.miner.fuel / s.miner.maxFuel, P.fuel, s.miner.fuel / s.miner.maxFuel < .2);
  drawBar(`HULL ${Math.floor(s.miner.hull)}/${s.miner.maxHull}`, 215, 27, 170, s.miner.hull / s.miner.maxHull, P.hull, s.miner.hull / s.miner.maxHull < .25);
  drawText(`CARGO ${s.cargo.slotsUsed}/${s.cargo.slotCap} ${s.cargo.loadKg}kg${s.miner.overloaded ? " OVERLOAD" : ""}`, 415, 38, 16, s.miner.overloaded ? P.danger : P.cargo);
  drawText(`CREDITS ${s.credits}`, 690, 38, 18, P.credits); drawText(`DEPTH ${s.depthMeters}m`, 870, 38, 18, P.text);
  drawText(`RES ${s.satchel.resonite}  CRY ${s.satchel.cryenite}  CORE ${s.satchel.coreSample ? "LIVE" : "-"}`, 1010, 25, 14, P.sub);
  drawText("[I] BAG   [ESC] PAUSE   [M] MUTE", 1010, 46, 13, P.faint);
  if (game.coreTimer !== null) drawText(`CORE ${Math.ceil(game.coreTimer)}s  [J] JETTISON`, 640, 92, 26, P.danger, "center");
}
function drawScanner() { const sc = game.scanner(); if (!sc.locked) return; drawText(`SCANNER ${sc.target.toUpperCase()} ${sc.distanceTiles}T`, 640, 130, 18, P.gas, "center"); ctx.strokeStyle = P.gas; ctx.beginPath(); ctx.moveTo(640, 145); ctx.lineTo(640 + sc.dirX * 50, 145 + sc.dirY * 50); ctx.stroke(); }
function drawNote() { if (game.noteT > 0) drawText(game.note, 640, 690, 18, P.credits, "center"); }
function drawMenuScreen() {
  ctx.fillStyle = P.void; ctx.fillRect(0, 0, STAGE_W, STAGE_H); ctx.fillStyle = P.sky; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 16; c++) drawImage(`tiles/${["topsoil", "rockbed", "deepstone", "coreshell"][Math.floor(r / 2)]}-${(r + c) % 3}`, c * 80, 180 + r * 80);
  ctx.fillStyle = "#05070acc"; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  if (game.screen === "title") { drawText("DEEPCORE", 640, 145, 70, P.text, "center"); drawText("Dig deep. Build the rocket. Beat the core.", 640, 190, 20, P.sub, "center"); menuItems(game.hasSave ? ["CONTINUE", "NEW EXPEDITION", "HOW TO PLAY"] : ["NEW EXPEDITION", "HOW TO PLAY"], 290); }
  else if (game.screen === "mode-select") { drawText("MODE", 640, 155, 46, P.text, "center"); menuItems(["STANDARD - restore from last save on death", "HARDCORE - death deletes save", "BACK"], 275); }
  else if (game.screen === "size-select") { drawText("WORLD SIZE", 640, 155, 46, P.text, "center"); menuItems(["QUICK - Core 1250m", "STANDARD - Core 2500m", "MARATHON - Core 5000m", "BACK"], 255); }
  else if (game.screen === "how-to-play") { drawText("HOW TO PLAY", 640, 90, 42, P.text, "center"); ["Drill down, left, and right. You cannot drill up.", "Fuel is the climb-home clock. Heavy cargo climbs slowly and can overload the jetpack.", "Sell ore, buy fuel/repair/upgrades/supplies, and fabricate five rocket parts.", "Scanner upgrades point to Resonite and Cryenite. The Core Sample starts a 90s timer.", "Gas hides in rock. Lava is visible and dangerous. Save only at the Save Pad.", "Press ENTER or ESC to return."].forEach((t, i) => drawText(t, 170, 175 + i * 52, 20, i ? P.sub : P.text)); }
}
function menuItems(items, y) { const sel = ((game.menu % items.length) + items.length) % items.length; items.forEach((it, i) => { drawText((i === sel ? "> " : "  ") + it, 640, y + i * 48, 24, i === sel ? P.credits : P.text, "center"); }); }
function drawPanel(panel) {
  ctx.fillStyle = "#05070a77"; ctx.fillRect(0, HUD_H, STAGE_W, VIEW_H); ctx.fillStyle = "#141a20bb"; ctx.fillRect(190, 105, 900, 520); ctx.strokeStyle = P.sub; ctx.strokeRect(190, 105, 900, 520); drawText(panel.toUpperCase(), 225, 150, 28, P.text);
  if (panel === "fuel-depot") { drawText("Fuel: 1 Credit per unit. Repair: 1 Credit per hull.", 225, 195, 18, P.sub); button("BUY 25 FUEL", 230, 235, () => game.buyFuel(25)); button("FILL TANK", 470, 235, () => game.buyFuel(9999)); button("REPAIR 25", 230, 300, () => game.buyRepair(25)); button("REPAIR FULL", 470, 300, () => game.buyRepair(9999)); }
  if (panel === "ore-market") { let y = 195, total = 0; for (const [o, n] of Object.entries(game.cargo)) { const v = ORES[o][0] * n; total += v; drawText(`${o} x${n} = ${v} C`, 225, y, 18, P.sub); y += 25; } drawText(`TOTAL ${total} C`, 225, 500, 24, P.credits); button("SELL", 470, 480, () => game.sell()); }
  if (panel === "upgrade-shop") { ["fuel", "drill", "cargo", "hull", "jetpack", "radiator", "scanner"].forEach((tr, i) => { const t = game.tiers[tr], max = tr === "scanner" ? 3 : 5, price = t < max ? UPG.price[t] : 0; drawText(`${tr.toUpperCase()} T${t}${t < max ? ` -> T${t + 1}  ${price} C` : " MAX"}`, 225, 195 + i * 44, 18, price && game.credits < price ? P.faint : P.text); button("BUY", 750, 174 + i * 44, () => game.buyUpgrade(tr)); }); }
  if (panel === "supply-depot") Object.entries(ITEMS).forEach(([id, [name, price]], i) => { drawText(`${i + 1}. ${name}  ${price} C  held:${game.items[id]}`, 225, 195 + i * 50, 18, P.text); button("BUY", 760, 174 + i * 50, () => game.buyItem(id)); });
  if (panel === "launch-pad") { ROCKET.forEach(([id, name, cost, mat], i) => drawText(`${game.rocket.includes(id) ? "[x]" : "[ ]"} ${name} ${cost} C ${mat || ""}`, 225, 195 + i * 42, 18, game.rocket.includes(id) ? P.gas : P.text)); button(game.rocket.length >= 5 ? "LAUNCH" : "FABRICATE", 760, 480, () => game.rocket.length >= 5 ? game.launch() : game.fabricate()); }
  if (panel === "inventory") { let y = 190; drawText(`Slots ${game.slots()}/${game.cargoCap()}  Load ${game.loadKg()}/${game.liftLimit()}kg`, 225, y, 20, game.loadKg() > game.liftLimit() ? P.danger : P.text); y += 45; Object.entries(game.cargo).forEach(([o, n]) => { drawText(`${o} x${n} ${ORES[o][1]}kg`, 225, y, 18, P.text); button("DROP", 680, y - 22, () => game.dropOre?.(o) || (game.cargo[o]--, game.cargo[o] <= 0 && delete game.cargo[o])); y += 38; }); Object.entries(ITEMS).forEach(([id, [name]], i) => drawText(`${i + 1} ${name}: ${game.items[id]}`, 225, 455 + i * 22, 15, P.sub)); if (game.satchel.coreSample) button("JETTISON CORE", 680, 510, () => game.jettison()); }
  button("CLOSE", 930, 560, () => game.panel = null);
}
const clickZones = [];
function button(label, x, y, fn) { ctx.fillStyle = "#263141"; ctx.fillRect(x, y, 180, 36); ctx.strokeStyle = P.sub; ctx.strokeRect(x, y, 180, 36); drawText(label, x + 90, y + 24, 16, P.text, "center"); clickZones.push({ x, y, w: 180, h: 36, fn }); }
function drawPause() { ctx.fillStyle = "#05070acc"; ctx.fillRect(0, 0, STAGE_W, STAGE_H); drawText("PAUSED", 640, 260, 44, P.text, "center"); menuItems(["RESUME", "RESTART", "QUIT TO MENU"], 340); }
function drawEnd() { ctx.fillStyle = "#05070add"; ctx.fillRect(0, 0, STAGE_W, STAGE_H); drawText(game.screen === "victory" ? "VICTORY" : "GAME OVER", 640, 170, 58, game.screen === "victory" ? P.credits : P.danger, "center"); const s = game.summary || {}; drawText(`Depth ${s.deepestDepthMeters || 0}m   Credits earned ${s.creditsEarned || 0}   Components ${s.componentsInstalled || 0}/5`, 640, 250, 22, P.text, "center"); drawText(`Mode ${s.mode || game.mode}   Cause ${s.deathCause || "escaped"}`, 640, 290, 18, P.sub, "center"); menuItems([game.screen === "game-over" && game.mode === "standard" && game.hasSave ? "CONTINUE FROM SAVE" : "PLAY AGAIN", "MENU"], 390); }
function drawDebug() { const s = game.snapshot(); ctx.fillStyle = "#000000cc"; ctx.fillRect(8, 64, 440, 300); drawText(`screen ${s.screen} panel ${s.panel} auto ${s.autoStep}`, 18, 88, 13); drawText(`pos ${s.miner.x.toFixed(1)},${s.miner.y.toFixed(1)} vel ${s.miner.vx.toFixed(0)},${s.miner.vy.toFixed(0)} ${s.miner.state}`, 18, 108, 13); drawText(`fuel ${s.miner.fuel.toFixed(1)}/${s.miner.maxFuel} hull ${s.miner.hull.toFixed(1)}/${s.miner.maxHull}`, 18, 128, 13); drawText(`cargo ${s.cargo.slotsUsed}/${s.cargo.slotCap} ${s.cargo.loadKg}kg overload ${s.miner.overloaded}`, 18, 148, 13); drawText(`credits ${s.credits} depth ${s.depthMeters} core ${s.coreTimer}`, 18, 168, 13); drawText(`tiers ${JSON.stringify(s.tiers)}`, 18, 188, 13); drawText(`scanner ${s.scanner.locked} ${s.scanner.target} ${s.scanner.distanceTiles}`, 18, 208, 13); if (s.miner.drilling) drawText(`drill ${JSON.stringify(s.miner.drilling)}`, 18, 228, 13); }
function loop(t) { if (game.last == null) game.last = t; const dt = Math.min(.1, (t - game.last) / 1000); game.last = t; if (game.autoStep) { game.acc += dt; while (game.acc >= DT) { game.tick(); game.acc -= DT; } } clickZones.length = 0; draw(); }
window.addEventListener("keydown", e => { game.keyDown(e.code); if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault(); });
window.addEventListener("keyup", e => game.keyUp(e.code));
canvas.addEventListener("click", e => { const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * STAGE_W / r.width, y = (e.clientY - r.top) * STAGE_H / r.height; const z = clickZones.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); if (z) z.fn(); else game.activateMenu(); });
window.__deepcore = {
  version: 1, reset: o => game.reset(o), step: n => game.step(n), snapshot: () => game.snapshot(),
  tileAt: (c, r) => { const t = game.tAt(c, r); return { kind: t.kind, band: bandFor(r, game.coreRow), ore: t.ore, material: t.material, health: t.health, maxHealth: t.maxHealth }; },
  findTile: kind => { for (let r = 0; r < game.rows; r++) for (let c = 0; c < COLS; c++) if (game.tAt(c, r).kind === kind || game.tAt(c, r).material === kind) return { col: c, row: r }; return null; },
  buildings: () => BUILDINGS.map(b => ({ ...b, y: TILE - b.h })), startExpedition: (m, s) => game.start(m, s), teleport: (c, r) => { game.miner.x = c * TILE + 12; game.miner.y = r * TILE; game.camera.x = clamp(c * TILE - 600, 0, COLS * TILE - STAGE_W); game.camera.y = r * TILE - 300; },
  setFuel: v => game.miner.fuel = clamp(v, 0, game.maxFuel()), setHull: v => game.miner.hull = clamp(v, 0, game.maxHull()), grantCredits: a => game.credits += a,
  grantGear: tiers => { if (typeof tiers === "number") Object.keys(game.tiers).forEach(k => game.tiers[k] = k === "scanner" ? Math.min(3, tiers) : tiers); else Object.assign(game.tiers, tiers); game.miner.fuel = Math.min(game.maxFuel(), Math.max(game.miner.fuel, game.maxFuel())); game.miner.hull = Math.min(game.maxHull(), Math.max(game.miner.hull, game.maxHull())); },
  addCargo: (o, n) => game.addCargo(o, n), giveMaterial: k => game.satchel[k]++, dropOre: o => { if (game.cargo[o]) { game.cargo[o]--; if (game.cargo[o] <= 0) delete game.cargo[o]; } },
  spawnCoreSample: () => game.spawnCoreSample(), setTile: (c, r, spec) => game.grid[r][c] = tile(spec.kind === "tunnel" ? "tunnel" : spec.kind, r, game.coreRow, { ore: spec.ore || null, material: spec.material || null }),
  sell: () => game.sell(), buyUpgrade: t => game.buyUpgrade(t), buyFuel: u => game.buyFuel(u), buyRepair: p => game.buyRepair(p), buyItem: id => game.buyItem(id), useItem: id => game.useItem(id),
  fabricate: () => game.fabricate(), launch: () => game.launch(), openPanel: p => game.panel = p, openInventory: () => game.panel = "inventory", closePanel: () => game.panel = null, save: () => game.save(), setMuted: m => game.muted = m, jettison: () => game.jettison(),
  keyDown: c => game.keyDown(c), keyUp: c => game.keyUp(c), press: c => game.press(c), setAutoStep: e => game.autoStep = !!e,
};
requestAnimationFrame(loop);
