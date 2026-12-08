// Heuristic spam scoring for contact-form submissions. Each matching rule
// adds points; a total of SPAM_THRESHOLD or more marks the submission as spam.
// Spam is still stored (flagged) but does not trigger an email notification.

const SPAM_THRESHOLD = 3;

// Bulk "lead gen" senders seen repeatedly in real submissions.
const BLOCKED_EMAIL_DOMAINS = /(^|\.)([a-z]*leadgen[a-z]*\.com|[a-z]*leadgeneration\.com|freeb2bdata\.(org|com))$/i;
const BLOCKED_EMAIL_LOCALS = /^marketinglists\d*$/i;

// Phrases a real brief could plausibly contain score 1; ones that only
// appear in spam score 2.
const WEAK_PHRASES = [/contact form/i, /per month/i, /wholesale/i];
const STRONG_PHRASES = [
  /the clock would/i,
  /\d+\s*%\s*off/i,
  /free shipping/i,
  /shop now/i,
  /b2b data/i,
  /reasons to run your outreach/i,
  /telegra\.ph/i,
];

function scoreSubmission({ name, email, agentGoal, company, formTs, now = Date.now() }) {
  const reasons = [];
  const add = (points, reason) => reasons.push({ points, reason });
  const [local = "", domain = ""] = email.toLowerCase().split("@");

  if (domain === "multifunnels.com") add(3, "uses our own domain");
  if (BLOCKED_EMAIL_DOMAINS.test(domain) || BLOCKED_EMAIL_LOCALS.test(local)) {
    add(3, "blocked sender");
  }

  // Bot-generated names like "RobertPup", "JeremyGON", "MichaelUpsen".
  if (/^[A-Z][a-z]{2,}[A-Z][A-Za-z]{1,}$/.test(name) && !/\s/.test(name)) {
    add(2, "concatenated name");
  }
  if (/^test$/i.test(name.trim())) add(2, "name is 'test'");

  const goal = agentGoal.trim();
  if (goal.length < 20) add(1, "very short message");
  if (/^test$/i.test(goal)) add(2, "message is 'test'");
  if (/https?:\/\/|www\./i.test(goal)) add(1, "link in message");
  const words = goal.split(/\s+/).filter(Boolean);
  const longWords = words.filter((w) => /^[a-z]{13,}$/i.test(w)).length;
  if (longWords >= 2 && words.length < 15) add(2, "gibberish words");
  const phrasePoints =
    WEAK_PHRASES.filter((re) => re.test(goal)).length +
    2 * STRONG_PHRASES.filter((re) => re.test(goal)).length;
  if (phrasePoints) add(Math.min(phrasePoints, 4), "spam phrases");

  // Time trap: the page stamps the form when it loads. Missing, implausible,
  // or sub-3-second fills are typical of scripted posting.
  const ts = Number(formTs);
  if (!ts) add(1, "no form timestamp");
  else if (now - ts < 3000) add(2, "submitted too fast");
  else if (now - ts > 24 * 60 * 60 * 1000 || ts > now + 60000) add(1, "stale timestamp");

  const score = reasons.reduce((sum, r) => sum + r.points, 0);
  return { score, isSpam: score >= SPAM_THRESHOLD, reasons: reasons.map((r) => r.reason) };
}

module.exports = { scoreSubmission, SPAM_THRESHOLD };
