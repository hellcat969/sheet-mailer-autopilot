"use client";
import { useEffect, useState } from "react";
import { Send, Clock, MapPin, CheckCircle2, AlertTriangle, LoaderCircle } from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Global CSS (injected as raw HTML so React never HTML-escapes it)   */
/* ------------------------------------------------------------------ */
const INK = "#4a3b2a";

const GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&display=swap');
@keyframes drift { from { transform: translateX(100vw); } to { transform: translateX(calc(-100% - 24px)); } }
@keyframes fly { from { transform: translateX(-30vw); } to { transform: translateX(110vw); } }
@keyframes bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-14px); } }
@keyframes flap { from { transform: rotate(-26deg); } to { transform: rotate(18deg); } }
@keyframes blink { 0%,92%,100% { transform: scaleY(1); } 96% { transform: scaleY(0.1); } }
@keyframes ground { from { background-position: 0 0; } to { background-position: -28px 0; } }
@keyframes sunpulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes pop { 0%,100% { transform: scaleY(1); } 50% { transform: scaleY(1.14); } }
.wing { transform-origin: 58px 58px; animation: flap 0.42s ease-in-out infinite alternate; }
.eye { transform-origin: 86px 40px; animation: blink 4.5s infinite; }
@media (prefers-reduced-motion: reduce) { .anim, .wing, .eye { animation: none !important; } }
`;

/* ------------------------------------------------------------------ */
/*  Cute bird (flappy style). mood: ok | checking | fault             */
/* ------------------------------------------------------------------ */
function Bird({
  mood = "ok",
  body = "#ffd23f",
  belly = "#fff3b0",
  cheek = "#ff9aa8",
  wing = "#ffffff",
  className = "",
  style,
}) {
  return (
    <svg viewBox="0 0 130 100" className={className} style={style} aria-hidden="true">
      {/* tail */}
      <path d="M24 52 Q6 44 8 60 Q10 74 26 66 Z" fill={body} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      {/* head tuft */}
      <path d="M54 22 Q51 8 60 12 M63 20 Q65 5 74 10" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
      {/* body */}
      <ellipse cx="62" cy="54" rx="42" ry="34" fill={body} stroke={INK} strokeWidth="4" />
      {/* belly */}
      <path d="M34 68 Q62 94 96 68 Q90 84 62 86 Q42 86 34 68 Z" fill={belly} />
      {/* cheek */}
      <circle cx="76" cy="60" r="6.5" fill={mood === "fault" ? "#ff6b6b" : cheek} opacity="0.85" />
      {/* eye */}
      <circle cx="86" cy="40" r="13" fill="#fff" stroke={INK} strokeWidth="4" />
      {mood === "fault" ? (
        <path d="M80 34 L92 46 M92 34 L80 46" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      ) : (
        <g className="eye">
          <circle cx={mood === "checking" ? 88 : 90} cy={mood === "checking" ? 36 : 41} r="5.5" fill={INK} />
          <circle cx={mood === "checking" ? 90 : 92} cy={mood === "checking" ? 34 : 38.5} r="1.8" fill="#fff" />
        </g>
      )}
      {/* sweat drop when something is wrong */}
      {mood === "fault" && (
        <path d="M48 18 Q55 28 48 33 Q41 28 48 18 Z" fill="#7fd3ff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      )}
      {/* beak */}
      <path d="M100 46 Q125 46 125 56 Q125 60 100 58 Z" fill="#ff8a3d" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M100 58 Q121 58 118 66 Q113 72 100 66 Z" fill="#ff6a3d" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      {/* wing (flaps) */}
      <g className="wing">
        <ellipse cx="46" cy="60" rx="21" ry="14" fill={wing} stroke={INK} strokeWidth="4" />
      </g>
    </svg>
  );
}

function Cloud({ w = 200, style, className = "" }) {
  return (
    <svg viewBox="0 0 200 100" width={w} className={className} style={style} aria-hidden="true">
      <g fill="#dff2ff">
        <circle cx="60" cy="66" r="32" />
        <circle cx="102" cy="51" r="40" />
        <circle cx="147" cy="66" r="30" />
        <rect x="30" y="66" width="145" height="30" rx="15" />
      </g>
      <g fill="#ffffff">
        <circle cx="60" cy="60" r="32" />
        <circle cx="102" cy="45" r="40" />
        <circle cx="147" cy="60" r="30" />
        <rect x="30" y="60" width="145" height="30" rx="15" />
      </g>
    </svg>
  );
}

function Pipe({ height, hanging = false, style }) {
  const g = "linear-gradient(90deg,#4f9f25 0%,#a6ec5b 28%,#d8ff95 40%,#7ed63a 62%,#4a9a22 100%)";
  return (
    <div className={`absolute flex ${hanging ? "flex-col-reverse" : "flex-col"} items-center`} style={style}>
      <div style={{ width: 74, height: 30, background: g, border: `3px solid ${INK}`, borderRadius: 6 }} />
      <div style={{ width: 62, height, background: g, borderLeft: `3px solid ${INK}`, borderRight: `3px solid ${INK}` }} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Scenery data (fixed values, so server and browser always match)    */
/* ------------------------------------------------------------------ */
const CLOUDS = [
  { top: "5%", w: 260, dur: 90, delay: -20 },
  { top: "17%", w: 170, dur: 120, delay: -75 },
  { top: "32%", w: 320, dur: 105, delay: -45 },
  { top: "50%", w: 210, dur: 130, delay: -100 },
  { top: "64%", w: 280, dur: 115, delay: -10 },
  { top: "10%", w: 150, dur: 150, delay: -125 },
  { top: "42%", w: 140, dur: 140, delay: -60 },
];

const FLYERS = [
  { top: "13%", w: 66, dur: 26, delay: -4, bob: 2.6, body: "#ffd23f", belly: "#fff3b0", cheek: "#ff9aa8" },
  { top: "27%", w: 48, dur: 34, delay: -18, bob: 3.1, body: "#ff8fb1", belly: "#ffe0ea", cheek: "#ff5f8f" },
  { top: "45%", w: 56, dur: 30, delay: -9, bob: 2.9, body: "#6ec6ff", belly: "#e3f5ff", cheek: "#ff9aa8" },
  { top: "21%", w: 40, dur: 40, delay: -30, bob: 3.4, body: "#ff7a6b", belly: "#ffe3de", cheek: "#ffd23f" },
  { top: "60%", w: 44, dur: 36, delay: -22, bob: 3.2, body: "#8ee6b0", belly: "#e4fbee", cheek: "#ff9aa8" },
];

const BARS = Array.from({ length: 24 }, (_, i) => 28 + Math.round(60 * Math.abs(Math.sin(i * 0.62 + 0.9))));

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

const CARD = "bg-white border-[3px] border-[#4a3b2a] rounded-[28px] shadow-[0_6px_0_rgba(74,59,42,0.25)]";

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Home() {
  const [d, setD] = useState(null);
  const [left, setLeft] = useState("--:--");
  const [pct, setPct] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [utcTime, setUtcTime] = useState("--:--:--");
  const [hello, setHello] = useState("Hello");

  useEffect(() => {
    setMounted(true);
    setHello(greeting());

    const clock = setInterval(() => {
      setUtcTime(new Date().toUTCString().split(" ")[4] || "00:00:00");
    }, 1000);

    const load = () =>
      fetch("/api/status")
        .then((r) => r.json())
        .then(setD)
        .catch(() =>
          setD((prev) => ({ ...(prev || {}), ok: false, error: "Cannot reach the telemetry server." }))
        );
    load();
    const poll = setInterval(load, 10000);

    const tick = () => {
      const n = new Date();
      const next = new Date(n);
      next.setHours(n.getHours() + 1, 0, 0, 0);
      const s = Math.floor((next.getTime() - n.getTime()) / 1000);
      setLeft(`${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`);
      setPct(1 - s / 3600);
    };
    tick();
    const countdown = setInterval(tick, 1000);

    return () => {
      clearInterval(clock);
      clearInterval(poll);
      clearInterval(countdown);
    };
  }, []);

  /* ---- status ---- */
  const state = !d ? "checking" : d.ok ? "ok" : "fault";
  const sent = typeof d?.sent === "number" ? d.sent.toLocaleString() : d?.sent ?? "—";
  const lastRun = d?.lastRun ? new Date(d.lastRun).toLocaleTimeString() : "—";
  const filled = mounted ? Math.round(pct * BARS.length) : 0;

  const report =
    state === "ok"
      ? `${hello}, Sarmad! Outreach Auto-pilot is cruising along and every routine is working as expected.`
      : state === "fault"
      ? `Oops, Sarmad! Outreach Auto-pilot needs your attention. ${d?.error || "An error was detected."}`
      : "Stretching my wings and checking the system. One moment, Sarmad.";

  const badge =
    state === "ok"
      ? { txt: "ALL GOOD", bg: "#b8f27b", fg: "#2c5e0e", Icon: CheckCircle2 }
      : state === "fault"
      ? { txt: "OOPS", bg: "#ffb4b4", fg: "#8a1c1c", Icon: AlertTriangle }
      : { txt: "CHECKING", bg: "#ffe58a", fg: "#7a5b00", Icon: LoaderCircle };

  const scoreOutline = `-3px -3px 0 ${INK}, 3px -3px 0 ${INK}, -3px 3px 0 ${INK}, 3px 3px 0 ${INK}, 0 7px 0 ${INK}`;

  return (
    <div
      className="relative w-full min-h-screen overflow-x-hidden text-[#3b2f22] selection:bg-[#ffd23f]"
      style={{
        fontFamily: "'Fredoka', ui-rounded, 'Nunito', system-ui, sans-serif",
        background: "linear-gradient(180deg,#6fcdfb 0%,#a5e3ff 42%,#d8f3ff 74%,#f2fbff 100%)",
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: GLOBAL_CSS }} />

      {/* ============ SKY SCENE ============ */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* sun */}
        <div
          className="absolute anim rounded-full"
          style={{
            top: "4%",
            right: "7%",
            width: 92,
            height: 92,
            background: "#ffd23f",
            border: `4px solid ${INK}`,
            boxShadow: "0 0 0 14px rgba(255,226,102,0.35), 0 0 0 32px rgba(255,226,102,0.18)",
            animation: "sunpulse 5s ease-in-out infinite",
          }}
        />

        {/* clouds */}
        {CLOUDS.map((c, i) => (
          <div
            key={i}
            className="absolute left-0 anim"
            style={{ top: c.top, animation: `drift ${c.dur}s linear ${c.delay}s infinite`, willChange: "transform" }}
          >
            <Cloud w={c.w} />
          </div>
        ))}

        {/* flying birds */}
        {FLYERS.map((f, i) => (
          <div
            key={i}
            className="absolute left-0 anim"
            style={{ top: f.top, animation: `fly ${f.dur}s linear ${f.delay}s infinite`, willChange: "transform" }}
          >
            <div className="anim" style={{ animation: `bob ${f.bob}s ease-in-out infinite` }}>
              <Bird body={f.body} belly={f.belly} cheek={f.cheek} style={{ width: f.w }} />
            </div>
          </div>
        ))}

        {/* hills */}
        <svg
          viewBox="0 0 1440 150"
          preserveAspectRatio="none"
          className="absolute left-0 w-full"
          style={{ bottom: 80, height: 150 }}
        >
          <path d="M0 150 L0 70 Q120 10 260 60 T520 50 T800 40 T1100 60 T1440 30 L1440 150 Z" fill="#cdf2a6" />
          <path d="M0 150 L0 110 Q160 60 340 100 T700 90 T1100 100 T1440 80 L1440 150 Z" fill="#a8e17b" />
        </svg>

        {/* pipes (wide screens only) */}
        <div className="hidden xl:block">
          <Pipe height={150} style={{ left: "2%", bottom: 80 }} />
          <Pipe height={110} style={{ right: "3%", bottom: 80 }} />
          <Pipe height={190} hanging style={{ right: "12%", top: 0 }} />
        </div>

        {/* scrolling ground */}
        <div className="absolute bottom-0 left-0 w-full flex flex-col" style={{ height: 80 }}>
          <div
            className="anim"
            style={{
              height: 28,
              borderTop: `4px solid ${INK}`,
              borderBottom: `4px solid ${INK}`,
              backgroundImage:
                "linear-gradient(135deg,#9be45a 25%,#86d142 25%,#86d142 50%,#9be45a 50%,#9be45a 75%,#86d142 75%)",
              backgroundSize: "28px 28px",
              animation: "ground 0.8s linear infinite",
            }}
          />
          <div className="flex-1" style={{ background: "#e7dd9a" }} />
        </div>
      </div>

      {/* ============ DASHBOARD ============ */}
      <main className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-5 pb-44 flex flex-col gap-5">
        {/* top bar */}
        <header className={`${CARD} px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex items-center gap-3">
            <span
              className="w-11 h-11 rounded-full grid place-items-center"
              style={{ background: "#ffd23f", border: `3px solid ${INK}` }}
            >
              <Bird mood="ok" style={{ width: 30 }} />
            </span>
            <span className="text-lg sm:text-xl font-semibold tracking-tight">Outreach Auto-pilot</span>
          </div>

          <div className="flex items-center gap-2 text-sm font-medium">
            <span
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full"
              style={{ background: "#e9f7ff", border: `2px solid ${INK}` }}
            >
              <MapPin className="w-3.5 h-3.5" strokeWidth={2.5} /> Sky sector 7
            </span>
            <span
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full tabular-nums"
              style={{ background: "#fff1bd", border: `2px solid ${INK}` }}
            >
              <Clock className="w-3.5 h-3.5" strokeWidth={2.5} /> {utcTime} UTC
            </span>
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          {/* ---------- EMAILS SENT ---------- */}
          <section className={`${CARD} p-5 sm:p-7 flex flex-col`} style={{ background: "#fffaf0" }}>
            <div className="flex items-center gap-2.5">
              <span
                className="w-9 h-9 rounded-full grid place-items-center text-white"
                style={{ background: "#ff8fb1", border: `3px solid ${INK}` }}
              >
                <Send className="w-4 h-4" strokeWidth={2.5} />
              </span>
              <span className="text-sm font-semibold tracking-widest text-[#8a6f55]">EMAILS SENT</span>
            </div>

            <div
              className="mt-4 font-bold leading-none tabular-nums text-white break-all"
              style={{ fontSize: "clamp(64px, 11vw, 128px)", textShadow: scoreOutline }}
            >
              {sent}
            </div>

            {/* pipe-style bars */}
            <div className="mt-8 flex items-end gap-[3px] h-24">
              {BARS.map((h, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-t-md ${i === filled ? "anim" : ""}`}
                  style={{
                    height: `${h}%`,
                    border: `2px solid ${INK}`,
                    background:
                      i < filled
                        ? "linear-gradient(90deg,#7ed63a,#b8f27b 45%,#6cc12f)"
                        : i === filled
                        ? "#ffd23f"
                        : "#e6f5ff",
                    transformOrigin: "bottom",
                    animation: i === filled ? "pop 1.2s ease-in-out infinite" : undefined,
                  }}
                />
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-2 text-sm font-medium">
              <span
                className="px-3 py-1.5 rounded-full"
                style={{ background: "#e9f7ff", border: `2px solid ${INK}` }}
              >
                Last run <b className="font-semibold">{lastRun}</b>
              </span>
            </div>
          </section>

          {/* ---------- RIGHT COLUMN ---------- */}
          <div className="flex flex-col gap-5">
            {/* status + mascot */}
            <section className={`${CARD} p-5 sm:p-6`}>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="anim shrink-0" style={{ animation: "bob 3s ease-in-out infinite" }}>
                  <Bird mood={state} className="w-28 sm:w-32" />
                </div>

                <div
                  className="relative flex-1 w-full rounded-3xl p-4"
                  style={{ background: "#fff6d6", border: `3px solid ${INK}` }}
                >
                  {/* speech bubble tail */}
                  <span
                    className="absolute w-4 h-4 rotate-45 -top-2 left-10 border-l-[3px] border-t-[3px] sm:top-8 sm:-left-2 sm:border-t-0 sm:border-b-[3px]"
                    style={{ background: "#fff6d6", borderColor: INK }}
                  />
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold tracking-widest text-[#8a6f55]">SYSTEM STATUS</span>
                    <span
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
                      style={{ background: badge.bg, color: badge.fg, border: `2px solid ${INK}` }}
                    >
                      <badge.Icon
                        className={`w-3.5 h-3.5 ${state === "checking" ? "animate-spin anim" : ""}`}
                        strokeWidth={2.75}
                      />
                      {badge.txt}
                    </span>
                  </div>
                  <p className="text-[15px] leading-relaxed font-medium">{report}</p>
                </div>
              </div>
            </section>

            {/* hourly flight */}
            <section className={`${CARD} p-5 sm:p-6`}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold tracking-widest text-[#8a6f55]">HOURLY FLIGHT</span>
                <span className="text-xl font-bold tabular-nums">{mounted ? Math.round(pct * 100) : 0}%</span>
              </div>

              <div className="relative mx-6 mt-2 h-16">
                {/* track */}
                <div
                  className="absolute left-0 right-0 bottom-2 h-4 rounded-full overflow-hidden"
                  style={{ background: "#e6f5ff", border: `3px solid ${INK}` }}
                >
                  <div
                    className="h-full"
                    style={{
                      width: `${mounted ? pct * 100 : 0}%`,
                      background: "linear-gradient(90deg,#7ed63a,#b8f27b)",
                      transition: "width 1s linear",
                    }}
                  />
                </div>
                {/* flying bird */}
                <div
                  className="absolute"
                  style={{
                    bottom: 14,
                    left: `${mounted ? pct * 100 : 0}%`,
                    transform: "translateX(-50%)",
                    transition: "left 1s linear",
                  }}
                >
                  <div className="anim" style={{ animation: "bob 1.8s ease-in-out infinite" }}>
                    <Bird mood={state} body="#ffd23f" style={{ width: 52 }} />
                  </div>
                </div>
              </div>

              <div className="mt-1 flex justify-between text-sm font-medium text-[#8a6f55]">
                <span>Takeoff</span>
                <span>
                  Next run in <b className="tabular-nums text-[#3b2f22] font-semibold">{mounted ? left : "--:--"}</b>
                </span>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}