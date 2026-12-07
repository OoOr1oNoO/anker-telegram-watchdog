// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: light-brown; icon-glyph: sf:wand.and.stars;
// Scriptable's text fields come back empty, then use CONFIG), then add a large Scriptable widget and pick this
// script. Tapping the widget opens the bot.
// The last answer is cached: without a connection the widget shows it, marked with ⚠.

const VERSION = 4; // shown in the setup alerts: which copy of the script runs
const CONFIG = ""; // "http://100.x.y.z:8765|<API_KEY>|ru": set here to skip the setup alerts
const KEY = "anker-widget-api"; // Keychain: "http://100.x.y.z:8765|<API_KEY>|<lang>"
const C = {
  bg: new Color("#1c1c1e"), card: new Color("#2c2c2e"), text: Color.white(), hint: new Color("#8e8e93"),
  on: new Color("#30d158"), off: new Color("#ff9f0a"), red: new Color("#ff453a"), track: new Color("#3a3a3c"),
};
const SLOT = { on: "#30d158", off: "#ff453a", part: "#ff9f0a", pon: "#1d4f2c", poff: "#5c2523", may: "#5e4c1c", e: "#3a3a3c" };

// one field per alert: Scriptable's alerts with several (or secure) fields return null for some of them
async function ask(message, placeholder, value) {
  const a = new Alert();
  a.title = "Anker UPS";
  a.message = message;
  a.addTextField(placeholder, value || "");
  a.addAction("OK");
  a.addCancelAction("Отмена");
  if ((await a.present()) < 0) return null;
  return (a.textFieldValue(0) || "").trim();
}

async function settings() {
  const old = Keychain.contains(KEY) ? Keychain.get(KEY).split("|") : ["http://", "", "ru"];
  const url = await ask("Адрес API бота (Tailscale)", "http://100.x.y.z:8765", old[0]);
  if (!url) return null;
  const key = await ask("API_KEY из .env на сервере", "API_KEY", old[1]);
  if (!key) return null;
  const lng = (await ask("Язык: ru / uk / en", "ru", old[2] || "ru")) || "ru";
  const s = [url.replace(/\/+$/, ""), key, lng];
  Keychain.set(KEY, s.join("|"));
  return s;
}

async function load(cfg) {
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.documentsDirectory(), "anker-widget.json");
  try {
    const r = new Request(`${cfg[0]}/widget?key=${encodeURIComponent(cfg[1])}&lang=${cfg[2] || "ru"}`);
    r.timeoutInterval = 10;
    const text = await r.loadString();
    const d = JSON.parse(text);
    if (d.t) fm.writeString(cache, text);
    return { d, offline: false };
  } catch (e) {
    if (fm.fileExists(cache)) return { d: JSON.parse(fm.readString(cache)), offline: true };
    return { d: { L: { wait: "Нет связи с API: " + e.message } }, offline: true };
  }
}

const now = () => Date.now() / 1000;
const pad = (n) => String(n).padStart(2, "0");
const hm = (t) => { const d = new Date(t * 1000); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
function dur(L, s) {
  const u = L.u || ["d", "h", "m"], m = Math.max(0, Math.floor(s / 60)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 60) return m + u[2];
  if (h < 24) return h + u[1] + " " + pad(m % 60) + u[2];
  return d + u[0] + " " + (h % 24) + u[1];
}
const avg = (b) => (b && b.length ? Math.round(b.reduce((a, x) => a + x, 0) / b.length) : null);
function weather(c) {
  return c < 1 ? "☀️" : c < 3 ? "⛅" : c < 4 ? "☁️" : c < 50 ? "🌫" : c < 70 ? "🌧" : c < 80 ? "❄️" : c < 83 ? "🌦" : c < 90 ? "🌨" : "⛈";
}

function txt(stack, s, size, color, weight) {
  const t = stack.addText(String(s));
  // numbers in SF Mono (a device-like look), words in plain SF
  t.font = weight === "num" ? Font.boldMonospacedSystemFont(size) : weight === "bold" ? Font.boldSystemFont(size)
    : weight === "semi" ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = color || C.text;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}
function row(parent, gap) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  if (gap) s.spacing = gap;
  return s;
}
function col(parent, gap) {
  const s = parent.addStack();
  s.layoutVertically();
  if (gap) s.spacing = gap;
  return s;
}

