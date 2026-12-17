/*
 * GyaanStack Home Loan Planner: decision tools for Indian home loans.
 * This file is part of a work licensed under the GNU General Public License v3 or later (see LICENSE).
 */
import { useMemo, useState } from "react";

const SITE = "https://blog.gyaanstack.com/home-loan-planner/";

// ---------- maths ----------
const pmt = (P: number, rate: number, n: number) => {
  if (n <= 0) return P;
  const r = rate / 1200;
  return r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
};
const pv = (emi: number, rate: number, n: number) => {
  const r = rate / 1200;
  return r === 0 ? emi * n : (emi * (1 - Math.pow(1 + r, -n))) / r;
};

interface Sim { months: number; interest: number; neg: boolean; emiAfter: number }
/** Month-by-month reducing balance. Rate changes to newRate from month `from`; then EMI is kept, set, or recomputed to the maturity. */
function simulate(o: {
  P: number; emi: number; rate: number; newRate?: number; from?: number; mode?: "emi" | "tenure" | "set"; setEmi?: number;
  maturity: number; extraM?: number; yearly?: number; lump?: number; lumpM?: number;
}): Sim {
  let bal = o.P, emi = o.emi, interest = 0, m = 0, neg = false, emiAfter = o.emi;
  while (bal > 0.5 && m < 1200) {
    const changed = o.newRate != null && m >= (o.from ?? 0);
    const rate = changed ? (o.newRate as number) : o.rate;
    if (o.newRate != null && m === (o.from ?? 0)) {
      if (o.mode === "tenure") emi = pmt(bal, rate, Math.max(1, o.maturity - m));
      else if (o.mode === "set" && o.setEmi) emi = o.setEmi;
      emiAfter = emi;
    }
    const it = (bal * rate) / 1200;
    if (emi <= it + 0.01) { neg = true; break; }
    bal -= Math.min(emi, bal + it) - it;
    interest += it;
    if (bal > 0) {
      let pre = o.extraM ?? 0;
      if (o.yearly && m % 12 === 11) pre += o.yearly;
      if (o.lump && m === (o.lumpM ?? 0)) pre += o.lump;
      bal -= Math.min(pre, bal);
    }
    m++;
  }
  if (bal > 0.5) neg = true; // never finishes within 100 years
  return { months: m, interest, neg, emiAfter };
}

// ---------- formatting ----------
const extraTxt = (v: number) => (v >= 0 ? `Extra interest ${short(v)}` : `Interest saved ${short(-v)}`);
const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
const short = (v: number) => {
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  if (a >= 1e7) return s + "₹" + (a / 1e7).toFixed(2).replace(/\.?0+$/, "") + " Cr";
  if (a >= 1e5) return s + "₹" + (a / 1e5).toFixed(2).replace(/\.?0+$/, "") + " L";
  return s + inr(a);
};
const ym = (m: number) => {
  m = Math.max(0, Math.round(m));
  const y = Math.floor(m / 12), r = m % 12;
  return [y ? `${y} yr${y > 1 ? "s" : ""}` : "", r ? `${r} mo` : ""].filter(Boolean).join(" ") || "0 mo";
};
const when = (m: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + Math.round(m)); return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }); };

function Field({ label, value, onChange, step = "any", hint, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: string; hint?: string; suffix?: string }) {
  return (
    <label className="gs-field">
      <span>{label}</span>
      <div className="gs-in"><input type="number" inputMode="decimal" step={step} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(parseFloat(e.target.value))} />{suffix && <em>{suffix}</em>}</div>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Share({ text }: { text: string }) {
  const [msg, setMsg] = useState("");
  const copy = () => {
    const t = text + `\n\nCheck yours free: ${SITE}`;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => setMsg("Copied. Paste it in your group.")).catch(() => window.prompt("Copy this:", t));
  };
  return (
    <div className="gs-share">
      <button type="button" className="gs-btn p" onClick={copy}>Copy result for WhatsApp</button>
      <a className="gs-btn" href={`https://wa.me/?text=${encodeURIComponent(text + `\n\nCheck yours free: ${SITE}`)}`} target="_blank" rel="noopener">Share on WhatsApp</a>
      <span className="gs-note">{msg}</span>
    </div>
  );
}

