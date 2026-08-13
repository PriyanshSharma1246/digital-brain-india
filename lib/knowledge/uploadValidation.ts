/**
 * Phase 14.1 — Production knowledge upload validation.
 *
 * Pure, isomorphic helpers (no Node `fs` / `path` imports) so the same module
 * can be reused by both the API route handler (server) and the drag-and-drop
 * upload UI (client). That guarantees client- and server-side validation stay
 * in sync without any duplicated logic.
 *
 * Supported formats (Phase 14.1): PDF, DOCX, TXT, Markdown.
 */

import type { KnowledgeContentType } from "./types";

/** Maximum accepted upload size. */
export const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_UPLOAD_SIZE_MB = 20;

/** Extension -> knowledge content type. */
const EXTENSION_TO_CONTENT_TYPE: Record<string, KnowledgeContentType> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".txt": "txt",
  ".md": "markdown",
  ".markdown": "markdown",
};

export const SUPPORTED_UPLOAD_EXTENSIONS = Object.keys(EXTENSION_TO_CONTENT_TYPE);

/** `accept` attribute for the file input in the upload UI. */
export const UPLOAD_ACCEPT_ATTRIBUTE = SUPPORTED_UPLOAD_EXTENSIONS.join(",");

export type UploadValidationReasonCode = "TYPE_NOT_SUPPORTED" | "FILE_TOO_LARGE";

export interface UploadValidationOk {
  ok: true;
  fileName: string;
  size: number;
  contentType: KnowledgeContentType;
}

export interface UploadValidationError {
  ok: false;
  fileName: string;
  reason: string;
  code: UploadValidationReasonCode;
}

/** Lightweight structural shape of an uploaded file (compatible with DOM `File`). */
export interface UploadCandidateShape {
  name: string;
  size: number;
  type?: string;
}

/** Lower-cased file extension including the leading dot ("" when none). */
export function extensionFromName(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot < 0) return "";
  return fileName.slice(lastDot).toLowerCase();
}

/** Maps an upload file name to its knowledge content type, or null when unsupported. */
export function contentTypeFromUploadName(fileName: string): KnowledgeContentType | null {
  return EXTENSION_TO_CONTENT_TYPE[extensionFromName(fileName)] ?? null;
}

export function isSupportedUpload(fileName: string): boolean {
  return contentTypeFromUploadName(fileName) !== null;
}

/** Human-readable list of supported formats. */
export function supportedTypesLabel(): string {
  return "PDF, DOCX, TXT, Markdown";
}

/** Validates a single file by type and size. */
export function validateUploadFile(
  candidate: UploadCandidateShape
): UploadValidationOk | UploadValidationError {
  const { name, size } = candidate;
  const contentType = contentTypeFromUploadName(name);

  if (!contentType) {
    return {
      ok: false,
      fileName: name,
      reason: `Unsupported file "${name}". Supported types: ${supportedTypesLabel()}.`,
      code: "TYPE_NOT_SUPPORTED",
    };
  }

  if (size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      ok: false,
      fileName: name,
      reason: `"${name}" exceeds the ${MAX_UPLOAD_SIZE_MB} MB upload limit.`,
      code: "FILE_TOO_LARGE",
    };
  }

  return { ok: true, fileName: name, size, contentType };
}

/** Formats a byte count as a human-readable size string. */
export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}