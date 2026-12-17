/*
 * GyaanStack Home Loan Planner: decision tools for Indian home loans.
 * This file is part of a work licensed under the GNU General Public License v3 or later (see LICENSE).
 */
import React, { useMemo, useState } from "react";

const SITE = "https://blog.gyaanstack.com/home-loan-planner/";
const RBI_RESET = "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12529";
const RBI_DOCS = "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12535";
const RBI_RBC = "https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13140";
const RBI_PREPAY = "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12878";
const RBI_2014 = "https://website.rbi.org.in/web/rbi/-/notifications/levy-of-foreclosure-charges-pre-payment-penalty-on-floating-rate-term-loans-11646";
const Src = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="gs-src" href={href} target="_blank" rel="noopener">{children}</a>;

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

interface Sim { months: number; interest: number; neg: boolean; emiAfter: number; balAt: number }
/** Month-by-month reducing balance. Rate changes to newRate from month `from`; then EMI is kept, set, or recomputed to the maturity. */
function simulate(o: {
  P: number; emi: number; rate: number; newRate?: number; from?: number; mode?: "emi" | "tenure" | "set"; setEmi?: number;
  maturity: number; extraM?: number; yearly?: number; lump?: number; lumpM?: number; balAt?: number;
}): Sim {
  let bal = o.P, emi = o.emi, interest = 0, m = 0, neg = false, emiAfter = o.emi, balAt = o.balAt === 0 ? o.P : 0;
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
    if (m === o.balAt) balAt = Math.max(0, bal);
  }
  if (bal > 0.5) neg = true; // never finishes within 100 years
  return { months: m, interest, neg, emiAfter, balAt };
}

type SimIn = Parameters<typeof simulate>[0];
/** Retirement check: age at the last EMI and, if that is past retirement, what it takes to finish in time. */
interface Retire { age: number; late: boolean; left: number; addM: number; once: number; done: boolean }
function retireCheck(o: SimIn, s: Sim, age: number, retireAt: number): Retire | null {
  if (!(age >= 18 && age < 100 && retireAt > 0 && retireAt <= 100) || s.neg) return null;
  const R = Math.round((retireAt - age) * 12), endAge = age + s.months / 12;
  if (s.months <= R) return { age: endAge, late: false, left: 0, addM: 0, once: 0, done: false };
  if (R <= 0) return { age: endAge, late: true, left: o.P, addM: 0, once: 0, done: true };
  const left = simulate({ ...o, balAt: R }).balAt;
  const fits = (x: SimIn) => { const t = simulate(x); return !t.neg && t.months <= R; };
  const solve = (f: (v: number) => SimIn) => { let lo = 0, hi = o.P * 1.5; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fits(f(mid))) hi = mid; else lo = mid; } return hi; };
  const addM = solve((v) => ({ ...o, extraM: (o.extraM ?? 0) + v }));
  // paid today, before the next EMI; the EMI stays what the bank set (it is not recomputed on the smaller balance)
  const once = solve((v) => ({ ...o, P: Math.max(0, o.P - v), ...(o.newRate != null ? { mode: "set" as const, setEmi: s.emiAfter } : {}) }));
  return { age: endAge, late: true, left, addM, once, done: false };
}
const ageTxt = (a: number) => `${Math.floor(a)}`;

// ---------- formatting ----------
const extraTxt = (v: number) => (Math.abs(v) < 1 ? "No extra interest" : v >= 0 ? `Extra interest ${short(v)}` : `Interest saved ${short(-v)}`);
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
/** "save ₹X and finish Y early", without ever saying ₹0 or 0 mo */
const gainTxt = (months: number, money: number) => {
  const mo = Math.round(months), rs = money >= 1;
  if (mo >= 1 && rs) return `save ${short(money)} and finish ${ym(mo)} early`;
  if (mo >= 1) return `finish ${ym(mo)} early`;
  if (rs) return `save ${short(money)} in interest (too small to change the end date)`;
  return "make no real change";
};
const cellM = (m: number) => (Math.round(m) >= 1 ? ym(m) : "—");
const cellRs = (v: number) => (v >= 1 ? short(v) : "—");
const when = (m: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + Math.round(m)); return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }); };

function Field({ label, value, onChange, step = "any", hint, suffix, money }: { label: string; value: number; onChange: (v: number) => void; step?: string; hint?: string; suffix?: string; money?: "rs" | "lakh" }) {
  const shown = money && Number.isFinite(value) && value > 0 ? inr(money === "lakh" ? value * 1e5 : value) : "";
  return (
    <label className="gs-field">
      <span>{label}</span>
      <div className="gs-in"><input type="number" inputMode="decimal" step={step} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(parseFloat(e.target.value))} />{suffix && <em>{suffix}</em>}</div>
      {(hint || shown) && <small>{shown && <b className="gs-amt">{shown}</b>}{shown && hint ? " · " : ""}{hint}</small>}
    </label>
  );
}

