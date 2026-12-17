import { BookOpen, Code2, Sparkles, Layers } from "lucide-react";
import type { LessonCategory, LessonModule } from "../types/trace";

interface LessonSidebarProps {
  lessons: LessonModule[];
  selectedLessonId: string | null;
  isSandbox: boolean;
  onSelectLesson: (lesson: LessonModule) => void;
  onSelectSandbox: () => void;
}

const CATEGORIES: LessonCategory[] = [
  "Control Flow",
  "Functions & Stack",
  "Advanced Python",
];

const DIFFICULTY_STYLES: Record<LessonModule["difficulty"], string> = {
  Beginner: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Intermediate: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  Advanced: "bg-blue-500/15 text-blue-300 border-blue-500/30",
};

export function LessonSidebar({
  lessons,
  selectedLessonId,
  isSandbox,
  onSelectLesson,
  onSelectSandbox,
}: LessonSidebarProps) {
  return (
    <aside className="w-64 shrink-0 border-r border-white/10 bg-[#0a0a0a]/90 backdrop-blur-md flex flex-col h-full overflow-hidden">
      <div className="p-4 border-b border-white/10">
        <button
          onClick={onSelectSandbox}
          className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-left text-sm font-medium transition-all border ${
            isSandbox
              ? "bg-amber-500/15 border-amber-500/50 text-amber-200 shadow-sm shadow-amber-950/40"
              : "bg-white/[0.03] border-white/10 text-stone-300 hover:bg-white/[0.06] hover:border-white/20"
          }`}
        >
          <Code2 className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-white">
              Free-Form Sandbox
            </div>
            <div className="text-[11px] text-stone-400 truncate">
              Paste &amp; trace any Python code
            </div>
          </div>
          <Sparkles className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {CATEGORIES.map((category) => {
          const items = lessons.filter((l) => l.category === category);
          if (items.length === 0) return null;

          return (
            <div key={category} className="space-y-1.5">
              <div className="px-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                <Layers className="w-3 h-3 text-amber-500/80" />
                <span>{category}</span>
              </div>

              <div className="space-y-1">
                {items.map((lesson) => {
                  const active = !isSandbox && selectedLessonId === lesson.id;
                  return (
                    <button
                      key={lesson.id}
                      onClick={() => onSelectLesson(lesson)}
                      className={`w-full text-left px-3 py-2.5 rounded-2xl border transition-all ${
                        active
                          ? "bg-white/[0.05] border-amber-500/50 shadow-sm shadow-amber-950/30"
                          : "bg-transparent border-transparent hover:bg-white/[0.03] hover:border-white/10"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-xs font-medium leading-snug ${
                            active ? "text-amber-300" : "text-stone-200"
                          }`}
                        >
                          {lesson.title}
                        </span>
                        <span
                          className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-md border font-medium ${
                            DIFFICULTY_STYLES[lesson.difficulty]
                          }`}
                        >
                          {lesson.difficulty}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-stone-400 line-clamp-2 leading-relaxed">
                        {lesson.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-white/10 bg-[#0a0a0a] text-[11px] text-stone-400 flex items-center gap-2">
        <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>Edit any lesson mid-way &amp; re-trace</span>
      </div>
    </aside>
  );
}
