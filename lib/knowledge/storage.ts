import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Phase 14.1 — persistent storage for uploaded knowledge documents.
 *
 * Uploaded files are persisted inside the existing on-disk knowledge corpus
 * (the `knowledge/` directory at the project root — the same storage backend
 * used by the corpus loader in lib/knowledge/loader.ts). Uploads land in a
 * per-category sub-folder so a later re-ingestion of the corpus keeps them
 * first-class and idempotent.
 *
 * The returned absolute path is stored in the `KnowledgeDocument.sourcePath`
 * column, giving a single source of truth and duplicate-free re-imports.
 */

/** Root directory for user uploads: <project>/knowledge/uploads. */
export const UPLOADS_ROOT = path.join(process.cwd(), "knowledge", "uploads");

/** Sanitizes a path segment (category) to a safe directory name. */
function sanitizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Sanitizes a file name so it is safe to store on disk. */
function sanitizeFileName(fileName: string): string {
  const cleaned = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");
  return cleaned || "file";
}

export interface SaveUploadInput {
  fileName: string;
  data: Uint8Array;
  category: string;
}

/** Persists an uploaded file under `knowledge/uploads/<category>/<name>`. */
export async function saveUploadedFile(input: SaveUploadInput): Promise<string> {
  const { fileName, data, category } = input;
  const categoryDir = path.join(UPLOADS_ROOT, sanitizeSegment(category || "uncategorized"));
  await fs.mkdir(categoryDir, { recursive: true });

  const storedName = `${Date.now()}-${sanitizeFileName(fileName)}`;
  const storedPath = path.join(categoryDir, storedName);
  await fs.writeFile(storedPath, data);

  return storedPath;
}