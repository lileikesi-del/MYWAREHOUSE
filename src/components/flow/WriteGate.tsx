"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronLeft, Lock } from "lucide-react";
import { hideChristmasLoading } from "@/lib/loadingVeil";

/**
 * Shown in place of the editor until the visitor answers the write-gate
 * question. One correct answer sets an HttpOnly pass cookie (see
 * src/app/api/gate/route.ts) and reloads straight into the editor.
 */
export function WriteGate({ question, days }: { question: string; days: number }) {
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    hideChristmasLoading();
    inputRef.current?.focus();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const value = answer.trim();
    if (value === "") {
      setError("先写下你的答案");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/gate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answer: value }),
      });
      const body = (await res.json().catch(() => null)) as { success?: boolean; error?: string } | null;
      if (res.ok && body?.success) {
        window.location.reload();
        return;
      }
      setError(body?.error ?? "验证失败，请再试一次");
    } catch {
      setError("网络连接失败，请检查网络后重试");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex h-dvh w-screen flex-col overflow-hidden bg-[#fbfaf9] select-none">
      <header className="flex shrink-0 items-center px-3 py-2.5">
        <Link href="/" className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-sm font-semibold text-stone-900 hover:bg-stone-100">
          <ChevronLeft className="h-4 w-4" /> 圣诞信
        </Link>
      </header>
      <div className="flex flex-1 items-center justify-center px-5 pb-20">
        <form
          onSubmit={submit}
          className="w-full max-w-sm rounded-3xl border border-stone-200/80 bg-white/85 p-7 shadow-[0_18px_60px_rgba(60,40,20,0.08)] backdrop-blur"
        >
          <div className="mb-4 flex items-center gap-2 text-stone-400">
            <Lock className="h-3.5 w-3.5" />
            <span className="text-[11px] tracking-[0.22em]">写 信 前 的 小 验 证</span>
          </div>
          <h1 style={{ fontFamily: '"Ma Shan Zheng", var(--font-hand-zh), "Kaiti SC", "STKaiti", cursive' }} className="text-[28px] leading-snug text-stone-900">
            {question}
          </h1>
          <label className="mt-5 block">
            <span className="sr-only">答案</span>
            <input
              ref={inputRef}
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              maxLength={100}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="写下你的答案…"
              className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-stone-400 focus:ring-2 focus:ring-stone-900/5"
            />
          </label>
          {error && (
            <p role="alert" className="mt-2.5 text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-4 w-full rounded-xl bg-stone-900 py-3 text-sm font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
          >
            {busy ? "验证中…" : "验证并开始写信"}
          </button>
          <p className="mt-3 text-center text-xs leading-relaxed text-stone-400">
            答对一次，这台设备 {days} 天内都能直接写信。
            <br />
            朋友收信不用验证，链接照常打开。
          </p>
        </form>
      </div>
    </main>
  );
}
