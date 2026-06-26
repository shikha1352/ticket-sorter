import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sortTicket } from "../src/classifier.js";

function sort(message) {
  return sortTicket({ ticket_id: "T-001", channel: "app", locale: "en", message });
}

describe("ticket sorter", () => {
  it("classifies wrong transfer sample", () => {
    const data = sort("I sent 3000 to wrong number");
    assert.equal(data.case_type, "wrong_transfer");
    assert.equal(data.severity, "high");
    assert.equal(data.department, "dispute_resolution");
  });

  it("classifies payment failed sample", () => {
    const data = sort("Payment failed but balance deducted");
    assert.equal(data.case_type, "payment_failed");
    assert.equal(data.severity, "high");
    assert.equal(data.department, "payments_ops");
  });

  it("classifies phishing sample and requires review", () => {
    const data = sort("Someone called asking my OTP, is that bKash?");
    assert.equal(data.case_type, "phishing_or_social_engineering");
    assert.equal(data.severity, "critical");
    assert.equal(data.department, "fraud_risk");
    assert.equal(data.human_review_required, true);
  });

  it("classifies refund sample", () => {
    const data = sort("Please refund my last transaction, I changed my mind");
    assert.equal(data.case_type, "refund_request");
    assert.equal(data.severity, "low");
  });

  it("classifies other sample", () => {
    const data = sort("App crashed when I opened it");
    assert.equal(data.case_type, "other");
    assert.equal(data.severity, "low");
  });

  it("does not ask for sensitive data in summaries", () => {
    const data = sort("A fake agent asked for my PIN and OTP");
    const summary = data.agent_summary.toLowerCase();
    const forbiddenPhrases = [
      "share pin",
      "share otp",
      "send pin",
      "send otp",
      "provide pin",
      "provide otp",
      "give pin",
      "give otp",
      "full card number"
    ];
    assert.equal(forbiddenPhrases.some((phrase) => summary.includes(phrase)), false);
  });
});
