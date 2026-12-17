import type { LenderRuleset } from "./planning";

export interface RuleContext {
  amount: number;
  monthIndex: number;     // 1-based month the prepayment is applied
  emi: number;            // current EMI for that loan
  openingBalance: number; // balance at the prepayment month (proxy for year-opening)
  ruleset?: LenderRuleset;
  customMinPrepay?: number;
}

export interface RuleVerdict {
  ok: boolean;
  message: string;
}

export const HDFC_MIN_FLOOR = 5_000;
export const HDFC_MAX_ABS = 5_000_000; // ₹50 lakh / month

/** Validate one prepayment against floating-rate part-payment rules. */
export function validatePrepayment(ctx: RuleContext): RuleVerdict {
  if (ctx.amount <= 0) return { ok: true, message: "" };
  if (ctx.amount > ctx.openingBalance) {
    return { ok: false, message: `Above remaining balance (₹${Math.round(ctx.openingBalance).toLocaleString("en-IN")})` };
  }
  
  const ruleset = ctx.ruleset || "hdfc";

  if (ruleset === "none") {
    return { ok: true, message: "Valid · no rules enforced" };
  }

  if (ctx.monthIndex < 2) {
    return { ok: false, message: "Not allowed in month 1 (after 1 EMI only)" };
  }

  if (ruleset === "rbi") {
    if (ctx.amount > ctx.openingBalance) {
      return { ok: false, message: `Above remaining balance (₹${Math.round(ctx.openingBalance).toLocaleString("en-IN")})` };
    }
    return { ok: true, message: "Within RBI rules · zero prepayment penalty" };
  }

  if (ruleset === "custom") {
    const min = ctx.customMinPrepay || 0;
    if (ctx.amount < min) {
      return { ok: false, message: `Below custom minimum (₹${min.toLocaleString("en-IN")})` };
    }
    if (ctx.amount > ctx.openingBalance) {
      return { ok: false, message: `Above remaining balance` };
    }
    return { ok: true, message: "Within custom rules" };
  }

  if (ruleset === "sbi") {
    // SBI publishes no minimum or frequency for part-payments; only the no-penalty rule.
    return { ok: true, message: "Within SBI rules · no penalty (floating)" };
  }

  if (ruleset === "icici") {
    if (ctx.amount < ctx.emi) {
      return { ok: false, message: `Below minimum (₹${Math.round(ctx.emi).toLocaleString("en-IN")} = 1 EMI)` };
    }
    return { ok: true, message: "Within ICICI rules · no charge (floating)" };
  }

  // Default: HDFC
  const min = Math.max(HDFC_MIN_FLOOR, ctx.emi);
  if (ctx.amount < min) {
    return { ok: false, message: `Below minimum (₹${min.toLocaleString("en-IN")} = 1 EMI or ₹5,000)` };
  }
  const max = Math.min(HDFC_MAX_ABS, 0.75 * ctx.openingBalance);
  if (ctx.amount > max) {
    return { ok: false, message: `Above maximum (₹${Math.round(max).toLocaleString("en-IN")} = 75% of balance / ₹50L)` };
  }
  return { ok: true, message: "Within HDFC rules · no penalty" };
}

export const RULES_LAST_CHECKED = "June 2026";
export const BANK_RULES_LAST_CHECKED = "Dec 2026";

export const HDFC_RULES: { rule: string; detail: string }[] = [
  { rule: "Prepayment penalty", detail: "No prepayment or foreclosure fee on floating-rate home loans to individuals (RBI rule since 2014, now in the 2025 Directions). Fixed-rate loans may have a fee: check your sanction letter." },
  { rule: "Frequency", detail: "Once per calendar month (up to 12× a year)." },
  { rule: "Minimum", detail: "₹5,000 or 1 EMI — whichever is higher." },
  { rule: "Maximum", detail: "₹50 lakh/month or 75% of year-opening principal — whichever is lower." },
  { rule: "Timing", detail: "Only after the first EMI (not in month 1)." },
  { rule: "Source", detail: "From the repayment-tagged bank account, or a branch visit." },
];

export const SBI_RULES: { rule: string; detail: string }[] = [
  { rule: "Prepayment penalty", detail: "None on floating-rate home loans, whatever the loan age or the source of funds." },
  { rule: "Minimum", detail: "No minimum published." },
  { rule: "Frequency", detail: "Not published. Ask your branch." },
  { rule: "Fixed-rate loans", detail: "Check your sanction letter." },
];
export const SBI_SOURCE = "https://homeloans.sbi.bank.in/downloads/Terms-and-Conditions.pdf";

export const ICICI_RULES: { rule: string; detail: string }[] = [
  { rule: "Prepayment penalty", detail: "No part-prepayment charge on floating-rate loans to individuals. Fixed-rate loans may have a charge." },
  { rule: "Minimum", detail: "1 EMI." },
  { rule: "Frequency", detail: "Not published. Ask your branch." },
  { rule: "How to pay", detail: "Net Banking, iMobile app, NEFT or a branch." },
];
export const ICICI_SOURCE = "https://www.icici.bank.in/personal-banking/loans/home-loan/faqs";

export const BANK_RULESETS = {
  hdfc: { name: "HDFC", rules: HDFC_RULES, checked: RULES_LAST_CHECKED, source: "", sourceLabel: "HDFC's home-loan FAQ and RBI rules" },
  sbi: { name: "SBI", rules: SBI_RULES, checked: BANK_RULES_LAST_CHECKED, source: SBI_SOURCE, sourceLabel: "SBI home-loan terms and conditions" },
  icici: { name: "ICICI", rules: ICICI_RULES, checked: BANK_RULES_LAST_CHECKED, source: ICICI_SOURCE, sourceLabel: "ICICI home-loan FAQ" },
} as const;