function Share({ text }: { text: string }) {
  return (
    <div className="gs-share">
      <a className="gs-btn p" href={`https://wa.me/?text=${encodeURIComponent(text + `\n\nCheck yours free: ${SITE}`)}`} target="_blank" rel="noopener">Share on WhatsApp</a>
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
  const [age, setAge] = useState(40);
  const [retireAt, setRetireAt] = useState(60);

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
    const inA: SimIn = { P, emi, rate, newRate, mode: "emi", maturity: n }, inC: SimIn = { ...inA, mode: "tenure" }, inD: SimIn = { ...inA, mode: "set", setEmi: mid };
    const ret = {
      a: retireCheck(inA, a, age, retireAt), c: retireCheck(inC, c, age, retireAt), d: retireCheck(inD, d, age, retireAt),
      b: retireCheck({ P: P - lumpB, emi, rate: newRate, maturity: n }, b, age, retireAt),
    };
    return { P, n, n0, mismatch, emi, base, a, b, c, d, mid, lumpB, ret, up: newRate > rate, same: Math.abs(newRate - rate) < 0.001 };
  }, [lakh, rate, newRate, years, emiIn, age, retireAt]);
  const retLines = (x: Retire | null, oneTimeExtra = false) => !x ? [] : x.done ? [`You are already at your retirement age of ${retireAt}`]
    : !x.late ? [`You will be ${ageTxt(x.age)} at the last EMI`]
    : [`You will be ${ageTxt(x.age)} at the last EMI, past retirement at ${retireAt}`, `${short(x.left)} still left at ${retireAt}`, `To finish by ${retireAt}: +${inr(x.addM)} a month, or ${short(x.once)} ${oneTimeExtra ? "more " : ""}once now`];

  return (
    <section className="gs-sec" id="letter">
      <div className="gs-sec-h">
        <span className="gs-pill">Got the email from your bank?</span>
        <h2>Your rate went up. <span>Here is what each option costs.</span></h2>
        <p>SBI, HDFC, ICICI and other banks send a letter with four choices after a repo rate change. If you don't reply, banks usually extend your tenure (option a).</p>
        <p className="gs-srcline">The choices come from an <Src href={RBI_RESET}>RBI rule (circular dated 18 Aug 2023)</Src> on resetting floating rates on EMI loans: banks must tell you the new rate and let you pick a longer tenure, a higher EMI, a mix of both, or a part-payment.</p>
      </div>
      <div className="gs-card gs-form gs-form-4">
        <label className="gs-field"><span>Bank</span><select value={bank} onChange={(e) => setBank(e.target.value)}>{["SBI", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak", "Bank of Baroda", "PNB", "Canara Bank", "Union Bank", "LIC HFL", "Bajaj Housing", "Other"].map((b) => <option key={b}>{b}</option>)}</select></label>
        <Field label="Loan left to repay" value={lakh} onChange={setLakh} suffix="₹ lakh" money="lakh" hint="Outstanding principal, in your statement or bank app" />
        <Field label="Old rate" value={rate} onChange={setRate} step="0.05" suffix="%" hint="Your rate before the change" />
        <Field label="New rate" value={newRate} onChange={setNewRate} step="0.05" suffix="%" hint="Written in the bank's email or SMS" />
        <Field label="Years left" value={years} onChange={setYears} step="0.5" suffix="yrs" hint="Remaining tenure before the change" />
        <Field label="Current EMI (optional)" value={emiIn} onChange={setEmiIn} step="100" suffix="₹" money="rs" hint="Leave 0 and we work it out" />
        <Field label="Your age" value={age} onChange={setAge} step="1" suffix="yrs" hint="To check the loan ends before you retire" />
        <Field label="Age you plan to retire" value={retireAt} onChange={setRetireAt} step="1" suffix="yrs" hint="Most salaried people: 58 to 60" />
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
            {r.base.months - r.a.months >= 1 ? <h3>Keep paying the same EMI and finish <em>{ym(r.base.months - r.a.months)} early</em></h3> : <h3>Keep paying the same EMI: <em>too small to change the end date</em></h3>}
            <p>{r.base.interest - r.a.interest >= 1 && <>That saves <b>{short(r.base.interest - r.a.interest)}</b> in interest.</>} Or ask the bank to lower your EMI to <b>{inr(r.c.emiAfter)}</b> (saves {short(r.base.interest - r.c.interest)}). Keeping the EMI saves more.</p>
          </div>
          <Share text={`🏠 Home loan rate cut ${rate}% → ${newRate}% on ${short(r.P)}: keeping the same EMI will ${gainTxt(r.base.months - r.a.months, r.base.interest - r.a.interest)}`} />
        </>
      )}
      {r && r.up && (() => {
        const opts = [
          { k: "a", t: "Longer tenure, same EMI", s: r.a, big: r.a.neg ? "Not possible" : r.a.months - r.base.months >= 1 ? `${ym(r.a.months - r.base.months)} longer` : "Same end date",
            l: r.a.neg ? [`Your EMI no longer covers the interest at ${newRate}%.`] : [`EMI stays ${inr(r.emi)}`, `Loan ends ${when(r.a.months)}`, extraTxt(r.a.interest - r.base.interest), ...retLines(r.ret.a)], def: true, rt: r.ret.a },
          { k: "b", t: "Part-payment, nothing else changes", s: r.b, big: `Pay ${short(r.lumpB)} once`,
            l: [`EMI stays ${inr(r.emi)}`, `End date stays ${when(r.n)}`, `No prepayment or foreclosure fee on floating-rate home loans to individuals (RBI rule since 2014, now in the 2025 Directions). Fixed-rate loans may have a fee: check your sanction letter.`, ...retLines(r.ret.b, true)], rt: r.ret.b },
          { k: "c", t: "Higher EMI, same end date", s: r.c, big: `+${inr(r.c.emiAfter - r.emi)} a month`,
            l: [`New EMI ${inr(r.c.emiAfter)}`, `Loan ends ${when(r.c.months)}`, extraTxt(r.c.interest - r.base.interest), ...retLines(r.ret.c)], rt: r.ret.c },
          { k: "d", t: "A bit of both", s: r.d, big: r.d.neg ? "Not possible" : `+${inr(r.mid - r.emi)} a month`,
            l: r.d.neg ? [`EMI ${inr(r.mid)} (half the rise) does not cover the interest at ${newRate}%.`] : [`EMI ${inr(r.mid)} (half the rise)`, `Loan ends ${when(r.d.months)}`, extraTxt(r.d.interest - r.base.interest), ...retLines(r.ret.d)], rt: r.d.neg ? null : r.ret.d },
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
                  <div className="gs-tags">{o.def && r.up && <em className="def">bank default</em>}{o.s === cheapest && <em className="best">cheapest</em>}{o.rt?.late && <em className="late">past retirement</em>}</div>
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
                  <li><b>Your EMI must go up.</b> At {newRate}% your current EMI does not even cover the interest, so (a) is not possible. {r.d.neg ? "(d) does not work either. Choose (c)." : "Choose (c), or (d) if (c) is too much."}</li>
                  <li><b>Can't afford a higher EMI?</b> Option (b), a one-time part-payment of {short(r.lumpB)}, keeps your EMI the same.</li>
                  </> : <>
                  <li><b>If you can afford {inr(r.c.emiAfter - r.emi)} more a month, choose (c).</b> It saves <b>{short(gap)}</b> compared with (a).</li>
                  <li><b>If you can't, choose (a) and prepay whenever you can.</b> Prepaying even the EMI difference each month gets you close to (c), without a fixed commitment.</li>
                  </>}
                  <li><b>Reply before the deadline.</b> {bank === "SBI" ? "SBI's rate-change letter asks you to decide within 15 days." : "Banks give a short window to reply; the date is in your letter."} If you don't reply, the bank usually extends the tenure. Visit the branch or CPC, or use the bank app if it allows an EMI change. Ask for the new repayment schedule in writing.</li>
                  <li><b>You can also ask to switch to a fixed rate.</b> The <Src href={RBI_RESET}>RBI rate-reset circular (18 Aug 2023)</Src> says your bank must offer this option. Fixed rates are usually higher, so ask for the rate and any switch fee in writing.</li>
                  {(() => { const k = r.a.neg ? "c" : "a", x = r.ret[k]; if (!x) return null;
                    return x.done ? <li><b>Check the retirement date.</b> You are already at your retirement age of {retireAt}, so plan to pay the loan from savings or pension, or prepay as much as you can.</li>
                      : x.late ? <li><b>Check the retirement date.</b> With ({k}) you will be <b>{ageTxt(x.age)}</b> at the last EMI ({when((k === "a" ? r.a : r.c).months)}), past retirement at {retireAt}. About <b>{short(x.left)}</b> would still be left at {retireAt}. To finish by then, pay <b>{inr(x.addM)} more a month</b> or <b>{short(x.once)} once now</b>. Banks also usually want the loan closed by age 60 to 70.</li>
                      : <li><b>Retirement check:</b> with ({k}) you will be {ageTxt(x.age)} at the last EMI ({when((k === "a" ? r.a : r.c).months)}), before you retire at {retireAt}.</li>; })()}
                </ol>
              </div>
            )}
            <Share text={`🏠 My ${bank === "Other" ? "" : bank + " "}home loan: ${newRate > rate ? "rate up" : "rate change"} ${rate}% → ${newRate}% on ${short(r.P)}\n(a) same EMI: ${r.a.neg ? "not possible" : ym(r.a.months - r.base.months) + " longer, +" + short(r.a.interest - r.base.interest) + " interest"}\n(b) one-time part-payment: ${short(r.lumpB)}\n(c) same end date: EMI +${inr(r.c.emiAfter - r.emi)}/month, ${r.c.interest >= r.base.interest ? "+" + short(r.c.interest - r.base.interest) + " interest" : short(r.base.interest - r.c.interest) + " less interest"}\n(d) half-half: ${r.d.neg ? "not possible" : "EMI +" + inr(r.mid - r.emi) + "/month, " + (r.d.interest >= r.base.interest ? "+" + short(r.d.interest - r.base.interest) + " interest" : short(r.base.interest - r.d.interest) + " less interest")}`} />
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
  const [age, setAge] = useState(35);
  const [retireAt, setRetireAt] = useState(60);

  const r = useMemo(() => {
    const P = lakh * 1e5, n = Math.round(years * 12);
    if (!(P > 0 && rate >= 0 && rate < 30 && n > 0)) return null;
    const extraM = Math.max(0, Number.isFinite(extraIn) ? extraIn : 0);
    const emi = pmt(P, rate, n);
    const base = simulate({ P, emi, rate, maturity: n });
    const onlyM = simulate({ P, emi, rate, maturity: n, extraM });
    const onlyY = simulate({ P, emi, rate, maturity: n, yearly: emi });
    const both = simulate({ P, emi, rate, maturity: n, extraM, yearly: extraEmi ? emi : 0 });
    const ret = retireCheck({ P, emi, rate, maturity: n, extraM, yearly: extraEmi ? emi : 0 }, both, age, retireAt);
    return { P, emi, base, onlyM, onlyY, both, extraM, ret };
  }, [lakh, rate, years, extraIn, extraEmi, age, retireAt]);
  const extraM = r ? r.extraM : 0;
  const planName = [extraM > 0 ? `${inr(extraM)} extra a month` : "", extraEmi ? "1 extra EMI a year" : ""].filter(Boolean).join(" + ");

  return (
    <section className="gs-sec" id="extra">
      <div className="gs-sec-h">
        <span className="gs-pill">Prepay smarter</span>
        <h2>A little extra every month. <span>Years off your loan.</span></h2>
        <p>Pay a fixed amount on top of your EMI each month, and one extra EMI a year. See how much interest and time it saves.</p>
      </div>
      <div className="gs-card">
        <div className="gs-form gs-form-3">
          <Field label="Loan left to repay" value={lakh} onChange={setLakh} suffix="₹ lakh" money="lakh" hint="Outstanding principal, in your statement" />
          <Field label="Interest rate" value={rate} onChange={setRate} step="0.05" suffix="%" hint="Your current rate" />
          <Field label="Years left" value={years} onChange={setYears} step="0.5" suffix="yrs" hint="Remaining tenure" />
          <Field label="Extra every month" value={extraIn} onChange={setExtraM} step="1000" suffix="₹" money="rs" hint="On top of your EMI" />
          <Field label="Your age" value={age} onChange={setAge} step="1" suffix="yrs" />
          <Field label="Age you plan to retire" value={retireAt} onChange={setRetireAt} step="1" suffix="yrs" />
        </div>
        <label className="gs-toggle"><input type="checkbox" checked={extraEmi} onChange={(e) => setExtraEmi(e.target.checked)} /><span><b>Also pay 1 extra EMI every year</b><small>Many people pay this from their annual bonus</small></span></label>
      </div>
      {!r && <div className="gs-card gs-warn">{!(lakh > 0) ? "Enter the loan amount left to repay, in lakh (for example 50 for ₹50 lakh)." : !(rate >= 0 && rate < 30) ? "Enter your interest rate (for example 8.5)." : "Enter the years left on your loan. It must be at least 1 month (0.1 years)."}</div>}
      {r && extraIn < 0 && <div className="gs-card gs-warn">The extra amount can't be negative. We used ₹0.</div>}
      {r && r.extraM > r.P && <div className="gs-card gs-warn">The extra amount is more than the whole loan. Please check it.</div>}
      {r && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">Your plan</span>
            {planName ? (r.base.months - r.both.months >= 1
              ? <h3>Pay {planName}: {r.base.interest - r.both.interest >= 1 && <>save <em>{short(r.base.interest - r.both.interest)}</em> and </>}finish <em>{ym(r.base.months - r.both.months)} early</em></h3>
              : <h3>Pay {planName}: {r.base.interest - r.both.interest >= 1 ? <>save <em>{short(r.base.interest - r.both.interest)}</em> in interest</> : "no real change"}<small className="gs-sub"> Too small to change the end date.</small></h3>) : <h3>Add an extra amount or tick the extra EMI to see your saving</h3>}
            <p>Compared with paying only your EMI of <b>{inr(r.emi)}</b> (loan ends {when(r.base.months)}). With your plan it ends <b>{when(r.both.months)}</b>.</p>
            {r.ret && <p className="gs-retire">{r.ret.done ? <>You are already at your retirement age of {retireAt}. Plan to pay the loan from savings, or prepay as much as you can.</>
              : r.ret.late ? <><span className="gs-badge-late">Past retirement</span> You will be <b>{ageTxt(r.ret.age)}</b> at the last EMI. About <b>{short(r.ret.left)}</b> would still be left at {retireAt}. To finish by {retireAt}, pay <b>{inr(r.ret.addM)} more a month</b> on top of this plan, or <b>{short(r.ret.once)} once now</b>.</>
              : <>You will be <b>{ageTxt(r.ret.age)}</b> at the last EMI, before you retire at {retireAt}.</>}</p>}
          </div>
          <div className="gs-card gs-tablecard">
            <table className="gs-table">
              <thead><tr><th>If you pay</th><th>Loan ends</th><th>Time saved</th><th>Interest saved</th></tr></thead>
              <tbody>
                <tr><td>Only the EMI</td><td>{when(r.base.months)}</td><td>—</td><td>—</td></tr>
                <tr><td>EMI + {inr(extraM)} a month</td><td>{when(r.onlyM.months)}</td><td>{cellM(r.base.months - r.onlyM.months)}</td><td>{cellRs(r.base.interest - r.onlyM.interest)}</td></tr>
                <tr><td>EMI + 1 extra EMI a year</td><td>{when(r.onlyY.months)}</td><td>{cellM(r.base.months - r.onlyY.months)}</td><td>{cellRs(r.base.interest - r.onlyY.interest)}</td></tr>
                {extraEmi && extraM > 0 && <tr className="win"><td><b>Both together</b></td><td>{when(r.both.months)}</td><td><b>{cellM(r.base.months - r.both.months)}</b></td><td><b>{cellRs(r.base.interest - r.both.interest)}</b></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="gs-2">
            <div className="gs-card gs-tip">
              <h3>Prepay as soon as you have the money</h3>
              <p>Most home loans charge interest on the monthly reducing balance. A part-payment lowers the balance, so the interest in your next EMI is lower. Waiting a few months to "save up" a bigger amount costs you that interest.</p>
              <p>Some loans (overdraft-linked ones such as SBI MaxGain) work on the daily balance. Ask your bank how yours works.</p>
            </div>
            <div className="gs-card gs-do">
              <h3>What to do</h3>
              <ol>
                <li><b>Keep an emergency fund first</b> (6 months of expenses and EMIs).</li>
                <li><b>After each prepayment, tell the bank in writing to reduce the tenure, not the EMI.</b> That saves the most interest.</li>
                <li><b>Prepay when the money comes in,</b> not once a year. Ask your bank by which date a part-payment must reach to count for this month.</li>
                <li><b>Check your bank's minimum part-payment</b> (often 1 to 3 EMIs). No prepayment or foreclosure fee on floating-rate home loans to individuals (RBI rule since <Src href={RBI_2014}>2014</Src>, now in the <Src href={RBI_PREPAY}>2025 Directions</Src>). Fixed-rate loans may have a fee: check your sanction letter.</li>
              </ol>
            </div>
          </div>
          <Share text={`🏠 Home loan ${short(r.P)} at ${rate}%: paying ${planName || "only the EMI"} will ${gainTxt(r.base.months - r.both.months, r.base.interest - r.both.interest)}`} />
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
        <Field money="lakh" label="Total loan sanctioned" value={sanc} onChange={setSanc} suffix="₹ lakh" />
        <Field money="lakh" label="Paid out to builder so far" value={d1} onChange={setD1} suffix="₹ lakh" />
        <Field label="Last payout expected in" value={after} onChange={setAfter} step="1" suffix="months" />
        <Field label="Interest rate" value={rate} onChange={setRate} step="0.05" suffix="%" />
        <Field label="Loan tenure (from your sanction letter)" value={tenure} onChange={setTenure} step="1" suffix="yrs" />
      </div>
      {!r && <div className="gs-card gs-warn">Check the numbers: the amount paid out so far must be less than the total loan, and the last payout must come before the loan would end.</div>}
      {r && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">What to do</span>
            <h3>Ask the bank to keep <em>{when(r.T)}</em> as your end date</h3>
            <p>{r.reset.interest - r.keep.interest >= 1 ? <>A tenure reset costs you about <b>{short(r.reset.interest - r.keep.interest)}</b> more interest. Keeping the end date raises the EMI to {inr(r.emiKeep)}.</> : "With these numbers a reset adds no extra interest."}</p>
          </div>
          <div className="gs-2">
            <article className="gs-opt bad"><h3>If the bank resets to {tenure} years</h3><strong>{r.reset.interest - r.keep.interest >= 1 ? `+${short(r.reset.interest - r.keep.interest)} interest` : "No extra interest"}</strong><ul><li>EMI {inr(r.emiReset)}</li><li>Loan ends {when(r.k + r.reset.months)}{r.k + r.reset.months - r.T >= 1 ? ` (${ym(r.k + r.reset.months - r.T)} later)` : ""}</li></ul></article>
            <article className="gs-opt win"><h3>If you keep the original end date</h3><strong>Ends {when(r.T)}</strong><ul><li>EMI {inr(r.emiKeep)}</li><li>Interest from then {short(r.keep.interest)}</li></ul></article>
          </div>
          <div className="gs-card gs-do">
            <h3>What to tell the bank</h3>
            <p>Before the final disbursement, write to your branch: <i>"Please keep my original loan maturity date and recalculate the EMI after the final disbursement. Do not reset the loan tenure."</i> Keep a copy of the reply.</p>
          </div>
          <Share text={`🏠 Under-construction home loan: if my bank resets the tenure after the last payout, I pay about ${short(Math.max(0, r.reset.interest - r.keep.interest))} more interest. Keeping the original end date (${when(r.T)}) means EMI ${inr(r.emiKeep)}.`} />
        </>
      )}
    </section>
  );
}

// ---------- 4. is your bank charging you more than new borrowers? ----------
const interestLeft = (P: number, rate: number, n: number) => pmt(P, rate, n) * n - P;
const dateIn = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; // local date, not UTC
const dayNum = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const showDay = (n: number) => new Date(n * 864e5).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function RateGapCheck() {
  const [lakh, setLakh] = useState(40);
  const [years, setYears] = useState(15);
  const [mine, setMine] = useState(9.4);
  const [fresh, setFresh] = useState(8.5);
  const [fee, setFee] = useState(11800);
  const [other, setOther] = useState(8.35);
  const [btCost, setBtCost] = useState(30000);

  const r = useMemo(() => {
    const P = lakh * 1e5, n = Math.round(years * 12);
    if (!(P > 0 && n > 0 && mine > 0 && mine < 30 && fresh > 0 && fresh < 30)) return null;
    const emiMine = pmt(P, mine, n), base = interestLeft(P, mine, n);
    const conv = base - interestLeft(P, fresh, n) - Math.max(0, fee || 0);
    const emiDrop = emiMine - pmt(P, fresh, n);
    const bt = other > 0 && other < 30 ? base - interestLeft(P, other, n) - Math.max(0, btCost || 0) : -Infinity;
    const btOk = Number.isFinite(bt) ? bt : -Infinity;
    const best = Math.max(conv, btOk) <= 0 ? "stay" : btOk > conv ? "bt" : "conv"; // largest positive saving wins
    const drop = best === "bt" ? emiMine - pmt(P, other, n) : emiDrop;
    const cost = Math.max(0, (best === "bt" ? btCost : fee) || 0);
    const breakEven = drop > 0 ? Math.ceil(cost / drop) : Infinity;
    return { P, n, emiMine, emiDrop: drop, conv, bt, breakEven, best, gap: mine - fresh };
  }, [lakh, years, mine, fresh, fee, other, btCost]);

  return (
    <section className="gs-sec" id="spread">
      <div className="gs-sec-h">
        <span className="gs-pill">Paying more than new customers?</span>
        <h2>Your bank may charge you more. <span>Ask for the lower rate.</span></h2>
        <p>Banks often give new borrowers a lower rate than old ones. You can usually move to the new rate at the same bank by paying a small "conversion" fee. Or you can shift the loan to another bank (a balance transfer).</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Loan left to repay" value={lakh} onChange={setLakh} suffix="₹ lakh" money="lakh" />
        <Field label="Years left" value={years} onChange={setYears} step="0.5" suffix="yrs" />
        <Field label="Your rate now" value={mine} onChange={setMine} step="0.05" suffix="%" hint="In your loan statement or bank app" />
        <Field label="Rate for new customers" value={fresh} onChange={setFresh} step="0.05" suffix="%" hint="Your bank's current rate, on its website" />
        <Field label="Conversion fee" value={fee} onChange={setFee} step="500" suffix="₹" money="rs" hint="With GST. Often a flat fee or about 0.5% of the loan" />
        <Field label="Other bank's rate" value={other} onChange={setOther} step="0.05" suffix="%" hint="Optional. Leave 0 to skip this check" />
        <Field label="Balance transfer cost" value={btCost} onChange={setBtCost} step="1000" suffix="₹" money="rs" hint="Processing fee, legal, valuation, stamp duty" />
      </div>
      {!r && <div className="gs-card gs-warn">Enter the loan left, the years left and both rates (for example 9.4 and 8.5) to see the result.</div>}
      {r && r.gap <= 0 && (
        <div className="gs-win">
          <span className="gs-pill dark">You are fine</span>
          <h3>Your rate is <em>already at or below</em> what new borrowers get</h3>
          <p>Nothing to switch at your bank. Check again after each RBI rate change.</p>
        </div>
      )}
      {r && r.gap > 0 && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">Best for you</span>
            <h3>{r.best === "stay" ? <><em>Not worth changing</em> now</> : r.best === "bt" ? <>Move to the other bank: save <em>{short(r.bt)}</em></> : <>Ask your bank to convert: save <em>{short(r.conv)}</em></>}</h3>
            <p>You pay {r.gap.toFixed(2)}% more than new borrowers. {r.best === "stay" ? "The fees eat up the saving, mostly because little of the loan is left." : <>Same end date, and your EMI drops by about <b>{inr(r.emiDrop)}</b> a month{Number.isFinite(r.breakEven) && r.breakEven > 0 ? <>. The {r.best === "bt" ? "transfer cost" : "fee"} is paid back in <b>{ym(r.breakEven)}</b></> : null}.</>}</p>
          </div>
          <div className="gs-3">
            <article className="gs-opt"><h3><b>1</b>Do nothing</h3><div className="gs-tags" /><strong>{inr(r.emiMine)}/mo</strong><ul><li>Rate stays {mine}%</li><li>You keep paying the higher rate</li></ul></article>
            <article className={`gs-opt ${r.best === "conv" ? "win" : r.conv <= 0 ? "bad" : ""}`}><h3><b>2</b>Convert at your bank</h3><div className="gs-tags">{r.best === "conv" && <em className="best">best</em>}</div><strong>{r.conv > 0 ? `Save ${short(r.conv)}` : "No saving"}</strong><ul><li>New rate {fresh}%</li><li>Fee {inr(Math.max(0, fee || 0))}, one branch visit</li><li>Saving is after the fee</li></ul></article>
            <article className={`gs-opt ${r.best === "bt" ? "win" : Number.isFinite(r.bt) && r.bt <= 0 ? "bad" : ""}`}><h3><b>3</b>Balance transfer</h3><div className="gs-tags">{r.best === "bt" && <em className="best">best</em>}</div><strong>{!Number.isFinite(r.bt) ? "Not checked" : r.bt > 0 ? `Save ${short(r.bt)}` : "No saving"}</strong><ul>{Number.isFinite(r.bt) ? <><li>New rate {other}%</li><li>Costs {inr(Math.max(0, btCost || 0))} and 2 to 4 weeks of paperwork</li></> : <li>Enter another bank's rate to compare</li>}</ul></article>
          </div>
          <div className="gs-card gs-do">
            <h3>What to do</h3>
            <ol>
              <li><b>Write to your bank first.</b> Say: <i>"Please move my home loan to your current rate for new borrowers. Tell me the new rate, the spread and the fee in writing."</i></li>
              <li><b>If your loan is on MCLR or base rate, ask to move it to the repo-linked rate</b> (called RLLR or EBLR). These follow RBI rate changes faster. MCLR is the bank's own internal rate, so it changes slowly.</li>
              <li><b>Show the other bank's offer.</b> Many banks match it to keep you. A balance transfer is worth it only when the saving is clearly bigger than the fees and the paperwork. If you got a PMAY interest subsidy, moving your loan can make you lose it — ask first. (<Src href="https://pmaymis.gov.in/PMAYMIS2_2024/interest-subsidy-scheme-ISS.html">PMAY</Src>)</li>
              <li><b>After the switch, keep the same EMI if you can.</b> The loan then closes earlier and you save even more.</li>
            </ol>
          </div>
          <Share text={`🏠 Home loan check: I pay ${mine}% but my bank gives new borrowers ${fresh}%. On ${short(r.P)} over ${ym(r.n)}, converting saves ${short(Math.max(0, r.conv))} after the fee${Number.isFinite(r.bt) ? `, a balance transfer at ${other}% saves ${short(Math.max(0, r.bt))}` : ""}.`} />
        </>
      )}
    </section>
  );
}

// ---------- 5. prepay the loan or invest the money? ----------
const SLABS = { new: [0, 5, 10, 15, 20, 25, 30], old: [0, 5, 20, 30] };
export function PrepayOrInvest() {
  const [lump, setLump] = useState(5);
  const [lakh, setLakh] = useState(40);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(15);
  const [ret, setRet] = useState(12);
  const [kind, setKind] = useState<"equity" | "fd">("equity");
  const [regime, setRegime] = useState<"new" | "old">("new");
  const [slab, setSlab] = useState(30);

  const r = useMemo(() => {
    const P = lakh * 1e5, L = Math.min(lump * 1e5, P), n = Math.round(years * 12);
    if (!(P > 0 && L > 0 && n > 0 && rate >= 0 && rate < 30 && ret >= 0 && ret < 40)) return null;
    const emi = pmt(P, rate, n);
    const base = simulate({ P, emi, rate, maturity: n });
    const pre = simulate({ P: P - L, emi, rate, maturity: n });
    const saved = base.interest - pre.interest;
    // old regime: interest on a self-occupied home is deductible up to ₹2 lakh a year, so prepaying loses some tax saving
    const firstYearInterest = (P * rate) / 100;
    const deductibleShare = regime === "old" ? Math.min(1, 200000 / Math.max(1, firstYearInterest)) : 0;
    const lostTax = saved * deductibleShare * (slab / 100);
    // FD interest is taxed every year at your slab, so it grows at the after-tax rate; equity is taxed once on sale
    const g = Math.pow(1 + (kind === "fd" ? ret * (1 - slab / 100) : ret) / 100, 1 / 12) - 1;
    const tax = (gain: number) => kind === "equity" ? Math.max(0, gain - 125000) * 0.125 : 0;
    // path A: invest the lump sum till the loan's original end
    const fvA = L * Math.pow(1 + g, n), investNet = fvA - tax(fvA - L);
    // path B: prepay, then invest the EMI you no longer pay from the earlier end date
    const freeM = Math.max(0, n - pre.months);
    const fvB = g === 0 ? emi * freeM : emi * ((Math.pow(1 + g, freeM) - 1) / g);
    const prepayNet = fvB - tax(fvB - emi * freeM) - lostTax;
    const effLoan = rate * (1 - deductibleShare * slab / 100);
    return { L, n, saved, lostTax, investNet, prepayNet, freeM, effLoan, win: investNet > prepayNet ? "invest" : "prepay" };
  }, [lump, lakh, rate, years, ret, kind, regime, slab]);

  return (
    <section className="gs-sec" id="invest">
      <div className="gs-sec-h">
        <span className="gs-pill">Have spare cash?</span>
        <h2>Prepay the loan or invest it? <span>Compare both, after tax.</span></h2>
        <p>Prepaying gives a sure return equal to your loan rate. Investing may earn more, but it is not guaranteed. We compare what you would have when the loan was meant to end.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Spare cash" value={lump} onChange={setLump} suffix="₹ lakh" money="lakh" hint="Money you could prepay" />
        <Field label="Loan left to repay" value={lakh} onChange={setLakh} suffix="₹ lakh" money="lakh" />
        <Field label="Loan rate" value={rate} onChange={setRate} step="0.05" suffix="%" />
        <Field label="Years left" value={years} onChange={setYears} step="0.5" suffix="yrs" />
        <label className="gs-field"><span>Invest in</span><select value={kind} onChange={(e) => { const k = e.target.value as "equity" | "fd"; setKind(k); setRet(k === "fd" ? 7 : 12); }}><option value="equity">Equity fund (SIP)</option><option value="fd">Fixed deposit</option></select></label>
        <Field label="Expected return" value={ret} onChange={setRet} step="0.5" suffix="% a yr" hint={kind === "equity" ? "Long-term equity: 10 to 12% is a common guess, not a promise" : "FD rates are usually 6 to 7.5%"} />
        <label className="gs-field"><span>Tax regime</span><select value={regime} onChange={(e) => { const g = e.target.value as "new" | "old"; setRegime(g); if (!SLABS[g].includes(slab)) setSlab(g === "old" ? 20 : slab); }}><option value="new">New regime</option><option value="old">Old regime</option></select><small>{regime === "new" ? "New regime: no tax break on home loan interest for a home you live in" : "Old regime: up to ₹2 lakh of interest a year is deductible (home you live in)"}</small></label>
        <label className="gs-field"><span>Your tax slab</span><select value={slab} onChange={(e) => setSlab(Number(e.target.value))}>{SLABS[regime].map((s) => <option key={s} value={s}>{s}%</option>)}</select></label>
      </div>
      {!r && <div className="gs-card gs-warn">Enter the spare cash, the loan left, the rate and the years left to compare.</div>}
      {r && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">{r.win === "invest" ? "Investing may win" : "Prepaying wins"}</span>
            <h3>{r.win === "invest" ? <>Investing may leave you <em>{short(r.investNet - r.prepayNet)} richer</em></> : <>Prepaying leaves you <em>{short(r.prepayNet - r.investNet)} richer</em></>}</h3>
            <p>Your loan really costs you <b>{r.effLoan.toFixed(2)}%</b> a year after tax. {r.win === "invest" ? "Investing wins only if the market gives the return you entered. Prepaying is a sure, risk-free saving." : `The investment would need to earn more than that, after tax, to beat prepaying.`}</p>
          </div>
          <div className="gs-2">
            <article className={`gs-opt ${r.win === "prepay" ? "win" : ""}`}><h3><b>A</b>Prepay {short(r.L)} now</h3><strong>{short(r.prepayNet)}</strong><ul><li>Interest saved {short(r.saved)}</li><li>Loan ends {ym(r.freeM)} earlier; you invest the EMI after that</li>{r.lostTax > 0 && <li>Tax break lost {short(r.lostTax)} (old regime)</li>}</ul></article>
            <article className={`gs-opt ${r.win === "invest" ? "win" : ""}`}><h3><b>B</b>Invest {short(r.L)} now</h3><strong>{short(r.investNet)}</strong><ul><li>Value after tax in {ym(r.n)}</li><li>{kind === "equity" ? "Tax: 12.5% on gains above ₹1.25 lakh" : `Tax: interest taxed every year at your ${slab}% slab`}</li><li>Return can go up or down</li></ul></article>
          </div>
          <div className="gs-card gs-do">
            <h3>What to do</h3>
            <ol>
              <li><b>Keep an emergency fund first.</b> Six months of expenses plus EMIs, in a savings account or FD. Money paid into the loan is hard to get back.</li>
              <li><b>If the gap is small, split it.</b> Prepay half and invest half. You get a sure saving and some growth.</li>
              <li><b>Check the prepayment fee.</b> No prepayment or foreclosure fee on floating-rate home loans to individuals (RBI rule since <Src href={RBI_2014}>2014</Src>, now in the <Src href={RBI_PREPAY}>2025 Directions</Src>). Fixed-rate loans may have a fee: check your sanction letter.</li>
              <li><b>Tell the bank to reduce the tenure, not the EMI,</b> when you prepay. That saves the most interest.</li>
            </ol>
          </div>
          <Share text={`🏠 Prepay or invest ${short(r.L)}? Loan at ${rate}% (${r.effLoan.toFixed(2)}% after tax) vs ${kind === "equity" ? "equity" : "FD"} at ${ret}%: prepaying ends with ${short(r.prepayNet)}, investing ${short(r.investNet)}.`} />
        </>
      )}
    </section>
  );
}

// ---------- 6. loan closure: documents back within 30 days, or ₹5,000 a day ----------
const CLOSE_STEPS = [
  "Get the final closure statement and pay the exact amount shown",
  "Collect the No Dues Certificate / NOC from the bank",
  "Collect ALL original property papers. Check them against the list of documents (LOD) you signed",
  "Cancel the auto-debit (NACH/ECS) mandate and collect unused cheques",
  "Make sure the bank removes its charge from CERSAI (the central register of property loans)",
  "If a mortgage was registered at the sub-registrar, get the release deed registered",
  "After 30 to 45 days, check your CIBIL report shows the loan as closed",
  "CIBIL still shows the loan open after 30–45 days? Raise a dispute on the CIBIL site and write to the bank; escalate to RBI's complaint portal after 30 days",
  "Get a fresh encumbrance certificate showing no loan on the property",
];
export function ClosureCheck() {
  const today = dateIn(new Date());
  const [closed, setClosed] = useState("");
  const [got, setGot] = useState("");
  const [lost, setLost] = useState(false);
  const [done, setDoneRaw] = useState<boolean[]>(() => {
    try { const v = JSON.parse(localStorage.getItem("gs-closure-checklist") || "[]"); if (Array.isArray(v)) return CLOSE_STEPS.map((_, i) => !!v[i]); } catch { /* private mode */ }
    return CLOSE_STEPS.map(() => false);
  });
  const setDone = (v: boolean[]) => { setDoneRaw(v); try { localStorage.setItem("gs-closure-checklist", JSON.stringify(v)); } catch { /* private mode */ } };

  const r = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(closed)) return null;
    const c = dayNum(closed), allowed = lost ? 60 : 30;
    if (c > dayNum(today) && !got) return { bad: false as const, soon: true as const, days: 0, allowed, late: 0, due: c + allowed, closeOn: c };
    if (got && !/^\d{4}-\d{2}-\d{2}$/.test(got)) return null;
    const days = Math.round((got ? dayNum(got) : dayNum(today)) - c);
    if (days < 0) return { bad: true as const };
    const late = Math.max(0, days - allowed);
    return { bad: false as const, soon: false as const, days, allowed, late, due: c + allowed, closeOn: c };
  }, [closed, got, lost, today]);

  return (
    <section className="gs-sec" id="closure">
      <div className="gs-sec-h">
        <span className="gs-pill">Closing your loan?</span>
        <h2>Get your papers back in 30 days, <span>or the bank pays you.</span></h2>
        <p>RBI rules say the bank must return your original property papers within 30 days of full repayment. If it is late, it must pay you ₹5,000 for every day of delay.</p>
        <p className="gs-srcline">Source: <Src href={RBI_RBC}>RBI Commercial Banks – Responsible Business Conduct Directions, 2025 (28 Nov 2025)</Src>, which carry over the <Src href={RBI_DOCS}>13 Sep 2023 circular</Src>.</p>
      </div>
      <div className="gs-card gs-form">
        <label className="gs-field"><span>Loan fully repaid on (or closing on)</span><div className="gs-in"><input type="date" value={closed} onChange={(e) => setClosed(e.target.value)} /></div></label>
        <label className="gs-field"><span>Papers received on</span><div className="gs-in"><input type="date" value={got} onChange={(e) => setGot(e.target.value)} /></div><small>Leave empty if you are still waiting</small></label>
        <label className="gs-field gs-check"><input type="checkbox" checked={lost} onChange={(e) => setLost(e.target.checked)} /><span>The bank lost my papers</span></label>
      </div>
      {!r && <div className="gs-card gs-warn">Pick the date you repaid the loan, or the date you plan to close it.</div>}
      {r && r.bad && <div className="gs-card gs-warn">The papers date is before the repayment date. Please check the dates.</div>}
      {r && !r.bad && r.soon && (
        <div className="gs-win">
          <span className="gs-pill dark">Closing soon</span>
          <h3>Papers due by <em>{showDay(r.due)}</em></h3>
          <p>You close on {showDay(r.closeOn)}. The bank must return your original papers within {r.allowed} days, by {showDay(r.due)}. If they are late, it owes you ₹5,000 a day. Use the checklist below.</p>
        </div>
      )}
      {r && !r.bad && !r.soon && (
        <div className={r.late > 0 ? "gs-win" : "gs-win"}>
          <span className="gs-pill dark">{r.late > 0 ? "The bank owes you" : got ? "Returned on time" : "Still within the limit"}</span>
          <h3>{r.late > 0 ? <>About <em>{inr(r.late * 5000)}</em> for {r.late} days of delay</> : got ? <>Papers came back in <em>{r.days} days</em></> : <>Papers are due by <em>{showDay(r.due)}</em></>}</h3>
          <p>{r.late > 0 ? <>The bank had {r.allowed} days{lost ? " (30 more because the papers were lost)" : ""}. {got ? "" : "This grows by ₹5,000 every day until you get them. "}The bank should pay this without you asking, but most people have to ask.</> : got ? "Nothing is owed. Finish the checklist below." : `${Math.max(0, r.allowed - r.days)} days left. If they are late, the bank owes you ₹5,000 a day.`}</p>
        </div>
      )}
      <div className="gs-2">
        <div className="gs-card gs-do">
          <h3>Loan closure checklist</h3>
          <ol className="gs-list">
            {CLOSE_STEPS.map((s, i) => (
              <li key={s}><label><input type="checkbox" checked={done[i]} onChange={() => setDone(done.map((d, j) => (j === i ? !d : d)))} /> <span className={done[i] ? "gs-done" : ""}>{s}</span></label></li>
            ))}
          </ol>
        </div>
        <div className="gs-card gs-do">
          <h3>If the bank is late</h3>
          <ol>
            <li><b>Complain to the bank in writing</b> (email or its grievance portal). Mention the <Src href={RBI_RBC}>RBI Responsible Business Conduct Directions, 2025</Src> (the rule on returning property papers, first issued on 13 Sep 2023), and ask for the ₹5,000 a day.</li>
            <li><b>Wait 30 days.</b> If there is no reply, or you are not happy with it, file a free complaint with the RBI Ombudsman at <i>cms.rbi.org.in</i>.</li>
            <li><b>You choose where to collect the papers:</b> the branch where the loan was taken or the office where the papers are kept.</li>
            <li><b>If the papers were lost,</b> the bank must help you get certified copies and pay the cost. It gets 30 more days for this.</li>
          </ol>
        </div>
      </div>
    </section>
  );
}

