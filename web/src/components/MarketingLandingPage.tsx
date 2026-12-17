import { useMemo, useState } from "react";
import { BankLetterDecoder, ClosureCheck, ExtraPaymentPlanner, PrepayOrInvest, RateGapCheck, TenureResetCheck } from "./GyaanStackTools";
import { buildSchedule, compare, monthlyEmi } from "../engine/amortization";
import { formatCompactINR, formatDuration, formatINR } from "../engine/format";

interface MarketingLandingPageProps {
  onGoToPlanner: () => void;
  onOpenPaywall: () => void;
}

const WORKFLOW = [
  { label: "Enter loans", detail: "Add balances, rates, tenures, start month, and lender rules." },
  { label: "Add payments", detail: "Test one-time, recurring, step-up, or extra EMI plans." },
  { label: "Compare outcome", detail: "Review saved interest, payoff date, and monthly schedule." },
  { label: "Save or export", detail: "Download CSV/JSON or save a snapshot for later follow-up." },
];

const CHECKS = [
  "Rate shock and balance-transfer break-even",
  "Section 24 and 80C tax deduction estimates",
  "Rent vs buy, stamp duty, and eligibility calculators",
  "Bank rate-change letter decoded: options (a) to (d)",
  "Under-construction tenure reset check",
  "Lower rate at your own bank vs balance transfer",
  "Prepay or invest, after tax (old and new regime)",
  "Loan closure checklist and ₹5,000-a-day delay check",
];

