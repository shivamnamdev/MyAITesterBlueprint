import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Globe,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  ShieldAlert,
  TerminalSquare,
} from "lucide-react";
import {
  localLessonRepository,
  SANDBOX_STARTER_CODE,
} from "./data/lessons";
import { executeAndTrace, warmUpPyodide } from "./services/tracerService";
import type {
  ExecutionTrace,
  LessonModule,
  RuntimeMode,
} from "./types/trace";
import { LessonSidebar } from "./components/LessonSidebar";
import { CodeStudio } from "./components/CodeStudio";
import { ExecutionStage } from "./components/ExecutionStage";

export function App() {
  const [lessons, setLessons] = useState<LessonModule[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<LessonModule | null>(
    null
  );
  const [isSandbox, setIsSandbox] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [code, setCode] = useState("");
  const [runtime, setRuntime] = useState<RuntimeMode>("pyodide");
  const [maxSteps, setMaxSteps] = useState<number>(500);

  const [trace, setTrace] = useState<ExecutionTrace | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [runtimeBannerError, setRuntimeBannerError] = useState<string | null>(
    null
  );

  const runTrace = useCallback(
    async (targetCode: string, targetRuntime: RuntimeMode, limit: number) => {
      setIsRunning(true);
      setIsPlaying(false);
      setRuntimeBannerError(null);
      try {
        const result = await executeAndTrace(targetCode, targetRuntime, limit);
        setTrace(result);
        setStepIndex(0);
      } catch (err) {
        setRuntimeBannerError(
          err instanceof Error ? err.message : String(err)
        );
      } finally {
        setIsRunning(false);
      }
    },
    []
  );

  // Load curriculum and warm up Pyodide on mount
  useEffect(() => {
    let active = true;
    localLessonRepository.getAllLessons().then((items) => {
      if (!active || items.length === 0) return;
      setLessons(items);
      const first = items[0];
      setSelectedLesson(first);
      setCode(first.starterCode);
      warmUpPyodide()
        .then(() => {
          if (active) {
            runTrace(first.starterCode, "pyodide", 500);
          }
        })
        .catch(() => {
          // User can still run manually or switch to Local Python API
        });
    });
    return () => {
      active = false;
    };
  }, [runTrace]);

  // Auto-play interval
  useEffect(() => {
    if (!isPlaying || !trace || trace.steps.length === 0) return;
    const intervalMs = Math.max(120, Math.round(700 / speed));
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= trace.steps.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, speed, trace]);

  // Keyboard shortcuts when not editing text
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      if (!trace || trace.steps.length === 0) return;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        setStepIndex((i) => Math.min(trace.steps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        setStepIndex((i) => Math.max(0, i - 1));
      } else if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [trace]);

  const handleSelectLesson = (lesson: LessonModule) => {
    setIsSandbox(false);
    setSelectedLesson(lesson);
    setCode(lesson.starterCode);
    setIsPlaying(false);
    runTrace(lesson.starterCode, runtime, maxSteps);
  };

  const handleSelectSandbox = () => {
    setIsSandbox(true);
    setSelectedLesson(null);
    setCode(SANDBOX_STARTER_CODE);
    setIsPlaying(false);
    runTrace(SANDBOX_STARTER_CODE, runtime, maxSteps);
  };

  const isModified = useMemo(() => {
    if (isSandbox) return code !== SANDBOX_STARTER_CODE;
    if (!selectedLesson) return false;
    return code !== selectedLesson.starterCode;
  }, [code, isSandbox, selectedLesson]);

  const handleResetCode = () => {
    const baseCode = isSandbox
      ? SANDBOX_STARTER_CODE
      : selectedLesson?.starterCode ?? "";
    setCode(baseCode);
    runTrace(baseCode, runtime, maxSteps);
  };

  const currentStep =
    trace && trace.steps.length > 0 ? trace.steps[stepIndex] ?? null : null;

  return (
    <div className="relative h-screen w-screen flex flex-col bg-black text-white overflow-hidden">
      {/* Ambient Grid & Amber Glow matching shivamnamdev.com */}
      <div className="fixed inset-0 bg-grid-pattern opacity-40 pointer-events-none z-0" />
      <div className="fixed -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-amber-500/10 blur-[150px] rounded-full pointer-events-none z-0" />

      {/* Top Header */}
      <header className="relative z-10 h-13 shrink-0 border-b border-white/10 bg-[#0a0a0a]/85 backdrop-blur-md px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setShowSidebar((s) => !s)}
            title={showSidebar ? "Hide lessons sidebar" : "Show lessons sidebar"}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            {showSidebar ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
            <TerminalSquare className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0 flex items-center gap-2.5">
            <h1 className="text-sm font-bold tracking-tight text-white truncate">
              PyFlow Visual
            </h1>
            <span className="hidden sm:inline text-xs text-stone-400 truncate">
              ·{" "}
              {isSandbox
                ? "Free-Form Sandbox"
                : selectedLesson?.title ?? "Loading..."}
            </span>
          </div>
        </div>

        {/* Runtime & Safety Controls */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 text-xs text-stone-400 bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>Max Steps:</span>
            <select
              value={maxSteps}
              onChange={(e) => setMaxSteps(Number(e.target.value))}
              className="bg-transparent text-white font-mono focus:outline-none cursor-pointer"
            >
              <option value={250} className="bg-[#0a0a0a]">
                250
              </option>
              <option value={500} className="bg-[#0a0a0a]">
                500
              </option>
              <option value={1000} className="bg-[#0a0a0a]">
                1000
              </option>
            </select>
          </div>

          <div className="inline-flex rounded-lg bg-white/[0.03] p-0.5 border border-white/10">
            <button
              onClick={() => setRuntime("pyodide")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                runtime === "pyodide"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "text-stone-400 hover:text-white"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Browser (Pyodide)
            </button>
            <button
              onClick={() => setRuntime("backend")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                runtime === "backend"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "text-stone-400 hover:text-white"
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              Local Python API
            </button>
          </div>
        </div>
      </header>

      {/* Optional Runtime Connection Banner */}
      {runtimeBannerError && (
        <div className="relative z-10 px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>{runtimeBannerError}</span>
        </div>
      )}

      {/* Main PythonTutor-Style Workspace: Collapsible Lessons | Code + Controls (Left) | Print Output + Frames & Objects (Right) */}
      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        {showSidebar && (
          <LessonSidebar
            lessons={lessons}
            selectedLessonId={selectedLesson?.id ?? null}
            isSandbox={isSandbox}
            onSelectLesson={handleSelectLesson}
            onSelectSandbox={handleSelectSandbox}
          />
        )}

        <main className="flex-1 flex flex-col lg:flex-row min-w-0 min-h-0 overflow-hidden">
          <CodeStudio
            code={code}
            isModified={isModified}
            canReset={true}
            currentStep={currentStep}
            traceError={trace?.error ?? null}
            isRunning={isRunning}
            currentIndex={stepIndex}
            totalSteps={trace?.steps.length ?? 0}
            isPlaying={isPlaying}
            speed={speed}
            onChangeCode={(next) => {
              setCode(next);
              setIsPlaying(false);
            }}
            onResetCode={handleResetCode}
            onRunTrace={() => runTrace(code, runtime, maxSteps)}
            onStepTo={(idx) => {
              setIsPlaying(false);
              setStepIndex(idx);
            }}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onChangeSpeed={setSpeed}
          />

          <ExecutionStage
            trace={trace}
            currentStep={currentStep}
            watchFor={isSandbox ? undefined : selectedLesson?.watchFor}
          />
        </main>
      </div>
    </div>
  );
}

export default App;
