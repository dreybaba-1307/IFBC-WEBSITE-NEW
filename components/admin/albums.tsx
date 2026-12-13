"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, RefreshCw, Trash2, X } from "lucide-react";
import type { GalleryAlbum } from "@/lib/content";
import { Field } from "./fields";

/** Longest edge of an uploaded photo, in pixels. */
const MAX_EDGE = 2000;
/** Files under this size that are already within MAX_EDGE are sent untouched. */
const KEEP_BYTES = 1.5 * 1024 * 1024;

export type UpdateAlbums = (change: (albums: GalleryAlbum[]) => GalleryAlbum[]) => void;

type Failure = { albumId: string; file: File; error: string };

/**
 * Phone photos are often larger than the upload limits, so shrink them in the
 * browser first. Anything the browser cannot decode is sent as it is, and the
 * server decides whether to accept it.
 */
async function shrink(file: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= KEEP_BYTES) return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // JPEG has no transparency; without this, clear areas turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export async function uploadPhoto(file: File): Promise<string> {
  const data = new FormData();
  data.append("file", await shrink(file));
  const res = await fetch("/api/admin/upload", { method: "POST", body: data });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("Session expired. Sign in again in a new tab, then retry.");
  if (res.status === 413) throw new Error("File is too large.");
  if (!res.ok || !json.url) throw new Error(json.error || "Upload failed.");
  return json.url;
}

/**
 * Lives in the dashboard rather than in the gallery panel, so that switching
 * sections does not lose track of a batch that is still uploading.
 */
export function useAlbumUploads(updateAlbums: UpdateAlbums) {
  const [progress, setProgress] = useState<{ albumId: string; done: number; total: number } | null>(null);
  const [failures, setFailures] = useState<Failure[]>([]);

  async function start(albumId: string, files: File[]) {
    if (!files.length || progress) return;
    setFailures((all) => all.filter((f) => f.albumId !== albumId));
    setProgress({ albumId, done: 0, total: files.length });

    // One at a time: keeps the chosen order and is gentle on slow connections.
    for (const [index, file] of files.entries()) {
      try {
        const src = await uploadPhoto(file);
        updateAlbums((albums) =>
          albums.map((album) =>
            album.id === albumId
              ? { ...album, photos: [...album.photos, { src, alt: "" }] }
              : album,
          ),
        );
      } catch (err) {
        const error = err instanceof Error ? err.message : "Upload failed.";
        setFailures((all) => [...all, { albumId, file, error }]);
      }
      setProgress({ albumId, done: index + 1, total: files.length });
    }
    setProgress(null);
  }

  return { progress, failures, start };
}

export function AlbumManager({
  albums,
  updateAlbums,
  uploads,
  disabled,
}: {
  albums: GalleryAlbum[];
  updateAlbums: UpdateAlbums;
  uploads: ReturnType<typeof useAlbumUploads>;
  disabled: boolean;
}) {
  const { progress, failures, start } = uploads;

  function change(id: string, patch: Partial<GalleryAlbum>) {
    updateAlbums((all) => all.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }

  function create() {
    const now = new Date();
    const date = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    updateAlbums((all) => [{ id: `album-${now.getTime()}`, title: "", date, photos: [] }, ...all]);
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={create}
        disabled={disabled}
        className="rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 font-mono text-[0.55rem] uppercase tracking-[0.14em] text-gold-soft transition-colors hover:bg-gold hover:text-ink disabled:opacity-50"
      >
        + New album
      </button>

      {albums.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ivory/10 px-4 py-6 text-center text-[0.75rem] text-ivory/30">
          No albums yet. Create one for an event, then add all its photos at once.
        </p>
      ) : null}

      {albums.map((album) => {
        const busy = progress?.albumId === album.id;
        const failed = failures.filter((f) => f.albumId === album.id);
        return (
          <div key={album.id} className="space-y-4 rounded-lg border border-ivory/10 bg-ivory/[0.025] p-4">
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <Field
                label="Album title"
                value={album.title}
                placeholder="Thanksgiving Sunday"
                onChange={(v) => change(album.id, { title: v })}
              />
              <label className="block">
                <span className="admin-label">Date</span>
                <input
                  type="date"
                  className="admin-input [color-scheme:dark]"
                  value={album.date}
                  onChange={(e) => change(album.id, { date: e.target.value })}
                />
              </label>
            </div>

            {album.photos.length ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                {album.photos.map((photo, index) => (
                  <div key={`${photo.src}-${index}`} className="relative aspect-square overflow-hidden rounded-md bg-ivory/5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.src} alt="" loading="lazy" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => change(album.id, { photos: album.photos.filter((_, i) => i !== index) })}
                      disabled={disabled || progress !== null}
                      className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink/80 text-ivory hover:bg-clay disabled:hidden"
                      aria-label={`Remove photo ${index + 1}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <label
                className={`inline-flex items-center gap-2 rounded-full border border-ivory/15 px-4 py-2 font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ivory/70 transition-colors focus-within:border-gold ${
                  disabled || progress ? "opacity-50" : "cursor-pointer hover:border-gold hover:text-gold"
                }`}
              >
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />}
                {busy ? `Uploading ${progress.done} of ${progress.total}` : "Add photos"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={disabled || progress !== null}
                  className="sr-only"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void start(album.id, files);
                  }}
                />
              </label>
              <span className="text-[0.65rem] text-ivory/30">
                {album.photos.length} {album.photos.length === 1 ? "photo" : "photos"}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete the album "${album.title || "Untitled"}"?`)) {
                    updateAlbums((all) => all.filter((a) => a.id !== album.id));
                  }
                }}
                disabled={disabled || progress !== null}
                className="ml-auto inline-flex items-center gap-1 text-[0.65rem] text-ivory/30 hover:text-clay disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" /> Delete album
              </button>
            </div>

            {failed.length ? (
              <div role="alert" className="space-y-1 rounded-md border border-clay/30 px-3 py-2.5 text-[0.7rem] text-clay">
                {failed.map((f, i) => (
                  <p key={i}>
                    {f.file.name}: {f.error}
                  </p>
                ))}
                <button
                  type="button"
                  onClick={() => void start(album.id, failed.map((f) => f.file))}
                  disabled={disabled || progress !== null}
                  className="inline-flex items-center gap-1 underline disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" /> Retry failed
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