// a rounded bar drawn as an image: segments [from %, to %, color] on a track, an optional "now" marker;
// bg: the color under the bar (its corners are masked with it)
function bar(w, h, segments, bg, marker, bolt) {
  const dc = new DrawContext();
  const y = marker != null ? 3 : 0, r = h / 2;
  dc.size = new Size(w, h + 2 * y);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const fill = (path, color) => { dc.addPath(path); dc.setFillColor(color); dc.fillPath(); };
  const rect = (x0, x1, color) => { const p = new Path(); p.addRect(new Rect(x0, y, x1 - x0, h)); fill(p, color); };
  rect(0, w, C.track);
  for (const [a, b, color] of segments) if (b > a) rect((w * a) / 100, (w * b) / 100, color);
  // the four corners outside the rounding, in the color under the bar
  for (const [cx, cy, sx, sy] of [[0, y, 1, 1], [w, y, -1, 1], [0, y + h, 1, -1], [w, y + h, -1, -1]]) {
    const p = new Path();
    p.move(new Point(cx, cy));
    p.addLine(new Point(cx + sx * r, cy));
    p.addQuadCurve(new Point(cx, cy + sy * r), new Point(cx, cy));
    p.closeSubpath();
    fill(p, bg);
  }
  if (bolt) {
    const p = new Path(), cx = w / 2, s = h / 14;
    p.addLines([new Point(cx + 2 * s, y + s), new Point(cx - 4 * s, y + 8 * s), new Point(cx, y + 8 * s),
      new Point(cx - 2 * s, y + 13 * s), new Point(cx + 4 * s, y + 6 * s), new Point(cx, y + 6 * s)]);
    p.closeSubpath();
    fill(p, Color.white());
  }
  if (marker != null) {
    const x = Math.max(1.5, Math.min(w - 1.5, (w * marker) / 100)), p = new Path();
    p.addRoundedRect(new Rect(x - 1.5, 0, 3, h + 2 * y), 1.5, 1.5);
    fill(p, Color.white());
  }
  return dc.getImage();
}

// red (0 %) -> orange -> yellow -> green (100 %)
function levelColor(p) {
  const h = (Math.max(0, Math.min(100, p)) * 1.35) / 360, l = 0.55, sat = 0.9;
  const f = (n) => {
    const k = (n + h * 12) % 12, v = l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return new Color("#" + f(0) + f(8) + f(4));
}

// the charge: a ring filled clockwise from the top, the number inside
function ring(size, pct, charging) {
  const dc = new DrawContext();
  dc.size = new Size(size, size);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const lw = 9, r = (size - lw) / 2, c = size / 2, color = pct == null ? C.track : levelColor(pct);
  const pt = (deg) => new Point(c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180));
  const arc = (to, col) => {
    const p = new Path(), pts = [];
    for (let deg = 0; deg <= to; deg += 2) pts.push(pt(deg));
    pts.push(pt(to));
    p.addLines(pts);
    dc.addPath(p);
    dc.setStrokeColor(col);
    dc.setLineWidth(lw);
    dc.strokePath();
  };
  const cap = (deg, col) => {
    const q = pt(deg), p = new Path();
    p.addEllipse(new Rect(q.x - lw / 2, q.y - lw / 2, lw, lw));
    dc.addPath(p);
    dc.setFillColor(col);
    dc.fillPath();
  };
  arc(360, C.track);
  if (pct) {
    const to = Math.min(360, pct * 3.6);
    arc(to, color);
    cap(0, color);
    cap(to, color);
  }
  dc.setTextAlignedCenter();
  dc.setFont(Font.boldMonospacedSystemFont(28));
  dc.setTextColor(C.text);
  dc.drawTextInRect(pct == null ? "—" : String(pct), new Rect(0, c - 22, size, 34));
  dc.setFont(Font.semiboldSystemFont(12));
  dc.setTextColor(charging ? C.on : C.hint);
  dc.drawTextInRect(charging ? "⚡ %" : "%", new Rect(0, c + 12, size, 16));
  return dc.getImage();
}

