// ===== Email sequences for leads found on Instagram. Edit the wording here anytime. =====
// Days after the FIRST email when each one is due: Email 1 = day 0, follow-ups = days 3, 7 and 12.
// Want fewer follow-ups? Shorten this list, e.g. [0, 3].
export const OFFSETS = [0, 3, 7, 12];

const SITE = "https://www.spectres.pro";
// Set to true once BOTH /freelancers and /agencies pages are live.
const AUDIENCE_PAGES = false;

const SIGN = "Best,\nSarmad Imran\nFounder, Spectres";
const OPTOUT = 'P.S. Not a fit? Reply "stop" and I won\'t email again.';
// Set MAIL_FOOTER to your postal address. It is added to every email.
const FOOTER = process.env.MAIL_FOOTER ? `\n\n${process.env.MAIL_FOOTER}` : "";

// Sheet columns used here (r = one row):
// r[0] Name | r[4] Type (Agency / Freelancer) | r[5] Service | r[7] Detail

const SEQUENCES = {
  freelancer: [
    (d) => ({
      subject: `${d.name || "Quick one"}, who still owes you?`,
      body: `${d.opener}\n\nSpectres keeps your clients, tasks, time and invoices in one place, so you know what's due and who hasn't paid.\n\nYou can see how it works here: ${d.url}`,
    }),
    (d) => ({
      subject: "Tracked hours to invoice",
      body: `Quick follow-up. In Spectres you track time on a project, turn it into an invoice and email it to your client. Nothing to retype.\n\nTry it with one client: ${d.url}`,
    }),
    (d) => ({
      subject: "Want me to set it up?",
      body: `Busy week? I can help you add your first client and invoice. Just reply "set up".\n\n${d.url}`,
    }),
    (d) => ({
      subject: "Closing the loop",
      body: `This is my last note. You can start with up to 5 clients and 5 invoices a month, no card needed.\n\nHere if you need it: ${d.url}`,
    }),
  ],
  agency: [
    (d) => ({
      subject: `Quick question, ${d.name || "there"}`,
      body: `${d.opener}\n\nSpectres puts your clients, projects, team tasks and invoices in one workspace, so you can see who's doing what and what's unpaid.\n\nYou can see how it works here: ${d.url}`,
    }),
    (d) => ({
      subject: "Fewer tabs for your team",
      body: `Quick follow-up. Every task in Spectres has a deadline and its own private chat, so updates don't get buried.\n\nTry it on one project: ${d.url}`,
    }),
    (d) => ({
      subject: "Want me to set up one project?",
      body: `I can help you set up your first client project with your team. Just reply "set up".\n\n${d.url}`,
    }),
    (d) => ({
      subject: "Closing the loop",
      body: `This is my last note. You can start with up to 3 team members, no card needed.\n\nHere if you need it: ${d.url}`,
    }),
  ],
};

// "Freelancer" or "Agency" in the Type column. Anything else returns "" and the row is skipped.
export function leadType(value) {
  const v = (value || "").trim().toLowerCase();
  if (v.startsWith("free")) return "freelancer";
  if (v.startsWith("agenc")) return "agency";
  return "";
}

// Detail = a short phrase such as "your bakery rebrand post". Links are ignored.
function clean(s, max = 80) {
  let t = (s || "").trim().replace(/[.!?]+$/, "");
  if (/https?:|www\./i.test(t)) return "";
  if (t.length > max) t = t.slice(0, max).replace(/\s+\S*$/, "");
  return t;
}

export function build(k, r) {
  const type = leadType(r[4]);
  if (!type) throw new Error("Type must be Freelancer or Agency.");
  const make = SEQUENCES[type][k];
  if (!make) throw new Error(`No email ${k + 1} in lib/config.js.`);

  const name = clean(r[0], 40);
  const service = clean(r[5], 40).toLowerCase();
  const detail = clean(r[7]);
  const opener = detail ? `Saw ${detail} on Instagram.`
    : service ? `Found you on Instagram while looking at ${service}${type === "agency" ? " agencies" : " work"}.`
    : "Found you on Instagram.";
  const url = AUDIENCE_PAGES ? `${SITE}/${type === "agency" ? "agencies" : "freelancers"}` : SITE;
  const hi = !name ? "Hi there," : type === "agency" ? `Hi ${name} team,` : `Hi ${name},`;

  const { subject, body } = make({ name, opener, url });
  return { subject, text: `${hi}\n\n${body}\n\n${SIGN}\n\n${OPTOUT}${FOOTER}` };
}