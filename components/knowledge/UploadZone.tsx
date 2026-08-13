"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { KNOWLEDGE_CATEGORIES, type KnowledgeContentType } from "@/lib/knowledge/types";
import {
  formatByteSize,
  MAX_UPLOAD_SIZE_MB,
  UPLOAD_ACCEPT_ATTRIBUTE,
  validateUploadFile,
} from "@/lib/knowledge/uploadValidation";

/**
 * Phase 14.1 — Drag-and-drop knowledge upload zone.
 *
 * Collects files, runs the same validation used server-side (type + size),
 * then uploads them to the production queue endpoint via XMLHttpRequest so a
 * live upload progress indicator can be rendered. Documents are queued for
 * processing (not ingested immediately).
 */

type UploadItemStatus = "selected" | "uploading" | "queued" | "rejected";

interface UploadItem {
  id: string;
  file: File;
  status: UploadItemStatus;
  progress: number;
  contentType?: KnowledgeContentType;
  reason?: string;
}

interface UploadResponse {
  success: boolean;
  error?: string;
  uploaded?: number;
  rejected?: { fileName: string; reason: string }[];
  results?: { fileName: string; status: string; reason?: string }[];
}

type UploadZoneProps = {
  /** Invoked after an upload request completes successfully. */
  onUploaded?: () => void;
};

let uploadIdCounter = 0;

export default function UploadZone({ onUploaded }: UploadZoneProps) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [category, setCategory] = useState<string>(KNOWLEDGE_CATEGORIES[0]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [overallProgress, setOverallProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedCount = useMemo(
    () => items.filter((item) => item.status === "selected").length,
    [items]
  );

  function nextId(): string {
    uploadIdCounter += 1;
    return `upload-${Date.now()}-${uploadIdCounter}`;
  }

  function addFiles(fileList: FileList | File[] | null) {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setError(null);
    setNotice(null);

    const added: UploadItem[] = incoming.map((file) => {
      const validation = validateUploadFile(file);
      const status: UploadItemStatus = validation.ok ? "selected" : "rejected";
      return {
        id: nextId(),
        file,
        status,
        progress: 0,
        contentType: validation.ok ? validation.contentType : undefined,
        reason: validation.ok ? undefined : validation.reason,
      };
    });

    setItems((prev) => [...prev, ...added]);
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleDragOver(event: React.DragEvent) {
    event.preventDefault();
    setDragging(true);
  }

  function handleDragLeave(event: React.DragEvent) {
    event.preventDefault();
    setDragging(false);
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  function applyResults(results: UploadResponse["results"]) {
    setItems((prev) => {
      const byName = new Map((results ?? []).map((r) => [r.fileName, r]));
      return prev.map((item) => {
        if (item.status !== "uploading") return item;
        const result = byName.get(item.file.name);
        if (!result) return { ...item, status: "rejected", reason: "Upload outcome unknown" };
        if (result.status === "queued") return { ...item, status: "queued", progress: 100 };
        return {
          ...item,
          status: "rejected",
          reason: result.reason ?? "File was rejected",
          progress: 100,
        };
      });
    });
  }

  function handleUpload() {
    const selected = items.filter((item) => item.status === "selected");
    if (selected.length === 0) return;

    setError(null);
    setNotice(null);
    setOverallProgress(0);
    setUploading(true);
    setItems((prev) =>
      prev.map((item) =>
        item.status === "selected" ? { ...item, status: "uploading" as const } : item
      )
    );

    const formData = new FormData();
    for (const item of selected) {
      formData.append("files", item.file, item.file.name);
    }
    formData.append("category", category);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/knowledge/uploads");

    xhr.upload.onprogress = (event: ProgressEvent) => {
      if (!event.lengthComputable) return;
      const percent = Math.floor((event.loaded / event.total) * 100);
      setOverallProgress(percent);
      setItems((prev) =>
        prev.map((item) => (item.status === "uploading" ? { ...item, progress: percent } : item))
      );
    };

    xhr.onload = () => {
      setUploading(false);
      setOverallProgress(100);

      let data: UploadResponse | null = null;
      try {
        data = JSON.parse(xhr.responseText) as UploadResponse;
      } catch {
        data = null;
      }

      const ok = xhr.status >= 200 && xhr.status < 300 && Boolean(data?.success);
      if (!ok || !data) {
        setError(data?.error || "Upload failed");
        applyResults([
          { fileName: "unknown", status: "rejected", reason: data?.error ?? "Upload failed" },
        ]);
        return;
      }

      const count = data.uploaded ?? selected.length;
      const rejectedCount = data.rejected?.length ?? 0;
      setNotice(
        `Queued ${count} document(s) for processing.` +
          (rejectedCount > 0 ? ` ${rejectedCount} rejected.` : "")
      );
      applyResults(data.results);
      onUploaded?.();
    };

    xhr.onerror = () => {
      setUploading(false);
      setError("Network error — upload failed. Please try again.");
    };

    xhr.send(formData);
  }

  return (
    <Card>
      <div
        className={`flex flex-col gap-5 rounded-lg border border-dashed p-4 transition-colors ${
          dragging ? "border-blue-500 bg-blue-500/5" : "border-slate-700"
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Upload documents</h3>
            <p className="mt-1 text-xs text-slate-400">
              Drag &amp; drop PDF, DOCX, TXT or Markdown files up to {MAX_UPLOAD_SIZE_MB} MB each.
              Files are queued for processing.
            </p>
          </div>

          <label className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-sm text-slate-300 hover:border-slate-500">
            Browse files
            <input
              type="file"
              accept={UPLOAD_ACCEPT_ATTRIBUTE}
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <span className="text-xs text-slate-400">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={uploading}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              {KNOWLEDGE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <div className="ml-auto flex items-center gap-2">
            {items.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setItems([])} disabled={uploading}>
                Clear
              </Button>
            ) : null}
            <Button onClick={handleUpload} loading={uploading} disabled={selectedCount === 0}>
              {uploading ? `Uploading… ${overallProgress}%` : `Upload (${selectedCount})`}
            </Button>
          </div>
        </div>

        {uploading ? (
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
              <span>Uploading…</span>
              <span>{overallProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-500 transition-[width] duration-200"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>
        ) : null}

        {notice ? (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        ) : null}

        {items.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="truncate text-sm text-slate-200">{item.file.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {formatByteSize(item.file.size)}
                    </span>
                    {item.contentType ? (
                      <Badge variant="secondary" className="shrink-0">
                        {item.contentType}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    {item.status === "uploading" ? (
                      <span className="text-xs text-slate-400">{item.progress}%</span>
                    ) : item.status === "queued" ? (
                      <Badge variant="success">Queued</Badge>
                    ) : item.status === "rejected" ? (
                      <Badge variant="danger">Rejected</Badge>
                    ) : (
                      <Badge variant="secondary">Selected</Badge>
                    )}

                    {!uploading ? (
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeItem(item.id)}
                        className="text-slate-500 transition-colors hover:text-slate-200"
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                </div>

                {item.status === "rejected" && item.reason ? (
                  <p className="text-xs text-red-400">{item.reason}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Card>
  );
}