// ---------- 7. insurance added to the loan ----------
const RBI_MISSELL = "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13485&Mode=0";
export function InsuranceCheck() {
  const [prem, setPrem] = useState(150000);
  const [fin, setFin] = useState(true);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(20);
  const [cover, setCover] = useState(50);
  const [age, setAge] = useState(35);
  const r = useMemo(() => {
    const n = Math.round(years * 12);
    if (!(prem > 0 && n > 0 && rate >= 0 && rate < 30 && cover > 0 && age >= 18 && age < 80)) return null;
    const emiAdd = fin ? pmt(prem, rate, n) : 0;
    const total = fin ? emiAdd * n : prem;
    // rough level term plan, healthy non-smoker, Dec 2026 online quotes for ₹1 Cr: about ₹11,000 a year at 30,
    // ₹19,000 at 40, ₹42,000 at 50 (insurer charts on policybazaar/policyx/ditto). Per lakh of cover a year:
    const perLakh = age <= 30 ? 110 * Math.pow(1.04, age - 30)
      : age <= 40 ? 110 * Math.pow(190 / 110, (age - 30) / 10)
      : age <= 50 ? 190 * Math.pow(420 / 190, (age - 40) / 10)
      : 420 * Math.pow(1.08, age - 50);
    const termYear = cover * perLakh;
    return { n, emiAdd, total, interest: total - prem, term: termYear * years, termYear };
  }, [prem, fin, rate, years, cover, age]);
  const letter = `To the Branch Manager,\n\nLoan account no.: ________\nInsurance policy no.: ________\n\nWhen my home loan was sanctioned, I was told the insurance policy above was required for the loan. I did not want it as a condition of the loan. The premium of ${inr(prem)} ${fin ? "was added to my loan, so I also pay interest on it" : "was taken from me"}.\n\nPlease cancel this policy and refund the amount I paid${fin ? ", including the interest charged on it" : ""}. Under the RBI (Commercial Banks – Responsible Business Conduct) Directions, 2025, as amended on 15 June 2026 (RBI/2026-27/115), compulsory bundling of another product with a loan is mis-selling, and where mis-selling is established the bank must refund the entire amount paid.\n\nPlease reply in writing within 30 days.\n\nName:\nPhone:\nDate:`;
  return (
    <section className="gs-sec" id="insurance">
      <div className="gs-sec-h">
        <span className="gs-pill">Insurance added to your loan?</span>
        <h2>See what it really costs. <span>Ask for it back if it was forced.</span></h2>
        <p>Many banks sell a single-premium insurance policy with the home loan and add the premium to the loan. You then pay interest on it for years.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Insurance premium" value={prem} onChange={setPrem} step="1000" suffix="₹" money="rs" />
        <label className="gs-field"><span>Added to the loan?</span><select value={fin ? "y" : "n"} onChange={(e) => setFin(e.target.value === "y")}><option value="y">Yes, it was added to the loan</option><option value="n">No, I paid it separately</option></select></label>
        <Field label="Loan interest rate" value={rate} onChange={setRate} step="0.05" suffix="%" />
        <Field label="Loan years left" value={years} onChange={setYears} step="1" suffix="yrs" />
        <Field label="Insurance cover" value={cover} onChange={setCover} step="1" suffix="₹ lakh" money="lakh" />
        <Field label="Your age" value={age} onChange={setAge} step="1" suffix="yrs" />
      </div>
      {!r && <div className="gs-card gs-warn">Enter the premium, rate, years left, cover and your age (18 to 79).</div>}
      {r && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">True cost</span>
            <h3>This policy costs you about <em>{short(r.total)}</em></h3>
            <p>{fin ? <>The premium adds about {inr(r.emiAdd)} to your EMI for {ym(r.n)}. Interest on the premium alone is about <b>{short(r.interest)}</b>.</> : "You paid the premium up front, so there is no interest on it."}</p>
          </div>
          <div className="gs-2">
            <article className="gs-opt"><h3>Policy sold with the loan</h3><strong>{short(r.total)}</strong><ul><li>Premium {short(prem)}</li>{fin && <li>Interest on it {short(r.interest)}</li>}</ul></article>
            <article className="gs-opt"><h3>A term plan instead (rough)</h3><strong>about {short(r.term)}</strong><ul><li>About {inr(r.termYear)} a year for {short(cover * 1e5)} cover</li><li>Rough estimate for a healthy non-smoker (Dec 2026 prices). Get quotes.</li></ul></article>
          </div>
          <div className="gs-2">
            <div className="gs-card gs-do">
              <h3>What the RBI rule says</h3>
              <ul>
                <li>From 1 Jan 2027, making a loan depend on buying another product (such as insurance) is <b>mis-selling</b> (<Src href={RBI_MISSELL}>RBI/2026-27/115, 15 Jun 2026</Src>).</li>
                <li>If mis-selling is established, the bank must refund the entire amount you paid and tell you the sale is cancelled. It must also compensate you for any loss, as per its policy.</li>
                <li>Complain to the bank quickly. Where no other deadline applies, the rule gives 30 days from when you got the signed papers.</li>
                <li>Policies sold before 1 Jan 2027 may not be covered by this rule. You can still ask the bank and complain.</li>
              </ul>
            </div>
            <div className="gs-card gs-do">
              <h3>Letter to the bank</h3>
              <textarea className="gs-letter" readOnly value={letter} rows={9} aria-label="Letter to the bank" onFocus={(e) => e.currentTarget.select()} />
              <p className="gs-srcline">If there is no reply in 30 days, or you are not happy with it, complain free at <i>cms.rbi.org.in</i> (RBI Ombudsman).</p>
            </div>
          </div>
          <Share text={`🏠 The insurance sold with my home loan costs about ${short(r.total)}${fin ? `, including ${short(r.interest)} interest because it was added to the loan` : ""}. A term plan would be roughly ${short(r.term)}.`} />
        </>
      )}
    </section>
  );
}

