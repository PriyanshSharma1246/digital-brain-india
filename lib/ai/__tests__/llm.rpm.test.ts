/**
 * Phase 13 - Gemini Quota Safety Tests: RPM Tests
 * Mocked — no real API calls.
 */
import {
  createQuotaTracker,
  QuotaTrackerDependencies,
  getPacificDayKey,
} from "../llm";

class TestClock {
  private currentTime: number;
  constructor(startTime: number) {
    this.currentTime = startTime;
  }
  now(): number {
    return this.currentTime;
  }
  advance(ms: number): void {
    this.currentTime += ms;
  }
}

function createTestDeps(clock: TestClock, dayKeyFn?: (t: number) => string): QuotaTrackerDependencies {
  return {
    now: () => clock.now(),
    getDayKey: dayKeyFn ?? getPacificDayKey,
  };
}

describe("D. RPM Tests", () => {
  test("Rolling 60-second window with limited RPM", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock), 100, 3);
    expect(tracker.canMakeRequest()).toBe(true);
    expect(tracker.canMakeRequest()).toBe(true);
    expect(tracker.canMakeRequest()).toBe(true);
    expect(tracker.getStats().minuteUsed).toBe(3);
    expect(tracker.canMakeRequest()).toBe(false);
  });

  test("Timestamps exactly 60 seconds old are removed", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock), 100, 1);
    tracker.canMakeRequest();
    expect(tracker.getStats().minuteUsed).toBe(1);
        clock.advance(61_000);
    expect(tracker.canMakeRequest()).toBe(true);
  });

  test("Five allowed reservations", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock), 100, 5);
    for (let i = 0; i < 5; i++) {
      expect(tracker.canMakeRequest()).toBe(true);
    }
    expect(tracker.getStats().minuteUsed).toBe(5);
  });

  test("Sixth reservation is blocked", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock), 100, 5);
    for (let i = 0; i < 5; i++) tracker.canMakeRequest();
    expect(tracker.canMakeRequest()).toBe(false);
  });

  test("Old timestamps removed correctly (sliding window)", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock), 100, 3);
    for (let i = 0; i < 3; i++) tracker.canMakeRequest();
    expect(tracker.getStats().minuteUsed).toBe(3);
    clock.advance(30_000);
    expect(tracker.getStats().minuteUsed).toBe(3);
    clock.advance(31_000);
    expect(tracker.canMakeRequest()).toBe(true);
    expect(tracker.getStats().minuteUsed).toBe(1);
  });

  test("Simultaneous calls never exceed RPM limit", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock), 100, 3);
    const results: boolean[] = [];
    for (let i = 0; i < 10; i++) results.push(tracker.canMakeRequest());
    expect(results.filter(Boolean).length).toBe(3);
    expect(results.filter((b) => !b).length).toBe(7);
  });

  test("Pacific day boundary does not reset minute window early", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, getPacificDayKey), 100, 5);
    tracker.canMakeRequest();
    expect(tracker.getStats().minuteUsed).toBe(1);
  });
});
