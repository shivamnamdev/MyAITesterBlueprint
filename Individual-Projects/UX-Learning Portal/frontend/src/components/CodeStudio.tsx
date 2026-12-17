import { useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Pencil,
  Eye,
  ArrowRight,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
} from "lucide-react";
import type { TraceError, TraceStep } from "../types/trace";

interface CodeStudioProps {
  code: string;
  isModified: boolean;
  canReset: boolean;
  currentStep: TraceStep | null;
  traceError: TraceError | null;
  isRunning: boolean;
  currentIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  speed: number;
  onChangeCode: (nextCode: string) => void;
  onResetCode: () => void;
  onRunTrace: () => void;
  onStepTo: (index: number) => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: number) => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export function CodeStudio({
  code,
  isModified,
  canReset,
  currentStep,
  traceError,
  isRunning,
  currentIndex,
  totalSteps,
  isPlaying,
  speed,
  onChangeCode,
  onResetCode,
  onRunTrace,
  onStepTo,
  onTogglePlay,
  onChangeSpeed,
}: CodeStudioProps) {
  const [mode, setMode] = useState<"trace" | "edit">("trace");
  const lines = code.split("\n");
  const disabled = totalSteps === 0;
  const maxIndex = Math.max(0, totalSteps - 1);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = code.substring(0, start) + "    " + code.substring(end);
      onChangeCode(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      onRunTrace();
    }
  };

  return (
    <section className="w-full lg:w-[440px] xl:w-[480px] shrink-0 flex flex-col h-full bg-[#0d1117]/95 border-r border-white/10 min-w-0">
      {/* Top Bar */}
      <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0a0a0a]/90">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5 border border-white/10">
            <button
              onClick={() => setMode("trace")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                mode === "trace"
                  ? "bg-white/10 text-white"
                  : "text-stone-400 hover:text-white"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Trace
            </button>
            <button
              onClick={() => setMode("edit")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                mode === "edit"
                  ? "bg-white/10 text-white"
                  : "text-stone-400 hover:text-white"
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit this code
            </button>
          </div>

          {isModified && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
              Modified
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {canReset && isModified && (
            <button
              onClick={onResetCode}
              title="Restore original lesson code"
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-stone-300 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}

          <button
            onClick={() => {
              setMode("trace");
              onRunTrace();
            }}
            disabled={isRunning}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black transition-colors shadow-sm shadow-amber-500/20"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3 h-3 fill-current" />
            )}
            {isRunning ? "Tracing..." : "Run & Trace"}
          </button>
        </div>
      </div>

      {/* Code Area */}
      <div className="flex-1 overflow-auto font-mono text-[13px] leading-6 relative">
        {mode === "edit" ? (
          <div className="flex min-h-full">
            <div className="py-3 px-3 text-right select-none text-stone-600 bg-[#0a0a0a] border-r border-white/5 text-xs leading-6">
              {lines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              value={code}
              onChange={(e) => onChangeCode(e.target.value)}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              className="flex-1 w-full min-h-full p-3 bg-[#0d1117] text-stone-100 focus:outline-none resize-none font-mono text-[13px] leading-6"
              placeholder="# Write Python code here..."
            />
          </div>
        ) : (
          <div
            className="py-3 min-w-max"
            onDoubleClick={() => setMode("edit")}
            title="Double-click to edit code"
          >
            {lines.map((lineText, idx) => {
              const lineNo = idx + 1;
              const isCurrent = currentStep?.line === lineNo;
              const isNext =
                !isCurrent && currentStep?.nextLine === lineNo;
              const isErrorLine = traceError?.line === lineNo;

              let rowClass = "hover:bg-white/[0.03]";
              if (isErrorLine) {
                rowClass = "bg-rose-500/15";
              } else if (isCurrent) {
                rowClass = "bg-emerald-500/10";
              } else if (isNext) {
                rowClass = "bg-rose-500/10";
              }

              return (
                <div
                  key={lineNo}
                  className={`flex items-center px-3 transition-colors ${rowClass}`}
                >
                  <span className="w-6 shrink-0 flex items-center justify-center">
                    {isErrorLine ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                    ) : isCurrent ? (
                      <ArrowRight className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                    ) : isNext ? (
                      <ArrowRight className="w-4 h-4 text-rose-400 stroke-[2.5]" />
                    ) : null}
                  </span>
                  <span className="w-7 shrink-0 text-right pr-3 select-none text-stone-600 text-xs">
                    {lineNo}
                  </span>
                  <pre className="text-stone-100 whitespace-pre">
                    {lineText || " "}
                  </pre>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PythonTutor-Style Legend + Step Controls Right Under Code */}
      <div className="border-t border-white/10 bg-[#0a0a0a]/95 p-3 space-y-2.5 shrink-0">
        {/* Arrow Legend */}
        <div className="flex items-center justify-between text-[11px] text-stone-400">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-emerald-400 stroke-[2.5]" />
              line that just executed
            </span>
            <span className="flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-rose-400 stroke-[2.5]" />
              next line to execute
            </span>
          </div>
          <span className="font-mono text-stone-400">
            {totalSteps > 0
              ? `Step ${currentIndex + 1} / ${totalSteps}`
              : "0 steps"}
          </span>
        </div>

        {/* Scrubber Slider */}
        <input
          type="range"
          min={0}
          max={maxIndex}
          value={currentIndex}
          disabled={disabled}
          onChange={(e) => onStepTo(Number(e.target.value))}
          className="w-full accent-amber-400 cursor-pointer disabled:opacity-35"
        />

        {/* Transport Buttons */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1">
            <button
              onClick={() => onStepTo(0)}
              disabled={disabled || currentIndex === 0}
              className="flex items-center gap-0.5 px-2 py-1.5 rounded-lg text-xs font-medium text-stone-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 disabled:opacity-35 transition-colors"
            >
              <SkipBack className="w-3.5 h-3.5" />
              First
            </button>
            <button
              onClick={() => onStepTo(Math.max(0, currentIndex - 1))}
              disabled={disabled || currentIndex === 0}
              className="flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 disabled:opacity-35 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              onClick={onTogglePlay}
              disabled={disabled}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-black transition-colors"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play
                </>
              )}
            </button>
            <button
              onClick={() => onStepTo(Math.min(maxIndex, currentIndex + 1))}
              disabled={disabled || currentIndex >= maxIndex}
              className="flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 disabled:opacity-35 transition-colors"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onStepTo(maxIndex)}
              disabled={disabled || currentIndex >= maxIndex}
              className="flex items-center gap-0.5 px-2 py-1.5 rounded-lg text-xs font-medium text-stone-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 disabled:opacity-35 transition-colors"
            >
              Last
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-0.5 bg-white/[0.04] p-0.5 rounded-lg border border-white/10">
            {SPEEDS.map((s) => (
              <button
                key={s}
                onClick={() => onChangeSpeed(s)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                  speed === s
                    ? "bg-amber-500/20 text-amber-300 font-semibold"
                    : "text-stone-400 hover:text-white"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