// 48 half hours: the fact up to now over the plan, as merged segments
function slots(fact, plan, upTo) {
  const pc = (i) => new Color(SLOT[plan[i] === "1" ? "pon" : plan[i] === "0" ? "poff" : plan[i] === "?" ? "may" : "e"]);
  const fc = (i) => (fact[i] === "1" ? new Color(SLOT.on) : fact[i] === "0" ? new Color(SLOT.off)
    : fact[i] === "p" ? new Color(SLOT.part) : pc(i));
  const out = [];
  const add = (a, b, c) => {
    if (b <= a) return;
    const l = out[out.length - 1];
    if (l && l[2].hex === c.hex && Math.abs(l[1] - a) < 0.01) l[1] = b; else out.push([a, b, c]);
  };
  for (let i = 0; i < 48; i++) {
    const a = (i * 100) / 48, b = ((i + 1) * 100) / 48;
    add(a, Math.min(b, upTo), fc(i));
    add(Math.max(a, upTo), b, pc(i));
  }
  return out;
}

function tile(parent, width, label, value, sub, color) {
  const t = col(parent, 1);
  t.size = new Size(width, 0);
  t.backgroundColor = C.card;
  t.cornerRadius = 12;
  t.setPadding(7, 10, 7, 10);
  const top = row(t);
  txt(top, label.toUpperCase(), 10, C.hint, "semi");
  top.addSpacer();
  const v = row(t);
  txt(v, value, 18, color || C.text, "num");
  v.addSpacer();
  txt(t, sub || " ", 10, C.hint); // always: the tiles are of one height
  return t;
}

