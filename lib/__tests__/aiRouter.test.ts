import { routeQuery } from "../aiRouter";

describe("aiRouter — agriculture routing for the 9 required cases", () => {
  const agriCases = [
    "What crop is this?",
    "Which crop should I irrigate?",
    "Should I irrigate my maize today?",
    "What crop should I grow this season?",
    "Will it rain tomorrow?",
    "What is wrong with my maize?",
    "What is PM-KISAN?",
    "Tell me about maize.",
    "Give me a detailed analysis of maize irrigation.",
  ];

  it.each(agriCases)("routes %s to the agriculture agent", (q) => {
    const r = routeQuery(q);
    expect(r.agentId).toBe("agriculture");
    expect(r.isSpecialist).toBe(true);
  });
});

describe("aiRouter — weather queries reach agriculture", () => {
  it("routes 'Will it rain tomorrow?' to agriculture (strong signal)", () => {
    expect(routeQuery("Will it rain tomorrow?").agentId).toBe("agriculture");
  });

  it("routes a location-aware weather query to agriculture", () => {
    expect(routeQuery("Will it rain in Ludhiana tomorrow?").agentId).toBe("agriculture");
  });
});

describe("aiRouter — unrelated queries stay general", () => {
  it.each(["hello there", "what is the capital of India?", "tell me a joke"])(
    "%s",
    (q) => {
      expect(routeQuery(q).isSpecialist).toBe(false);
    },
  );
});