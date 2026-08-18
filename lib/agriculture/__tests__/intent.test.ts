import { classifyIntent } from "../intent";

describe("agriculture intent classification — the 9 required cases", () => {
  it("classifies 'What crop is this?' as crop_identification with image needed", () => {
    const r = classifyIntent("What crop is this?");
    expect(r.intent).toBe("crop_identification");
    expect(r.imageNeeded).toBe(true);
    expect(r.missing).toEqual([]);
  });

  it("classifies 'Which crop should I irrigate?' as irrigation_decision and asks for crop+location", () => {
    const r = classifyIntent("Which crop should I irrigate?");
    expect(r.intent).toBe("irrigation_decision");
    expect(r.missing).toContain("crop");
    expect(r.missing).toContain("location (city or district)");
    expect(r.imageNeeded).toBe(false);
  });

  it("classifies 'Should I irrigate my maize today?' as irrigation_decision with crop, missing location", () => {
    const r = classifyIntent("Should I irrigate my maize today?");
    expect(r.intent).toBe("irrigation_decision");
    expect(r.crop).toBe("maize");
    expect(r.missing).toContain("location (city or district)");
    expect(r.missing).not.toContain("crop");
  });

  it("classifies 'What crop should I grow this season?' as crop_recommendation, missing context", () => {
    const r = classifyIntent("What crop should I grow this season?");
    expect(r.intent).toBe("crop_recommendation");
    expect(r.missing).toContain("location (city/district) or season");
  });

  it("classifies 'Will it rain tomorrow?' as weather, missing location", () => {
    const r = classifyIntent("Will it rain tomorrow?");
    expect(r.intent).toBe("weather");
    expect(r.missing).toContain("location (city or district)");
  });

  it("classifies 'What is wrong with my maize?' as pest_disease with crop maize", () => {
    const r = classifyIntent("What is wrong with my maize?");
    expect(r.intent).toBe("pest_disease");
    expect(r.crop).toBe("maize");
  });

  it("classifies 'What is PM-KISAN?' as schemes", () => {
    const r = classifyIntent("What is PM-KISAN?");
    expect(r.intent).toBe("schemes");
  });

  it("classifies 'Tell me about maize.' as general_info with crop maize", () => {
    const r = classifyIntent("Tell me about maize.");
    expect(r.intent).toBe("general_info");
    expect(r.crop).toBe("maize");
  });

  it("classifies 'Give me a detailed analysis of maize irrigation.' as irrigation with detailed level", () => {
    const r = classifyIntent("Give me a detailed analysis of maize irrigation.");
    expect(r.intent).toBe("irrigation_decision");
    expect(r.detailLevel).toBe("detailed");
    expect(r.crop).toBe("maize");
    expect(r.missing).toContain("location (city or district)");
  });
});

describe("agriculture intent classification — additional intents", () => {
  it("classifies location-aware irrigation without missing items", () => {
    const r = classifyIntent("Should I irrigate my wheat in Ludhiana today?");
    expect(r.intent).toBe("irrigation_decision");
    expect(r.crop).toBe("wheat");
    expect(r.location).toBe("Ludhiana");
    expect(r.missing).toEqual([]);
  });

  it("classifies a market-price query as market", () => {
    const r = classifyIntent("What is the price of wheat at the mandi?");
    expect(r.intent).toBe("market");
    expect(r.crop).toBe("wheat");
  });

  it("classifies a yield question as yield", () => {
    const r = classifyIntent("What is the expected yield of maize per hectare?");
    expect(r.intent).toBe("yield");
    expect(r.crop).toBe("maize");
  });

  it("classifies a soil question as soil", () => {
    const r = classifyIntent("What soil is best for maize?");
    expect(r.intent).toBe("soil");
    expect(r.crop).toBe("maize");
  });

  it("classifies a detailed sub-scheme question as schemes", () => {
    const r = classifyIntent("What are the benefits of PMFBY?");
    expect(r.intent).toBe("schemes");
  });
});

describe("agriculture intent classification — detail level and empty input", () => {
  it("detects detail level: concise by default", () => {
    expect(classifyIntent("Should I irrigate?").detailLevel).toBe("concise");
  });

  it("detects detail level: detailed when requested", () => {
    expect(classifyIntent("Give me a detailed analysis of maize.").detailLevel).toBe("detailed");
  });

  it("handles empty input gracefully", () => {
    const r = classifyIntent("");
    expect(r.intent).toBe("general_info");
    expect(r.missing).toEqual([]);
  });

  it("handles undefined input gracefully", () => {
    const r = classifyIntent(undefined);
    expect(r.intent).toBe("general_info");
  });
});