function build(d, offline) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
  if (d.bot) w.url = "https://t.me/" + d.bot;
  const L = d.L || {};
  if (!d.t) {
    txt(w, "Anker UPS", 17, C.text, "bold");
    w.addSpacer(8);
    const m = w.addText(L.wait || "…");
    m.textColor = C.hint;
    m.font = Font.systemFont(13);
    w.addSpacer();
    return w;
  }
  const t = now(), g = d.g, a = avg(d.b), color = g === 0 ? C.off : C.on;
  const width = 330; // the content width of a large widget (the smallest iPhones: 329 pt)

  // the name, an air raid alert, the weather, when the station last reported
  const head = row(w, 6);
  txt(head, d.n || "Anker", 15, C.text, "semi");
  head.addSpacer();
  if (d.al) {
    const k = d.al[0], badge = row(head);
    badge.backgroundColor = new Color({ r: "#da3633", y: "#e3b341", o: "#f0883e" }[k] || "#3a3a3c");
    badge.cornerRadius = 8;
    badge.setPadding(2, 7, 2, 7);
    txt(badge, (k === "n" ? "⚠️ " : "🚨 ") + dur(L, t - d.al[1]), 11, k === "y" ? Color.black() : Color.white(), "semi");
  }
  if (d.w) txt(head, weather(d.w[1]) + " " + (d.w[0] > 0 ? "+" : "") + d.w[0] + "°", 12, C.hint);
  const stale = t - (d.u || d.t) > 15 * 60;
  txt(head, (offline ? "⚠ " : "⟳ ") + hm(d.u || d.t), 12, offline || stale ? C.off : C.hint);
  w.addSpacer(6);

  // the charge in a ring (its color goes from red to green with the charge), the grid
  const main = row(w, 14);
  const charging = g === 1 && (d.i || 0) > (d.o || 0) + 20;
  main.addImage(ring(96, a, charging)).imageSize = new Size(96, 96);
  const right = col(main, 3);
  txt(right, (g == null ? "?" : g ? L.on : L.off).toUpperCase(), 14, color, "bold");
  if (d.c) txt(right, dur(L, t - d.c), 20, color, "num");
  const bb = d.b || [];
  if (bb.length > 1) bb.forEach((x, i) => txt(right, (i ? L.e + (bb.length > 2 ? " " + i : "") : L.m) + "  " + x + "%", 12, C.hint));
  if (d.e) txt(right, "⚠️ " + (L.emg || ""), 11, C.red, "semi");
  main.addSpacer();
  w.addSpacer(10);

  // input, load, the plug, or what the battery is good for during an outage
  const tiles = row(w, 8), tw = (width - 16) / 3, tl = (...args) => tile(tiles, tw, ...args);
  tl(L.input || "in", (d.i || 0) + " W", null, g === 1 && d.i ? C.on : null);
  tl(L.load || "out", (d.o || 0) + " W", d.mx ? "max " + d.mx + " W" : null);
  const nx = d.x && d.x[0] > t ? d.x : null;
  if (g === 0 && d.r) {
    const left = d.r * 3600 - (t - d.t);
    if (nx && a != null) {
      const need = nx[0] - t;
      tl(L.leftk || "", need < left ? "≈ " + Math.round(a * (1 - need / left)) + "%" : "✗", "~" + dur(L, left), C.off);
    } else tl(L.rem || "", "~" + dur(L, left), null, C.off);
  } else if (d.pw != null) {
    tl(L.plug || "plug", d.pw + " W", (d.ps == null ? "" : (d.ps ? L.y : L.n) + " · ") + d.pv + " V");
  }
  w.addSpacer(10);

  // the schedule: the group, the next change, today (fact over plan) and tomorrow
  const card = col(w, 4);
  card.backgroundColor = C.card;
  card.cornerRadius = 14;
  card.setPadding(8, 12, 8, 12);
  const ch = row(card);
  txt(ch, d.gr ? (d.e ? "⚠️ " + L.emg : L.grp) + " " + d.gr : L.day, 11, d.e ? C.red : C.hint, "semi");
  ch.addSpacer();
  if (nx) txt(ch, (nx[1] === "1" ? L.onat : L.offat) + " " + hm(nx[0]), 11, C.hint, "semi");
  if (nx) txt(card, dur(L, nx[0] - t), 20, nx[1] === "1" ? C.on : C.off, "num");
  const inner = width - 24, minute = d.m + (t - d.t) / 60, np = Math.min(100, minute / 14.4);
  const fresh = minute < 1440; // past midnight the data is of yesterday: no fact, no marker
  card.addImage(bar(inner, 10, slots(fresh ? d.f || "" : "", d.p || "", fresh ? np : 0), C.card, fresh ? np : null))
    .imageSize = new Size(inner, fresh ? 16 : 10);
  const hours = row(card);
  ["00", "06", "12", "18", "24"].forEach((h, i) => { if (i) hours.addSpacer(); txt(hours, h, 9, C.hint); });
  if (d.q) {
    const tl = row(card);
    txt(tl, L.tomorrow || "", 10, C.hint, "semi");
    tl.addSpacer();
    tl.addImage(bar(inner - 56, 8, slots("", d.q, 0), C.card)).imageSize = new Size(inner - 56, 8);
  }
  w.addSpacer();

  // the station's light and 12V output, when it has them
  const foot = [];
  if (d.lm != null) foot.push("💡 " + (d.lm ? L.y : L.n));
  if (d.dc != null) foot.push("🔌 12V " + (d.dc ? L.y : L.n));
  if (foot.length) txt(w, foot.join("   "), 11, C.hint);
  return w;
}

async function main() {
  const inApp = config.runsInApp && !config.runsInWidget;
  const given = [CONFIG, args.widgetParameter].find((v) => v && v.includes("|"));
  let cfg = given ? given.trim().split("|") : Keychain.contains(KEY) ? Keychain.get(KEY).split("|") : null;
  if (inApp && !given) {
    if (cfg) {
      const a = new Alert();
      a.title = "Anker UPS";
      a.addAction("Показать виджет");
      a.addAction("Изменить адрес / ключ");
      a.addCancelAction("Закрыть");
      const choice = await a.present();
      if (choice === 1) cfg = await settings();
      else if (choice !== 0) return Script.complete();
    } else cfg = await settings();
    if (!cfg) {
      const a = new Alert();
      a.title = "Anker UPS";
      a.title = "Anker UPS v" + VERSION;
      a.message = "Адрес и ключ не получены. Впишите их в строку CONFIG в начале скрипта: " +
        "\"http://100.x.y.z:8765|API_KEY|ru\"";
      a.addAction("OK");
      await a.present();
      return Script.complete();
    }
  }
  const { d, offline } = cfg ? await load(cfg) : { d: { L: { wait: "Запустите скрипт в Scriptable: адрес и ключ API" } }, offline: true };
  const w = build(d, offline);
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentLarge();
  Script.complete();
}

await main();
