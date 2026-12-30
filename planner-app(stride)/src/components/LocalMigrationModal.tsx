"use client";

import React, { useState } from "react";
import { CloudUpload, Loader2, Sparkles, X } from "lucide-react";
import { formatSupabaseError, type LocalStorageSummary } from "@/lib/supabase/sync";

export function LocalMigrationModal({
  summary,
  isCloudNonEmpty = false,
  onImport,
  onSkip,
}: {
  summary: LocalStorageSummary;
  isCloudNonEmpty?: boolean;
  onImport: () => Promise<void>;
  onSkip: () => void;
}) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImport = async () => {
    setError(null);
    setImporting(true);
    try {
      await onImport();
    } catch (err) {
      setError(formatSupabaseError(err, "Import failed. Please try again."));
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-brand-navy/60 z-[260] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-sage/20 text-brand-navy dark:text-brand-sage flex items-center justify-center shrink-0">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-brand-navy dark:text-white">
                Local Planner Data Found
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {isCloudNonEmpty
                  ? "Your cloud account already has data. Merge your local tasks and daily plans without overwriting cloud items."
                  : "Your cloud account is currently empty. Import your existing local data so nothing is lost."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            disabled={importing}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-800 transition-colors"
            title="Skip for now"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <div className="text-zinc-400 font-semibold">Scheduled Tasks</div>
              <div className="text-lg font-black text-brand-navy dark:text-white mt-0.5">
                {summary.taskCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <div className="text-zinc-400 font-semibold">Task Bank</div>
              <div className="text-lg font-black text-brand-navy dark:text-white mt-0.5">
                {summary.bankCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <div className="text-zinc-400 font-semibold">Recurring Rules</div>
              <div className="text-lg font-black text-brand-navy dark:text-white mt-0.5">
                {summary.recurringCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <div className="text-zinc-400 font-semibold">Tags & Categories</div>
              <div className="text-lg font-black text-brand-navy dark:text-white mt-0.5">
                {summary.tagCount} / {summary.categoryCount}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={handleImport}
              disabled={importing}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand-navy hover:bg-brand-navy/90 text-white text-sm font-bold shadow-md transition-all disabled:opacity-60 cursor-pointer"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importing to Cloud...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-brand-sage" />
                  <span>Import Local Planner Data to Cloud</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onSkip}
              disabled={importing}
              className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            >
              {isCloudNonEmpty ? "Keep Cloud Data Only" : "Start Fresh (Keep Cloud Empty)"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
