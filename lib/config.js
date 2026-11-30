// ===== Single email (first email only). Edit the wording here anytime. =====
// Keep FOLLOWUPS off in Vercel (the default): only Email 1 exists in this file.
export const OFFSETS = [0];

const SIGN = "Best,\nSarmad Imran\nFounder, Spectres";

export function build(k, r) {
  if (k !== 0) throw new Error("Only Email 1 is defined in lib/config.js. Keep FOLLOWUPS off.");

  const agency = r[0];

  return {
    subject: `Quick Question ${agency}`,
    text: `Hi ${agency} team,

Spectres helps agencies stop chasing invoices and juggling tools.

Worth a quick look? spectres.pro

${SIGN}`,
  };
}