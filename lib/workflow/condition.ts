/**
 * Phase 12.5 — shared CONDITION expression evaluator.
 *
 * The same simple grammar is used by the CONDITION node handler and by the
 * executor's condition-gated edge traversal, so both paths behave identically:
 *
 *   ${field} <operator> <value>
 *
 * Operators: >  <  >=  <=  ==  !=
 * Values:    'quoted string' | "quoted string" | true | false | number | bare
 *
 * The field is resolved from the supplied data map — the top-level key first,
 * then the nested `output` sub-map (handlers normally expose their result under
 * `output.result`).
 */

export type ConditionEvaluation = {
  /** False when the expression does not match the supported grammar. */
  valid: boolean;
  /** Evaluation outcome (always false when the expression is invalid). */
  result: boolean;
};

const EXPRESSION_RE = /\$\{(\w+)\}\s*(>=|<=|==|!=|>|<)\s*(.+)/;

/** Resolves `${fieldName}` against a handler output map (top-level, then `output`). */
function resolveField(data: Record<string, unknown>, field: string): unknown {
  const direct = data[field];
  if (direct !== undefined && direct !== null) return direct;
  const nested = (data.output as Record<string, unknown> | undefined)?.[field];
  return nested ?? undefined;
}

/** Parses the literal value on the right-hand side of the expression. */
function parseExpected(raw: string): unknown {
  const value = raw.trim();
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1);
  }
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1);
  }
  if (value === "true") return true;
  if (value === "false") return false;
  if (value.length > 0 && !Number.isNaN(Number(value))) return Number(value);
  return value;
}

/**
 * Evaluates a simple `${field} <op> <value>` expression against a data map.
 * Invalid expressions are safe by default: `valid: false` so callers can skip
 * the gated branch instead of executing it on a bogus parse.
 */
export function evaluateExpression(
  expression: string,
  data: Record<string, unknown>
): ConditionEvaluation {
  if (typeof expression !== "string") return { valid: false, result: false };
  const match = expression.match(EXPRESSION_RE);
  if (!match) return { valid: false, result: false };

  const [, field, op, rawValue] = match;
  const actualValue = resolveField(data, field);
  const expected = parseExpected(rawValue);

  switch (op) {
    case ">":
      return { valid: true, result: Number(actualValue) > Number(expected) };
    case "<":
      return { valid: true, result: Number(actualValue) < Number(expected) };
    case ">=":
      return { valid: true, result: Number(actualValue) >= Number(expected) };
    case "<=":
      return { valid: true, result: Number(actualValue) <= Number(expected) };
    case "==":
      return { valid: true, result: String(actualValue) === String(expected) };
    case "!=":
      return { valid: true, result: String(actualValue) !== String(expected) };
    default:
      return { valid: false, result: false };
  }
}