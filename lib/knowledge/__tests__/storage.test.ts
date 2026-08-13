/**
 * Tests for Phase 14.1 persistent upload storage (lib/knowledge/storage.ts).
 *
 * Verifies that uploaded files are written into the knowledge uploads folder
 * under a sanitized category directory. `node:fs/promises` is mocked so no
 * real filesystem writes occur.
 */

jest.mock("node:fs", () => ({
  promises: {
    mkdir: jest.fn().mockResolvedValue(undefined),
    writeFile: jest.fn().mockResolvedValue(undefined),
  },
}));

import { promises as fs } from "node:fs";
import path from "node:path";
import { UPLOADS_ROOT, saveUploadedFile } from "../storage";

const mockedFs = fs as unknown as {
  mkdir: jest.Mock;
  writeFile: jest.Mock;
};

describe("knowledge upload storage", () => {
  beforeEach(() => {
    mockedFs.mkdir.mockClear();
    mockedFs.writeFile.mockClear();
  });

  it("writes the buffer into the category folder under UPLOADS_ROOT", async () => {
    const data = new Uint8Array([1, 2, 3, 4]);
    const storedPath = await saveUploadedFile({
      fileName: "summary.md",
      data,
      category: "healthcare",
    });

    expect(storedPath).toContain(path.join(UPLOADS_ROOT, "healthcare"));
    expect(mockedFs.mkdir).toHaveBeenCalledWith(
      path.join(UPLOADS_ROOT, "healthcare"),
      { recursive: true }
    );
    expect(mockedFs.writeFile).toHaveBeenCalledTimes(1);
    const [target, written] = mockedFs.writeFile.mock.calls[0];
    expect(target).toContain("summary.md");
    expect(written).toBe(data);
  });

  it("sanitizes the category into a safe directory segment", async () => {
    await saveUploadedFile({
      fileName: "a.pdf",
      data: new Uint8Array([0]),
      category: "Public Policy & Law",
    });

    const dirArg = mockedFs.mkdir.mock.calls[0][0] as string;
    expect(dirArg).toContain(`${path.sep}public-policy-law`);
  });
});