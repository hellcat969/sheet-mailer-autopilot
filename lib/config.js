// ===== Email sequence (3 emails). Edit the wording here anytime. =====
// Days after the FIRST email when each email becomes due: Email 1 = day 0, Email 2 = day 3, Email 3 = day 7.
export const OFFSETS = [0, 3, 7];

const SITE = "https://www.spectres.pro";
const SIGN = "Best,\nSarmad Imran\nFounder, Spectres";
const OPTOUT = 'P.S. Not a fit? Reply "stop" and I won\'t email again.';
// Optional: set MAIL_FOOTER in your environment (e.g. your business address) and it is added to every email.
const FOOTER = process.env.MAIL_FOOTER ? `\n\n${process.env.MAIL_FOOTER}` : "";

// Tool Tag (sheet column D) -> display name + compare page slug.
// page: null = no compare page yet, so the email links to the homepage instead.
// Add a line here whenever you publish a new /compare/<slug> page.
const TOOLS = {
  trello: { name: "Trello", page: "trello-alternative" },
  asana: { name: "Asana", page: "asana-alternative" },
  clickup: { name: "ClickUp", page: "clickup-alternative" },
  bonsai: { name: "Bonsai", page: "bonsai-alternative" },
  plutio: { name: "Plutio", page: "plutio-alternative" },
  moxie: { name: "Moxie", page: "moxie-alternative" }, // remove the page if /compare/moxie-alternative is not live
  honeybook: { name: "HoneyBook", page: null },
  freshbooks: { name: "FreshBooks", page: null },
  dubsado: { name: "Dubsado", page: null },
  notion: { name: "Notion", page: null },
};

// Accepts "Bonsai", "bonsai alternative", "Bonsai-Alternative", etc.
function tool(tagRaw) {
  const raw = (tagRaw || "").trim();
  const key = raw.toLowerCase().replace(/alternative/g, "").replace(/[^a-z0-9]/g, "");
  if (!key || ["none", "na", "other", "unknown"].includes(key)) return null;
  if (TOOLS[key]) return TOOLS[key];
  const name = raw.replace(/alternative/gi, "").replace(/[-_]+/g, " ").trim();
  return name ? { name: name.charAt(0).toUpperCase() + name.slice(1), page: null } : null;
}

// r = one sheet row: r[0] Name, r[3] Tool Tag
export function build(k, r) {
  if (![0, 1, 2].includes(k)) throw new Error("Only Emails 1-3 are defined in lib/config.js.");

  const agency = (r[0] || "").trim();
  const t = tool(r[3]);
  const url = t && t.page ? `${SITE}/compare/${t.page}` : SITE;
  const hi = agency ? `Hi ${agency} team,` : "Hi there,";
  const name = agency || "your team";

  let subject, body;

  if (k === 0) {
    subject = t ? `A simpler ${t.name} alternative for ${name}` : `Quick question ${name}`;
    body = t
      ? `Spectres puts clients, projects, time tracking and invoices in one place, so you can take on more clients without more admin.

I'll move your ${t.name} data over and set up your first invoice for you. Take a look: ${url}`
      : `Spectres puts clients, projects, time tracking and invoices in one place, so you can take on more clients without more admin.

You can start in a few minutes, and I'll set up your first client and invoice for you: ${url}`;
  } else if (k === 1) {
    subject = `Invoices in one click, ${name}`;
    body = `Quick follow-up. In Spectres you track time inside a project, turn it into an invoice, and email it to your client in one click.

You can start in a few minutes${t ? `, and I'll import your ${t.name} data` : ""}: ${url}`;
  } else {
    subject = `Last note, ${name}`;
    body = `Last note from me. If one place for clients, time and invoices sounds useful, I'm happy to set up your first client and invoice for you: ${url}`;
  }

  return { subject, text: `${hi}\n\n${body}\n\n${SIGN}\n\n${OPTOUT}${FOOTER}` };
}