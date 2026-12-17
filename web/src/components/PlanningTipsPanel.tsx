import { useState } from "react";
import type { LoanResult } from "../engine/planning";

interface Props {
  results: LoanResult[];
}

const TIPS = [
  { trigger: "highRate", text: "Your interest rate is above 9%. Even a 0.25% reduction via balance transfer could save lakhs over tenure." },
  { trigger: "lowPrepay", text: "You have no prepayments configured. Adding ₹5,000/month from Month 1 can reduce the payoff timeline." },
  { trigger: "longTenure", text: "Tenure above 20 years can produce a high interest share. Test extra payments in years 1 to 5." },
  { trigger: "multiLoan", text: "With multiple loans, compare the avalanche strategy by prioritizing the highest interest rate first." },
  { trigger: "emiTooHigh", text: "Your EMIs add up to more than ₹60,000 a month. Check they stay under about 40% of your take-home pay (enter it in Risk checks)." },
  { trigger: "goodSaver", text: "You're on track to save significant interest! Consider using the saved EMI budget to build an emergency fund (6 months of expenses)." },
  { trigger: "taxOptimize", text: "Old tax regime only: up to ₹2 L of home loan interest a year is deductible (Section 22 (old 24(b)), home you live in). The new regime has no such deduction." },
  { trigger: "balanceTransfer", text: "If your existing loan rate is 1%+ above current market rate, a balance transfer to a new lender could be worth exploring." },
];

export function PlanningTipsPanel({ results }: Props) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  if (results.length === 0) return null;

  const totalInterestSaved = results.reduce((s, r) => s + r.comparison.interestSaved, 0);
  const avgRate = results.reduce((s, r) => s + r.loan.ratePct, 0) / results.length;
  const hasPrepay = results.some((r) => r.plan.rows.some((row) => row.prepayment > 0));
  const maxTenure = Math.max(...results.map((r) => r.loan.tenureMonths));
  const totalEmi = results.reduce((s, r) => s + r.emi, 0);

  const activeTips = TIPS.filter((tip) => {
    if (dismissed.has(tip.trigger)) return false;
    switch (tip.trigger) {
      case "highRate": return avgRate > 9.0;
      case "lowPrepay": return !hasPrepay;
      case "longTenure": return maxTenure > 240;
      case "multiLoan": return results.length >= 2;
      case "emiTooHigh": return totalEmi > 60_000;
      case "goodSaver": return totalInterestSaved > 200_000;
      case "taxOptimize": return results.some((r) => r.loan.ratePct > 0);
      case "balanceTransfer": return avgRate > 9.5;
      default: return false;
    }
  });

  if (activeTips.length === 0) return null;

  return (
    <div className="panel" style={{ marginTop: "16px", borderLeft: "3px solid var(--gold)" }}>
      <div className="panel-title">
        <span className="num">Insights</span>
        Planning tips ({activeTips.length})
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {activeTips.map((tip) => (
          <div key={tip.trigger} style={{
            background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "3px",
            padding: "9px 10px", fontSize: "0.78rem", lineHeight: "1.45",
            display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px"
          }}>
            <span>{tip.text}</span>
            <button
              onClick={() => setDismissed(new Set([...dismissed, tip.trigger]))}
              style={{ background: "none", border: "none", color: "var(--ink-faint)", cursor: "pointer", fontSize: "0.8rem", flexShrink: 0, padding: "0 2px" }}
              title="Dismiss"
            >x</button>
          </div>
        ))}
      </div>
    </div>
  );
}
