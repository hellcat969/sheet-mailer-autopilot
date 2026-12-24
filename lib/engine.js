import { google } from "googleapis";
import nodemailer from "nodemailer";
import { OFFSETS, build, leadType } from "./config";
import { getState, setState } from "./store";

// Sheet columns (A-O):
// A Name | B Instagram | C Website | D Email | E Type | F Service | G City | H Detail |
// I Status | J Email 1 | K Follow-up 1 | L Follow-up 2 | M Follow-up 3 | N Last Sent | O Notes
// J-M hold send dates. Status: Pending, Sent, Replied, Deaf, Failed.
const STEPS = OFFSETS.length; // 4 at most (columns J-M)
const C = { email: 3, type: 4, status: 8, first: 9, last: 13 };
const L = (n) => String.fromCharCode(65 + n);

const NET = ["ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "ESOCKET", "ECONNECTION", "ENOTFOUND", "EDNS", "EAUTH"];
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v, d) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

async function retry(fn, n = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= n - 1) throw e; await sleep(1500 * (i + 1)); }
  }
}

// Current date / hour / weekday in the sending timezone (default: US Eastern)
function clock() {
  const tz = process.env.SEND_TZ || "America/New_York";
  const now = new Date();
  return {
    day: now.toLocaleDateString("en-CA", { timeZone: tz }), // YYYY-MM-DD
    hour: Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now)),
    weekday: new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now),
  };
}

async function connect() {
  const id = process.env.SHEET_LINK?.match(/\/d\/([\w-]+)/)?.[1];
  if (!id) throw new Error("SHEET_LINK is missing or invalid in .env.local");
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_CLIENT_EMAIL,
    key: (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const sheets = google.sheets({ version: "v4", auth });
  const tab = (await sheets.spreadsheets.get({ spreadsheetId: id })).data.sheets[0].properties.title;
  return { sheets, id, tab };
}

// Total emails sent = filled date cells in J-M
export async function getSentCount() {
  const c = globalThis.__cnt;
  if (c && Date.now() - c.t < 60000) return c.n;
  const { sheets, id, tab } = await connect();
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: id, range: `'${tab}'!J2:M` });
  let n = 0;
  for (const row of res.data.values || []) for (const v of row) if (String(v).trim()) n++;
  globalThis.__cnt = { n, t: Date.now() };
  return n;
}

