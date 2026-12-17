

export function PartPaymentPlanner() {
  return (
    <div className="panel" style={{ marginTop: "16px" }}>
      <div className="panel-title">
        <span className="num">Timing</span>
        When to make a part-payment
      </div>
      <ul style={{ fontSize: "0.84rem", lineHeight: "1.5", paddingLeft: "18px", margin: 0 }}>
        <li>Most home loans charge interest on the monthly reducing balance. A part-payment lowers the balance, so the interest in your next EMI is lower.</li>
        <li>Prepay as soon as you have the money. Waiting months to collect a bigger amount costs you interest.</li>
        <li>Ask your bank by which date a part-payment must reach to count for this month, and ask it to reduce the tenure, not the EMI.</li>
        <li>Some loans linked to an overdraft account (for example SBI MaxGain) work on the daily balance. Ask your bank how yours works.</li>
      </ul>
    </div>
  );
}
