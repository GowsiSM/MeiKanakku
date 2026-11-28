import type { ParseInfo, Verification } from "../lib/types";

export function TokenChips({ parse }: { parse?: ParseInfo | null }) {
  const tokens = parse?.token_details;
  if (!tokens?.length) return null;
  return (
    <div className="mt-4" aria-label="Recognized words and maths tokens">
      <p className="eyebrow mb-2">Words → maths tokens</p>
      <ol className="flex flex-wrap gap-2">
        {tokens.map((token, index) => (
          <li key={`${token.heard}-${index}`}
            className={`token-chip ${token.doubtful ? "token-chip-doubtful" : ""}`}
            aria-label={`${token.language}: ${token.heard} becomes ${token.normalized}${token.doubtful ? ", uncertain" : ""}`}>
            <span className="block text-xs text-muted">{token.language}</span>
            <span className="font-medium">{token.heard}</span>
            <span aria-hidden="true" className="mx-1 text-muted">→</span>
            <span className="font-math font-semibold">{token.normalized}</span>
            {token.doubtful && <span className="sr-only">Uncertain recognition</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function sides(expression: string) {
  const parts = expression.split("=");
  return parts.length === 2 ? parts.map((part) => part.trim()) as [string, string] : [expression, ""] as [string, string];
}

export function EquationScale({ expression, attempted, verification, operation }: {
  expression: string;
  attempted?: string | null;
  verification?: Verification;
  operation?: { op: string; operand_display: string } | null;
}) {
  const [left, right] = sides(expression);
  const [attemptLeft, attemptRight] = attempted ? sides(attempted) : [left, right];
  const isInvalid = verification === "invalid";
  const leftChanged = left !== attemptLeft;
  const rightChanged = right !== attemptRight;
  const tilt = isInvalid && leftChanged !== rightChanged ? (leftChanged ? "scale-tilt-left" : "scale-tilt-right") : "";
  const pan = (changed: boolean) => `scale-pan ${isInvalid && changed ? "scale-pan-error" : ""}`;
  const transfer = operation?.op === "sub" ? `+${operation.operand_display} → −${operation.operand_display}`
    : operation?.op === "add" ? `−${operation.operand_display} → +${operation.operand_display}` : "";
  const opLabel = operation ? `${operation.op === "sub" ? "Subtract" : operation.op === "add" ? "Add" : operation.op === "mul" ? "Multiply" : "Divide"} ${operation.operand_display} on both sides` : "";
  return (
    <figure className="card mt-5 overflow-hidden p-4" aria-label="Equation balance scale">
      <div className={`balance-scale ${tilt}`} role="img"
        aria-label={`${left} equals ${right}${isInvalid ? `. Incorrect attempt: ${attemptLeft} equals ${attemptRight}` : ". Both sides remain balanced"}`}>
        <div className={`scale-pan scale-pan-left ${pan(leftChanged)}`}>
          <span className="font-math">{isInvalid && leftChanged ? attemptLeft : left}</span>
        </div>
        <div className="scale-beam"><span className="scale-joint" /></div>
        <div className={`scale-pan scale-pan-right ${pan(rightChanged)}`}>
          <span className="font-math">{isInvalid && rightChanged ? attemptRight : right}</span>
        </div>
        <div className="scale-stand" />
      </div>
      <figcaption className="mt-3 text-center text-sm text-muted">
        {isInvalid ? "This attempt tips the balance; the changed side is highlighted." : "Equivalent steps keep both sides balanced."}
        {operation && <span className="term-motion ml-2 inline-flex items-center gap-1 font-semibold text-forest">
          {transfer || opLabel}
        </span>}
        <span className="sr-only"> {opLabel}{transfer ? `. Moving the term changes its sign: ${transfer}.` : ""}</span>
      </figcaption>
    </figure>
  );
}