// ---------- 8. selling a flat that still has a loan ----------
export function SaleWithLoan() {
  const [price, setPrice] = useState(90);
  const [loan, setLoan] = useState(40);
  const [fee, setFee] = useState(0);
  const [brok, setBrok] = useState(1);
  const [other, setOther] = useState(25000);
  const r = useMemo(() => {
    if (!(price > 0 && loan >= 0 && fee >= 0 && brok >= 0 && other >= 0)) return null;
    const P = price * 1e5, L = loan * 1e5, f = (L * fee) / 100, b = (P * brok) / 100;
    return { P, L, f, b, cash: P - L - f - b - other };
  }, [price, loan, fee, brok, other]);
  return (
    <section className="gs-sec" id="sell">
      <div className="gs-sec-h">
        <span className="gs-pill">Selling a flat that still has a loan?</span>
        <h2>Know your cash in hand <span>and the order of steps.</span></h2>
        <p>You can sell a flat with a running home loan. The buyer's money first closes your loan, then the bank releases your papers.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Sale price" value={price} onChange={setPrice} suffix="₹ lakh" money="lakh" />
        <Field label="Loan left to repay" value={loan} onChange={setLoan} suffix="₹ lakh" money="lakh" hint="From your bank's foreclosure letter" />
        <Field label="Foreclosure fee" value={fee} onChange={setFee} step="0.5" suffix="%" hint="0 for floating-rate loans to individuals" />
        <Field label="Brokerage" value={brok} onChange={setBrok} step="0.25" suffix="%" />
        <Field label="Other costs" value={other} onChange={setOther} step="1000" suffix="₹" money="rs" hint="Lawyer, paperwork, travel" />
      </div>
      {!r && <div className="gs-card gs-warn">Enter the sale price and the loan left (0 or more).</div>}
      {r && (
        <>
          <div className={r.cash >= 0 ? "gs-win" : "gs-card gs-warn"}>
            <span className="gs-pill dark">Cash in hand</span>
            <h3>{r.cash >= 0 ? <>About <em>{short(r.cash)}</em> after the loan is closed</> : <>You need about <em>{short(-r.cash)}</em> more to close the loan</>}</h3>
            <p>Sale {short(r.P)} − loan {short(r.L)}{r.f > 0 ? ` − fee ${short(r.f)}` : ""} − brokerage {short(r.b)} − other {short(other)}. Capital gains tax is not included.</p>
          </div>
          <div className="gs-card gs-do">
            <h3>Steps, in order</h3>
            <ol>
              <li><b>Get a foreclosure letter</b> from your bank with the exact amount and its validity date.</li>
              <li><b>Agree the payment route with the buyer.</b> If the buyer takes a loan, their bank usually gives an undertaking and pays your bank directly. The rest comes to you.</li>
              <li><b>Your bank closes the loan</b> and gives the No Dues Certificate (NOC) and all original property papers.</li>
              <li><b>Register the sale deed</b> at the sub-registrar office with the buyer.</li>
              <li><b>Check closure:</b> CERSAI charge removed and your CIBIL report shows the loan closed.</li>
            </ol>
          </div>
          <Share text={`🏠 Selling my flat with a running loan: sale ${short(r.P)}, loan ${short(r.L)}. Cash in hand after closing the loan and costs: about ${short(r.cash)}.`} />
        </>
      )}
    </section>
  );
}

