import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const tmp = join(root, ".asset-work");
mkdirSync(tmp, { recursive: true });

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed`);
}
function ensure(file) {
  mkdirSync(dirname(file), { recursive: true });
}
function cfg(file, body) {
  ensure(file);
  writeFileSync(file, JSON.stringify(body));
}
function drawPng(out, w, h, ops, bg = "transparent") {
  ensure(out);
  const name = out.replace(/[^\w]/g, "_");
  const actions = join(tmp, `${name}.json`);
  writeFileSync(actions, JSON.stringify(ops));
  run("draw", ["render", "--actions", actions, "--out", out, "--width", String(w), "--height", String(h), "--background", bg]);
}
function opRect(x, y, width, height, color) { return { op: "fill_rect", x, y, width, height, color }; }
function opLine(x0, y0, x1, y1, color) { return { op: "line", x0, y0, x1, y1, color }; }
function opCircle(cx, cy, r, color) { return { op: "fill_circle", cx, cy, r, color }; }

const bands = {
  topsoil: ["#3a2c1f", "#4a3725", "#2a2118"],
  rockbed: ["#3a3d44", "#515762", "#272b33"],
  deepstone: ["#20242c", "#343b48", "#11151c"],
  coreshell: ["#3a1512", "#5a2018", "#ff6a2a"],
};
for (const [band, colors] of Object.entries(bands)) {
  for (let v = 0; v < 3; v++) {
    const ops = [opRect(0, 0, 80, 80, colors[0] + "ff")];
    for (let i = 0; i < 42; i++) {
      const x = (i * 17 + v * 11) % 80, y = (i * 29 + v * 7) % 80;
      if (i % 3 === 0) ops.push(opLine(x, y, (x + 12 + v * 3) % 80, (y + 3 + i) % 80, colors[1] + "99"));
      else ops.push(opCircle(x, y, 1 + ((i + v) % 3), colors[i % 2 ? 2 : 1] + "99"));
    }
    if (band === "coreshell") {
      ops.push(opLine(0, 62 - v * 4, 79, 48 + v * 5, "#ff6a2a66"));
      ops.push(opLine(12, 79, 72, 0, "#ff522044"));
    }
    drawPng(join(root, `assets/tiles/${band}-${v}.png`), 80, 80, ops);
  }
}
drawPng(join(root, "assets/tiles/bedrock.png"), 80, 80, [
  opRect(0, 0, 80, 80, "#0c0f14ff"), opRect(4, 4, 72, 72, "#111823ff"),
  opLine(0, 18, 79, 5, "#263141ff"), opLine(5, 70, 70, 30, "#00000099"),
]);
for (let v = 0; v < 2; v++) {
  drawPng(join(root, `assets/tiles/stone-${v}.png`), 80, 80, [
    opRect(0, 0, 80, 80, "#00000000"), opCircle(40, 42, 34, "#4c5360ff"),
    opCircle(29 + v * 5, 30, 15, "#69717eff"), opCircle(55, 52, 11, "#303741ff"),
    opLine(14, 46, 60, 22, "#9aa4b344"), opLine(20, 61, 67, 60, "#10151cff"),
  ]);
}
drawPng(join(root, "assets/tiles/tunnel.png"), 80, 80, [
  opRect(0, 0, 80, 80, "#0a0d12ff"), opRect(8, 8, 64, 64, "#080b10ff"),
  opLine(4, 12, 74, 8, "#171b2299"), opLine(12, 72, 77, 61, "#171b2266"),
]);

const oreColors = {
  Ferron: "#b8794a", Marlite: "#c2a15f", Cuprite: "#4fb0a0", Argenite: "#cdd6e0",
  Cobaltine: "#364c9d", Voltite: "#5a8cff", Halcite: "#b9dc4f", Pyronium: "#ff8a3a",
  Cindrite: "#ff3d25", Adamite: "#8affda", Verdite: "#33df83", Roselite: "#ff4f88", Aurite: "#ffd23a",
};
for (const [ore, color] of Object.entries(oreColors)) {
  const gem = ["Verdite", "Roselite", "Aurite"].includes(ore);
  const ops = [];
  if (gem) {
    ops.push(opLine(26, 37, 40, 21, color + "ff"), opLine(40, 21, 56, 37, color + "ff"), opLine(56, 37, 40, 63, color + "dd"), opLine(40, 63, 26, 37, color + "dd"));
    ops.push(opRect(30, 34, 22, 7, color + "dd"), opLine(32, 36, 40, 60, "#ffffff88"), opLine(49, 37, 40, 60, "#00000066"), opCircle(34, 30, 3, "#ffffffff"));
  } else {
    for (let i = 0; i < 13; i++) {
      const x = (i * 13 + ore.length * 5) % 80, y = 18 + ((i * 9 + ore.length) % 44);
      ops.push(opLine(Math.max(0, x - 20), y, Math.min(79, x + 24), y + ((i % 5) - 2), color + (i % 4 ? "cc" : "ff")));
      ops.push(opCircle(x, y, 2 + (i % 3), color + "aa"));
    }
    ops.push(opLine(0, 42, 79, 37 + (ore.length % 9), color + "88"));
  }
  drawPng(join(root, `assets/ore/${ore}.png`), 80, 80, ops);
}
drawPng(join(root, "assets/materials/resonite.png"), 80, 80, [
  opCircle(40, 44, 19, "#4ad0ff88"), opLine(40, 14, 29, 58, "#4ad0ffff"), opLine(40, 14, 53, 58, "#bff4ffff"),
  opLine(25, 34, 55, 34, "#0a94c8ff"), opCircle(44, 28, 3, "#ffffffff"),
]);
drawPng(join(root, "assets/materials/cryenite.png"), 80, 80, [
  opCircle(40, 44, 19, "#b98cff88"), opLine(40, 12, 25, 60, "#b98cffff"), opLine(40, 12, 57, 60, "#eadbffff"),
  opLine(22, 39, 58, 39, "#704fd0ff"), opCircle(34, 27, 3, "#ffffffff"),
]);
drawPng(join(root, "assets/materials/core-sample.png"), 80, 80, [
  opCircle(40, 40, 23, "#ff4a2aaa"), opCircle(40, 40, 13, "#ffcf4aff"), opLine(20, 40, 60, 40, "#ffffffff"),
  opLine(40, 18, 40, 62, "#ff6a2aff"),
]);

const buildings = [
  ["fuel-depot", "#ffcf4a", "F"], ["ore-market", "#c48a52", "$"], ["save-pad", "#46d6e6", "S"],
  ["upgrade-shop", "#93a2b2", "U"], ["supply-depot", "#9ad24a", "P"], ["launch-pad", "#ff6a2a", "L"],
];
for (const [id, c] of buildings) {
  const ops = [opRect(0, 50, 160, 30, "#2c2620ff"), opRect(14, 24, 132, 34, "#141a20ff"), opRect(22, 12, 116, 18, "#263141ff"), opLine(14, 24, 80, 0, c + "cc"), opLine(146, 24, 80, 0, c + "cc")];
  for (let i = 0; i < 8; i++) ops.push(opLine(22 + i * 15, 16, 28 + i * 15, 52, "#5d6b7aaa"));
  ops.push(opCircle(80, 35, 13, c + "ff"), opRect(74, 29, 12, 12, "#05070aff"));
  drawPng(join(root, `assets/surface/${id}.png`), 160, 80, ops);
}
drawPng(join(root, "assets/surface/cave-mouth.png"), 160, 80, [
  opRect(0, 46, 160, 34, "#2c2620ff"), opCircle(80, 54, 48, "#0a0d12ff"), opRect(26, 54, 108, 26, "#0a0d12ff"),
  opLine(22, 51, 138, 50, "#171b22ff"), opLine(36, 39, 124, 40, "#3a2c1fff"),
]);

const rocketFrames = Array.from({ length: 6 }, (_, i) => join(root, `assets/rocket/stage-${i}.png`));
mkdirSync(join(root, "assets/rocket"), { recursive: true });
const rcfg = join(tmp, "rocket-sheet.json");
cfg(rcfg, { width: 180, height: 220, background: "transparent", frames: [0, 1, 2, 3, 4, 5], actions: join(tmp, "rocket-actions.json"), preview: join(tmp, "rocket-preview.png") });
run("draw-sheet", ["--config", rcfg, "init"]);
for (let f = 0; f < 6; f++) {
  const a = ["--config", rcfg, "--frame", String(f)];
  run("draw-sheet", [...a, "fill-rect", "--x", "40", "--y", "190", "--width", "100", "--height", "10", "--color", "#4c5360ff"]);
  if (f > 0) run("draw-sheet", [...a, "fill-rect", "--x", "70", "--y", "70", "--width", "40", "--height", "120", "--color", "#cdd6e0ff"]);
  if (f > 1) run("draw-sheet", [...a, "fill-circle", "--cx", "90", "--cy", "67", "--r", "28", "--color", "#cdd6e0ff"]);
  if (f > 2) run("draw-sheet", [...a, "fill-circle", "--cx", "90", "--cy", "112", "--r", "14", "--color", "#4ad0ffff"]);
  if (f > 3) run("draw-sheet", [...a, "fill-rect", "--x", "42", "--y", "132", "--width", "30", "--height", "48", "--color", "#b98cffff"]);
  if (f > 4) run("draw-sheet", [...a, "fill-rect", "--x", "79", "--y", "178", "--width", "22", "--height", "24", "--color", "#ff6a2aff"]);
}
for (let f = 0; f < 6; f++) run("draw-sheet", ["render", "--actions", join(tmp, "rocket-actions.json"), "--out", rocketFrames[f], "--width", "180", "--height", "220", "--background", "transparent", "--frame", String(f)]);

function sheetCycle(name, frames, painter) {
  const dir = join(root, `assets/miner/${name}`);
  mkdirSync(dir, { recursive: true });
  const cfgPath = join(tmp, `miner-${name}.json`);
  cfg(cfgPath, { width: 80, height: 80, background: "transparent", frames: Array.from({ length: frames }, (_, i) => i), actions: join(tmp, `miner-${name}-actions.json`), preview: join(tmp, `miner-${name}.png`) });
  run("draw-sheet", ["--config", cfgPath, "init"]);
  for (let f = 0; f < frames; f++) {
    const ops = painter(f);
    const a = ["--config", cfgPath, "--frame", String(f)];
    for (const op of ops) {
      if (op.op === "fill_rect") run("draw-sheet", [...a, "fill-rect", "--x", String(op.x), "--y", String(op.y), "--width", String(op.width), "--height", String(op.height), "--color", op.color]);
      if (op.op === "fill_circle") run("draw-sheet", [...a, "fill-circle", "--cx", String(op.cx), "--cy", String(op.cy), "--r", String(op.r), "--color", op.color]);
      if (op.op === "line") run("draw-sheet", [...a, "line", "--x0", String(op.x0), "--y0", String(op.y0), "--x1", String(op.x1), "--y1", String(op.y1), "--color", op.color]);
    }
  }
  for (let f = 0; f < frames; f++) run("draw-sheet", ["render", "--actions", join(tmp, `miner-${name}-actions.json`), "--out", join(dir, `${String(f).padStart(2, "0")}.png`), "--width", "80", "--height", "80", "--background", "transparent", "--frame", String(f)]);
}
function minerBase(f, pose = {}) {
  const bob = pose.bob ?? 0, leg = pose.leg ?? 0, arm = pose.arm ?? 0;
  return [
    opRect(22, 54 + leg, 12, 16 - leg, "#354150ff"), opRect(43, 54 - leg, 12, 16 + leg, "#354150ff"),
    opRect(25, 29 + bob, 30, 31, "#d98242ff"), opRect(29, 25 + bob, 22, 18, "#ffcf9aff"),
    opCircle(40, 20 + bob, 14, "#cdd6e0ff"), opCircle(46, 18 + bob, 6, "#4ad0ffff"),
    opRect(16, 34 + bob + arm, 12, 7, "#ffcf9aff"), opRect(52, 35 + bob - arm, 18, 6, "#ffcf9aff"),
    opRect(58, 32 + bob - arm, 18, 6, "#4c5360ff"), opCircle(74, 35 + bob - arm, 5, "#93a2b2ff"),
    opRect(19, 36 + bob, 8, 21, "#4c5360ff"), opRect(14, 43 + bob, 7, 16, "#263141ff"),
    opCircle(52, 18 + bob, 3, "#ffcf4aff"),
  ];
}
sheetCycle("idle", 4, f => minerBase(f, { bob: f % 2, arm: f === 2 ? 1 : 0 }));
sheetCycle("walk", 6, f => minerBase(f, { bob: f % 2, leg: [-3, 0, 3, 0, -3, 0][f], arm: [-2, 1, 2, -1, -2, 1][f] }));
sheetCycle("drill-down", 4, f => [...minerBase(f, { bob: f % 2 }), opRect(34 + (f % 2), 58, 12, 18, "#4c5360ff"), opCircle(40, 74, 6, "#93a2b2ff"), opLine(31, 72, 49, 72, "#ffcf4aff")]);
sheetCycle("drill-side", 4, f => [...minerBase(f, { bob: f % 2, arm: 2 }), opRect(62, 34 + (f % 2), 17, 7, "#93a2b2ff"), opLine(73, 29, 79, 45, "#ffcf4aff")]);
sheetCycle("jetpack", 4, f => [...minerBase(f, { bob: -2, leg: 1 }), opCircle(18, 64, 7 + (f % 2) * 3, "#ffa63aff"), opCircle(15, 72, 4 + f % 3, "#ff5220cc")]);
sheetCycle("fall", 3, f => minerBase(f, { bob: f, leg: 4, arm: -3 }));
sheetCycle("hurt", 3, f => [...minerBase(f, { bob: -f, arm: 3 }), opLine(12, 18, 22, 8, "#ff5a52ff"), opLine(58, 12, 70, 6, "#ff5a52ff")]);
sheetCycle("fuel-out", 3, f => [...minerBase(f, { bob: 4, leg: 5, arm: -4 }), opLine(12, 62, 24, 66, "#5d6b7aff")]);
sheetCycle("cracks", 4, f => {
  const ops = [];
  for (let i = 0; i < 5 + f * 4; i++) ops.push(opLine((i * 17) % 80, (i * 23 + f * 7) % 80, (i * 17 + 10 + f * 4) % 80, (i * 23 + 9 + f * 3) % 80, "#05070a" + ["55", "88", "bb", "ee"][f]));
  return ops;
});
sheetCycle("lava", 4, f => [opCircle(40, 40, 34, "#ff5220ff"), opCircle(26 + f * 5, 37, 12, "#ffb13aff"), opCircle(57 - f * 4, 47, 9, "#ff2a16dd"), opLine(9, 45 + f, 70, 31 - f, "#ffd23aaa")]);

function particle(name, color, burst, loop = false, dirY = 1) {
  const dir = join(root, "assets/fx");
  mkdirSync(dir, { recursive: true });
  const c = join(tmp, `${name}-particle.json`);
  cfg(c, { dimensions: 2, width: 180, height: 180, duration_ms: loop ? 1200 : 900, fps: 30, seed: 100 + name.length, actions: join(tmp, `${name}-particle-actions.json`), preview: join(tmp, `${name}.gif`), system: join(root, `assets/fx/${name}.json`) });
  run("particle-2d", ["--config", c, "init"]);
  run("particle-2d", ["--config", c, "add-emitter", "--name", "main", "--shape", burst > 30 ? "disc" : "point", "--x", "90", "--y", "90", "--radius", "12", loop ? "--rate" : "--burst", String(burst), "--lifetime", loop ? "700" : "520", "--lifetime-spread", "180", "--speed", burst > 40 ? "150" : "85", "--speed-spread", "55", "--dir-x", "0", "--dir-y", String(dirY), "--cone-angle", burst > 40 ? "360" : "45"]);
  run("particle-2d", ["--config", c, "set-particle", "--emitter", "main", "--size-curve", "ease-out", "--size-from", burst > 40 ? "4" : "2", "--size-to", "0", "--opacity-curve", "linear", "--opacity-from", "0.95", "--opacity-to", "0", "--color-gradient", `${color}@0,#ffffff@0.25,${color}@1`, "--stretch", burst > 40 ? "1.4" : "1"]);
  run("particle-2d", ["--config", c, "set-forces", "--gravity", dirY < 0 ? "55" : "-40", "--drag", "0.8"]);
  run("particle-2d", ["--config", c, "set-timeline", "--loop", loop ? "true" : "false"]);
  run("particle-2d", ["--config", c, "render"]);
}
for (const [n, c, b, l, d] of [
  ["gas-seep", "#9ad24a", 18, true, 1], ["drill-debris", "#b8794a", 24, true, -1],
  ["jetpack-exhaust", "#ffa63a", 40, true, -1], ["ore-sparkle", "#ffd23a", 24, false, 1],
  ["material-shimmer", "#4ad0ff", 36, false, 1], ["gas-explosion", "#9ad24a", 90, false, 1],
  ["lava-embers", "#ff5220", 30, true, 1], ["impact-dust", "#c48a52", 26, false, 1],
  ["core-extraction", "#ff4a2a", 55, false, 1], ["core-detonation", "#ff4a2a", 140, false, 1],
  ["launch-exhaust", "#ffcf4a", 90, true, -1], ["death-burst", "#46d6e6", 70, false, 1],
]) particle(n, c, b, l, d);

