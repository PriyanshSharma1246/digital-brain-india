import { agricultureTool } from "../agriculture";

describe("agricultureTool.execute — intent-aware, no network", () => {
  it("returns a crop-identification note for image-based questions", async () => {
    const r = await agricultureTool.execute("What crop is this?");
    expect(r.success).toBe(true);
    expect(r.output).toContain("[Intent: crop identification]");
    expect(r.output).toContain("Confidence");
    expect(r.metadata?.data && JSON.stringify(r.metadata.data)).toContain(
      "crop_identification",
    );
  });

  it("asks for the minimum context instead of fabricating data", async () => {
    const r = await agricultureTool.execute("Which crop should I irrigate?");
    expect(r.success).toBe(true);
    expect(r.output).toContain("which crop");
    expect(r.output).toContain("district/state");
    expect(r.output).not.toContain("pest");
    expect(r.output).not.toContain("PM-KISAN");
    expect(r.metadata?.summary).toBe("Clarification needed");
  });

  it("answers a PM-KISAN question with only scheme info (no unrelated sections)", async () => {
    const r = await agricultureTool.execute("What is PM-KISAN?");
    expect(r.success).toBe(true);
    expect(r.output).toContain("[Intent: schemes]");
    expect(r.output).toContain("PM-KISAN");
    expect(r.output).not.toContain("irrigation");
    expect(r.output).not.toContain("pest");
    expect(r.output).not.toContain("yield");
    expect(r.output).not.toContain("soil");
  });

  it("answers a maize question with only general crop info", async () => {
    const r = await agricultureTool.execute("Tell me about maize.");
    expect(r.success).toBe(true);
    expect(r.output).toContain("Maize");
    expect(r.output).not.toContain("pest");
    expect(r.output).not.toContain("scheme");
  });

  it("answers a pest/disease question focused on the crop", async () => {
    const r = await agricultureTool.execute("What is wrong with my maize?");
    expect(r.success).toBe(true);
    expect(r.output).toContain("[Intent: pest/disease]");
    expect(r.output).toContain("maize");
    // No fabricated diagnosis
    expect(r.output).toContain("reference symptom info");
  });

  it("answers a market question without inventing prices", async () => {
    const r = await agricultureTool.execute("What is the price of wheat?");
    expect(r.success).toBe(true);
    expect(r.output).toContain("[Intent: market]");
    expect(r.output).toContain("not currently available");
    expect(r.output).not.toContain("₹");
  });
});