// ---------- 9. if a borrower or co-borrower dies ----------
export function BorrowerDeath() {
  const [loan, setLoan] = useState(40);
  const [cover, setCover] = useState(30);
  const gap = Math.max(0, (loan - cover) * 1e5);
  const ok = loan >= 0 && cover >= 0;
  return (
    <section className="gs-sec" id="death">
      <div className="gs-sec-h">
        <span className="gs-pill">If a borrower or co-borrower dies</span>
        <h2>The loan is not waived. <span>Here is what the family does.</span></h2>
        <p>The bank will ask the co-borrower or legal heirs to repay. Loan insurance, if there is one, pays the bank up to its cover.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Loan left to repay" value={loan} onChange={setLoan} suffix="₹ lakh" money="lakh" />
        <Field label="Loan insurance cover" value={cover} onChange={setCover} suffix="₹ lakh" money="lakh" hint="0 if there is no loan insurance" />
      </div>
      {!ok && <div className="gs-card gs-warn">Enter the loan left and the insurance cover (0 or more).</div>}
      {ok && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">Gap to cover</span>
            <h3>{gap > 0 ? <>The family must repay about <em>{short(gap)}</em></> : <>The insurance cover is <em>enough</em> for the loan</>}</h3>
            <p>{gap > 0 ? "The co-borrower or legal heirs can take over the EMI, repay it from savings or other insurance, or sell the property." : "Check that the policy is still active and that the cover has not reduced over time."}</p>
          </div>
          <div className="gs-card gs-do">
            <h3>Checklist</h3>
            <ol>
              <li><b>Inform the bank in writing</b> soon, with the loan account number.</li>
              <li><b>Get several copies of the death certificate.</b></li>
              <li><b>Claim the loan insurance</b> (and any other life insurance). Ask the bank for the policy details if you do not have them.</li>
              <li><b>Get a legal heir certificate or succession certificate</b> if there is no co-borrower or will. The bank needs it to deal with the heirs.</li>
              <li><b>Agree the repayment</b> with the bank: takeover by the co-borrower or heir, or closure.</li>
              <li><b>After closure, collect the NOC and original papers</b> in the heirs' names.</li>
            </ol>
          </div>
          <Share text={`🏠 Home loan family check: loan left ${short(loan * 1e5)}, loan insurance ${short(cover * 1e5)}. ${gap > 0 ? `Gap the family must cover: ${short(gap)}.` : "The cover is enough."}`} />
        </>
      )}
    </section>
  );
}

