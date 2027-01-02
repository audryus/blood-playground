// Opens the page in a headless browser, presses real keys and the mouse, then lets the bot play
// to the end: `make web-test`.
import { checkPage } from "./browser.mjs";

await checkPage(new URL("dist/", import.meta.url).pathname, async ({ home, problems, check, send, ask, until, picture, key, mouse, sleep }) => {
  await send("Page.navigate", { url: home });
  check("the page loads and waits for a click", await until("window.crypt && !crypt.running", 30));
  console.log("    drawn by", await ask("(() => { const gl = crypt.stage.renderer.getContext(); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER); })()"));
  await picture("web-start.png");
  await mouse("mousePressed", "left");
  await mouse("mouseReleased", "left");
  check("a click starts the game and hides the mouse", await until("crypt.running && !!document.pointerLockElement", 5));
  check("that click does not shoot", await ask("crypt.frame.shots === 0"));

  const z = await ask("crypt.frame.hero.at.z");
  await key("keyDown", "KeyW", "w");
  check("W walks away from the camera", await until(`crypt.frame.hero.at.z < ${z - 0.5}`, 5));
  await key("keyUp", "KeyW", "w");
  await mouse("mouseMoved", "none", 700, 360);
  check("the mouse turns the camera to the right", await until("crypt.frame.dir.x > 0.05", 3));
  await mouse("mousePressed", "right");
  check("right mouse aims", await until("crypt.frame.zoom > 0.9", 5));
  await mouse("mousePressed", "left");
  check("left mouse shoots", await until("crypt.seen.shot >= 1", 5));
  await picture("web-aim.png");
  await mouse("mouseReleased", "left");
  await mouse("mouseReleased", "right");
  await key("keyDown", "Space", " ");
  await key("keyUp", "Space", " ");
  check("space rolls", await until("crypt.seen.roll === 1", 3));
  await ask("document.exitPointerLock()");
  check("a free mouse stops the game", await until("!crypt.running", 3));

  await send("Page.navigate", { url: `${home}?demo` });
  await until("window.crypt?.running && crypt.stage.time > 7", 40);
  await picture("web-demo.png");
  const fps = await ask("new Promise((done) => { let n = 0; const t = performance.now(); (function go() { n++; performance.now() - t > 2000 ? done(n / 2) : requestAnimationFrame(go); })(); })");
  console.log(`    ${Math.round(fps)} pictures a second`);

  await send("Page.navigate", { url: `${home}?demo&speed=8` });
  await until("window.crypt?.frame.wave >= 4 && crypt.frame.skeletons.filter((s) => s.seen).length > 7", 45);
  await picture("web-fight.png");
  await until("crypt.frame.phase >= 2", 45);
  await sleep(500);
  await picture("web-end.png");
  const end = await ask("({ phase: crypt.frame.phase, kills: crypt.frame.kills, models: crypt.stage.skeletons.length, seen: crypt.seen })");
  check("the bot wins on the page", end.phase === 2 && end.models === end.kills, JSON.stringify(end));
  await key("keyDown", "KeyR", "r");
  check("R begins again", await until("crypt.frame.kills === 0 && crypt.frame.health === 100", 3));
  check("no errors in the console", problems.length === 0, problems.slice(0, 5).join("\n"));
});
