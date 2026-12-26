// Formatowanie, daty i drobne narzędzia DOM. Bez stanu aplikacji.
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Opisy z Intervals (Markdown): nagłówki, pogrubienie, listy i linki https. Najpierw esc, więc HTML z opisu nigdy nie działa.
export const md = s => esc(String(s ?? "").trim()).split(/\n{2,}/).map(b => {
  const inl = t => t.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return `<p>${b.split("\n").map(l => /^#{1,6}\s/.test(l) ? `<strong class="mh">${inl(l.replace(/^#+\s*/, ""))}</strong>` : inl(l.replace(/^\s*[-*]\s+/, "• "))).join("<br>").replace(/<\/strong><br>/g, "</strong>")}</p>`;
}).join("");
export const fmt = (x, d = 0) => Number.isFinite(x) ? (Math.round(x * 10 ** d) / 10 ** d).toFixed(d).replace(".", ",").replace("-", "−") : "–";
export const sgn = (x, d = 0) => { const s = fmt(Math.abs(x), d); return /[1-9]/.test(s) ? (x > 0 ? "+" : "−") + s : s; };
export const num = v => { const x = parseFloat(String(v ?? "").trim().replace(",", ".")); return Number.isFinite(x) ? x : null; };
export const plural = (n, one, few, many) => n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

// Czas: 5400 s -> "1:30 h", 95 s -> "1:35"
export const hm = s => { const m = Math.round((s || 0) / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
export const clock = s => { const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = String(t % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
export const pace = ms => ms > 0 ? clock(1000 / ms) : "–"; // m/s -> min/km

export const parseD = s => new Date(s + "T12:00:00");
export const iso = d => { const p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export const todayISO = () => iso(new Date());
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
export const mondayOf = d => addDays(d, -((parseD(d).getDay() + 6) % 7)); // tydzień zawsze od poniedziałku
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && iso(parseD(s)) === s;
export const DOW = ["Nd", "Pn", "Wt", "Śr", "Cz", "Pt", "Sb"];
export const DOWL = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
const MON = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
export const dnum = s => { const d = parseD(s); return `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const dlong = s => { const d = parseD(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
export const dayName = (s, today = todayISO()) => ({ 0: "Dziś", "-1": "Wczoraj", 1: "Jutro" })[daysBetween(today, s)] || DOWL[parseD(s).getDay()].replace(/^./, c => c.toUpperCase());
const MONS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
// Podziałka osi czasu treningu: [{ s, text }]
export function timeTicks(a, b, n = 5) {
  const step = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400].find(x => (b - a) / x <= n) || 28800, out = [];
  for (let s = Math.ceil(a / step) * step; s <= b; s += step) out.push({ s, text: step < 60 ? clock(s) : s >= 3600 ? hm(s) : `${s / 60}′` });
  return out;
}
// Podziałka osi dni od dates[a] do dates[b]: dni, tygodnie albo miesiące: [{ i, text }]
export function dayTicks(dates, a, b, n = 6) {
  const span = b - a, out = [];
  if (span <= 70) { const step = [1, 2, 3, 7, 14].find(x => span / x <= n) || 14; for (let i = b; i >= a; i -= step) out.unshift({ i, text: dnum(dates[i]) }); return out; }
  for (let i = a; i <= b; i++) if (dates[i].endsWith("-01")) { const m = +dates[i].slice(5, 7) - 1; out.push({ i, text: m ? MONS[m] : dates[i].slice(0, 4) }); }
  const k = Math.ceil(out.length / n); return out.filter((_, i) => i % k === 0);
}
