import { useEffect, useMemo, useState } from "react";
import { LoanCard } from "./components/LoanCard";
import { PrepaymentControls } from "./components/PrepaymentControls";
import { SummaryCards } from "./components/SummaryCards";
import { BalanceChart } from "./components/BalanceChart";
import { ScheduleTable } from "./components/ScheduleTable";
import { WindfallSimulator } from "./components/WindfallSimulator";
import { RulesPanel } from "./components/RulesPanel";
import { DebtMilestones } from "./components/DebtMilestones";
import { RolloverPlanner } from "./components/RolloverPlanner";
import { PortfolioBalanceChart } from "./components/PortfolioBalanceChart";
import { MarketingLandingPage } from "./components/MarketingLandingPage";
import { TaxSavingsDeductor } from "./components/TaxSavingsDeductor";
import { InvestmentVsPrepay } from "./components/InvestmentVsPrepay";
import { DebtStressMeter } from "./components/DebtStressMeter";
import { ForeclosureCalculator } from "./components/ForeclosureCalculator";
import { YearlyScheduleTable } from "./components/YearlyScheduleTable";
import { SharePlanButton } from "./components/SharePlanButton";
import { LoanEligibilityChecker } from "./components/LoanEligibilityChecker";
import { PrepayGoalPlanner } from "./components/PrepayGoalPlanner";
import { BankEMIComparator } from "./components/BankEMIComparator";
import { AchievementBadges } from "./components/AchievementBadges";
import { InflationAdjustedView } from "./components/InflationAdjustedView";
import { StampDutyCalculator } from "./components/StampDutyCalculator";
import { BalanceTransferAdvisor } from "./components/BalanceTransferAdvisor";
import { RentVsBuyCalculator } from "./components/RentVsBuyCalculator";
import { MonthlyBudgetPlanner } from "./components/MonthlyBudgetPlanner";
import { PlanningTipsPanel } from "./components/PlanningTipsPanel";
import { NetWorthProjector } from "./components/NetWorthProjector";
import { BonusWindfallPlanner } from "./components/BonusWindfallPlanner";
import { SIPCorpusSimulator } from "./components/SIPCorpusSimulator";
import { PrepaymentScenarios } from "./components/PrepaymentScenarios";
import { InterestShockVisualizer } from "./components/InterestShockVisualizer";
import { SavingsValueWidget } from "./components/SavingsValueWidget";
import { DebtFreeCelebration } from "./components/DebtFreeCelebration";
import { DebtFreeCountdown } from "./components/DebtFreeCountdown";
import { LettersToEditor } from "./components/LettersToEditor";
import { PartPaymentPlanner } from "./components/PartPaymentPlanner";
import { computeLoan, type Loan, type PrepayEntry, type LoanResult } from "./engine/planning";
import { downloadScheduleCSV } from "./engine/csv";
import { trackEvent } from "./engine/analytics";

const STORAGE_KEY = "prepayment-ledger-v1";

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const SAMPLE_NAME = "Sample (replace with your loan)";

const defaultLoans = (): Loan[] => [
  { id: "A", name: SAMPLE_NAME, outstanding: 3_500_000, ratePct: 7.25, tenureMonths: 180, startYYYYMM: thisMonth(), preEmiInterest: 0, ruleset: "rbi", rateChanges: [] },
];

interface State {
  loans: Loan[];
  entries: PrepayEntry[];
}

function load(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Migrate from old formats if needed
      if (parsed.loans && !Array.isArray(parsed.loans)) {
        parsed.loans = Object.values(parsed.loans);
      }
      // Ensure fields exist for rateChanges and ruleset
      if (Array.isArray(parsed.loans)) {
        parsed.loans = parsed.loans.map((l: Partial<Loan>) => ({
          ...l,
          preEmiInterest: l.preEmiInterest ?? 0,
          ruleset: l.ruleset ?? "rbi",
          rateChanges: l.rateChanges ?? [],
          biWeekly: false, // option removed: not how Indian home loans work
        }));
      }
      return parsed as State;
    }
  } catch { /* ignore */ }
  return { loans: defaultLoans(), entries: [] };
}

