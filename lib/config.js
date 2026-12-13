// ===== Email sequence (3 emails) for leads found on Reddit. Edit the wording here anytime. =====
// Days after the FIRST email when each email becomes due: Email 1 = day 0, Email 2 = day 3, Email 3 = day 7.
export const OFFSETS = [0, 3, 7];

const SITE = "https://www.spectres.pro";
// Set to true once BOTH /freelancers and /agencies pages are live: emails then link to the page that matches the lead's Type.
const AUDIENCE_PAGES = false;

const SIGN = "Best,\nSarmad Imran\nFounder, Spectres";
const OPTOUT = 'P.S. Not a fit? Reply "stop" and I won\'t email again.';
// Optional: set MAIL_FOOTER in your environment (e.g. your business address) and it is added to every email.
const FOOTER = process.env.MAIL_FOOTER ? `\n\n${process.env.MAIL_FOOTER}` : "";

// Sheet columns used here (r = one row):
// r[0] Name | r[3] Topic | r[4] Hook | r[5] Subreddit | r[6] Type (Agency / Freelancer)

// Topic (sheet column D) -> what the lead was talking about on Reddit.
//   short = subject for email 2, line = the pitch in email 1, goal = used in the last email
const TOPICS = {
  invoicing: {
    short: "Invoicing in one click",
    line: "Spectres turns tracked time into an invoice and emails it to your client in one click, so invoicing takes a minute instead of an evening.",
    goal: "getting paid faster",
  },
  clients: {
    short: "Every client in one place",
    line: "Spectres keeps every client, project and payment in one place, so nothing slips through the cracks.",
    goal: "keeping every client in one place",
  },
  tasks: {
    short: "What's urgent, at a glance",
    line: "Spectres shows what's urgent across all your clients and projects, so deadlines never sneak up on you.",
    goal: "never missing a deadline",
  },
  time: {
    short: "Tracked hours, billed",
    line: "Spectres tracks your time inside each project and turns it straight into an invoice.",
    goal: "billing every hour you track",
  },
  team: {
    short: "Your team in one dashboard",
    line: "Spectres lets you assign tasks to your team, see who is on what, and bill it all from one place.",
    goal: "keeping your team on track",
  },
  scaling: {
    short: "More clients, less admin",
    line: "Spectres handles the admin (clients, tasks and invoices) so you can take on more clients without more chaos.",
    goal: "taking on more clients without more admin",
  },
  starting: {
    short: "A clean setup from day one",
    line: "Spectres gives a new business a proper setup from day one: clients, projects, invoices and expenses in one place.",
    goal: "starting with a clean setup",
  },
  general: {
    short: "Clients, tasks, invoices",
    line: "Spectres puts clients, projects, time tracking and invoices in one place, so you can take on more clients without more admin.",
    goal: "less admin",
  },
};

// Other spellings you might type in the Topic column
const ALIAS = {
  invoice: "invoicing", invoices: "invoicing", payment: "invoicing", payments: "invoicing", latepayments: "invoicing", billing: "invoicing",
  client: "clients", clientmanagement: "clients", crm: "clients",
  task: "tasks", project: "tasks", projects: "tasks", deadlines: "tasks", deadline: "tasks", organization: "tasks",
  timetracking: "time", hours: "time", tracking: "time",
  contractors: "team", staff: "team", delegating: "team", hiring: "team",
  scale: "scaling", growth: "scaling", growing: "scaling", capacity: "scaling",
  start: "starting", new: "starting", launch: "starting", newagency: "starting", beginner: "starting",
};

function topic(tagRaw) {
  const key = (tagRaw || "").toLowerCase().replace(/[^a-z]/g, "");
  return TOPICS[key] || TOPICS[ALIAS[key]] || TOPICS.general;
}

// "r/freelance", "/r/freelance" and "freelance" all become "freelance"
const cleanSub = (s) => (s || "").trim().replace(/^\/?r\//i, "").replace(/[^A-Za-z0-9_]/g, "");

// Hook = a short phrase from their post. Links are ignored, long text is trimmed.
function cleanHook(s) {
  let h = (s || "").trim().replace(/^["'\u201c\u201d]+|["'\u201c\u201d.!?]+$/g, "").trim();
  if (!h || /https?:|www\./i.test(h)) return "";
  if (h.length > 70) h = h.slice(0, 70).replace(/\s+\S*$/, "");
  if (/^[A-Z][a-z]/.test(h)) h = h.charAt(0).toLowerCase() + h.slice(1);
  return h;
}

export function build(k, r) {
  if (![0, 1, 2].includes(k)) throw new Error("Only Emails 1-3 are defined in lib/config.js.");

  const name = (r[0] || "").trim();
  const t = topic(r[3]);
  const hook = cleanHook(r[4]);
  const sub = cleanSub(r[5]);
  const isFreelancer = /^free/i.test((r[6] || "").trim());
  const url = AUDIENCE_PAGES ? `${SITE}/${isFreelancer ? "freelancers" : "agencies"}` : SITE;
  const hi = !name ? "Hi there," : isFreelancer ? `Hi ${name},` : `Hi ${name} team,`;

  let subject, body;

  if (k === 0) {
    subject = sub ? `Your post on r/${sub}` : `Quick question ${name || "there"}`;
    const opener = sub && hook ? `Saw your post on r/${sub} about ${hook}.`
      : sub ? `Saw your post on r/${sub}.`
      : hook ? `Saw your post on Reddit about ${hook}.`
      : "";
    body = `${opener ? opener + "\n\n" : ""}${t.line}\n\nI'll set up your first client and invoice for you if you'd like to try it: ${url}`;
  } else if (k === 1) {
    subject = `${t.short}${name ? ", " + name : ""}`;
    body = `Following up on my note${sub ? ` about your r/${sub} post` : ""}. In Spectres you add a client, track time on the project, and send the invoice from that time in one click.\n\nHappy to set up your first client and invoice for you: ${url}`;
  } else {
    subject = `Last note${name ? ", " + name : ""}`;
    body = `Last note from me. If ${t.goal} is on your list, I'm happy to set up your first client and invoice for you: ${url}`;
  }

  return { subject, text: `${hi}\n\n${body}\n\n${SIGN}\n\n${OPTOUT}${FOOTER}` };
}