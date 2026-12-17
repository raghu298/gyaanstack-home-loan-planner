import { useState } from "react";
import { BANK_RULESETS } from "../engine/rules";

type BankKey = keyof typeof BANK_RULESETS;

export function RulesPanel() {
  const [bank, setBank] = useState<BankKey>("hdfc");
  const b = BANK_RULESETS[bank];
  return (
    <div className="panel s6">
      <div className="panel-title"><span className="num">06 / The fine print</span> {b.name} rules this model uses</div>
      <div role="group" aria-label="Bank" style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {(Object.keys(BANK_RULESETS) as BankKey[]).map((k) => (
          <button key={k} type="button" aria-pressed={bank === k} onClick={() => setBank(k)}
            style={{ fontFamily: "var(--body)", fontSize: "0.78rem", padding: "5px 12px", borderRadius: 2, cursor: "pointer",
              border: "1px solid var(--line-strong)", background: bank === k ? "var(--ink)" : "var(--paper)", color: bank === k ? "var(--paper)" : "var(--ink)" }}>
            {BANK_RULESETS[k].name}
          </button>
        ))}
      </div>
      <ul className="rules-list">
        {b.rules.map((r) => (
          <li key={r.rule}>
            <span className="rk">{r.rule}</span>
            <span className="rd">{r.detail}</span>
          </li>
        ))}
      </ul>
      <p style={{ fontSize: "0.72rem", color: "var(--ink-faint)", marginTop: 12, lineHeight: 1.6 }}>
        Last checked: {b.checked}, from {b.source ? <a href={b.source} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>{b.sourceLabel}</a> : b.sourceLabel}. Confirm with your bank.
        {bank === "hdfc" && <> The "maximum" check uses the prepayment-month balance as a proxy for year-opening principal.</>}
      </p>
    </div>
  );
}