let idSeq = 1;
const newId = () => `pp-${Date.now()}-${idSeq++}`;

type RightTab = "simulators" | "risk" | "tax" | "tools" | "guidance";

const WORKFLOW_STEPS = [
  { id: "loan-setup", label: "Setup", detail: "Loan inputs" },
  { id: "results", label: "Results", detail: "Savings impact" },
  { id: "prepayments", label: "Prepay", detail: "Extra payments" },
  { id: "schedule", label: "Schedule", detail: "Charts and table" },
  { id: "tools", label: "Tools", detail: "Advanced checks" },
  { id: "save-plan", label: "Save", detail: "Save, print or export" },
] as const;

const TOOL_TABS: Record<RightTab, { title: string; detail: string }> = {
  simulators: {
    title: "Payment simulators",
    detail: "Windfall, bonus, part-payment, SIP comparison, and corpus checks.",
  },
  risk: {
    title: "Risk checks",
    detail: "Debt load, rate shock, transfer break-even, and lender rules.",
  },
  tax: {
    title: "Tax and budget",
    detail: "Section 22 (old 24(b)) / Section 123 (old 80C), prepayment goals, monthly budget, and foreclosure estimate.",
  },
  tools: {
    title: "Reference tools",
    detail: "Eligibility, EMI comparison, stamp duty, rent vs buy, inflation, and net worth.",
  },
  guidance: {
    title: "Guidance",
    detail: "Progress badges and practical borrower questions.",
  },
};

