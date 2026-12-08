"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ImageUploadFieldProps {
  id?: string;
  label: string;
  helperText?: string;
  images: string[];
  onChange: (images: string[]) => void;
  maxFiles?: number;
  samplePresets?: Array<{ label: string; url: string }>;
}

const MAX_DIMENSION = 1280;

/**
 * Compresses and downscales oversized photos client-side before previewing or
 * uploading to Cloud Storage & Gemini Vision.
 */
async function compressImageToDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined") return rawUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        1,
        MAX_DIMENSION / Math.max(img.width, img.height)
      );
      const targetWidth = Math.max(1, Math.round(img.width * scale));
      const targetHeight = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const outputMime =
        file.type === "image/png" ? "image/png" : "image/jpeg";
      const compressed = canvas.toDataURL(outputMime, 0.82);
      resolve(compressed.length < rawUrl.length ? compressed : rawUrl);
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

export function ImageUploadField({
  id = "item-images",
  label,
  helperText,
  images,
  onChange,
  maxFiles = 3,
  samplePresets = [],
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const remaining = maxFiles - images.length;
    if (remaining <= 0) {
      setUploadError(`You can upload up to ${maxFiles} photos per report.`);
      return;
    }

    const selected = Array.from(files).slice(0, remaining);
    const valid: string[] = [];
    setOptimizing(true);

    try {
      for (const file of selected) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          setUploadError("Only JPEG, PNG, or WEBP images are supported.");
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          setUploadError("Each image must be smaller than 5 MB.");
          continue;
        }
        const optimizedUrl = await compressImageToDataUrl(file);
        valid.push(optimizedUrl);
      }

      if (valid.length > 0) {
        onChange([...images, ...valid]);
      }
    } finally {
      setOptimizing(false);
    }
  };

  const removeAt = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
    setUploadError(null);
  };

  const attachPreset = (url: string) => {
    if (images.includes(url)) return;
    if (images.length >= maxFiles) {
      setUploadError(`Maximum ${maxFiles} photos reached.`);
      return;
    }
    setUploadError(null);
    onChange([...images, url]);
  };

  const errorId = `${id}-error`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <Badge variant="indigo" className="text-[11px]">
          <Sparkles className="size-3" aria-hidden="true" />
          Auto-Optimized for AI Vision
        </Badge>
      </div>

      {helperText && (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
          dragActive
            ? "border-primary bg-indigo-50/70"
            : "border-border bg-slate-50/60 hover:border-indigo-300"
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          aria-describedby={uploadError ? errorId : undefined}
          aria-invalid={Boolean(uploadError)}
          className="sr-only"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div
          className="mb-2 flex size-11 items-center justify-center rounded-full bg-indigo-50 text-primary"
          aria-hidden="true"
        >
          <UploadCloud className="size-5" />
        </div>
        <p className="text-sm font-medium text-foreground">
          {optimizing ? "Optimizing image..." : "Drag & drop photos here, or "}
          {!optimizing && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            >
              browse device
            </button>
          )}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Up to {maxFiles} photos (JPEG, PNG, WEBP · max 5 MB each · auto-resized
          to {MAX_DIMENSION}px)
        </p>

        {samplePresets.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              Quick sample photo:
            </span>
            {samplePresets.map((preset) => (
              <Button
                key={preset.url}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => attachPreset(preset.url)}
              >
                <ImagePlus className="size-3" aria-hidden="true" />
                {preset.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {uploadError && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {uploadError}
        </p>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((src, idx) => (
            <div
              key={`${src.slice(0, 24)}-${idx}`}
              className="group relative overflow-hidden rounded-xl border border-border bg-white shadow-xs"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`Uploaded item preview ${idx + 1}`}
                className="h-28 w-full object-cover"
              />
              <div className="flex items-center justify-between border-t border-border bg-slate-50/80 px-2.5 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Photo #{idx + 1}
                </span>
                <button
                  type="button"
                  aria-label={`Remove photo ${idx + 1}`}
                  onClick={() => removeAt(idx)}
                  className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
