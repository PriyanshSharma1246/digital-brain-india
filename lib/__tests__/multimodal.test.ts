import {
  parseImageAttachment,
  needsImageAnalysis,
  buildMultimodalPrompt,
} from "../multimodal";

const MINI_IMAGE = "data:image/jpeg;base64,AAECAwQ=";

describe("parseImageAttachment", () => {
  it("parses a valid data URL", () => {
    const img = parseImageAttachment(MINI_IMAGE);
    expect(img).not.toBeNull();
    expect(img?.mimeType).toBe("image/jpeg");
    expect(img?.base64).toBe("AAECAwQ=");
  });

  it("returns null for non-data strings", () => {
    expect(parseImageAttachment("not-an-image")).toBeNull();
    expect(parseImageAttachment(12345)).toBeNull();
    expect(parseImageAttachment(undefined)).toBeNull();
  });
});

describe("needsImageAnalysis", () => {
  it("returns true when the question asks to identify/analyze the image", () => {
    expect(needsImageAnalysis("What crop is this?")).toBe(true);
    expect(needsImageAnalysis("Which plant is this?")).toBe(true);
    expect(needsImageAnalysis("Identify this crop")).toBe(true);
    expect(needsImageAnalysis("What disease is on this leaf?")).toBe(true);
    expect(needsImageAnalysis("What's wrong with my maize?")).toBe(true);
    expect(needsImageAnalysis("Look at this image")).toBe(true);
    expect(needsImageAnalysis("What is this?")).toBe(true);
    expect(needsImageAnalysis("Is this a crop?")).toBe(true);
  });

  it("returns false when the image is merely supplementary context", () => {
    expect(needsImageAnalysis("Should I irrigate my maize today?")).toBe(false);
    expect(needsImageAnalysis("Which crop should I irrigate?")).toBe(false);
    expect(needsImageAnalysis("What crop should I grow this season?")).toBe(false);
    expect(needsImageAnalysis("Will it rain tomorrow?")).toBe(false);
    expect(needsImageAnalysis("What is PM-KISAN?")).toBe(false);
    expect(needsImageAnalysis("Tell me about maize.")).toBe(false);
    expect(needsImageAnalysis("What is the price of wheat?")).toBe(false);
    expect(needsImageAnalysis("What is the expected yield of maize?")).toBe(false);
  });

  it("ignores the word 'identify' when it comes from an agent system prompt", () => {
    // The agriculture system prompt contains "identify the user intent" — this
    // must NOT make every query look like an image-analysis request when the
    // whole assembled prompt is passed in (defensive check).
    expect(
      needsImageAnalysis(
        "You are the Agriculture Assistant. Always identify the user intent before answering. User Question: Should I irrigate my maize today?",
      ),
    ).toBe(false);
  });
});

describe("buildMultimodalPrompt", () => {
  it("instructs to describe the image when analysis is the question", () => {
    const payload = buildMultimodalPrompt(
      "Large assembled prompt",
      parseImageAttachment(MINI_IMAGE),
      "What crop is this?",
    );
    expect(payload.promptText).toContain("Describe the image clearly and concisely");
    expect(payload.parts).toHaveLength(2);
  });

  it("does NOT instruct to describe the image when it is only context", () => {
    const payload = buildMultimodalPrompt(
      "Large assembled prompt",
      parseImageAttachment(MINI_IMAGE),
      "Should I irrigate my maize today?",
    );
    expect(payload.promptText).not.toContain("Describe the image clearly and concisely");
    expect(payload.promptText).toContain("Answer the user's question directly");
    expect(payload.promptText).toContain("Do NOT describe or report on the image");
    expect(payload.parts).toHaveLength(2);
  });

  it("works when no image is attached (text-only turn)", () => {
    const payload = buildMultimodalPrompt("Hello");
    expect(payload.parts).toHaveLength(1);
    expect(payload.promptText).toContain("User request: Hello");
  });
});