// ---------- 1. the bank's rate-change letter, decoded ----------
export function BankLetterDecoder() {
  const [lakh, setLakh] = useState(45);
  const [rate, setRate] = useState(7.65);
  const [newRate, setNewRate] = useState(8.25);
  const [years, setYears] = useState(17);
  const [emiIn, setEmiIn] = useState(0);
  const [bank, setBank] = useState("SBI");

  const r = useMemo(() => {
    const P = lakh * 1e5, n0 = Math.round(years * 12);
    if (!(P > 0 && rate > 0 && newRate > 0 && n0 > 0 && rate < 30 && newRate < 30)) return null;
    const emi = emiIn > 0 ? emiIn : pmt(P, rate, n0);
    if (emi <= (P * rate) / 1200) return null;
    const base = simulate({ P, emi, rate, maturity: n0 });
    if (base.neg) return null;
    // the EMI decides the real end date; if it differs from "years left", trust the EMI
    const n = base.months, mismatch = Math.abs(n - n0) > 3;
    const a = simulate({ P, emi, rate, newRate, mode: "emi", maturity: n });
    const c = simulate({ P, emi, rate, newRate, mode: "tenure", maturity: n });
    const mid = (emi + c.emiAfter) / 2;
    const d = simulate({ P, emi, rate, newRate, mode: "set", setEmi: mid, maturity: n });
    const lumpB = Math.max(0, P - pv(emi, newRate, n));
    const b = simulate({ P: P - lumpB, emi, rate: newRate, maturity: n });
    return { P, n, n0, mismatch, emi, base, a, b, c, d, mid, lumpB, up: newRate > rate, same: Math.abs(newRate - rate) < 0.001 };
  }, [lakh, rate, newRate, years, emiIn]);

  return (
    <section className="gs-sec" id="letter">
      <div className="gs-sec-h">
        <span className="gs-pill">Got the email from your bank?</span>
        <h2>Your rate went up. <span>Here is what each option costs.</span></h2>
        <p>SBI, HDFC, ICICI and other banks send a letter with four choices after a repo rate change. If you don't reply in time, most banks pick the one that costs you the most.</p>
      </div>
      <div className="gs-card gs-form">
        <label className="gs-field"><span>Bank</span><select value={bank} onChange={(e) => setBank(e.target.value)}>{["SBI", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak", "Bank of Baroda", "PNB", "Canara Bank", "Union Bank", "LIC HFL", "Bajaj Housing", "Other"].map((b) => <option key={b}>{b}</option>)}</select></label>
        <Field label="Loan left to repay" value={lakh} onChange={setLakh} suffix="₹ lakh" hint="Outstanding principal, in your loan statement or bank app" />
        <Field label="Old rate" value={rate} onChange={setRate} step="0.05" suffix="%" hint="Your rate before the change" />
        <Field label="New rate" value={newRate} onChange={setNewRate} step="0.05" suffix="%" hint="Written in the bank's email or SMS" />
        <Field label="Years left" value={years} onChange={setYears} step="0.5" suffix="yrs" hint="Remaining tenure before the change" />
        <Field label="Current EMI (optional)" value={emiIn} onChange={setEmiIn} step="100" suffix="₹" hint="Leave 0 and we work it out" />
      </div>
      {!r && <div className="gs-card gs-warn">{
        !(lakh > 0) ? "Enter the loan amount left to repay, in lakh (for example 45 for ₹45 lakh)."
        : !(rate > 0 && newRate > 0) ? "Enter both the old and the new interest rate (for example 8.5)."
        : rate >= 30 || newRate >= 30 ? "Home loan rates in India are usually between 7% and 12%. Please check the rate."
        : !(Math.round(years * 12) > 0) ? "Enter the years left on your loan. It must be at least 1 month (0.1 years)."
        : `An EMI of ${inr(emiIn)} does not cover even the monthly interest on ${short(lakh * 1e5)} at ${rate}%. Check the EMI or the loan amount.`
      }</div>}
      {r && r.mismatch && <div className="gs-card gs-warn">At {rate}%, an EMI of {inr(r.emi)} clears {short(r.P)} in <b>{ym(r.n)}</b>, not {ym(r.n0)}. We used {ym(r.n)} below. Check the EMI or the years left in your loan statement.</div>}
      {r && r.same && (
        <div className="gs-win">
          <span className="gs-pill dark">No change</span>
          <h3>Your rate is the same, so <em>nothing changes</em></h3>
          <p>EMI {inr(r.emi)}, loan ends {when(r.n)}, total interest left {short(r.base.interest)}. To pay less interest, prepay a little whenever you can (see the next section).</p>
        </div>
      )}
      {r && !r.up && !r.same && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">Good news: your rate went down</span>
            <h3>Keep paying the same EMI and finish <em>{ym(r.base.months - r.a.months)} early</em></h3>
            <p>That saves <b>{short(r.base.interest - r.a.interest)}</b> in interest. Or ask the bank to lower your EMI to <b>{inr(r.c.emiAfter)}</b> (saves {short(r.base.interest - r.c.interest)}). Keeping the EMI saves more.</p>
          </div>
          <Share text={`🏠 Home loan rate cut ${rate}% → ${newRate}% on ${short(r.P)}: keeping the same EMI closes the loan ${ym(r.base.months - r.a.months)} early and saves ${short(r.base.interest - r.a.interest)}`} />
        </>
      )}
      {r && r.up && (() => {
        const opts = [
          { k: "a", t: "Longer tenure, same EMI", s: r.a, big: r.a.neg ? "Not possible" : `${ym(r.a.months - r.base.months)} longer`,
            l: r.a.neg ? [`Your EMI no longer covers the interest at ${newRate}%.`] : [`EMI stays ${inr(r.emi)}`, `Loan ends ${when(r.a.months)}`, `Extra interest ${short(r.a.interest - r.base.interest)}`], def: true },
          { k: "b", t: "Part-payment, nothing else changes", s: r.b, big: `Pay ${short(r.lumpB)} once`,
            l: [`EMI stays ${inr(r.emi)}`, `End date stays ${when(r.n)}`, `No prepayment penalty on floating-rate loans`] },
          { k: "c", t: "Higher EMI, same end date", s: r.c, big: `+${inr(r.c.emiAfter - r.emi)} a month`,
            l: [`New EMI ${inr(r.c.emiAfter)}`, `Loan ends ${when(r.c.months)}`, extraTxt(r.c.interest - r.base.interest)] },
          { k: "d", t: "A bit of both", s: r.d, big: `+${inr(r.mid - r.emi)} a month`,
            l: [`EMI ${inr(r.mid)} (half the rise)`, `Loan ends ${when(r.d.months)}`, extraTxt(r.d.interest - r.base.interest)] },
        ];
        const cheapest = [r.a, r.c, r.d].filter((s) => !s.neg).reduce((x, s) => (s.interest < x.interest ? s : x));
        const gap = r.a.neg ? 0 : r.a.interest - r.c.interest;
        const bestK = cheapest === r.c ? "c" : cheapest === r.d ? "d" : "a";
        return (
          <>
            <div className="gs-win">
              <span className="gs-pill dark">Best for you</span>
              <h3>Option ({bestK}): <em>{bestK === "c" ? `pay ${inr(r.c.emiAfter - r.emi)} more a month` : bestK === "d" ? `pay ${inr(r.mid - r.emi)} more a month` : "keep your EMI"}</em></h3>
              <p>{r.a.neg ? "Your current EMI can't cover the new interest, so the EMI has to go up." : <>Doing nothing (the bank's default) costs <b>{short(r.a.interest - r.base.interest)}</b> extra. Option ({bestK}) costs <b>{short(cheapest.interest - r.base.interest)}</b>. Have cash? Option (b) keeps everything the same for a one-time <b>{short(r.lumpB)}</b>.</>}</p>
            </div>
            <div className="gs-4">
              {opts.map((o) => (
                <article key={o.k} className={`gs-opt ${o.s.neg ? "bad" : o.s === cheapest ? "win" : ""}`}>
                  <h3><b>{o.k}</b>{o.t}</h3>
                  <div className="gs-tags">{o.def && r.up && <em className="def">bank default</em>}{o.s === cheapest && <em className="best">cheapest</em>}</div>
                  <strong>{o.big}</strong>
                  <ul>{o.l.map((x) => <li key={x}>{x}</li>)}</ul>
                </article>
              ))}
            </div>
            {r.up && (
              <div className="gs-card gs-do">
                <h3>What to do</h3>
                <ol>
                  {r.a.neg ? <>
                  <li><b>Your EMI must go up.</b> At {newRate}% your current EMI does not even cover the interest, so (a) is not possible. Choose (c), or (d) if (c) is too much.</li>
                  <li><b>Can't afford a higher EMI?</b> Option (b), a one-time part-payment of {short(r.lumpB)}, keeps your EMI the same.</li>
                  </> : <>
                  <li><b>If you can afford {inr(r.c.emiAfter - r.emi)} more a month, choose (c).</b> It saves <b>{short(gap)}</b> compared with (a).</li>
                  <li><b>If you can't, choose (a) and prepay whenever you can.</b> Prepaying even the EMI difference each month gets you close to (c), without a fixed commitment.</li>
                  </>}
                  <li><b>Reply before the deadline</b> (SBI gives 15 days). Visit the branch or CPC, or use the bank app if it allows an EMI change. Ask for the new repayment schedule in writing.</li>
                  {!r.a.neg && <li><b>Check your age limit.</b> With (a) the loan runs to {when(r.a.months)}. Banks usually want it closed by age 60 to 70, so they may raise the EMI anyway.</li>}
                </ol>
              </div>
            )}
            <Share text={`🏠 My ${bank === "Other" ? "" : bank + " "}home loan: ${newRate > rate ? "rate up" : "rate change"} ${rate}% → ${newRate}% on ${short(r.P)}\n(a) same EMI: ${r.a.neg ? "not possible" : ym(r.a.months - r.base.months) + " longer, +" + short(r.a.interest - r.base.interest) + " interest"}\n(b) one-time part-payment: ${short(r.lumpB)}\n(c) same end date: EMI +${inr(r.c.emiAfter - r.emi)}/month, ${extraTxt(r.c.interest - r.base.interest).toLowerCase()}\n(d) half-half: EMI +${inr(r.mid - r.emi)}/month`} />
          </>
        );
      })()}
    </section>
  );
}

// ---------- 2. prepay every month + one extra EMI a year ----------
export function ExtraPaymentPlanner() {
  const [lakh, setLakh] = useState(50);
  const [rate, setRate] = useState(8.25);
  const [years, setYears] = useState(20);
  const [extraIn, setExtraM] = useState(10000);
  const [extraEmi, setExtraEmi] = useState(true);
  const [earlyDays, setEarlyDays] = useState(20);

  const r = useMemo(() => {
    const P = lakh * 1e5, n = Math.round(years * 12);
    if (!(P > 0 && rate >= 0 && rate < 30 && n > 0)) return null;
    const extraM = Math.max(0, Number.isFinite(extraIn) ? extraIn : 0);
    const days = Math.min(30, Math.max(0, Number.isFinite(earlyDays) ? earlyDays : 0));
    const emi = pmt(P, rate, n);
    const base = simulate({ P, emi, rate, maturity: n });
    const onlyM = simulate({ P, emi, rate, maturity: n, extraM });
    const onlyY = simulate({ P, emi, rate, maturity: n, yearly: extraEmi ? emi : 0 });
    const both = simulate({ P, emi, rate, maturity: n, extraM, yearly: extraEmi ? emi : 0 });
    // interest saved by paying `days` earlier, over the first year (never more than the balance)
    const early = (Math.min(extraM + emi, P / Math.min(12, both.months)) * rate) / 100 * (days / 365) * Math.min(12, both.months);
    return { P, emi, base, onlyM, onlyY, both, early, extraM };
  }, [lakh, rate, years, extraIn, extraEmi, earlyDays]);
  const extraM = r ? r.extraM : 0;

  return (
    <section className="gs-sec" id="extra">
      <div className="gs-sec-h">
        <span className="gs-pill">Prepay smarter</span>
        <h2>A little extra every month. <span>Years off your loan.</span></h2>
        <p>Pay a fixed extra amount each month and one extra EMI a year. See exactly how much tenure and interest it cuts.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Loan left to repay" value={lakh} onChange={setLakh} suffix="₹ lakh" />
        <Field label="Interest rate" value={rate} onChange={setRate} step="0.05" suffix="%" />
        <Field label="Years left" value={years} onChange={setYears} step="0.5" suffix="yrs" />
        <Field label="Extra every month" value={extraIn} onChange={setExtraM} step="1000" suffix="₹" />
        <label className="gs-field gs-check"><input type="checkbox" checked={extraEmi} onChange={(e) => setExtraEmi(e.target.checked)} /><span>Plus one extra EMI every year</span></label>
      </div>
      {!r && <div className="gs-card gs-warn">{!(lakh > 0) ? "Enter the loan amount left to repay, in lakh (for example 50 for ₹50 lakh)." : !(rate >= 0 && rate < 30) ? "Enter your interest rate (for example 8.5)." : "Enter the years left on your loan. It must be at least 1 month (0.1 years)."}</div>}
      {r && extraIn < 0 && <div className="gs-card gs-warn">The extra amount can't be negative. We used ₹0.</div>}
      {r && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">Your plan</span>
            <h3>You save <em>{short(r.base.interest - r.both.interest)}</em> and close <em>{ym(r.base.months - r.both.months)}</em> early</h3>
            <p>Loan ends <b>{when(r.both.months)}</b> instead of <b>{when(r.base.months)}</b>. EMI {inr(r.emi)}.</p>
          </div>
          <div className="gs-3">
            <article className="gs-opt"><h3>Only {inr(extraM)} a month</h3><strong>{ym(r.base.months - r.onlyM.months)} early</strong><ul><li>Saves {short(r.base.interest - r.onlyM.interest)}</li></ul></article>
            <article className="gs-opt"><h3>Only 1 extra EMI a year</h3><strong>{extraEmi ? `${ym(r.base.months - r.onlyY.months)} early` : "Off"}</strong><ul><li>{extraEmi ? `Saves ${short(r.base.interest - r.onlyY.interest)}` : "Tick the box to include it"}</li></ul></article>
            <article className="gs-opt win"><h3>Both together</h3><strong>{ym(r.base.months - r.both.months)} early</strong><ul><li>Saves {short(r.base.interest - r.both.interest)}</li></ul></article>
          </div>
          <div className="gs-card gs-tip">
            <h3>Pay early in the month</h3>
            <p>Home loan interest is charged on the daily balance. Paying your EMI and extra amount <Field label="" value={earlyDays} onChange={setEarlyDays} step="1" suffix="days" /> earlier each month (salary day instead of month end) saves about <b>{inr(r.early)} a year</b> more. Small, but free.</p>
          </div>
          <Share text={`🏠 Home loan ${short(r.P)} at ${rate}%: paying ${inr(extraM)} extra a month${extraEmi ? " + 1 extra EMI a year" : ""} saves ${short(r.base.interest - r.both.interest)} and closes the loan ${ym(r.base.months - r.both.months)} early`} />
        </>
      )}
    </section>
  );
}

// ---------- 3. under-construction: tenure reset after final disbursement ----------
export function TenureResetCheck() {
  const [sanc, setSanc] = useState(60);
  const [d1, setD1] = useState(50);
  const [after, setAfter] = useState(24);
  const [rate, setRate] = useState(8.25);
  const [tenure, setTenure] = useState(15);

  const r = useMemo(() => {
    const T = Math.round(tenure * 12), k = Math.round(after);
    if (!(sanc > d1 && d1 > 0 && rate > 0 && T > k)) return null;
    // during construction: full EMI on the part paid out, over the original tenure
    let bal = d1 * 1e5; const emi1 = pmt(bal, rate, T);
    for (let m = 0; m < k; m++) { const it = (bal * rate) / 1200; bal -= emi1 - it; }
    bal += (sanc - d1) * 1e5;
    const reset = simulate({ P: bal, emi: pmt(bal, rate, T), rate, maturity: T });
    const keep = simulate({ P: bal, emi: pmt(bal, rate, T - k), rate, maturity: T - k });
    return { k, T, reset, keep, emiReset: pmt(bal, rate, T), emiKeep: pmt(bal, rate, T - k) };
  }, [sanc, d1, after, rate, tenure]);

  return (
    <section className="gs-sec" id="construction">
      <div className="gs-sec-h">
        <span className="gs-pill">Under-construction flat?</span>
        <h2>Don't let the bank <span>reset your tenure.</span></h2>
        <p>When the last part of the loan is paid to the builder, many banks restart the full tenure from that day. Your loan quietly gets longer.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Total loan sanctioned" value={sanc} onChange={setSanc} suffix="₹ lakh" />
        <Field label="Paid out to builder so far" value={d1} onChange={setD1} suffix="₹ lakh" />
        <Field label="Last payout expected in" value={after} onChange={setAfter} step="1" suffix="months" />
        <Field label="Interest rate" value={rate} onChange={setRate} step="0.05" suffix="%" />
        <Field label="Loan tenure" value={tenure} onChange={setTenure} step="1" suffix="yrs" />
      </div>
      {!r && <div className="gs-card gs-warn">Check the numbers: the amount paid out so far must be less than the total loan, and the last payout must come before the loan would end.</div>}
      {r && (
        <>
          <div className="gs-2">
            <article className="gs-opt bad"><h3>If the bank resets to {tenure} years</h3><strong>+{short(r.reset.interest - r.keep.interest)} interest</strong><ul><li>EMI {inr(r.emiReset)}</li><li>Loan ends {when(r.k + r.reset.months)} ({ym(r.k + r.reset.months - r.T)} later)</li></ul></article>
            <article className="gs-opt win"><h3>If you keep the original end date</h3><strong>Ends {when(r.T)}</strong><ul><li>EMI {inr(r.emiKeep)}</li><li>Interest from then {short(r.keep.interest)}</li></ul></article>
          </div>
          <div className="gs-card gs-do">
            <h3>What to tell the bank</h3>
            <p>Before the final disbursement, write to your branch: <i>"Please keep my original loan maturity date and recalculate the EMI after the final disbursement. Do not reset the loan tenure."</i> Keep a copy of the reply.</p>
          </div>
        </>
      )}
    </section>
  );
}
