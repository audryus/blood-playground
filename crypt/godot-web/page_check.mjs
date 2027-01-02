// The Godot export in a headless browser: real keys, a real mouse, then the bot plays to the end.
// `make godot-web-test` runs the two parts at the same time: `page_check.mjs hands` and
// `page_check.mjs bot`. web.gd puts the numbers in window.crypt_state.
import { checkPage } from "../web/browser.mjs";

const parts = { hands, bot };
const part = process.argv[2];
if (!parts[part]) throw new Error("say which part: hands or bot");

await checkPage(new URL("dist/", import.meta.url).pathname, async (page) => {
  await parts[part](page);
  const { check, problems } = page;
  check("no errors in the console", problems.length === 0, problems.slice(0, 8).join("\n"));
});

async function hands({ home, check, send, ask, until, picture, key, mouse, sleep }) {
  const began = Date.now();
  await send("Page.navigate", { url: `${home}?check` });
  const loaded = await until("window.crypt_state?.running === false", 15);
  check("the page loads and waits for a click", loaded, `${Date.now() - began} ms`);
  if (!loaded) {
    await picture("godot-web-start.png");
    return;
  }
  console.log("    drawn by", await ask("crypt_state?.renderer"));
  await sleep(500);
  await picture("godot-web-start.png");
  await mouse("mousePressed", "left");
  await mouse("mouseReleased", "left");
  check("a click starts the game and hides the mouse", await until("crypt_state.running && !!document.pointerLockElement", 5));
  check("that click does not shoot", await ask("crypt_state.shots === 0"));
  await sleep(2000);
  check("the game keeps the mouse", await ask("crypt_state.running"));

  const z = await ask("crypt_state.z");
  await key("keyDown", "KeyW", "w");
  check("W walks away from the camera", await until(`crypt_state.z < ${z - 0.5}`, 5));
  await key("keyUp", "KeyW", "w");
  await mouse("mouseMoved", "none", 700, 360);
  check("the mouse turns the camera to the right", await until("crypt_state.look_x > 0.05", 3));
  await mouse("mousePressed", "right");
  check("right mouse aims", await until("crypt_state.zoom > 0.9", 5));
  await mouse("mousePressed", "left");
  check("left mouse shoots", await until("crypt_state.seen.shot >= 1", 5));
  await picture("godot-web-aim.png");
  await mouse("mouseReleased", "left");
  await mouse("mouseReleased", "right");
  // Blood looks at the keys once in every picture, so hold this one for a few.
  await key("keyDown", "Space", " ");
  await sleep(100);
  await key("keyUp", "Space", " ");
  check("space rolls", await until("crypt_state.seen.roll === 1", 3));
  await ask("document.exitPointerLock()");
  check("a free mouse stops the game", await until("!crypt_state.running", 3));
}

async function bot({ home, check, send, ask, until, picture, key, sleep }) {
  await send("Page.navigate", { url: `${home}?check&demo` });
  await until("window.crypt_state?.wave === 1 && crypt_state.left < 3", 60);
  await picture("godot-web-demo.png");
  console.log(`    ${await ask("crypt_state.fps")} pictures a second`);

  await send("Page.navigate", { url: `${home}?check&demo&speed=3` });
  await until("window.crypt_state?.wave >= 4 && crypt_state.left > 4", 90);
  await sleep(1500);
  await picture("godot-web-fight.png");
  await until("crypt_state.phase >= 2", 90);
  await sleep(500);
  await picture("godot-web-end.png");
  const end = await ask("crypt_state");
  check("the bot wins on the page", end.phase === 2 && end.seen.rise === end.kills, JSON.stringify(end));
  await key("keyDown", "KeyR", "r");
  await key("keyUp", "KeyR", "r");
  check("R begins again", await until("crypt_state.kills === 0 && crypt_state.health === 100", 3));
}
