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

    for (const file of selected) {
      if (!file.type.startsWith("image/")) {
        setUploadError("Only image files (PNG, JPG, WEBP) are supported.");
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setUploadError("Each image must be smaller than 5 MB.");
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });
      valid.push(dataUrl);
    }

    if (valid.length > 0) {
      onChange([...images, ...valid]);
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <Badge variant="indigo" className="text-[11px]">
          <Sparkles className="size-3" />
          Image Intelligence Agent Ready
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
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-indigo-50 text-primary">
          <UploadCloud className="size-5" />
        </div>
        <p className="text-sm font-medium text-foreground">
          Drag &amp; drop photos here, or{" "}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            browse device
          </button>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Up to {maxFiles} photos (PNG, JPG, WEBP · max 5 MB each)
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
                <ImagePlus className="size-3" />
                {preset.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {uploadError && (
        <p role="alert" className="text-xs font-medium text-destructive">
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
                  className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
