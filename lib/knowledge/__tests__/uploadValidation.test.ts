/**
 * Tests for Phase 14.1 production upload validation.
 *
 * Covers the pure, isomorphic validation used both server- and client-side:
 * supported types (PDF/DOCX/TXT/Markdown), the 20 MB size limit, and the
 * accepted-extension helper.
 */

import {
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
  UPLOAD_ACCEPT_ATTRIBUTE,
  contentTypeFromUploadName,
  extensionFromName,
  formatByteSize,
  isSupportedUpload,
  validateUploadFile,
} from "../uploadValidation";

describe("uploadValidation", () => {
  describe("extensionFromName", () => {
    it("extracts a lower-cased extension with the leading dot", () => {
      expect(extensionFromName("REPORT.PDF")).toBe(".pdf");
      expect(extensionFromName("notes.md")).toBe(".md");
      expect(extensionFromName("noext")).toBe("");
    });
  });

  describe("contentTypeFromUploadName", () => {
    it("maps each supported extension to its content type", () => {
      expect(contentTypeFromUploadName("a.pdf")).toBe("pdf");
      expect(contentTypeFromUploadName("b.docx")).toBe("docx");
      expect(contentTypeFromUploadName("c.txt")).toBe("txt");
      expect(contentTypeFromUploadName("d.md")).toBe("markdown");
      expect(contentTypeFromUploadName("e.markdown")).toBe("markdown");
    });

    it("returns null for unsupported extensions", () => {
      expect(contentTypeFromUploadName("x.exe")).toBeNull();
      expect(contentTypeFromUploadName("y.html")).toBeNull();
    });
  });

  describe("isSupportedUpload", () => {
    it("accepts all supported formats", () => {
      expect(isSupportedUpload("a.pdf")).toBe(true);
      expect(isSupportedUpload("b.docx")).toBe(true);
      expect(isSupportedUpload("c.txt")).toBe(true);
      expect(isSupportedUpload("d.md")).toBe(true);
      expect(isSupportedUpload("e.markdown")).toBe(true);
    });

    it("rejects unsupported formats", () => {
      expect(isSupportedUpload("a.csv")).toBe(false);
      expect(isSupportedUpload("b.zip")).toBe(false);
    });
  });

  describe("UPLOAD_ACCEPT_ATTRIBUTE", () => {
    it("exposes the supported extensions for the file input", () => {
      expect(UPLOAD_ACCEPT_ATTRIBUTE).toContain(".pdf");
      expect(UPLOAD_ACCEPT_ATTRIBUTE).toContain(".docx");
      expect(UPLOAD_ACCEPT_ATTRIBUTE).toContain(".txt");
      expect(UPLOAD_ACCEPT_ATTRIBUTE).toContain(".md");
    });
  });

  describe("validateUploadFile", () => {
    it("accepts supported file types and returns their size + content type", () => {
      const result = validateUploadFile({ name: "guide.pdf", size: 1024, type: "application/pdf" });
      expect(result).toMatchObject({ ok: true, fileName: "guide.pdf", size: 1024, contentType: "pdf" });
    });

    it("rejects an unsupported file type with a reason", () => {
      const result = validateUploadFile({ name: "malware.exe", size: 100, type: "application/octet-stream" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("TYPE_NOT_SUPPORTED");
        expect(result.reason).toContain("Supported types");
      }
    });

    it("rejects files over the size limit", () => {
      const result = validateUploadFile({
        name: "big.docx",
        size: MAX_UPLOAD_SIZE_BYTES + 1,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("FILE_TOO_LARGE");
        expect(result.reason).toContain(`${MAX_UPLOAD_SIZE_MB} MB`);
      }
    });

    it("accepts a file exactly at the size limit", () => {
      const result = validateUploadFile({
        name: "exact.txt",
        size: MAX_UPLOAD_SIZE_BYTES,
        type: "text/plain",
      });
      expect(result.ok).toBe(true);
    });
  });

  describe("formatByteSize", () => {
    it("formats byte/kb/mb values", () => {
      expect(formatByteSize(512)).toBe("512 B");
      expect(formatByteSize(2048)).toBe("2.0 KB");
      expect(formatByteSize(5 * 1024 * 1024)).toBe("5.0 MB");
    });
  });
});