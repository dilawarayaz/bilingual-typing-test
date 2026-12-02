"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { randomPassage, randomWords, type Language } from "./passages";

type Mode = "time" | "words";
type Status = "idle" | "running" | "finished";

interface HistoryEntry {
  date: string;
  lang: Language;
  modeLabel: string;
  wpm: number;
  acc: number;
}

const HISTORY_KEY = "typesprint-history-v1";
const TIME_OPTIONS = [30, 60, 120];
const WORD_OPTIONS = [25, 50];

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function wpmFrom(correctChars: number, elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) return 0;
  return Math.round(correctChars / 5 / (elapsedSeconds / 60));
}

function consistencyFrom(samples: number[]): number {
  const valid = samples.filter((s) => s > 0);
  if (valid.length < 2) return 100;
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  if (mean === 0) return 0;
  const variance =
    valid.reduce((a, b) => a + (b - mean) * (b - mean), 0) / valid.length;
  const std = Math.sqrt(variance);
  return Math.max(0, Math.min(100, Math.round(100 - (std / mean) * 100)));
}

export default function Home() {
  const [lang, setLang] = useState<Language>("en");
  const [mode, setMode] = useState<Mode>("time");
  const [timeOption, setTimeOption] = useState<number>(60);
  const [wordOption, setWordOption] = useState<number>(25);
  const [passage, setPassage] = useState<string>(() => randomPassage("en"));
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [focused, setFocused] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);

  const startTimeRef = useRef<number | null>(null);
  const samplesRef = useRef<number[]>([]);
  const typedRef = useRef("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const finishedRef = useRef(false);

  const timeLimit = mode === "time" ? timeOption : null;
  const remaining = timeLimit !== null ? Math.max(0, timeLimit - elapsed) : null;

  // --- derived stats ---
  const correctChars = useMemo(() => {
    let c = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === passage[i]) c++;
    }
    return c;
  }, [typed, passage]);

  const incorrectChars = typed.length - correctChars;
  const accuracy =
    typed.length === 0 ? 100 : Math.round((correctChars / typed.length) * 100);
  const liveWpm = wpmFrom(correctChars, Math.max(elapsed, 1));
  const rawWpm = wpmFrom(typed.length, Math.max(elapsed, 1));
  const progress = Math.min(100, Math.round((typed.length / passage.length) * 100));

  const bestForCurrent = useMemo(() => {
    const label = mode === "time" ? `${timeOption}s` : `${wordOption} words`;
    const same = history.filter(
      (h) => h.lang === lang && h.modeLabel === label
    );
    if (same.length === 0) return null;
    return Math.max(...same.map((h) => h.wpm));
  }, [history, lang, mode, timeOption, wordOption]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finish = useCallback(
    (finalTyped?: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      stopTimer();
      const endElapsed =
        startTimeRef.current !== null
          ? Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000))
          : 1;
      setElapsed(endElapsed);
      setStatus("finished");
      const t = finalTyped !== undefined ? finalTyped : typed;
      let correct = 0;
      for (let i = 0; i < t.length; i++) {
        if (t[i] === passageRef.current[i]) correct++;
      }
      const finalWpm = wpmFrom(correct, endElapsed);
      const finalAcc =
        t.length === 0 ? 100 : Math.round((correct / t.length) * 100);
    const label = mode === "time" ? `${timeOption}s` : `${wordOption} words`;
    const entry: HistoryEntry = {
      date: new Date().toISOString().slice(0, 10),
      lang,
      modeLabel: label,
      wpm: finalWpm,
      acc: finalAcc,
    };
    const prevBest = bestForCurrent;
    setIsNewBest(prevBest !== null ? finalWpm > prevBest : finalWpm > 0);
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 12);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable — history just won't persist */
      }
      return next;
    });
    },
    [stopTimer, typed, mode, timeOption, wordOption, lang, bestForCurrent]
  );

  const startTimer = useCallback(() => {
    startTimeRef.current = Date.now();
    samplesRef.current = [];
    timerRef.current = setInterval(() => {
      if (startTimeRef.current === null) return;
      const e = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsed(e);
      // sample WPM each second for the consistency score
      const t = typedRef.current;
      let c = 0;
      for (let i = 0; i < t.length; i++) {
        if (t[i] === passageRef.current[i]) c++;
      }
      samplesRef.current.push(wpmFrom(c, Math.max(e, 1)));
    }, 1000);
  }, []);

  const passageRef = useRef(passage);
  passageRef.current = passage;

  // Finish when the timer runs out
  useEffect(() => {
    if (status === "running" && remaining !== null && remaining <= 0) {
      finish();
    }
  }, [remaining, status, finish]);

  // Load history once
  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  // Cleanup timer on unmount
  useEffect(() => stopTimer, [stopTimer]);

  const newText = useCallback(
    (nextLang: Language = lang, nextMode: Mode = mode, nextWords = wordOption) => {
      stopTimer();
      finishedRef.current = false;
      startTimeRef.current = null;
      samplesRef.current = [];
      typedRef.current = "";
      setTyped("");
      setElapsed(0);
      setStatus("idle");
      setCopied(false);
      setIsNewBest(false);
      setPassage(
        nextMode === "words"
          ? randomWords(nextLang, nextWords)
          : randomPassage(nextLang)
      );
      areaRef.current?.focus();
    },
    [lang, mode, wordOption, stopTimer]
  );

  const changeLang = (next: Language) => {
    setLang(next);
    newText(next, mode, wordOption);
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    newText(lang, next, wordOption);
  };

  const changeTimeOption = (seconds: number) => {
    setTimeOption(seconds);
    newText(lang, "time", wordOption);
    setMode("time");
  };

  const changeWordOption = (count: number) => {
    setWordOption(count);
    newText(lang, "words", count);
    setMode("words");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (status === "finished") return;
    if (e.key === "Tab") {
      e.preventDefault();
      newText();
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      if (typed.length > 0) {
        const next = typed.slice(0, -1);
        typedRef.current = next;
        setTyped(next);
      }
      return;
    }
    if (e.key.length !== 1) return; // ignore Shift, Ctrl, arrows, etc.
    e.preventDefault();
    if (status === "idle") {
      setStatus("running");
      startTimer();
    }
    // Timed mode: keep the test going with a fresh passage when one ends
    if (mode === "time" && typed.length + 1 >= passage.length) {
      setPassage((p) => p + " " + randomPassage(lang));
    }
    const nextTyped = typed + e.key;
    typedRef.current = nextTyped;
    setTyped(nextTyped);
    // Words mode: finish when the whole text is typed
    if (mode === "words" && nextTyped.length >= passage.length) {
      finish(nextTyped);
    }
  };

  const copyResult = async () => {
    const finalWpm = status === "finished" ? liveWpm : liveWpm;
    const text = `⌨️ TypeSprint result — ${liveWpm} WPM, ${accuracy}% accuracy (${lang === "en" ? "English" : "Urdu"}, ${mode === "time" ? timeOption + "s" : wordOption + " words"}). Try it: ${typeof window !== "undefined" ? window.location.href : ""}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  const consistency = consistencyFrom(samplesRef.current);
  const chartMax = Math.max(10, ...history.map((h) => h.wpm));

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight">
              ⌨️ Type<span className="text-amber-400">Sprint</span>
            </h1>
            <p className="text-xs text-slate-400">
              Bilingual typing speed test — English + اردو
            </p>
          </div>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
            Free · No sign-up
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 pb-16 pt-8">
        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-slate-700 p-1">
            <button
              onClick={() => changeLang("en")}
              className={`rounded-md px-4 py-2 text-sm font-semibold ${
                lang === "en" ? "bg-amber-400 text-slate-950" : "text-slate-300"
              }`}
            >
              English
            </button>
            <button
              onClick={() => changeLang("ur")}
              className={`rounded-md px-4 py-2 text-sm font-semibold ${
                lang === "ur" ? "bg-amber-400 text-slate-950" : "text-slate-300"
              }`}
            >
              اردو
            </button>
          </div>

          <div className="flex rounded-lg border border-slate-700 p-1">
            {TIME_OPTIONS.map((s) => (
              <button
                key={s}
                onClick={() => changeTimeOption(s)}
                className={`rounded-md px-3 py-2 text-sm font-semibold ${
                  mode === "time" && timeOption === s
                    ? "bg-slate-100 text-slate-950"
                    : "text-slate-300"
                }`}
              >
                {s}s
              </button>
            ))}
            {WORD_OPTIONS.map((w) => (
              <button
                key={w}
                onClick={() => changeWordOption(w)}
                className={`rounded-md px-3 py-2 text-sm font-semibold ${
                  mode === "words" && wordOption === w
                    ? "bg-slate-100 text-slate-950"
                    : "text-slate-300"
                }`}
              >
                {w} words
              </button>
            ))}
          </div>

          <button
            onClick={() => newText()}
            className="ml-auto rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-300"
          >
            ↻ New text
          </button>
        </div>

        {lang === "ur" && (
          <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            اردو موڈ کے لیے آپ کے کی بورڈ پر اردو لے آؤٹ فعال ہونا چاہیے — ونڈوز پر
            Win + Space سے زبان بدلیں۔ (For Urdu mode, enable the Urdu keyboard
            layout on your device.)
          </p>
        )}

        {/* Live stats */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Speed</p>
            <p className="mt-1 text-3xl font-black text-amber-400">
              {liveWpm}
              <span className="ml-1 text-sm font-semibold text-slate-400">WPM</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Accuracy</p>
            <p className="mt-1 text-3xl font-black">
              {accuracy}
              <span className="ml-1 text-sm font-semibold text-slate-400">%</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">
              {mode === "time" ? "Time left" : "Elapsed"}
            </p>
            <p className="mt-1 text-3xl font-black">
              {mode === "time" ? `${remaining ?? timeOption}s` : `${elapsed}s`}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Progress</p>
            <p className="mt-1 text-3xl font-black">
              {progress}
              <span className="ml-1 text-sm font-semibold text-slate-400">%</span>
            </p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-amber-400 transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Typing area */}
        <div
          ref={areaRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={() => areaRef.current?.focus()}
          className="relative mt-4 cursor-text rounded-2xl border border-slate-700 bg-slate-900 p-6 outline-none focus:border-amber-400 sm:p-8"
          dir={lang === "ur" ? "rtl" : "ltr"}
        >
          {!focused && status !== "finished" && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-slate-950/70">
              <span className="rounded-full bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950">
                Click here, then start typing
              </span>
            </div>
          )}
          <p
            className={`select-none font-mono leading-relaxed tracking-wide ${
              lang === "ur" ? "text-2xl leading-loose" : "text-xl sm:text-2xl"
            }`}
          >
            {passage.split("").map((ch, i) => {
              const isTyped = i < typed.length;
              const isCorrect = isTyped && typed[i] === ch;
              const isCurrent = i === typed.length;
              let cls = "text-slate-500";
              if (isTyped && isCorrect) cls = "text-emerald-400";
              if (isTyped && !isCorrect)
                cls = "rounded bg-red-500/30 text-red-300 underline decoration-red-400";
              if (isCurrent)
                cls +=
                  " rounded-sm bg-amber-400/90 text-slate-950 animate-pulse";
              return (
                <span key={i} className={cls}>
                  {ch}
                </span>
              );
            })}
          </p>
          <p className="mt-4 text-xs text-slate-500">
            Start typing — the timer begins on your first keystroke.{" "}
            <kbd className="rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5">
              Tab
            </kbd>{" "}
            restarts with a new text.
          </p>
        </div>

        {/* Results */}
        {status === "finished" && (
          <section className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-400/5 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-black">Your result</h2>
              {isNewBest && (
                <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950">
                  🏆 New personal best!
                </span>
              )}
              <span className="text-xs text-slate-400">
                {lang === "en" ? "English" : "Urdu"} ·{" "}
                {mode === "time" ? `${timeOption}s` : `${wordOption} words`}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <p className="text-xs text-slate-400">Speed</p>
                <p className="text-2xl font-black text-amber-400">{liveWpm} WPM</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Raw speed</p>
                <p className="text-2xl font-black">{rawWpm} WPM</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Accuracy</p>
                <p className="text-2xl font-black">{accuracy}%</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Correct chars</p>
                <p className="text-2xl font-black text-emerald-400">{correctChars}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Consistency</p>
                <p className="text-2xl font-black">{consistency}%</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-300">
              {incorrectChars === 0
                ? "Flawless — not a single mistake. 🎯"
                : `${incorrectChars} wrong character${incorrectChars === 1 ? "" : "s"} — slow down a touch on the tricky keys and your WPM will climb.`}
              {bestForCurrent !== null && (
                <> Best for this setup: <strong>{bestForCurrent} WPM</strong>.</>
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                onClick={() => newText()}
                className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
              >
                Try again
              </button>
              <button
                onClick={copyResult}
                className="rounded-lg border border-slate-600 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                {copied ? "✓ Copied!" : "Copy result"}
              </button>
            </div>
          </section>
        )}

        {/* History */}
        {history.length > 0 && (
          <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <h2 className="text-lg font-bold">Your recent tests</h2>
            <div className="mt-4 flex h-28 items-end gap-1.5">
              {[...history].reverse().map((h, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-slate-300">
                    {h.wpm}
                  </span>
                  <div
                    className="w-full rounded-t bg-amber-400/80"
                    style={{ height: `${Math.max(4, (h.wpm / chartMax) * 88)}px` }}
                    title={`${h.date} · ${h.wpm} WPM · ${h.acc}%`}
                  />
                  <span className="text-[10px] text-slate-500">
                    {h.lang === "en" ? "EN" : "UR"}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-1">
              {history.slice(0, 5).map((h, i) => (
                <div
                  key={i}
                  className="flex justify-between border-b border-slate-800 pb-1 text-sm text-slate-300 last:border-0"
                >
                  <span>
                    {h.date} · {h.lang === "en" ? "English" : "Urdu"} ·{" "}
                    {h.modeLabel}
                  </span>
                  <span className="font-bold text-slate-100">
                    {h.wpm} WPM · {h.acc}%
                  </span>
                </div>
              ))}
            </div>
            <button
              onClick={() => {
                try {
                  localStorage.removeItem(HISTORY_KEY);
                } catch {
                  /* ignore */
                }
                setHistory([]);
              }}
              className="mt-3 text-xs text-slate-500 underline hover:text-slate-300"
            >
              Clear history
            </button>
          </section>
        )}

        {/* Explainer */}
        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="font-bold">How WPM is calculated</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              One &ldquo;word&rdquo; is 5 characters, including spaces. WPM =
              (correct characters ÷ 5) ÷ minutes typed. Raw WPM counts every
              keystroke, correct or not.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="font-bold">Why two languages?</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Millions of people type in Urdu every day, yet almost every
              typing test is English-only. TypeSprint gives Urdu typists the
              same live feedback — WPM, accuracy and consistency.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="font-bold">Get faster</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Accuracy first, speed second. A steady 40 WPM with 98% accuracy
              beats a sloppy 60 WPM. Short daily sessions beat one long
              cramming session.
            </p>
          </div>
        </section>

        <footer className="mt-10 border-t border-slate-800 pt-4 text-center text-xs text-slate-500">
          TypeSprint — built with Next.js, TypeScript &amp; Tailwind CSS. Your
          results stay in your browser (localStorage) — nothing is uploaded.
        </footer>
      </div>
    </main>
  );
}
