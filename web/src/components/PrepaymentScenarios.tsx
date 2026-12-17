import { useState, useMemo } from "react";
import { formatINR } from "../engine/format";
import type { LoanResult } from "../engine/planning";

interface Props {
  results: LoanResult[];
}

interface ScenarioResult {
  label: string;
  color: string;
  monthlyExtra: number;
  interestSaved: number;
  monthsSaved: number;
  totalPaid: number;
}

export function PrepaymentScenarios({ results }: Props) {
  const [selectedLoanId, setSelectedLoanId] = useState<string>(() => results[0]?.loan.id ?? "");

  if (results.length === 0) return null;

  const result = results.find((r) => r.loan.id === selectedLoanId) ?? results[0];
  const { loan } = result;

  const scenarios = useMemo((): ScenarioResult[] => {
    const r = loan.ratePct / 100 / 12;
    const baseEmi = result.emi;
    const principal = loan.outstanding;
    const tenure = loan.tenureMonths;

    // plain reducing-balance run with a fixed extra each month (no other prepayments)
    const simulate = (extraPerMonth: number) => {
      let balance = principal;
      let totalInterest = 0;
      let months = 0;
      const ok = principal > 0 && tenure > 0 && Number.isFinite(baseEmi) && baseEmi > principal * r;
      while (ok && balance > 0.5 && months < 1200) {
        const interest = balance * r;
        balance -= Math.min(baseEmi + extraPerMonth, balance + interest) - interest;
        totalInterest += interest;
        months++;
      }
      return { months, totalInterest, totalPaid: Math.round(principal + totalInterest) };
    };
    const base = simulate(0);
    const row = (label: string, color: string, extra: number): ScenarioResult => {
      const sim = simulate(extra);
      return { label, color, monthlyExtra: extra, totalPaid: sim.totalPaid,
        interestSaved: Math.max(0, base.totalInterest - sim.totalInterest), monthsSaved: Math.max(0, base.months - sim.months) };
    };

    return [
      { label: "No Prepayment (Baseline)", color: "var(--ink-faint)", monthlyExtra: 0, interestSaved: 0, monthsSaved: 0, totalPaid: base.totalPaid },
      row("+₹2,000 / month", "#4a6984", 2_000),
      row("+₹5,000 / month", "var(--gold)", 5_000),
      row("+₹10,000 / month", "var(--emerald)", 10_000),
      row("+₹20,000 / month", "var(--clay)", 20_000),
    ];
  }, [result, loan]);

  const baselineTotal = scenarios[0].totalPaid;

  return (
    <div className="panel" style={{ marginTop: "16px" }}>
      <div className="panel-title">
        <span className="num">📐 / Scenarios</span>
        Prepayment Scenario Comparison
      </div>

      {results.length > 1 && (
        <div style={{ marginBottom: "12px" }}>
          <label style={{ fontSize: "0.68rem", color: "var(--ink-soft)", display: "block", marginBottom: "4px" }}>Loan</label>
          <select value={selectedLoanId} onChange={(e) => setSelectedLoanId(e.target.value)}
            style={{ width: "100%", fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--ink)", background: "var(--paper)", border: "1px solid var(--line-strong)", borderRadius: "2px", padding: "7px 9px", outline: "none" }}>
            {results.map((r) => <option key={r.loan.id} value={r.loan.id}>{r.loan.name}</option>)}
          </select>
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.76rem" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--line-strong)", background: "var(--panel)" }}>
              <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--ink-soft)" }}>Scenario</th>
              <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--ink-soft)" }}>Months Saved</th>
              <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--ink-soft)" }}>Interest Saved</th>
              <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--ink-soft)" }}>You pay in total</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s, i) => (
              <tr key={i} style={{ borderBottom: "1px solid var(--line)", background: i === 0 ? "var(--panel)" : "transparent" }}>
                <td style={{ padding: "7px 8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: s.color, flexShrink: 0 }} />
                    <span style={{ fontWeight: i === 0 ? "400" : "600" }}>{s.label}</span>
                  </div>
                </td>
                <td style={{ padding: "7px 8px", textAlign: "right" }}>
                  {s.monthsSaved > 0 ? <span style={{ color: "var(--emerald)", fontWeight: "700" }}>{s.monthsSaved} mo</span> : "—"}
                </td>
                <td style={{ padding: "7px 8px", textAlign: "right" }}>
                  {s.interestSaved > 0 ? <span style={{ color: "var(--emerald)", fontWeight: "700" }}>{formatINR(Math.round(s.interestSaved))}</span> : "—"}
                </td>
                <td style={{ padding: "7px 8px", textAlign: "right", color: i === 0 ? "var(--ink-faint)" : "var(--emerald)", fontWeight: "700" }}>
                  {i === 0 ? "Baseline" : baselineTotal - s.totalPaid > 0 ? `${formatINR(baselineTotal - s.totalPaid)} less` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: "0.68rem", color: "var(--ink-faint)", marginTop: "8px", lineHeight: "1.3" }}>
        Even Rs 2,000 extra per month consistently applied from Month 1 can reduce interest over a 15 to 20 year tenure.
      </div>
    </div>
  );
}
