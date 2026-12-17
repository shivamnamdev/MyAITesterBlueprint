import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { EncodedValue, HeapObject, TraceStep } from "../types/trace";

interface ExecutionDiagramProps {
  currentStep: TraceStep | null;
}

interface ArrowConnection {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

const INDEX_VAR_NAMES = new Set([
  "i",
  "j",
  "k",
  "idx",
  "index",
  "r_idx",
  "c_idx",
  "row_idx",
  "col_idx",
]);

export function ExecutionDiagram({ currentStep }: ExecutionDiagramProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dotRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const objRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [arrows, setArrows] = useState<ArrowConnection[]>([]);

  const heapObjects: HeapObject[] = useMemo(
    () => (currentStep ? Object.values(currentStep.heap) : []),
    [currentStep]
  );

  // Determine which cell index (if any) is currently active in each list/tuple object
  const activeCellByObj = useMemo(() => {
    const map: Record<string, number> = {};
    if (!currentStep || currentStep.callStack.length === 0) return map;

    const topFrame = currentStep.callStack[currentStep.callStack.length - 1];
    const locals = topFrame.locals;

    // Collect integer index variables from the active frame
    const intIndices: Array<{ name: string; value: number }> = [];
    const refTargets = new Set<string>();

    for (const [name, val] of Object.entries(locals)) {
      if (val.kind === "primitive" && val.type === "int") {
        const parsed = Number.parseInt(val.repr, 10);
        if (!Number.isNaN(parsed) && parsed >= 0) {
          if (INDEX_VAR_NAMES.has(name) || name.endsWith("_idx")) {
            intIndices.push({ name, value: parsed });
          }
        }
      } else if (val.kind === "ref") {
        refTargets.add(val.id);
      }
    }

    for (const obj of heapObjects) {
      if (!obj.items || obj.items.length === 0) continue;

      // 1. If an item is a ref that a local variable currently points to (e.g. `row` -> `matrix[r_idx]`)
      const refMatchIdx = obj.items.findIndex(
        (item) => item.kind === "ref" && refTargets.has(item.id)
      );
      if (refMatchIdx !== -1) {
        map[obj.id] = refMatchIdx;
        continue;
      }

      // 2. If this object is directly referenced by a local (e.g. `row` or `nums`) and we have a matching index var
      if (refTargets.has(obj.id) && intIndices.length > 0) {
        // Prefer c_idx / j / col_idx for inner lists, or the last index var
        const preferred =
          intIndices.find(
            (x) => x.name === "c_idx" || x.name === "j" || x.name === "col_idx"
          ) ?? intIndices[intIndices.length - 1];
        if (preferred.value < obj.items.length) {
          map[obj.id] = preferred.value;
        }
      }
    }

    return map;
  }, [currentStep, heapObjects]);

  useLayoutEffect(() => {
    const computeArrows = () => {
      const container = containerRef.current;
      if (!container || !currentStep) {
        setArrows([]);
        return;
      }

      const rect = container.getBoundingClientRect();
      const next: ArrowConnection[] = [];

      const addArrow = (
        id: string,
        dotEl: HTMLSpanElement | null | undefined,
        targetObjId: string,
        color: string
      ) => {
        const targetEl = objRefs.current[targetObjId];
        if (!dotEl || !targetEl) return;
        const s = dotEl.getBoundingClientRect();
        const t = targetEl.getBoundingClientRect();

        next.push({
          id,
          x1: s.left + s.width / 2 - rect.left + container.scrollLeft,
          y1: s.top + s.height / 2 - rect.top + container.scrollTop,
          x2: t.left - rect.left + container.scrollLeft - 3,
          y2: t.top + 18 - rect.top + container.scrollTop,
          color,
        });
      };

      // 1. Arrows from Call Stack frame variables -> Heap Objects
      for (const frame of currentStep.callStack) {
        for (const [varName, val] of Object.entries(frame.locals)) {
          if (val.kind === "ref") {
            const dotKey = `frame:${frame.frameId}:${varName}`;
            addArrow(
              `${dotKey}->${val.id}`,
              dotRefs.current[dotKey],
              val.id,
              "#f59e0b"
            );
          }
        }
      }

      // 2. Arrows from Heap Object nested cells/entries -> Child Heap Objects
      for (const obj of heapObjects) {
        if (obj.items) {
          obj.items.forEach((item, idx) => {
            if (item.kind === "ref") {
              const dotKey = `heap:${obj.id}:item:${idx}`;
              addArrow(
                `${dotKey}->${item.id}`,
                dotRefs.current[dotKey],
                item.id,
                "#60a5fa"
              );
            }
          });
        }
        if (obj.entries) {
          obj.entries.forEach((entry, idx) => {
            if (entry.value.kind === "ref") {
              const dotKey = `heap:${obj.id}:entry:${idx}`;
              addArrow(
                `${dotKey}->${entry.value.id}`,
                dotRefs.current[dotKey],
                entry.value.id,
                "#60a5fa"
              );
            }
          });
        }
        if (obj.attributes) {
          Object.entries(obj.attributes).forEach(([attr, val]) => {
            if (val.kind === "ref") {
              const dotKey = `heap:${obj.id}:attr:${attr}`;
              addArrow(
                `${dotKey}->${val.id}`,
                dotRefs.current[dotKey],
                val.id,
                "#60a5fa"
              );
            }
          });
        }
      }

      setArrows(next);
    };

    const raf = requestAnimationFrame(computeArrows);
    const observer = new ResizeObserver(computeArrows);
    if (containerRef.current) observer.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [currentStep, heapObjects]);

  const renderRefDot = (dotKey: string, colorClass = "bg-amber-400") => (
    <span
      ref={(el) => {
        dotRefs.current[dotKey] = el;
      }}
      className={`inline-block w-2.5 h-2.5 rounded-full ${colorClass} ring-2 ring-black shadow-[0_0_6px_rgba(251,191,36,0.85)]`}
    />
  );

  const renderCellContent = (
    val: EncodedValue,
    dotKey: string,
    isActiveCell: boolean
  ) => {
    if (val.kind === "primitive") {
      return (
        <span
          className={`font-mono text-sm font-semibold ${
            isActiveCell ? "text-amber-200" : "text-stone-300"
          }`}
        >
          {val.repr}
        </span>
      );
    }
    return renderRefDot(dotKey, "bg-sky-400");
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-auto rounded-2xl border border-white/10 bg-[#050505] p-5"
    >
      {/* Subtle Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      />

      {/* SVG Arrow Layer */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
        <defs>
          <marker
            id="arrow-amber"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f59e0b" />
          </marker>
          <marker
            id="arrow-blue"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#60a5fa" />
          </marker>
        </defs>

        {arrows.map((a) => {
          const dx = Math.max(45, Math.abs(a.x2 - a.x1) * 0.45);
          const dy = (a.y2 - a.y1) * 0.12;
          const d = `M ${a.x1} ${a.y1} C ${a.x1 + dx} ${a.y1 + dy}, ${
            a.x2 - dx
          } ${a.y2 - dy}, ${a.x2} ${a.y2}`;
          const marker =
            a.color === "#60a5fa" ? "url(#arrow-blue)" : "url(#arrow-amber)";

          return (
            <path
              key={a.id}
              d={d}
              fill="none"
              stroke={a.color}
              strokeWidth={1.75}
              strokeOpacity={0.85}
              markerEnd={marker}
            />
          );
        })}
      </svg>

      {/* Column Headers */}
      <div className="relative z-10 grid grid-cols-[minmax(190px,240px)_1fr] gap-12 lg:gap-20 min-w-[480px]">
        <div className="text-center text-xs font-semibold uppercase tracking-wider text-stone-400">
          Frames
        </div>
        <div className="text-left text-xs font-semibold uppercase tracking-wider text-stone-400 pl-2">
          Objects
        </div>

        {/* Left: PythonTutor-style Frame Tables */}
        <div className="space-y-4">
          {currentStep?.callStack.map((frame, idx) => {
            const isTop = idx === currentStep.callStack.length - 1;
            const entries = Object.entries(frame.locals);
            return (
              <div
                key={frame.frameId}
                className={`rounded-xl border overflow-hidden transition-colors ${
                  isTop
                    ? "bg-[#111318] border-amber-500/70 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
                    : "bg-[#0b0d11] border-white/15 opacity-80"
                }`}
              >
                <div
                  className={`px-3 py-1.5 text-xs font-mono font-semibold border-b flex items-center justify-between ${
                    isTop
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-white/[0.04] text-stone-300 border-white/10"
                  }`}
                >
                  <span>
                    {frame.funcName === "<module>"
                      ? "Global frame"
                      : frame.funcName}
                  </span>
                  <span className="text-[10px] text-stone-400">
                    L{frame.line}
                  </span>
                </div>

                {entries.length === 0 ? (
                  <div className="px-3 py-2.5 text-[11px] text-stone-500 italic">
                    (empty frame)
                  </div>
                ) : (
                  <div className="p-2 space-y-1">
                    {entries.map(([name, val]) => {
                      const dotKey = `frame:${frame.frameId}:${name}`;
                      return (
                        <div
                          key={name}
                          className="grid grid-cols-[1fr_56px] items-center gap-2"
                        >
                          <span className="text-right font-mono text-xs text-stone-200 truncate">
                            {name}
                          </span>
                          <div className="h-7 px-2 rounded border border-white/15 bg-black/70 flex items-center justify-center font-mono text-xs text-amber-300">
                            {val.kind === "primitive" ? (
                              <span className="truncate">{val.repr}</span>
                            ) : (
                              renderRefDot(dotKey, "bg-amber-400")
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: PythonTutor-style Contiguous Heap Object Cells */}
        <div className="flex flex-col items-start gap-6 pt-1">
          {heapObjects.length === 0 ? (
            <div className="text-xs text-stone-500 italic py-4">
              Objects (lists, dicts, functions) will appear here.
            </div>
          ) : (
            heapObjects.map((obj, idx) => {
              const activeIdx = activeCellByObj[obj.id];
              const hasActive = activeIdx !== undefined;

              return (
                <div
                  key={obj.id}
                  ref={(el) => {
                    objRefs.current[obj.id] = el;
                  }}
                  style={{
                    marginLeft: `${(idx % 2) * 36}px`,
                  }}
                  className="inline-block"
                >
                  <div className="text-[11px] font-mono text-stone-400 mb-1 flex items-center gap-1.5">
                    <span>{obj.type}</span>
                    <span className="text-[10px] text-stone-600">
                      ({obj.id})
                    </span>
                    {hasActive && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        at [{activeIdx}]
                      </span>
                    )}
                  </div>

                  {obj.items ? (
                    <div className="inline-flex border border-amber-500/40 rounded-lg overflow-hidden bg-[#161208] shadow-md">
                      {obj.items.length === 0 ? (
                        <div className="px-3 py-2 text-xs font-mono text-stone-500">
                          empty {obj.type}
                        </div>
                      ) : (
                        obj.items.slice(0, 12).map((item, cellIdx) => {
                          const isActiveCell = activeIdx === cellIdx;
                          return (
                            <div
                              key={cellIdx}
                              className={`relative min-w-[44px] h-12 px-2.5 flex items-center justify-center border-r last:border-r-0 border-amber-500/30 transition-all ${
                                isActiveCell
                                  ? "bg-amber-500/25 ring-2 ring-inset ring-amber-400"
                                  : hasActive
                                  ? "opacity-45"
                                  : ""
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-1 text-[9px] font-mono ${
                                  isActiveCell
                                    ? "text-amber-300 font-bold"
                                    : "text-stone-500"
                                }`}
                              >
                                {cellIdx}
                              </span>
                              <div className="mt-2">
                                {renderCellContent(
                                  item,
                                  `heap:${obj.id}:item:${cellIdx}`,
                                  isActiveCell
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : obj.entries ? (
                    <div className="border border-amber-500/40 rounded-lg overflow-hidden bg-[#161208] min-w-[140px]">
                      {obj.entries.slice(0, 8).map((entry, eIdx) => (
                        <div
                          key={eIdx}
                          className="grid grid-cols-[auto_1fr] border-b last:border-b-0 border-amber-500/25"
                        >
                          <div className="px-2.5 py-1.5 font-mono text-xs text-blue-300 border-r border-amber-500/25 bg-black/30">
                            {entry.key}
                          </div>
                          <div className="px-3 py-1.5 flex items-center justify-center">
                            {renderCellContent(
                              entry.value,
                              `heap:${obj.id}:entry:${eIdx}`,
                              false
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : obj.attributes &&
                    Object.keys(obj.attributes).length > 0 ? (
                    <div className="border border-amber-500/40 rounded-lg overflow-hidden bg-[#161208] min-w-[140px]">
                      {Object.entries(obj.attributes).map(([attr, val]) => (
                        <div
                          key={attr}
                          className="grid grid-cols-[auto_1fr] border-b last:border-b-0 border-amber-500/25"
                        >
                          <div className="px-2.5 py-1.5 font-mono text-xs text-stone-300 border-r border-amber-500/25 bg-black/30">
                            {attr}
                          </div>
                          <div className="px-3 py-1.5 flex items-center justify-center">
                            {renderCellContent(
                              val,
                              `heap:${obj.id}:attr:${attr}`,
                              false
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="px-3 py-2 rounded-lg border border-amber-500/40 bg-[#161208] font-mono text-xs text-amber-200">
                      {obj.name ? `function ${obj.name}()` : obj.repr}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
