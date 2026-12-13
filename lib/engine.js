import { google } from "googleapis";
import nodemailer from "nodemailer";
import { OFFSETS, build } from "./config";
import { getState, setState } from "./store";

// Sheet columns (A-O):
// A Name | B Website | C Email | D Tool Tag | E Signal | F Agency type | G Individuals |
// H 1st Message | I Status 1 | J 2nd Message | K Status 2 | L 3rd Message | M Status 3 | N Last Sent | O Replied
// "Message" cells hold the send date. "Status" cells hold Sent / Failed / etc.
const STEPS = 3;
const C = { email: 2, last: 13, replied: 14 };
const MSG = (k) => 7 + 2 * k; // 0-based index of the message-date column for email k
const ST = (k) => 8 + 2 * k; // 0-based index of the status column for email k
const L = (n) => String.fromCharCode(65 + n);

// Any of these in ANY status cell = no more emails to that prospect
const STOP = ["replied", "dropped", "signed up", "signedup", "failed", "deaf", "bounced", "unsubscribed", "stop"];
const NET = ["ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "ESOCKET", "ECONNECTION", "ENOTFOUND", "EDNS", "EAUTH"];
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v, d) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
// Anything written in the "Replied" column (Yes, Replied, a date...) stops the sequence, except an explicit no
const hasReplied = (v) => { const s = v.toLowerCase(); return s !== "" && !["no", "n", "false", "0"].includes(s); };

async function retry(fn, n = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= n - 1) throw e; await sleep(1500 * (i + 1)); }
  }
}

// Current date / hour / weekday in the sending timezone (default: US Eastern, where most prospects read email)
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

// Total emails successfully sent = number of filled "message date" cells (H, J, L)
export async function getSentCount() {
  const c = globalThis.__cnt;
  if (c && Date.now() - c.t < 60000) return c.n;
  const { sheets, id, tab } = await connect();
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: id, range: `'${tab}'!H2:M` });
  let n = 0;
  for (const row of res.data.values || []) for (const j of [0, 2, 4]) if ((row[j] || "").trim()) n++;
  globalThis.__cnt = { n, t: Date.now() };
  return n;
}

// Sends mail either through the Gmail API (HTTPS, works when SMTP is blocked) or plain SMTP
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

