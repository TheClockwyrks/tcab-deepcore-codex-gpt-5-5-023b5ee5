import { mkdirSync, copyFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const proof = join(root, "proof");
mkdirSync(proof, { recursive: true });

const server = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4174"], { cwd: root, stdio: "inherit" });
await new Promise(r => setTimeout(r, 1200));

async function page(videoName = null) {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: videoName ? { dir: proof, size: { width: 1280, height: 720 } } : undefined,
  });
  const p = await context.newPage();
  await p.goto("http://127.0.0.1:4174/", { waitUntil: "networkidle" });
  await p.waitForFunction("window.__deepcore");
  return { browser, context, p, videoName };
}
async function close(obj) {
  const v = obj.p.video && await obj.p.video();
  await obj.context.close();
  if (obj.videoName && v) copyFileSync(await v.path(), join(proof, obj.videoName));
  await obj.browser.close();
}

let o = await page();
await o.p.screenshot({ path: join(proof, "title.png") });
await close(o);

o = await page();
await o.p.evaluate(() => {
  __deepcore.startExpedition("standard", "quick");
  __deepcore.grantGear({ fuel: 4, drill: 4, cargo: 3, hull: 4, jetpack: 4, radiator: 3, scanner: 3 });
  __deepcore.grantCredits(3000);
  const res = __deepcore.findTile("resonite");
  for (let r = res.row - 2; r <= res.row + 2; r++) for (let c = res.col - 3; c <= res.col + 3; c++) __deepcore.setTile(c, r, { kind: "tunnel" });
  __deepcore.setTile(res.col + 2, res.row, { kind: "ore", ore: "Argenite" });
  __deepcore.setTile(res.col + 3, res.row, { kind: "lava" });
  __deepcore.teleport(res.col - 1, res.row);
  __deepcore.setFuel(350);
  __deepcore.keyDown("ArrowRight");
  __deepcore.step(60);
  __deepcore.keyUp("ArrowRight");
  __deepcore.keyDown("KeyS");
  __deepcore.step(30);
});
await o.p.screenshot({ path: join(proof, "mine.png") });
await close(o);

o = await page();
await o.p.evaluate(() => {
  __deepcore.startExpedition("standard", "quick");
  __deepcore.grantCredits(12000);
  __deepcore.fabricate();
  __deepcore.teleport(11, 0);
  __deepcore.openPanel("upgrade-shop");
});
await o.p.screenshot({ path: join(proof, "surface.png") });
await close(o);

o = await page();
await o.p.evaluate(() => {
  __deepcore.startExpedition("hardcore", "quick");
  __deepcore.setHull(1);
  __deepcore.setTile(15, 1, { kind: "gas" });
  __deepcore.teleport(15, 0);
  __deepcore.keyDown("KeyS");
  __deepcore.step(180);
});
await o.p.screenshot({ path: join(proof, "game-over.png") });
await close(o);

o = await page("loop.webm");
await o.p.evaluate(() => {
  __deepcore.startExpedition("standard", "quick");
  __deepcore.grantGear({ fuel: 4, drill: 4, cargo: 3, hull: 4, jetpack: 4, radiator: 2, scanner: 2 });
  __deepcore.grantCredits(1000);
  __deepcore.setTile(15, 1, { kind: "ore", ore: "Cuprite" });
  __deepcore.setTile(16, 1, { kind: "ore", ore: "Marlite" });
  __deepcore.teleport(15, 0);
  __deepcore.setAutoStep(true);
  __deepcore.keyDown("KeyS");
});
await o.p.waitForTimeout(1300);
await o.p.evaluate(() => { __deepcore.keyUp("KeyS"); __deepcore.keyDown("ArrowRight"); });
await o.p.waitForTimeout(800);
await o.p.evaluate(() => { __deepcore.keyUp("ArrowRight"); __deepcore.keyDown("Space"); });
await o.p.waitForTimeout(1000);
await o.p.evaluate(() => { __deepcore.keyUp("Space"); __deepcore.teleport(5, 0); __deepcore.addCargo("Cuprite", 5); __deepcore.openPanel("ore-market"); });
await o.p.waitForTimeout(900);
await o.p.evaluate(() => { __deepcore.sell(); __deepcore.openPanel("upgrade-shop"); __deepcore.buyUpgrade("drill"); });
await o.p.waitForTimeout(1200);
await close(o);

o = await page("core-run.webm");
await o.p.evaluate(() => {
  __deepcore.startExpedition("standard", "quick");
  __deepcore.grantCredits(40000);
  __deepcore.grantGear(5);
  __deepcore.giveMaterial("resonite");
  __deepcore.giveMaterial("cryenite");
  __deepcore.fabricate(); __deepcore.fabricate(); __deepcore.fabricate(); __deepcore.fabricate();
  const core = __deepcore.findTile("core");
  for (let r = core.row - 2; r <= core.row; r++) for (let c = core.col - 2; c <= core.col + 2; c++) __deepcore.setTile(c, r, { kind: "tunnel" });
  __deepcore.setTile(core.col, core.row, { kind: "core" });
  __deepcore.teleport(core.col, core.row - 1);
  __deepcore.spawnCoreSample();
  __deepcore.setAutoStep(true);
});
await o.p.waitForTimeout(1400);
await o.p.evaluate(() => { __deepcore.keyDown("Space"); });
await o.p.waitForTimeout(1600);
await o.p.evaluate(() => { __deepcore.keyUp("Space"); __deepcore.teleport(21, 0); __deepcore.openPanel("launch-pad"); });
await o.p.waitForTimeout(800);
await o.p.evaluate(() => { __deepcore.fabricate(); __deepcore.launch(); });
await o.p.waitForTimeout(1800);
await close(o);

server.kill("SIGTERM");
console.log("Proof captures written to proof/");
