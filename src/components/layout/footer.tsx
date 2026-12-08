"use client";

import React from "react";
import Link from "next/link";
import { Radar, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDetective } from "@/components/providers/detective-provider";

export function Footer() {
  const { resetDemoState } = useDetective();

  return (
    <footer className="mt-auto border-t border-border bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Radar className="size-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              The Lost &amp; Found Detective
            </p>
            <p className="text-xs text-muted-foreground">
              Multimodal AI matching, blind ownership verification, and safe
              campus recovery.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <Link href="/report/lost" className="hover:text-foreground">
            Report Lost
          </Link>
          <Link href="/report/found" className="hover:text-foreground">
            Report Found
          </Link>
          <Link href="/matches" className="hover:text-foreground">
            AI Matches
          </Link>
          <Link href="/verify" className="hover:text-foreground">
            Verify Ownership
          </Link>
          <Link href="/admin" className="hover:text-foreground">
            Admin Console
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetDemoState}
            className="h-7 px-2 text-xs text-muted-foreground"
          >
            <RotateCcw className="size-3" />
            Reset Demo Data
          </Button>
        </div>
      </div>
    </footer>
  );
}
