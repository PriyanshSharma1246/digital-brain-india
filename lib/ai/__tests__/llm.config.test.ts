/**
 * Phase 13 - Gemini Quota Safety Tests: Configuration & Timezone
 * Mocked — no real API calls.
 */
import { parseEnvNumber, getPacificDayKey } from "../llm";

describe("A. Configuration Tests", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  test("GEMINI_DAILY_BUDGET missing -> default 15", () => {
    delete process.env.GEMINI_DAILY_BUDGET;
    const result = parseEnvNumber("GEMINI_DAILY_BUDGET", 15, 1);
    expect(result).toBe(15);
  });

  test("GEMINI_RPM_LIMIT missing -> safe default 5", () => {
    delete process.env.GEMINI_RPM_LIMIT;
    const result = parseEnvNumber("GEMINI_RPM_LIMIT", 5, 1);
    expect(result).toBe(5);
  });

  test("Numeric values parse correctly", () => {
    process.env.GEMINI_DAILY_BUDGET = "25";
    process.env.GEMINI_RPM_LIMIT = "10";
    expect(parseEnvNumber("GEMINI_DAILY_BUDGET", 15, 1)).toBe(25);
    expect(parseEnvNumber("GEMINI_RPM_LIMIT", 5, 1)).toBe(10);
  });

  test("Decimal values are rejected", () => {
    process.env.TEST_DECIMAL = "15.5";
    expect(() => parseEnvNumber("TEST_DECIMAL", 15, 1)).toThrow(
      /Invalid environment variable TEST_DECIMAL/
    );
  });

  test("Negative values are rejected", () => {
    process.env.TEST_NEG = "-5";
    expect(() => parseEnvNumber("TEST_NEG", 15, 1)).toThrow(
      /Invalid environment variable TEST_NEG/
    );
  });

  test("Zero is rejected when min is 1", () => {
    process.env.TEST_ZERO = "0";
    expect(() => parseEnvNumber("TEST_ZERO", 15, 1)).toThrow(
      /Invalid environment variable TEST_ZERO/
    );
  });

  test("NaN values (invalid strings) are rejected", () => {
    process.env.TEST_NAN = "abc";
    expect(() => parseEnvNumber("TEST_NAN", 15, 1)).toThrow(
      /Invalid environment variable TEST_NAN/
    );
  });

  test("Infinity values are rejected", () => {
    process.env.TEST_INF = "Infinity";
    expect(() => parseEnvNumber("TEST_INF", 15, 1)).toThrow(
      /Invalid environment variable TEST_INF/
    );
  });

  test("Invalid strings are rejected", () => {
    process.env.TEST_INVALID = "not-a-number";
    expect(() => parseEnvNumber("TEST_INVALID", 15, 1)).toThrow(
      /Invalid environment variable TEST_INVALID/
    );
  });

  test("Application never falls back to unlimited usage", () => {
    delete process.env.TEST_UNLIMITED;
    const result = parseEnvNumber("TEST_UNLIMITED", 15, 1);
    expect(result).toBe(15);
    expect(result).toBeLessThan(20);
  });
});

describe("B. Timezone Tests", () => {
  test("Pacific day key uses America/Los_Angeles", () => {
    const pacificMidnightUTC = new Date("2025-01-15T08:00:00.000Z").getTime();
    expect(getPacificDayKey(pacificMidnightUTC)).toBe("2025-01-15");
  });

  test("Normal Pacific Standard Time", () => {
    const pst = new Date("2025-01-15T20:30:00.000Z").getTime();
    expect(getPacificDayKey(pst)).toBe("2025-01-15");
  });

  test("Pacific Daylight Time", () => {
    const pdt = new Date("2025-07-15T08:00:00.000Z").getTime();
    expect(getPacificDayKey(pdt)).toBe("2025-07-15");
  });

  test("Just before Pacific midnight (PST)", () => {
    const t = new Date("2025-01-15T07:59:59.999Z").getTime();
    expect(getPacificDayKey(t)).toBe("2025-01-14");
  });

  test("Exactly at Pacific midnight (PST)", () => {
    const t = new Date("2025-01-15T08:00:00.000Z").getTime();
    expect(getPacificDayKey(t)).toBe("2025-01-15");
  });

  test("Just after Pacific midnight (PST)", () => {
    const t = new Date("2025-01-15T08:00:00.001Z").getTime();
    expect(getPacificDayKey(t)).toBe("2025-01-15");
  });

    test("India midnight does NOT incorrectly reset", () => {
    // India midnight Jan 15 = Jan 14 18:30 UTC. In PST (UTC-8): Jan 14 10:30 AM
    const indiaMidnight = new Date("2025-01-14T18:30:00.000Z").getTime();
    expect(getPacificDayKey(indiaMidnight)).toBe("2025-01-14");
  });

  test("Reset matches Gemini boundary (PST/PDT)", () => {
    const winterBefore = new Date("2025-01-20T07:59:59.999Z").getTime();
    expect(getPacificDayKey(winterBefore)).toBe("2025-01-19");

    const winterAfter = new Date("2025-01-20T08:00:00.000Z").getTime();
    expect(getPacificDayKey(winterAfter)).toBe("2025-01-20");

    const summerBefore = new Date("2025-07-20T06:59:59.999Z").getTime();
    expect(getPacificDayKey(summerBefore)).toBe("2025-07-19");

    const summerAfter = new Date("2025-07-20T07:00:00.000Z").getTime();
    expect(getPacificDayKey(summerAfter)).toBe("2025-07-20");
  });
});
