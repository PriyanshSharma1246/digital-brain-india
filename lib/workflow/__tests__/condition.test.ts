/**
 * Phase 12.5 — shared CONDITION expression evaluator unit tests.
 *
 * Exercises the single grammar used by both the CONDITION node handler and the
 * executor's condition-gated edge traversal.
 */
import { evaluateExpression } from "../condition";

describe("Phase 12.5 - evaluateExpression", () => {
  test("equal string comparison", () => {
    expect(evaluateExpression("${result} == 'ready'", { result: "ready" })).toEqual({
      valid: true,
      result: true,
    });
    expect(evaluateExpression("${result} == 'ready'", { result: "pending" })).toEqual({
      valid: true,
      result: false,
    });
  });

  test("double-quoted string comparison", () => {
    expect(evaluateExpression('${status} == "active"', { status: "active" })).toEqual({
      valid: true,
      result: true,
    });
  });

  test("boolean comparison against node output.result", () => {
    expect(evaluateExpression("${result} == true", { output: { result: true } })).toEqual({
      valid: true,
      result: true,
    });
    expect(evaluateExpression("${result} == false", { output: { result: true } })).toEqual({
      valid: true,
      result: false,
    });
  });

  test("numeric greater-than comparison", () => {
    expect(evaluateExpression("${score} > 5", { score: 10 })).toEqual({ valid: true, result: true });
    expect(evaluateExpression("${score} > 5", { score: 3 })).toEqual({ valid: true, result: false });
  });

  test("numeric less-than-or-equal comparison", () => {
    expect(evaluateExpression("${score} <= 5", { score: 5 })).toEqual({ valid: true, result: true });
    expect(evaluateExpression("${score} <= 5", { score: 9 })).toEqual({ valid: true, result: false });
  });

  test("not-equal comparison", () => {
    expect(evaluateExpression("${role} != 'admin'", { role: "user" })).toEqual({
      valid: true,
      result: true,
    });
  });

  test("resolves top-level key first, then output sub-map", () => {
    // Top-level wins even when a different value exists under output.
    expect(evaluateExpression("${score} > 5", { score: 10, output: { score: 1 } })).toEqual({
      valid: true,
      result: true,
    });
    // Falls back to the nested output map.
    expect(evaluateExpression("${score} > 5", { output: { score: 8 } })).toEqual({
      valid: true,
      result: true,
    });
  });

  test("invalid expressions are safe: valid=false, result=false", () => {
    expect(evaluateExpression("not an expression", {})).toEqual({ valid: false, result: false });
    expect(evaluateExpression("", {})).toEqual({ valid: false, result: false });
    expect(evaluateExpression(null as unknown as string, {})).toEqual({ valid: false, result: false });
    expect(evaluateExpression("${missing} ==", {})).toEqual({ valid: false, result: false });
  });
});