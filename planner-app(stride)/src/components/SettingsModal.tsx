"use client";

import React, { useState } from "react";
import {
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Terminal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function SettingsModal({
  isOpen,
  onClose,
  userEmail,
  apiKey,
  syncStatus,
  syncError,
  hasLocalData,
  onRegenerateKey,
  onSignOut,
  onTriggerLocalImport,
}: {
  isOpen: boolean;
  onClose: () => void;
  userEmail: string | null;
  apiKey: string | null;
  syncStatus: "idle" | "syncing" | "synced" | "error";
  syncError: string | null;
  hasLocalData: boolean;
  onRegenerateKey: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onTriggerLocalImport: () => void;
}) {
  const [showKey, setShowKey] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);

  if (!isOpen) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const dailyBriefUrl = `${origin}/api/daily-brief`;
  const voiceUrl = `${origin}/api/voice`;

  const maskedKey = apiKey
    ? `${apiKey.slice(0, 6)}${"•".repeat(Math.max(12, apiKey.length - 10))}${apiKey.slice(-4)}`
    : "Loading...";

  const copyText = async (value: string, field: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback ignored if clipboard permissions are restricted
    }
  };

  const handleRegenerate = async () => {
    if (!confirmRegen) {
      setConfirmRegen(true);
      return;
    }
    setRegenError(null);
    setRegenerating(true);
    try {
      await onRegenerateKey();
      setConfirmRegen(false);
      setShowKey(true);
    } catch (err) {
      setRegenError(err instanceof Error ? err.message : "Failed to regenerate key.");
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-brand-navy/60 z-[220] flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-brand-navy dark:text-white">
              Settings & Integrations
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Manage your cloud account, personal API key, and voice endpoints.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex flex-col gap-6">
          {/* Account & Sync Card */}
          <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-brand-navy/10 dark:bg-brand-sage/15 text-brand-navy dark:text-brand-sage flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Signed In As
                  </div>
                  <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                    {userEmail || "Authenticated User"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-[11px] font-bold px-2.5 py-1 rounded-full",
                    syncStatus === "syncing"
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                      : syncStatus === "error"
                      ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                      : "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                  )}
                >
                  {syncStatus === "syncing"
                    ? "Syncing..."
                    : syncStatus === "error"
                    ? "Sync Error"
                    : "Cloud Synced"}
                </span>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-red-300 hover:text-red-600 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            {syncError && (
              <p className="text-xs text-red-600 dark:text-red-400">{syncError}</p>
            )}

            {hasLocalData && (
              <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Local browser planner data is still present.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTriggerLocalImport();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-sage/20 text-brand-navy dark:text-brand-sage hover:bg-brand-sage/30 transition-colors cursor-pointer shrink-0"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  Import Local Data
                </button>
              </div>
            )}
          </div>

          {/* API & Voice Integrations Card */}
          <div className="p-5 rounded-2xl border border-brand-navy/20 dark:border-brand-sage/25 bg-white dark:bg-zinc-900/60 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand-sage/20 text-brand-navy dark:text-brand-sage flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-brand-navy dark:text-white">
                    API & Voice Integrations
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Connect Python morning briefs, shortcuts, or voice assistants.
                  </p>
                </div>
              </div>
            </div>

            {/* Personal API Key */}
            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Personal API Key
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 font-mono text-xs text-zinc-800 dark:text-zinc-200 overflow-x-auto">
                  <span className="select-all truncate">
                    {showKey ? apiKey || "Loading..." : maskedKey}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                  title={showKey ? "Hide API Key" : "Show API Key"}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  disabled={!apiKey}
                  onClick={() => apiKey && copyText(apiKey, "apiKey")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-navy hover:bg-brand-navy/90 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {copiedField === "apiKey" ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-zinc-400">
                  Keep this secret. Regenerating immediately revokes your old key.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {confirmRegen && (
                    <button
                      type="button"
                      onClick={() => setConfirmRegen(false)}
                      className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 px-2 py-1 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={regenerating || !apiKey}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50",
                      confirmRegen
                        ? "bg-red-600 hover:bg-red-700 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    <RefreshCw className={cn("w-3.5 h-3.5", regenerating && "animate-spin")} />
                    {confirmRegen ? "Confirm Regenerate" : "Regenerate Key"}
                  </button>
                </div>
              </div>
              {regenError && (
                <p className="text-xs text-red-600 dark:text-red-400">{regenError}</p>
              )}
            </div>

            {/* Endpoints */}
            <div className="flex flex-col gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Endpoints
              </label>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      GET
                    </span>
                    <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300 truncate">
                      {dailyBriefUrl}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Today&apos;s tasks, next 3 days upcoming, and Task Bank count.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(dailyBriefUrl, "brief")}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0 cursor-pointer"
                >
                  {copiedField === "brief" ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                      POST
                    </span>
                    <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300 truncate">
                      {voiceUrl}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Natural-language voice commands to add, complete, or query tasks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(voiceUrl, "voice")}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0 cursor-pointer"
                >
                  {copiedField === "voice" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            {/* Quick Usage Hint */}
            <div className="p-3 rounded-xl bg-zinc-900 text-zinc-200 text-[11px] font-mono flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5 text-brand-sage font-sans font-bold text-xs">
                <Terminal className="w-3.5 h-3.5" />
                Quick Usage Hint
              </div>
              <div className="overflow-x-auto whitespace-nowrap text-zinc-300">
                curl -H &quot;Authorization: Bearer {"<YOUR_API_KEY>"}&quot; {dailyBriefUrl}
              </div>
              <div className="overflow-x-auto whitespace-nowrap text-zinc-400">
                curl -X POST -H &quot;Authorization: Bearer {"<YOUR_API_KEY>"}&quot; -H &quot;Content-Type: application/json&quot; -d &apos;&#123;&quot;transcript&quot;:&quot;Add buy milk tomorrow at 5pm priority&quot;&#125;&apos; {voiceUrl}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
