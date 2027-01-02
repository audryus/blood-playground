// Everything that is flat on the screen: crosshair, health, wave, messages.
const $ = (id) => document.getElementById(id);
const PALE = "#ede6d1";

export class Hud {
  constructor(setup) {
    this.last = setup.last_wave;
    this.pen = $("cross").getContext("2d");
    this.pen.scale(2, 2);
    this.reset();
  }

  reset() {
    this.shown = 100;
    this.mark = 0;
    this.flash = 0;
    this.say("Get ready", "The dead will climb out of the floor", 3);
  }

  say(title, text, seconds) {
    $("title").textContent = title;
    $("text").textContent = text;
    this.left = seconds;
  }

  cover(note) {
    $("cover").hidden = note === null;
    $("hud").hidden = note !== null;
    if (note !== null) $("note").textContent = note;
  }

  happened({ what, amount }, frame) {
    if (["hit", "kill", "crack", "headshot"].includes(what)) {
      this.mark = 1;
      this.head = what === "crack" || what === "headshot";
    } else if (what === "hurt") this.flash = Math.min(Math.max(amount / 60, 0.2), 0.5);
    else if (what === "wave") this.say(`Wave ${amount}`, "", 2);
    else if (what === "clear") this.say(`Wave ${amount} cleared`, "A potion waits in the middle", 2.5);
    else if (what === "won") this.say("The crypt is quiet", `${frame.kills} kills, ${frame.headshots} head shots, ${frame.shots} bolts. Press R to play again`, Infinity);
    else if (what === "lost") this.say("You died", `Wave ${frame.wave}, ${frame.kills} kills. Press R to try again`, Infinity);
  }

  draw(frame, dt) {
    this.mark = Math.max(this.mark - dt * 4, 0);
    this.flash = Math.max(this.flash - dt * 0.9, 0);
    this.left -= dt;
    const alpha = Math.min(Math.max(this.left * 2, 0), 1);
    $("title").style.opacity = $("text").style.opacity = alpha;
    $("flash").style.opacity = this.flash;
    $("help").hidden = frame.wave > 1;
    const status = [`Wave ${Math.max(frame.wave, 1)} / ${this.last}`, `Skeletons ${frame.left}`, `Kills ${frame.kills}`];
    if (this.status !== status.join()) {
      this.status = status.join();
      $("status").replaceChildren(...status.map((text) => Object.assign(document.createElement("span"), { textContent: text })));
    }
    this.shown += (frame.health - this.shown) * (1 - Math.exp(-8 * dt));
    $("late").style.transform = `scaleX(${this.shown / 100})`;
    $("now").style.transform = `scaleX(${Math.max(frame.health, 0) / 100})`;
    $("health").textContent = frame.health;
    this.cross(frame);
  }

  cross({ zoom, reload }) {
    const pen = this.pen;
    const line = (x1, y1, x2, y2, color, width) => {
      pen.strokeStyle = color;
      pen.lineWidth = width;
      pen.beginPath();
      pen.moveTo(40 + x1, 40 + y1);
      pen.lineTo(40 + x2, 40 + y2);
      pen.stroke();
    };
    pen.clearRect(0, 0, 80, 80);
    const wait = Math.max(reload, 0);
    const gap = 13 - 8 * zoom + wait * 9;
    for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      line(x * gap, y * gap, x * (gap + 9), y * (gap + 9), "#0009", 4);
      line(x * gap, y * gap, x * (gap + 9), y * (gap + 9), PALE, 2);
    }
    pen.fillStyle = PALE;
    pen.fillRect(39, 39, 2, 2);
    // The ring closes while the crossbow reloads.
    if (wait > 0) {
      pen.strokeStyle = "#ede6d18c";
      pen.lineWidth = 2;
      pen.beginPath();
      pen.arc(40, 40, 26, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (1 - wait));
      pen.stroke();
    }
    if (this.mark > 0) {
      pen.globalAlpha = this.mark;
      const end = this.head ? 19 : 15;
      for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) line(x * 8, y * 8, x * end, y * end, this.head ? "#db332e" : "#fff", 3);
      pen.globalAlpha = 1;
    }
  }
}
