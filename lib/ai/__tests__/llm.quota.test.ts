/**
 * Phase 13 - Gemini Quota Safety Tests: Quota Tracking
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

function makeUTCKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function createTestDeps(clock: TestClock, dayKeyFn?: (t: number) => string): QuotaTrackerDependencies {
  return {
    now: () => clock.now(),
    getDayKey: dayKeyFn ?? getPacificDayKey,
  };
}

describe("C. Daily Budget Tests", () => {
  test("Reservations 1 through 14 are allowed", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, makeUTCKey), 15, 100);
    for (let i = 1; i <= 14; i++) {
      expect(tracker.canMakeRequest()).toBe(true);
      expect(tracker.getStats().dailyUsed).toBe(i);
    }
  });

  test("Reservation 15 is allowed (hits the limit exactly)", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, makeUTCKey), 15, 100);
    for (let i = 1; i <= 15; i++) {
      expect(tracker.canMakeRequest()).toBe(true);
    }
    expect(tracker.getStats().dailyUsed).toBe(15);
  });

  test("Reservation 16 is blocked", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, makeUTCKey), 15, 100);
    for (let i = 1; i <= 15; i++) tracker.canMakeRequest();
    expect(tracker.canMakeRequest()).toBe(false);
  });

  test("Blocked requests do not call Gemini", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, makeUTCKey), 2, 5);
    tracker.canMakeRequest();
    tracker.canMakeRequest();
    expect(tracker.canMakeRequest()).toBe(false);
    expect(tracker.getStats().dailyUsed).toBe(2);
  });

  test("Failed outbound Gemini attempts are counted against quota", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, makeUTCKey), 15, 100);
    tracker.canMakeRequest();
    tracker.recordFailedRequest();
    expect(tracker.getStats().dailyUsed).toBe(2);
  });

  test("Retry attempts consume separate quota slots", () => {
    const clock = new TestClock(1735724800000);
    const tracker = createQuotaTracker(createTestDeps(clock, makeUTCKey), 15, 2);
    expect(tracker.canMakeRequest()).toBe(true);
    expect(tracker.canMakeRequest()).toBe(true);
    expect(tracker.canMakeRequest()).toBe(false);
  });
});