function sfx(name, voices) {
  const out = join(root, `assets/audio/${name}.wav`);
  ensure(out);
  const c = join(tmp, `${name}-sfx.json`);
  cfg(c, { sample_rate: 44100, channels: "stereo", max_duration_ms: 3000, seed: 20 + name.length, actions: join(tmp, `${name}-sfx-actions.json`), preview: join(tmp, `${name}.png`), wav: out });
  run("sfx-synth", ["--config", c, "init"]);
  for (const v of voices) {
    run("sfx-synth", ["--config", c, "add-voice", "--name", v.name, "--wave", v.wave, "--freq", String(v.freq || 440), "--gain", String(v.gain || -10), "--start", String(v.start || 0), "--dur", String(v.dur)]);
    run("sfx-synth", ["--config", c, "set-envelope", "--voice", v.name, "--env", v.env || "punch"]);
    if (v.to) run("sfx-synth", ["--config", c, "set-pitch", "--voice", v.name, "--slide-to", String(v.to), "--over", String(v.dur)]);
  }
  run("sfx-synth", ["--config", c, "add-compressor", "--bus", "master", "--threshold", "-10", "--ratio", "2.5"]);
  run("sfx-synth", ["--config", c, "render"]);
}
sfx("drill", [{ name: "grind", wave: "noise", gain: -7, dur: 900, env: "gate" }, { name: "motor", wave: "saw", freq: 70, to: 95, gain: -12, dur: 900, env: "gate" }]);
sfx("thrust", [{ name: "burn", wave: "noise", gain: -8, dur: 1000, env: "gate" }, { name: "flame", wave: "saw", freq: 80, gain: -15, dur: 1000, env: "gate" }]);
sfx("pickup", [{ name: "blip", wave: "triangle", freq: 660, to: 1100, gain: -8, dur: 180, env: "pluck" }]);
sfx("material", [{ name: "chime", wave: "sine", freq: 520, to: 1040, gain: -7, dur: 600, env: "swell" }]);
sfx("explosion", [{ name: "boom", wave: "noise", gain: -4, dur: 700, env: "punch" }, { name: "sub", wave: "sine", freq: 80, to: 32, gain: -6, dur: 700, env: "linear" }]);
sfx("lava", [{ name: "sizzle", wave: "noise", gain: -10, dur: 450, env: "gate" }]);
sfx("impact", [{ name: "thud", wave: "sine", freq: 110, to: 55, gain: -6, dur: 250, env: "punch" }]);
sfx("confirm", [{ name: "ok", wave: "square", freq: 440, to: 660, gain: -10, dur: 180, env: "pluck" }]);
sfx("launch", [{ name: "roar", wave: "noise", gain: -5, dur: 2200, env: "swell" }, { name: "engine", wave: "saw", freq: 55, gain: -10, dur: 2200, env: "gate" }]);
sfx("death", [{ name: "down", wave: "saw", freq: 220, to: 55, gain: -8, dur: 900, env: "linear" }]);
sfx("alarm-low-fuel", [{ name: "beep", wave: "square", freq: 880, gain: -9, dur: 180, env: "gate" }]);
sfx("alarm-core", [{ name: "core", wave: "square", freq: 1040, to: 520, gain: -8, dur: 220, env: "gate" }]);

