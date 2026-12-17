/*
 * Home Loan Prepayment Planner
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version. See <https://www.gnu.org/licenses/>.
 */
import { useEffect, useState } from "react";

const KEY = "gs-hl-income";
const EVT = "gs-hl-income-change";

function read(): number {
  try { const v = Number(localStorage.getItem(KEY)); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; }
}

/** Monthly take-home pay, entered once and shared by every check that needs it. 0 = not entered. */
export function useIncome(): [number, (v: number) => void] {
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const set = (n: number) => {
    const x = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    try { if (x > 0) localStorage.setItem(KEY, String(x)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
    setV(x);
    window.dispatchEvent(new Event(EVT));
  };
  return [v, set];
}

export function IncomeInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <label className="income-input" style={{ display: "block", marginBottom: "12px" }}>
      <span style={{ display: "block", fontSize: "0.78rem", color: "var(--ink-soft)", marginBottom: "4px" }}>Your monthly take-home pay (₹)</span>
      <input
        type="number" min={0} step={1000} inputMode="numeric" placeholder="e.g. 120000"
        value={value > 0 ? value : ""}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: "100%" }}
      />
    </label>
  );
}

export const NeedIncome = () => (
  <p style={{ fontSize: "0.82rem", color: "var(--ink-soft)" }}>Enter your monthly take-home pay above to see this check. It stays in this browser.</p>
);