// ---------- 10. builder stopped paying pre-EMI ----------
export function SubventionCheck() {
  const [pre, setPre] = useState(35000);
  const [months, setMonths] = useState(4);
  const [rate, setRate] = useState(8.5);
  const r = useMemo(() => {
    const m = Math.round(months);
    if (!(pre > 0 && m >= 0 && rate > 0 && rate < 30)) return null;
    let late = 0; for (let k = 1; k <= m; k++) late += (pre * (m - k) * rate) / 1200; // interest on overdue, if charged at the loan rate
    return { m, due: pre * m, late, out: (pre * 1200) / rate };
  }, [pre, months, rate]);
  return (
    <section className="gs-sec" id="subvention">
      <div className="gs-sec-h">
        <span className="gs-pill">Builder stopped paying pre-EMI?</span>
        <h2>The loan is in your name. <span>So are the missed payments.</span></h2>
        <p>In a subvention ("no EMI till possession") scheme, the builder promises to pay the pre-EMI interest. If the builder stops, the bank asks you to pay.</p>
      </div>
      <div className="gs-card gs-form">
        <Field label="Monthly pre-EMI the builder promised" value={pre} onChange={setPre} step="500" suffix="₹" money="rs" />
        <Field label="Months unpaid" value={months} onChange={setMonths} step="1" suffix="months" />
        <Field label="Loan interest rate" value={rate} onChange={setRate} step="0.05" suffix="%" />
      </div>
      {!r && <div className="gs-card gs-warn">Enter the monthly pre-EMI, the months unpaid and the rate.</div>}
      {r && (
        <>
          <div className="gs-win">
            <span className="gs-pill dark">What you owe the bank</span>
            <h3>About <em>{short(r.due)}</em> now, then {inr(pre)} a month</h3>
            <p>{r.late >= 1 ? <>If the bank charges interest on the overdue amount at your loan rate, add about {short(r.late)}. Penal charges, if any, are extra: ask the bank.</> : "Penal charges, if any, are extra: ask the bank."} A pre-EMI of {inr(pre)} at {rate}% means about {short(r.out)} has been paid out so far.</p>
          </div>
          <div className="gs-card gs-do">
            <h3>Steps</h3>
            <ol>
              <li><b>Write to the bank and the builder</b> the same day. Ask the bank for a statement of dues.</li>
              <li><b>Think about paying the bank yourself</b> to protect your CIBIL score. Missed payments are reported against you, not the builder.</li>
              <li><b>Ask the builder to repay you</b> in writing, quoting the subvention agreement.</li>
              <li><b>File a complaint with your state's RERA</b> if the builder does not pay. A consumer forum is another route.</li>
              <li><b>Keep records:</b> the subvention agreement, bank statements, and all letters and emails.</li>
            </ol>
          </div>
          <Share text={`🏠 My builder stopped paying the pre-EMI. I now owe the bank about ${short(r.due)} for ${r.m} months, then ${inr(pre)} a month.`} />
        </>
      )}
    </section>
  );
}
