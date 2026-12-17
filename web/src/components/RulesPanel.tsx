import { HDFC_RULES, RULES_LAST_CHECKED } from "../engine/rules";

export function RulesPanel() {
  return (
    <div className="panel s6">
      <div className="panel-title"><span className="num">06 / The fine print</span> HDFC rules this model uses</div>
      <ul className="rules-list">
        {HDFC_RULES.map((r) => (
          <li key={r.rule}>
            <span className="rk">{r.rule}</span>
            <span className="rd">{r.detail}</span>
          </li>
        ))}
      </ul>
      <p style={{ fontSize: "0.72rem", color: "var(--ink-faint)", marginTop: 12, lineHeight: 1.6 }}>
        Last checked: {RULES_LAST_CHECKED}, from HDFC's home-loan FAQ and RBI rules. Banks change these: confirm with your bank.
        The "maximum" check uses the prepayment-month balance as a proxy for year-opening principal.
      </p>
    </div>
  );
}