// Sends mail through the Gmail API (HTTPS) or plain SMTP
function makeSender() {
  if (process.env.MAIL_MODE === "api") {
    const oauth = new google.auth.OAuth2(process.env.GMAIL_CLIENT_ID, process.env.GMAIL_CLIENT_SECRET);
    oauth.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
    const gmail = google.gmail({ version: "v1", auth: oauth });
    return async ({ from, to, subject, text }) => {
      const mime = [
        `From: ${from}`, `To: ${to}`,
        `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
        "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64", "",
        Buffer.from(text).toString("base64"),
      ].join("\r\n");
      await gmail.users.messages.send({ userId: "me", requestBody: { raw: Buffer.from(mime).toString("base64url") } });
    };
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const m = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465, requireTLS: port !== 465,
    family: 4, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 30000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return (o) => m.sendMail(o);
}

// True only when the address itself is bad (not a login, network or daily-limit problem)
function badAddress(e) {
  if (NET.includes(e.code) || /limit|quota|5\.4\.5/i.test(e.message)) return false;
  if (e.responseCode >= 550 && e.responseCode <= 553) return /5\.1\.|recipient|user unknown|mailbox/i.test(e.message);
  return Number(e.code) === 400 && /to header|recipient/i.test(e.message);
}

async function work(force) {
  const clk = clock();
  const start = num(process.env.SEND_START_HOUR, 9);
  const end = num(process.env.SEND_END_HOUR, 17);
  const inWindow = clk.hour >= start && clk.hour < end;
  const weekendOk = (process.env.SEND_WEEKENDS || "off").toLowerCase() === "on";
  const isWeekend = clk.weekday === "Sat" || clk.weekday === "Sun";
  if (!force && (!inWindow || (!weekendOk && isWeekend))) return "";

  const { sheets, id, tab } = await connect();
  const res = await retry(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `'${tab}'!A2:O` }));
  const followups = (process.env.FOLLOWUPS || "on").toLowerCase() !== "off";
  const deafDays = num(process.env.DEAF_DAYS, 3);

  const rows = (res.data.values || []).map((raw, i) => ({
    row: i + 2,
    r: Array.from({ length: 15 }, (_, j) => String(raw[j] ?? "").trim()),
  }));

  const fresh = [], follow = [], deaf = [];
  let sentNew = 0, sentFU = 0, noType = 0;

  // An address that replied or failed on ANY row is never emailed again
  const blocked = new Set(rows
    .filter(({ r }) => ["replied", "failed"].includes(r[C.status].toLowerCase()))
    .map(({ r }) => r[C.email].toLowerCase()));
  const seen = new Set();

  for (const { row, r } of rows) {
    // Count today's sends first so the daily limits survive restarts
    for (let k = 0; k < 4; k++) if (r[C.first + k] === clk.day) (k === 0 ? sentNew++ : sentFU++);

    const email = r[C.email].toLowerCase();
    if (!isEmail(email) || seen.has(email)) continue;
    seen.add(email);
    if (blocked.has(email)) continue;

    const status = r[C.status].toLowerCase();
    if (!["", "pending", "sent"].includes(status)) continue; // Replied, Deaf, Failed

    // Number of emails already sent = filled date cells, in order
    let k = 0;
    while (k < 4 && r[C.first + k]) k++;

    if (k >= STEPS) { // sequence finished
      if (daysBetween(r[C.first + k - 1], clk.day) >= deafDays) deaf.push(row);
      continue;
    }
    if (!leadType(r[C.type])) { noType++; continue; }
    if (k === 0) { fresh.push({ row, k, r }); continue; }
    if (!followups) continue;

    const late = daysBetween(r[C.first], clk.day) - OFFSETS[k];
    const gap = daysBetween(r[C.first + k - 1], clk.day);
    if (late >= 0 && gap >= 2) follow.push({ row, k, r, late });
  }

  if (deaf.length)
    await retry(() => sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: id,
      requestBody: { valueInputOption: "RAW", data: deaf.map((row) => ({ range: `'${tab}'!${L(C.status)}${row}`, values: [["Deaf"]] })) },
    }));

  // Daily limits: 10 new + up to 10 follow-ups, spread over the send window
  const hoursLeft = Math.max(1, inWindow ? end - clk.hour : end - start);
  const quotaNew = Math.ceil(Math.max(0, num(process.env.DAILY_NEW, 10) - sentNew) / hoursLeft);
  const quotaFU = Math.ceil(Math.max(0, num(process.env.DAILY_FOLLOWUP, 10) - sentFU) / hoursLeft);

  follow.sort((a, b) => b.late - a.late || a.row - b.row); // most overdue first
  const batch = [...follow.slice(0, quotaFU), ...fresh.slice(0, quotaNew)];
  let warn = noType ? `${noType} row(s) skipped: set Type to Freelancer or Agency.` : "";
  if (!batch.length) return warn;

  const send = makeSender();
  for (let n = 0; n < batch.length; n++) {
    const d = batch[n];
    const { subject, text } = build(d.k, d.r);
    let sent = true;
    try {
      await send({ from: `${process.env.FROM_NAME || "Sarmad"} <${process.env.SMTP_USER}>`, to: d.r[C.email], subject, text });
    } catch (e) {
      // Anything other than a bad address stops the run and leaves the row unchanged
      if (!badAddress(e)) throw new Error(`Sending stopped: ${e.message}`);
      sent = false; warn = `Address rejected: ${d.r[C.email]}`;
    }

    const data = [{ range: `'${tab}'!${L(C.status)}${d.row}`, values: [[sent ? "Sent" : "Failed"]] }];
    if (sent) {
      data.push({ range: `'${tab}'!${L(C.first + d.k)}${d.row}`, values: [[clk.day]] });
      data.push({ range: `'${tab}'!${L(C.last)}${d.row}`, values: [[clk.day]] });
    }
    await retry(() => sheets.spreadsheets.values.batchUpdate({ spreadsheetId: id, requestBody: { valueInputOption: "RAW", data } }));
    globalThis.__cnt = null;

    if (n < batch.length - 1) {
      const base = num(process.env.SEND_DELAY_MS, 8000);
      await sleep(base + Math.random() * base * 0.5);
    }
  }
  return warn;
}

export async function runBatch({ force = false } = {}) {
  if (globalThis.__busy) return;
  globalThis.__busy = true; // set before any await so two runs can't overlap
  try {
    const prev = await getState();
    if (!force && prev.lastRunMs && Date.now() - prev.lastRunMs < 50 * 60 * 1000) return;
    await setState({ lastRunMs: Date.now(), lastRun: new Date().toISOString() });
    try { await setState({ ok: true, error: await work(force) }); }
    catch (e) { await setState({ ok: false, error: e.message }); console.error(e.message); }
  } finally { globalThis.__busy = false; }
}