const mcfg = join(tmp, "music.json");
cfg(mcfg, { sample_rate: 44100, channels: "stereo", max_duration_ms: 22000, seed: 77, actions: join(tmp, "music-actions.json"), preview: join(tmp, "music.png"), wav: join(root, "assets/audio/descent.wav"), mid: join(root, "assets/audio/descent.mid") });
run("music", ["--config", mcfg, "init"]);
run("music", ["--config", mcfg, "set-tempo", "--bpm", "72"]);
run("music", ["--config", mcfg, "define-track", "--name", "drone", "--instrument", "sine"]);
run("music", ["--config", mcfg, "define-track", "--name", "pulse", "--instrument", "triangle"]);
run("music", ["--config", mcfg, "set-track-fx", "--track", "drone", "--gain", "-13", "--reverb", "0.6", "--env", "swell"]);
run("music", ["--config", mcfg, "set-track-fx", "--track", "pulse", "--gain", "-16", "--pan", "-0.2", "--reverb", "0.35", "--env", "pluck"]);
for (let i = 0; i < 16; i += 4) run("music", ["--config", mcfg, "add-note", "--track", "drone", "--pitch", i % 8 ? "G2" : "C2", "--t", String(i), "--dur", "4", "--velocity", "72"]);
for (let i = 0; i < 16; i++) if (i % 2 === 0) run("music", ["--config", mcfg, "add-note", "--track", "pulse", "--pitch", ["C3", "Eb3", "G3", "Bb2"][i % 4], "--t", String(i), "--dur", "0.5", "--velocity", "54"]);
run("music", ["--config", mcfg, "render"]);

console.log("Deepcore assets produced under assets/");