export function MarketingLandingPage({ onGoToPlanner }: MarketingLandingPageProps) {
  const [principal, setPrincipal] = useState(5_000_000);
  const [rate, setRate] = useState(8.5);
  const [tenureYears, setTenureYears] = useState(20);
  const [prepayAmount, setPrepayAmount] = useState(300_000);
  const [prepayMonth, setPrepayMonth] = useState(18);
  const effectivePrepayMonth = Math.min(prepayMonth, tenureYears * 12);

  const model = useMemo(() => {
    const tenureMonths = tenureYears * 12;
    const emi = monthlyEmi(principal, rate, tenureMonths);
    const baseline = buildSchedule(principal, rate, tenureMonths, emi);
    const plan = buildSchedule(principal, rate, tenureMonths, emi, { [effectivePrepayMonth]: prepayAmount });
    const comparison = compare(baseline, plan);
    const firstYear = plan.rows.slice(0, 12);
    const firstYearInterest = firstYear.reduce((sum, row) => sum + row.interest, 0);
    const firstYearPrincipal = firstYear.reduce((sum, row) => sum + row.principalPaid, 0);
    const firstYearTotal = Math.max(firstYearInterest + firstYearPrincipal, 1);

    return {
      emi,
      comparison,
      planInterest: Math.round(plan.totalInterest),
      baselineInterest: Math.round(baseline.totalInterest),
      firstYearInterestPct: Math.round((firstYearInterest / firstYearTotal) * 100),
      firstYearPrincipalPct: Math.round((firstYearPrincipal / firstYearTotal) * 100),
    };
  }, [effectivePrepayMonth, prepayAmount, principal, rate, tenureYears]);

  return (
    <div className="product-page">
      <header className="product-topbar gs-top">
        <div className="gs-top-in">
        <a className="gs-logo" href="https://gyaanstack.com/?utm_source=home-loan">GyaanStack<i>.</i></a>
        <nav className="gs-links" aria-label="GyaanStack">
          <a href="https://gyaanstack.com/?utm_source=home-loan">Library</a>
          <a href="https://blog.gyaanstack.com/?utm_source=home-loan">Articles</a>
          <a href="https://blog.gyaanstack.com/tools/?utm_source=home-loan">Free tools</a>
        </nav>
        <button type="button" id="hero-cta-free" className="gs-btn p sm" onClick={onGoToPlanner}>Open full planner</button>
        </div>
      </header>

      <main>
        <section className="gs-hero" aria-labelledby="workspace-title">
          <div>
            <div className="gs-pills"><span className="dark">Free · no signup</span><span>Made for Indian home loans</span><span>Nothing leaves your browser</span></div>
            <h1 id="workspace-title">Home loan rate went up? <span>Know exactly what to do.</span></h1>
            <p className="gs-lead">Decode your bank's rate-change letter, decide between a higher EMI and a longer loan, plan prepayments, and avoid the under-construction tenure trap. SBI, HDFC, ICICI, Axis, LIC HFL and more.</p>
            <div className="gs-btns">
              <a className="gs-btn p" href="#letter">Decode my bank's letter</a>
              <a className="gs-btn" href="#extra">Plan my prepayments</a>
            </div>
            <div className="gs-jump" aria-label="Jump to a tool">
              <a href="#spread">Paying more than new customers?</a>
              <a href="#invest">Prepay or invest?</a>
              <a href="#construction">Under-construction flat</a>
              <a href="#closure">Closing the loan</a>
            </div>
            <div className="gs-nums">
              <div><b>4</b><span>options in your bank's letter, costed</span></div>
              <div><b>5</b><span>bank rule sets (SBI, HDFC, ICICI, LIC, Axis)</span></div>
              <div><b>24(b)</b><span>and 80C tax saving</span></div>
              <div><b>0</b><span>data sent anywhere</span></div>
            </div>
          </div>
          <div className="gs-mock" aria-hidden="true">
            <div className="gs-mock-card">
              <div className="gs-mock-top"><span className="gs-mock-dot" /> Email from your bank</div>
              <p className="gs-mock-h">SBI · ROI changed <b>7.65% → 8.25%</b></p>
              <p className="gs-mock-s">Choose one option within 15 days</p>
              <ul>
                <li><b>a</b><span>Same EMI, longer loan</span><em>+1 yr 8 mo</em></li>
                <li><b>b</b><span>Part-payment</span><em>₹1.76 L once</em></li>
                <li className="win"><b>c</b><span>Higher EMI <i>cheapest</i></span><em>+₹1,606/mo</em></li>
                <li><b>d</b><span>A bit of both</span><em>+₹803/mo</em></li>
              </ul>
            </div>
            <div className="gs-mock-badge">Saves <b>₹4.35 L</b></div>
          </div>
        </section>

        <BankLetterDecoder />
        <RateGapCheck />
        <ExtraPaymentPlanner />
        <PrepayOrInvest />
        <TenureResetCheck />
        <ClosureCheck />

        <section className="product-workbench" aria-labelledby="quick-title">
          <div className="product-intro">
            <span className="product-eyebrow">Quick check</span>
            <h2 id="quick-title">One lump sum: how much does it save?</h2>
            <p>Move the sliders. The full planner below handles several loans, rate changes, bank rules and tax.</p>
          </div>

          <div className="loan-model-grid">
            <div className="planner-controls" aria-label="Quick loan model controls">
              <label>
                <span>Outstanding balance</span>
                <strong>{formatINR(principal)}</strong>
                <input
                  type="range"
                  min={1_000_000}
                  max={15_000_000}
                  step={100_000}
                  value={principal}
                  onChange={(event) => setPrincipal(Number(event.target.value))}
                />
              </label>

              <label>
                <span>Interest rate</span>
                <strong>{rate.toFixed(2)}% p.a.</strong>
                <input
                  type="range"
                  min={6}
                  max={14}
                  step={0.05}
                  value={rate}
                  onChange={(event) => setRate(Number(event.target.value))}
                />
              </label>

              <label>
                <span>Remaining tenure</span>
                <strong>{tenureYears} years</strong>
                <input
                  type="range"
                  min={5}
                  max={30}
                  step={1}
                  value={tenureYears}
                  onChange={(event) => setTenureYears(Number(event.target.value))}
                />
              </label>

              <label>
                <span>Lump-sum payment</span>
                <strong>{formatINR(prepayAmount)}</strong>
                <input
                  type="range"
                  min={0}
                  max={1_500_000}
                  step={25_000}
                  value={prepayAmount}
                  onChange={(event) => setPrepayAmount(Number(event.target.value))}
                />
              </label>

              <label>
                <span>Payment month</span>
                <strong>Month {effectivePrepayMonth}</strong>
                <input
                  type="range"
                  min={2}
                  max={Math.max(tenureYears * 12, 2)}
                  step={1}
                  value={effectivePrepayMonth}
                  onChange={(event) => setPrepayMonth(Number(event.target.value))}
                />
              </label>
            </div>

            <div className="result-console" aria-label="Quick model result">
              <div className="console-head">
                <span>Quick result</span>
                <b>Reducing-balance model</b>
              </div>
              <div className="console-metrics">
                <div>
                  <span>Monthly EMI</span>
                  <strong>{formatINR(model.emi)}</strong>
                </div>
                <div>
                  <span>Interest saved</span>
                  <strong>{formatCompactINR(Math.max(model.comparison.interestSaved, 0))}</strong>
                </div>
                <div>
                  <span>Time saved</span>
                  <strong>{formatDuration(Math.max(model.comparison.monthsSaved, 0))}</strong>
                </div>
              </div>

              <div className="payoff-bars" aria-label="First year EMI split">
                <div className="bar-row">
                  <span>Interest</span>
                  <div><i style={{ width: `${model.firstYearInterestPct}%` }} /></div>
                  <b>{model.firstYearInterestPct}%</b>
                </div>
                <div className="bar-row principal">
                  <span>Principal</span>
                  <div><i style={{ width: `${model.firstYearPrincipalPct}%` }} /></div>
                  <b>{model.firstYearPrincipalPct}%</b>
                </div>
              </div>

              <p className="console-note">
                Baseline interest {formatCompactINR(model.baselineInterest)}. Planned interest {formatCompactINR(model.planInterest)}.
              </p>
            </div>
          </div>
        </section>

        <section className="product-section workflow-strip" aria-labelledby="workflow-title">
          <div>
            <span className="product-eyebrow">Workflow</span>
            <h2 id="workflow-title">A short path from inputs to an exportable plan.</h2>
          </div>
          <div className="workflow-cards">
            {WORKFLOW.map((item, index) => (
              <article key={item.label}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{item.label}</h3>
                <p>{item.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="product-section check-grid" aria-labelledby="checks-title">
          <div>
            <span className="product-eyebrow">Coverage</span>
            <h2 id="checks-title">Built for practical loan decisions.</h2>
            <p>
              Use the full planner when the quick model is not enough. It supports multiple loans,
              prepayment rules, payoff schedules, CSV export, and saved plan records.
            </p>
          </div>
          <ul>
            {CHECKS.map((check) => <li key={check}>{check}</li>)}
          </ul>
        </section>

        <section className="product-section privacy-panel" aria-labelledby="privacy-title">
          <div>
            <span className="product-eyebrow">Privacy</span>
            <h2 id="privacy-title">The planner starts locally.</h2>
            <p>
              Every calculation runs in your browser. Your loan details are never sent to GyaanStack or anyone else.
            </p>
          </div>
          <button type="button" className="btn" onClick={onGoToPlanner}>Start planning</button>
        </section>
      </main>
      <footer className="gs-footer">
        <div><a className="gs-logo" href="https://gyaanstack.com/?utm_source=home-loan">GyaanStack<i>.</i></a><p>Learn GenAI, practise, and plan your money with free tools.</p></div>
        <nav><a href="https://blog.gyaanstack.com/tools/?utm_source=home-loan">All free tools</a><a href="https://blog.gyaanstack.com/ctc-calculator/?utm_source=home-loan">CTC calculator</a><a href="https://blog.gyaanstack.com/offer-compare/?utm_source=home-loan">Offer compare</a></nav>
        <p className="gs-disc">Estimates only, not financial advice. Your bank's statement is final.</p>
      </footer>
    </div>
  );
}
