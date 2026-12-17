import { useState } from "react";
import {
  AlertTriangle,
  Cpu,
  Terminal,
  XCircle,
  Cuboid,
  GitBranch,
} from "lucide-react";
import type { ExecutionTrace, TraceStep } from "../types/trace";
import { ExecutionDiagram } from "./ExecutionDiagram";
import { Execution3DScene } from "./Execution3DScene";

interface ExecutionStageProps {
  trace: ExecutionTrace | null;
  currentStep: TraceStep | null;
  watchFor?: string;
}

export function ExecutionStage({
  trace,
  currentStep,
  watchFor,
}: ExecutionStageProps) {
  const [viewMode, setViewMode] = useState<"diagram" | "3d">("diagram");

  return (
    <section className="flex-1 flex flex-col h-full bg-black/50 overflow-hidden p-4 space-y-3 min-w-0">
      {/* Truncation / Error Alerts */}
      {trace?.truncated && (
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Execution Limit Reached:</span>{" "}
            Stopped cleanly after {trace.maxSteps} steps to prevent an infinite
            loop from freezing your browser.
          </div>
        </div>
      )}

      {trace?.error && (
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs shrink-0">
          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">
              {trace.error.type} (Line {trace.error.line}):
            </span>{" "}
            {trace.error.message}
          </div>
        </div>
      )}

      {/* TOP RIGHT: Print Output (just like PythonTutor) */}
      <div className="rounded-2xl border border-white/10 bg-[#0a0a0a]/90 p-3 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-300">
            <Terminal className="w-3.5 h-3.5 text-amber-400" />
            <span>Print output</span>
          </div>
          <div className="inline-flex rounded-lg bg-black/70 p-0.5 border border-white/10">
            <button
              onClick={() => setViewMode("diagram")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                viewMode === "diagram"
                  ? "bg-amber-500 text-black font-semibold"
                  : "text-stone-400 hover:text-white"
              }`}
            >
              <GitBranch className="w-3 h-3" />
              Frames &amp; Objects
            </button>
            <button
              onClick={() => setViewMode("3d")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                viewMode === "3d"
                  ? "bg-amber-500 text-black font-semibold"
                  : "text-stone-400 hover:text-white"
              }`}
            >
              <Cuboid className="w-3 h-3" />
              3D View
            </button>
          </div>
        </div>

        <pre className="font-mono text-xs text-emerald-300/95 bg-[#0d1117] rounded-xl px-3 py-2 border border-white/10 min-h-[64px] max-h-28 overflow-y-auto whitespace-pre-wrap resize-y">
          {currentStep?.stdout ? currentStep.stdout : "(no output yet)"}
        </pre>
      </div>

      {/* FRAMES & OBJECTS DIAGRAM */}
      <div className="flex-1 min-h-0">
        {viewMode === "diagram" ? (
          <ExecutionDiagram currentStep={currentStep} />
        ) : (
          <Execution3DScene currentStep={currentStep} />
        )}
      </div>

      {/* Compact Step Explainer Footer */}
      <div className="rounded-2xl border border-white/10 bg-[#0a0a0a]/90 px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="text-xs text-stone-200 truncate">
            {currentStep
              ? currentStep.explanation
              : "Click 'Run & Trace' to step through execution."}
          </p>
        </div>
        {watchFor && (
          <span className="hidden xl:inline text-[11px] text-stone-400 shrink-0 max-w-xs truncate">
            <span className="text-amber-400 font-semibold">Tip: </span>
            {watchFor}
          </span>
        )}
      </div>
    </section>
  );
}
