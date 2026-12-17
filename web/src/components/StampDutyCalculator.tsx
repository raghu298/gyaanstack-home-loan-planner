import { useState, useMemo } from "react";
import { formatINR } from "../engine/format";

type Buyer = "man" | "woman" | "joint";
type Rate = { stampPct: number; reg: number; regLabel: string };
type StateRule = { buyers: boolean; approx?: boolean; note: string; rate: (v: number, b: Buyer) => Rate };

const pct = (v: number, p: number, cap = Infinity) => Math.min(Math.round(v * p / 100), cap);

// As of Dec 2026. Sources: state registration portals and 2026 news reports. Women/joint = all buyers women / man + woman.
const STATES: Record<string, StateRule> = {
  "Karnataka": { buyers: false, note: "Stamp duty 5% + cess above ₹45 lakh (3% for ₹21–45 lakh, 2% up to ₹20 lakh). Registration fee went up to 2% on 31 Aug 2025.",
    rate: (v) => { const sd = v > 4_500_000 ? 5.6 : v > 2_000_000 ? 3.36 : 2.24; return { stampPct: sd, reg: pct(v, 2), regLabel: "2%" }; } },
  "Maharashtra (Mumbai / urban)": { buyers: true, note: "5% + 1% metro cess. A woman buying alone pays 1% less. Registration 1%, capped at ₹30,000.",
    rate: (v, b) => ({ stampPct: b === "woman" ? 5 : 6, reg: pct(v, 1, 30_000), regLabel: "1%, max ₹30,000" }) },
  "Delhi": { buyers: true, note: "Men 6%, women 4%, joint 5%. Registration 1% + ₹100.",
    rate: (v, b) => ({ stampPct: b === "woman" ? 4 : b === "joint" ? 5 : 6, reg: pct(v, 1) + 100, regLabel: "1% + ₹100" }) },
  "Tamil Nadu": { buyers: false, note: "7% stamp duty + 2% registration. Women-only buyers of property up to ₹10 lakh get 1% off registration.",
    rate: (v) => ({ stampPct: 7, reg: pct(v, 2), regLabel: "2%" }) },
  "Telangana (urban)": { buyers: false, note: "7% includes 1.5% transfer duty. Registration 0.5%.",
    rate: (v) => ({ stampPct: 7, reg: pct(v, 0.5), regLabel: "0.5%" }) },
  "Uttar Pradesh": { buyers: true, note: "Men 7%. Women get 1% off on property up to ₹1 crore. Registration 1%.",
    rate: (v, b) => ({ stampPct: b === "woman" && v <= 10_000_000 ? 6 : 7, reg: pct(v, 1), regLabel: "1%" }) },
  "West Bengal (urban)": { buyers: false, approx: true, note: "Approximate: 6% up to ₹1 crore, 7% above (municipal areas). Registration 1%.",
    rate: (v) => ({ stampPct: v > 10_000_000 ? 7 : 6, reg: pct(v, 1), regLabel: "1%" }) },
  "Gujarat": { buyers: true, note: "4.9% (4% + surcharge). Registration 1%, waived when the buyer is a woman alone.",
    rate: (v, b) => ({ stampPct: 4.9, reg: b === "woman" ? 0 : pct(v, 1), regLabel: b === "woman" ? "waived" : "1%" }) },
  "Haryana (urban)": { buyers: true, approx: true, note: "Men 7%, women 5%, joint 6%. Registration is a fixed slab fee up to ₹50,000 (shown approx).",
    rate: (v, b) => ({ stampPct: b === "woman" ? 5 : b === "joint" ? 6 : 7, reg: pct(v, 1, 50_000), regLabel: "slab, ≤ ₹50,000" }) },
};