async function work(force) {
  const clk = clock();
  const start = num(process.env.SEND_START_HOUR, 9);
  const end = num(process.env.SEND_END_HOUR, 17);
  const inWindow = clk.hour >= start && clk.hour < end;
  const weekendOk = (process.env.SEND_WEEKENDS || "off").toLowerCase() === "on";
  const isWeekend = clk.weekday === "Sat" || clk.weekday === "Sun";

  // Only send during business hours on weekdays (a manual "force" run skips this check)
  if (!force && (!inWindow || (!weekendOk && isWeekend))) return "";

  const { sheets, id, tab } = await connect();
  const res = await retry(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `'${tab}'!A2:O` }));
  const now = Date.now();
  // Follow-ups are ON unless FOLLOWUPS=off is set in the environment
  const followups = (process.env.FOLLOWUPS || "on").toLowerCase() !== "off";
  const deafDays = num(process.env.DEAF_DAYS, 3);

  const seen = new Set();
  const fresh = [], follow = [], deaf = [];
  let sentNew = 0, sentFU = 0; // emails already sent today

  (res.data.values || []).forEach((raw, i) => {
    const r = Array.from({ length: 15 }, (_, j) => String(raw[j] ?? "").trim());

    // Count today's sends first, so the daily limits survive restarts (the sheet is the source of truth)
    for (let k = 0; k < STEPS; k++) if (r[MSG(k)] === clk.day) (k === 0 ? sentNew++ : sentFU++);

    const email = r[C.email].toLowerCase();
    if (!isEmail(email)) return;
    if (seen.has(email)) return; // same address twice in the sheet: only the first row is used
    seen.add(email);

    const st = [...Array(STEPS)].map((_, k) => r[ST(k)].toLowerCase());
    if (st.some((s) => STOP.includes(s)) || hasReplied(r[C.replied])) return;

    if (!followups) { // FIRST EMAIL ONLY
      if (st[0] === "sent") return;
      fresh.push({ row: i + 2, k: 0, r });
      return;
    }

    if (st[STEPS - 1] === "sent") { // all 3 sent and no reply after DEAF_DAYS -> mark Deaf
      const d = Date.parse(r[MSG(STEPS - 1)]);
      if (!isNaN(d) && now >= d + deafDays * 864e5) deaf.push(i + 2);
      return;
    }

    const k = st.findIndex((s) => s !== "sent");
    if (k === 0) { fresh.push({ row: i + 2, k: 0, r }); return; }

    // Follow-up timing: OFFSETS[k] days after the first email, and at least 2 days after the previous one
    const first = Date.parse(r[MSG(0)]);
    const prev = Date.parse(r[MSG(k - 1)]);
    if (isNaN(first) || isNaN(prev)) return;
    if (now < first + OFFSETS[k] * 864e5 || now < prev + 2 * 864e5) return;
    follow.push({ row: i + 2, k, r });
  });

  for (const row of deaf)
    await retry(() => sheets.spreadsheets.values.update({
      spreadsheetId: id, valueInputOption: "RAW", range: `'${tab}'!${L(ST(STEPS - 1))}${row}`, requestBody: { values: [["Deaf"]] },
    }));

  // Daily limits: DAILY_NEW first emails + DAILY_FOLLOWUP follow-ups, spread evenly over the send window
  const hoursLeft = Math.max(1, inWindow ? end - clk.hour : end - start);
  const quotaNew = Math.ceil(Math.max(0, num(process.env.DAILY_NEW, 10) - sentNew) / hoursLeft);
  const quotaFU = Math.ceil(Math.max(0, num(process.env.DAILY_FOLLOWUP, 20) - sentFU) / hoursLeft);

  follow.sort((a, b) => b.k - a.k || a.row - b.row); // later follow-ups first, then oldest rows
  const batch = [...follow.slice(0, quotaFU), ...fresh.slice(0, quotaNew)];
  if (!batch.length) return "";

  const send = makeSender();

  let warn = "";
  for (let n = 0; n < batch.length; n++) {
    const d = batch[n];
    const { subject, text } = build(d.k, d.r);
    let status = "Sent";
    try {
      await send({ from: `${process.env.FROM_NAME || "Sarmad"} <${process.env.SMTP_USER}>`, to: d.r[C.email], subject, text });
    } catch (e) {
      // Connection / login problems are NOT the prospect's fault: stop, leave rows Pending, show the error.
      const api = process.env.MAIL_MODE === "api";
      if (NET.includes(e.code) || [401, 403, 429].includes(Number(e.code)) || /timeout|invalid_grant|unauthorized_client/i.test(e.message))
        throw new Error(api ? `Gmail API error: ${e.message}`
          : e.code === "EAUTH" ? "Gmail rejected the login. Check SMTP_USER and SMTP_PASS (app password)."
          : `Cannot reach mail server (${e.code || e.message}). Check SMTP port or network.`);
      status = "Failed"; warn = `Address rejected: ${d.r[C.email]}`;
    }

    // Write the result to the sheet right away (message date + status, and Last Sent)
    const sent = status === "Sent";
    const data = [{ range: `'${tab}'!${L(MSG(d.k))}${d.row}:${L(ST(d.k))}${d.row}`, values: [[sent ? clk.day : "", status]] }];
    if (sent) data.push({ range: `'${tab}'!${L(C.last)}${d.row}`, values: [[clk.day]] });
    await retry(() => sheets.spreadsheets.values.batchUpdate({ spreadsheetId: id, requestBody: { valueInputOption: "RAW", data } }));
    globalThis.__cnt = null;

    // Random pause between emails so the sending pattern looks human
    if (n < batch.length - 1) {
      const base = num(process.env.SEND_DELAY_MS, 8000);
      await sleep(base + Math.random() * base * 0.5);
    }
  }
  return warn;
}

export async function runBatch({ force = false } = {}) {
  if (globalThis.__busy) return;
  const prev = await getState();
  if (!force && prev.lastRunMs && Date.now() - prev.lastRunMs < 50 * 60 * 1000) return;
  globalThis.__busy = true;
  await setState({ lastRunMs: Date.now(), lastRun: new Date().toISOString() });
  try { await setState({ ok: true, error: await work(force) }); }
  catch (e) { await setState({ ok: false, error: e.message }); console.error(e.message); }
  finally { globalThis.__busy = false; }
}