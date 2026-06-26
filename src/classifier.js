const CASE_KEYWORDS = {
  phishing_or_social_engineering: [
    "otp",
    "pin",
    "password",
    "passcode",
    "card number",
    "cvv",
    "verification code",
    "code",
    "scam",
    "fraud",
    "fraudster",
    "fake",
    "phishing",
    "called asking",
    "asked for",
    "share my",
    "bkash agent",
    "nagad agent",
    "rocket agent"
  ],
  wrong_transfer: [
    "wrong number",
    "wrong recipient",
    "wrong account",
    "wrong person",
    "mistakenly sent",
    "sent by mistake",
    "send by mistake",
    "mistake transfer",
    "wrong transfer",
    "recover",
    "get it back"
  ],
  payment_failed: [
    "payment failed",
    "transaction failed",
    "failed transaction",
    "balance deducted",
    "money deducted",
    "amount deducted",
    "charged",
    "debited",
    "did not go through",
    "not successful",
    "pending"
  ],
  refund_request: [
    "refund",
    "return my money",
    "money back",
    "changed my mind",
    "cancel order",
    "cancelled order",
    "merchant refund",
    "reverse",
    "reversal"
  ]
};

const DEPARTMENT_BY_CASE = {
  wrong_transfer: "dispute_resolution",
  payment_failed: "payments_ops",
  refund_request: "customer_support",
  phishing_or_social_engineering: "fraud_risk",
  other: "customer_support"
};

const VALID_CHANNELS = new Set(["app", "sms", "call_center", "merchant_portal"]);
const VALID_LOCALES = new Set(["bn", "en", "mixed"]);
const MONEY_RE = /(?:(?:bdt|tk|taka)\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:bdt|tk|taka)?/i;

function normalize(text) {
  return String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function countMatches(text, keywords) {
  return keywords.reduce((count, keyword) => count + (text.includes(keyword) ? 1 : 0), 0);
}

function classifyCase(message) {
  const text = normalize(message);
  const scores = Object.fromEntries(
    Object.entries(CASE_KEYWORDS).map(([caseType, keywords]) => [caseType, countMatches(text, keywords)])
  );

  if (scores.phishing_or_social_engineering > 0) {
    return {
      caseType: "phishing_or_social_engineering",
      confidence: Math.min(0.96, 0.78 + scores.phishing_or_social_engineering * 0.06)
    };
  }

  const orderedCases = ["wrong_transfer", "payment_failed", "refund_request"];
  const bestCase = orderedCases.reduce((best, current) => (scores[current] > scores[best] ? current : best));

  if (scores[bestCase] === 0) {
    return { caseType: "other", confidence: 0.62 };
  }

  return {
    caseType: bestCase,
    confidence: Math.min(0.94, 0.72 + scores[bestCase] * 0.06)
  };
}

function detectAmount(message) {
  const match = String(message || "").match(MONEY_RE);
  if (!match) return null;

  const amount = match[1].replace(/,/g, "");
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return null;

  return amount.includes(".") ? amount.replace(/0+$/, "").replace(/\.$/, "") : amount;
}

function severityFor(caseType, message) {
  const text = normalize(message);
  const amount = detectAmount(message);
  const highAmount = amount !== null && Number(amount) >= 1000;
  const urgentWords = ["urgent", "immediately", "asap", "emergency"].some((word) => text.includes(word));

  if (caseType === "phishing_or_social_engineering") return "critical";
  if (caseType === "wrong_transfer" || caseType === "payment_failed") {
    return highAmount || text.includes("deducted") || urgentWords ? "high" : "medium";
  }
  if (caseType === "refund_request") {
    return ["contested", "unauthorized", "not received"].some((word) => text.includes(word)) ? "medium" : "low";
  }
  return "low";
}

function departmentFor(caseType, severity, message) {
  const text = normalize(message);
  if (
    caseType === "refund_request" &&
    (severity !== "low" || ["contested", "unauthorized", "dispute"].some((word) => text.includes(word)))
  ) {
    return "dispute_resolution";
  }
  return DEPARTMENT_BY_CASE[caseType];
}

function safeSummary(caseType, message) {
  const amount = detectAmount(message);

  if (caseType === "wrong_transfer") {
    const amountText = amount ? ` of ${amount} BDT` : "";
    return `Customer reports sending money${amountText} to the wrong recipient and requests recovery.`;
  }
  if (caseType === "payment_failed") {
    const amountText = amount ? ` involving ${amount} BDT` : "";
    return `Customer reports a failed payment${amountText}, with concern that the balance may have been deducted.`;
  }
  if (caseType === "refund_request") {
    return "Customer requests a refund or reversal for a recent transaction.";
  }
  if (caseType === "phishing_or_social_engineering") {
    return "Customer reports suspicious contact or credential-seeking behavior that may indicate social engineering.";
  }
  return "Customer reports a general app or account issue that needs support review.";
}

function validateTicket(input) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return "Request body must be a JSON object.";
  }
  if (typeof input.ticket_id !== "string" || input.ticket_id.trim() === "") {
    return "ticket_id is required and must be a non-empty string.";
  }
  if (typeof input.message !== "string" || input.message.trim() === "") {
    return "message is required and must be a non-empty string.";
  }
  if (input.channel !== undefined && !VALID_CHANNELS.has(input.channel)) {
    return "channel must be one of: app, sms, call_center, merchant_portal.";
  }
  if (input.locale !== undefined && !VALID_LOCALES.has(input.locale)) {
    return "locale must be one of: bn, en, mixed.";
  }
  return null;
}

function sortTicket(ticket) {
  const validationError = validateTicket(ticket);
  if (validationError) {
    const error = new Error(validationError);
    error.statusCode = 400;
    throw error;
  }

  const { caseType, confidence } = classifyCase(ticket.message);
  const severity = severityFor(caseType, ticket.message);
  const department = departmentFor(caseType, severity, ticket.message);

  return {
    ticket_id: ticket.ticket_id,
    case_type: caseType,
    severity,
    department,
    agent_summary: safeSummary(caseType, ticket.message),
    human_review_required: severity === "critical" || caseType === "phishing_or_social_engineering",
    confidence: Number(confidence.toFixed(2))
  };
}

export { sortTicket, validateTicket };