export function StampDutyCalculator() {
  const [propertyValue, setPropertyValue] = useState(5_000_000);
  const [state, setState] = useState("Karnataka");
  const [buyer, setBuyer] = useState<Buyer>("man");
  const [isUnderConstruction, setIsUnderConstruction] = useState(false);

  const rule = STATES[state] ?? STATES["Karnataka"];
  const { stampPct, reg, regLabel } = rule.rate(propertyValue, rule.buyers ? buyer : "man");
  const gstPct = 5; // under-construction homes; 1% for affordable housing

  const costs = useMemo(() => {
    const stampDuty = Math.round(propertyValue * stampPct / 100);
    const registration = reg;
    const gst = isUnderConstruction ? Math.round(propertyValue * gstPct / 100) : 0;
    const legalMisc = Math.round(propertyValue * 0.005); // ~0.5% legal, processing
    const total = stampDuty + registration + gst + legalMisc;
    return { stampDuty, registration, gst, legalMisc, total };
  }, [propertyValue, isUnderConstruction, stampPct, reg, gstPct]);

  return (
    <div className="panel" style={{ marginTop: "16px" }}>
      <div className="panel-title">
        <span className="num">Property costs</span>
        Stamp Duty &amp; Registration Cost Calculator
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "12px" }}>
        <div>
          <label style={{ fontSize: "0.68rem", color: "var(--ink-soft)", display: "block", marginBottom: "4px" }}>State</label>
          <select
            value={state} onChange={(e) => setState(e.target.value)}
            style={{ width: "100%", fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--ink)", background: "var(--paper)", border: "1px solid var(--line-strong)", borderRadius: "2px", padding: "7px 9px", outline: "none" }}
          >
            {Object.keys(STATES).map((s) => <option key={s} value={s}>{s}{STATES[s].approx ? " (approx.)" : ""}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", cursor: "pointer", paddingBottom: "8px" }}>
            <input type="checkbox" checked={isUnderConstruction} onChange={(e) => setIsUnderConstruction(e.target.checked)} />
            Under Construction (GST applies)
          </label>
        </div>
      </div>

      {rule.buyers && (
        <div style={{ marginBottom: "12px" }}>
          <label style={{ fontSize: "0.68rem", color: "var(--ink-soft)", display: "block", marginBottom: "4px" }}>Buyer</label>
          <select aria-label="Buyer" value={buyer} onChange={(e) => setBuyer(e.target.value as Buyer)}
            style={{ width: "100%", fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--ink)", background: "var(--paper)", border: "1px solid var(--line-strong)", borderRadius: "2px", padding: "7px 9px", outline: "none" }}>
            <option value="man">Man</option>
            <option value="woman">Woman (sole buyer)</option>
            <option value="joint">Man + woman (joint)</option>
          </select>
        </div>
      )}

      <div style={{ marginBottom: "14px" }}>
        <div className="slider-meta" style={{ marginBottom: "4px" }}>
          <span>Property Value / Agreement Value</span>
          <span><b>{formatINR(propertyValue)}</b></span>
        </div>
        <input type="range" min={500_000} max={50_000_000} step={100_000} value={propertyValue}
          onChange={(e) => setPropertyValue(Number(e.target.value))} style={{ width: "100%" }} />
      </div>

      <div style={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "3px", padding: "11px 13px", display: "flex", flexDirection: "column", gap: "7px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
          <span>Stamp Duty ({stampPct}%):</span>
          <span><b>{formatINR(costs.stampDuty)}</b></span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
          <span>Registration ({regLabel}):</span>
          <span><b>{formatINR(costs.registration)}</b></span>
        </div>
        {isUnderConstruction && (
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
            <span>GST on Construction ({gstPct}%):</span>
            <span><b>{formatINR(costs.gst)}</b></span>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
          <span>Legal / Processing (~0.5%):</span>
          <span><b>{formatINR(costs.legalMisc)}</b></span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem", fontWeight: "800", borderTop: "1px dashed var(--line-strong)", paddingTop: "7px" }}>
          <span>Total Upfront Cost:</span>
          <span style={{ color: "var(--clay)" }}>{formatINR(costs.total)}</span>
        </div>
        <div style={{ fontSize: "0.72rem", color: "var(--ink-soft)" }}>
          = {((costs.total / propertyValue) * 100).toFixed(1)}% of property value
        </div>
      </div>

      <div style={{ fontSize: "0.68rem", color: "var(--ink-faint)", marginTop: "8px", lineHeight: "1.3" }}>
        {rule.note} GST of 5% applies only to under-construction homes (1% for affordable housing).<br />
        <b>As of Dec 2026 — check your state's portal.</b> Rates change and some depend on area. Confirm with the sub-registrar office before you pay.
      </div>
    </div>
  );
}