export function App() {
  const [state, setState] = useState<State>(load);
  const [view, setView] = useState<"landing" | "app">(() => {
    if ((import.meta as ImportMeta & { env: { MODE: string } }).env.MODE === "test") {
      return "app";
    }
    return "landing";
  });

  const [saveMsg, setSaveMsg] = useState("");

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("theme") === "dark";
  });

  useEffect(() => {
    if (darkMode) {
      document.body.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.body.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode(!darkMode);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const { loans, entries } = state;


  const [activeLoanId, setActiveLoanId] = useState<string>(() => loans[0]?.id || "");
  const [yearlyView, setYearlyView] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("simulators");

  const handleApplyWindfallSplit = (allocations: { loanId: string; amount: number; monthIndex: number }[]) => {
    setState((s) => {
      const newEntries = [...s.entries];
      for (const alloc of allocations) {
        if (alloc.amount > 0) {
          newEntries.push({
            id: `pp-${Date.now()}-${Math.random()}`,
            loanId: alloc.loanId,
            type: "oneTime",
            amount: alloc.amount,
            monthIndex: alloc.monthIndex
          });
        }
      }
      return { ...s, entries: newEntries };
    });
    trackEvent("windfall_split_applied", { count: allocations.length });
    alert("Recommended windfall prepayments were applied to your plan.");
  };

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToWorkflowStep = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const sortLoans = (criteria: "rate" | "balance" | "name") => {
    setState((s) => {
      const sorted = [...s.loans].sort((a, b) => {
        if (criteria === "rate") return b.ratePct - a.ratePct;
        if (criteria === "balance") return b.outstanding - a.outstanding;
        return a.name.localeCompare(b.name);
      });
      return { ...s, loans: sorted };
    });
    trackEvent("loans_sorted", { criteria });
  };

  useEffect(() => {
    if (loans.length > 0 && !loans.some((l) => l.id === activeLoanId)) {
      setActiveLoanId(loans[0].id);
    }
  }, [loans, activeLoanId]);

  const setLoan = (id: string, patch: Partial<Loan>) =>
    setState((s) => ({
      ...s,
      loans: s.loans.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));

  const addLoan = () => {
    const nextLetter = String.fromCharCode(65 + loans.length); // A, B, C, D...
    const name = `Loan ${nextLetter}`;
    const id = `loan-${Date.now()}-${idSeq++}`;
    setState((s) => ({
      ...s,
      loans: [
        ...s.loans,
        { id, name, outstanding: 3_000_000, ratePct: 8.5, tenureMonths: 180, startYYYYMM: "2026-07", preEmiInterest: 0, ruleset: "none", rateChanges: [] },
      ],
    }));
    trackEvent("loan_created", { loanId: id, name });
    if (loans.length + 1 > 1) {
      trackEvent("multiple_loans_configured", { count: loans.length + 1 });
    }
  };

  const removeLoan = (id: string) => {
    setState((s) => ({
      ...s,
      loans: s.loans.filter((l) => l.id !== id),
      entries: s.entries.filter((e) => e.loanId !== id),
    }));
  };

  const addEntry = (loanId: string) =>
    setState((s) => ({
      ...s,
      entries: [...s.entries, { id: newId(), loanId, type: "oneTime", amount: 200_000, monthIndex: 12 }],
    }));

  const changeEntry = (id: string, patch: Partial<PrepayEntry>) =>
    setState((s) => ({ ...s, entries: s.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const removeEntry = (id: string) =>
    setState((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }));

  const reset = () => setState({ loans: defaultLoans(), entries: [] });

  const exportWorkspaceJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `prepayment-ledger-workspace-${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    trackEvent("workspace_exported", { loanCount: state.loans.length });
  };

  const importWorkspaceJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    fileReader.readAsText(files[0], "UTF-8");
    fileReader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && Array.isArray(parsed.loans) && Array.isArray(parsed.entries)) {
          setState(parsed);
          trackEvent("workspace_imported", { loanCount: parsed.loans.length });
        } else {
          alert("Invalid workspace backup file format.");
        }
      } catch (err) {
        alert("Failed to parse workspace backup file.");
      }
    };
  };

  const results: LoanResult[] = useMemo(() => {
    return loans.map((loan) => {
      const loanEntries = entries.filter((e) => e.loanId === loan.id);
      return computeLoan(loan, loanEntries);
    });
  }, [loans, entries]);

  const changeView = (newView: "landing" | "app") => {
    const resetScroll = () => window.setTimeout(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }), 0);
    setView(newView);
    resetScroll();
  };

  if (view === "landing") {
    return (
      <>
        <MarketingLandingPage
          onGoToPlanner={() => changeView("app")}
        />
      </>
    );
  }

  return (
    <div className="wrap">
      <header className="masthead">
        <div>
          <div className="kicker">GyaanStack</div>
          <h1>Home Loan Planner</h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <button
            onClick={() => changeView("landing")}
            className="nav-btn"
            style={{
              background: "none",
              border: "1px solid var(--line-strong)",
              borderRadius: "4px",
              padding: "6px 12px",
              cursor: "pointer",
              color: "var(--ink)",
              fontSize: "0.75rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              transition: "all 0.2s"
            }}
          >
            Overview
          </button>
          <button
            onClick={toggleDarkMode}
            className="theme-btn"
            style={{
              background: "none",
              border: "1px solid var(--line-strong)",
              borderRadius: "50%",
              width: "36px",
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "var(--ink)",
              fontSize: "0.8rem",
              fontWeight: 700,
              transition: "all 0.2s"
            }}
            title="Toggle Light/Dark Theme"
          >
            {darkMode ? "Light" : "Dark"}
          </button>
          <div className="edition">
            Interactive home loan planner<br />
            Local calculations and export-ready plans<br />
            <b>No bank login required</b>
          </div>
        </div>
      </header>
      <div className="rule-row">
        <span>{loans.length} loan{loans.length !== 1 ? 's' : ''} configured</span>
        <span>Tenure-reduction model</span>
        <span>Adjust inputs and compare payoff dates</span>
        <span>Everything stays in your browser</span>
      </div>

      <nav className="workflow-nav" aria-label="Planner workflow">
        {WORKFLOW_STEPS.map((step, index) => (
          <button key={step.id} type="button" onClick={() => scrollToWorkflowStep(step.id)}>
            <span className="workflow-index">{String(index + 1).padStart(2, "0")}</span>
            <span>
              <b>{step.label}</b>
              <small>{step.detail}</small>
            </span>
          </button>
        ))}
      </nav>

      <div className="grid">
        <aside className="col-left" id="loan-setup">
          {loans.length > 1 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", fontSize: "0.8rem", color: "var(--ink-soft)" }}>
              <span>Sort loans:</span>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button className="btn ghost" onClick={() => sortLoans("rate")} style={{ fontSize: "0.68rem", padding: "2px 6px" }}>By Rate</button>
                <button className="btn ghost" onClick={() => sortLoans("balance")} style={{ fontSize: "0.68rem", padding: "2px 6px" }}>By Balance</button>
                <button className="btn ghost" onClick={() => sortLoans("name")} style={{ fontSize: "0.68rem", padding: "2px 6px" }}>By Name</button>
              </div>
            </div>
          )}
          {loans.map((loan, idx) => {
            const res = results[idx];
            if (!res) return null;
            return (
              <LoanCard
                key={loan.id}
                loan={loan}
                emi={res.emi}
                delay={`s${Math.min(idx + 2, 4)}`}
                onChange={(p) => setLoan(loan.id, p)}
                onDelete={loans.length > 1 ? () => removeLoan(loan.id) : undefined}
                result={res}
              />
            );
          })}
          <button className="add-btn" onClick={addLoan} style={{ marginTop: 8 }}>
            + Add another loan
          </button>
        </aside>

        <main className="col-mid">
          <section id="results" className="workflow-section">
            <SummaryCards results={results} />
          </section>

          {loans.length >= 1 && <DebtFreeCelebration results={results} />}

          {loans.length >= 1 && <DebtFreeCountdown results={results} />}

          {loans.length >= 1 && <SavingsValueWidget results={results} />}

          {loans.length > 0 && (
            <div className="panel s3" id="prepayments">
              <div className="panel-title"><span className="num">02 / Your moves</span> Plan extra payments</div>
              {loans.map((loan) => (
                <PrepaymentControls
                  key={loan.id}
                  loan={loan}
                  entries={entries.filter((e) => e.loanId === loan.id)}
                  onAdd={() => addEntry(loan.id)}
                  onChange={changeEntry}
                  onRemove={removeEntry}
                />
              ))}
            </div>
          )}

          {loans.length >= 1 && <PortfolioBalanceChart results={results} />}

          {loans.length > 0 && (
            <div className="panel s4" id="schedule">
              <div className="panel-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <span>
                  <span className="num">04 / Detailed Analysis</span> Schedules & Charts
                </span>
                <div className="seg">
                  {loans.map((loan) => (
                    <button
                      key={loan.id}
                      className={activeLoanId === loan.id ? "active" : ""}
                      onClick={() => setActiveLoanId(loan.id)}
                    >
                      {loan.name}
                    </button>
                  ))}
                </div>
              </div>
              {results.filter((r) => r.loan.id === activeLoanId).map((res, idx) => {
                const loanIndex = loans.findIndex((l) => l.id === res.loan.id);
                return (
                  <div key={res.loan.id}>
                    <BalanceChart result={res} index={loanIndex >= 0 ? loanIndex : idx} />
                    <div style={{ display: "flex", gap: "6px", marginBottom: "8px", marginTop: "8px" }}>
                      <button
                        className={`btn ghost${!yearlyView ? " active" : ""}`}
                        style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                        onClick={() => setYearlyView(false)}
                      >Monthly</button>
                      <button
                        className={`btn ghost${yearlyView ? " active" : ""}`}
                        style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                        onClick={() => setYearlyView(true)}
                      >Yearly Summary</button>
                    </div>
                    {yearlyView
                      ? <YearlyScheduleTable result={res} />
                      : <ScheduleTable result={res} />}
                  </div>
                );
              })}
            </div>
          )}

          {loans.length >= 1 && <RolloverPlanner loans={loans} />}

          <DebtMilestones results={results} />

          {loans.length >= 1 && <PlanningTipsPanel results={results} />}

          {loans.length >= 1 && <PrepaymentScenarios results={results} />}

          <div className="actions" id="save-plan" style={{ marginTop: "12px", display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button className="btn" onClick={() => {
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                setSaveMsg("Saved in this browser. It will be here when you come back on this device.");
              } catch {
                setSaveMsg("Could not save in this browser (private window?). Use Export JSON instead.");
              }
            }}>Save in this browser</button>
            <button className="btn ghost" onClick={() => window.print()}>Download PDF / Print</button>
            <button className="btn ghost" onClick={() => downloadScheduleCSV(results)}>Download CSV</button>
            <button className="btn ghost" onClick={exportWorkspaceJSON}>Export JSON</button>
            <button className="btn ghost" onClick={() => document.getElementById("import-json-file")?.click()}>Import JSON</button>
            <input type="file" id="import-json-file" accept=".json" onChange={importWorkspaceJSON} style={{ display: "none" }} />
            <button className="btn ghost" onClick={() => { if (window.confirm("Delete your loans and start again with the sample loan?")) reset(); }}>Reset to sample</button>
          </div>
          {saveMsg && <p className="save-msg" role="status">{saveMsg}</p>}

          {loans.length >= 1 && (
            <div style={{ marginTop: "8px" }}>
              <SharePlanButton results={results} />
            </div>
          )}
        </main>

        <aside className="col-right" id="tools">
          {loans.length >= 1 && (
            <div className="panel tool-switcher" style={{ marginBottom: "16px" }}>
              <div className="tool-switcher-head">
                <span className="num">Tool groups</span>
                <h4>Planning workspace</h4>
              </div>
              <div className="tool-tabs">
                {(Object.keys(TOOL_TABS) as RightTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className="directory-tab"
                    aria-pressed={rightTab === tab}
                    onClick={() => setRightTab(tab)}
                  >
                    <span>
                      <b>{TOOL_TABS[tab].title}</b>
                      <small>{TOOL_TABS[tab].detail}</small>
                    </span>
                    {rightTab === tab && <em>Active</em>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loans.length >= 1 && rightTab === "simulators" && (
            <div className="entry-animated" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <WindfallSimulator loans={loans} onApplySplit={handleApplyWindfallSplit} />
              <BonusWindfallPlanner results={results} />
              <PartPaymentPlanner />
              <InvestmentVsPrepay results={results} />
              <SIPCorpusSimulator results={results} />
            </div>
          )}

          {loans.length >= 1 && rightTab === "risk" && (
            <div className="entry-animated" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <DebtStressMeter results={results} />
              <InterestShockVisualizer results={results} />
              <BalanceTransferAdvisor results={results} />
              <RulesPanel />
            </div>
          )}

          {loans.length >= 1 && rightTab === "tax" && (
            <div className="entry-animated" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <TaxSavingsDeductor results={results} />
              <PrepayGoalPlanner results={results} />
              <MonthlyBudgetPlanner results={results} />
              <ForeclosureCalculator results={results} />
            </div>
          )}

          {loans.length >= 1 && rightTab === "tools" && (
            <div className="entry-animated" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <LoanEligibilityChecker />
              <BankEMIComparator />
              <StampDutyCalculator />
              <RentVsBuyCalculator />
              <InflationAdjustedView results={results} />
              <NetWorthProjector results={results} />
            </div>
          )}

          {loans.length >= 1 && rightTab === "guidance" && (
            <div className="entry-animated" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <PlanningTipsPanel results={results} />
              <AchievementBadges results={results} />
              <LettersToEditor results={results} />
            </div>
          )}

        </aside>
      </div>

      <footer className="foot">
        <b>How to read this:</b> "Baseline" = paying only the EMI. "Your plan" = baseline plus the extra payments above.
        Prepaying early saves the most because early EMIs are almost all interest. Figures use a reducing-balance,
        tenure-reduction model and match a standard Excel reducing balance sheet to the rupee.<br />
        Set your real outstanding balances, rates and start months in the loan cards.
        Not financial advice; confirm current terms with your lender. Rules checked: Dec 2026.
      </footer>

      {showScrollTop && (
        <button
          onClick={scrollToTop}
          style={{
            position: "fixed",
            bottom: "20px",
            right: "20px",
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            background: "var(--ink)",
            color: "var(--paper)",
            border: "none",
            fontSize: "1.2rem",
            cursor: "pointer",
            boxShadow: "0 4px 10px rgba(0,0,0,0.15)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
          title="Scroll to Top"
        >
          ▲
        </button>
      )}

    </div>
  );
}
