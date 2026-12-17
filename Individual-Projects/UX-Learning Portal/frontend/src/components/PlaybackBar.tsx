import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";

interface PlaybackBarProps {
  currentIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  speed: number;
  onStepTo: (index: number) => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: number) => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export function PlaybackBar({
  currentIndex,
  totalSteps,
  isPlaying,
  speed,
  onStepTo,
  onTogglePlay,
  onChangeSpeed,
}: PlaybackBarProps) {
  const disabled = totalSteps === 0;
  const maxIndex = Math.max(0, totalSteps - 1);

  return (
    <footer className="relative z-10 h-14 shrink-0 border-t border-white/10 bg-[#0a0a0a]/90 backdrop-blur-md px-4 flex items-center justify-between gap-4">
      {/* Transport Buttons */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onStepTo(0)}
          disabled={disabled || currentIndex === 0}
          title="First step"
          className="p-2 rounded-lg text-stone-300 hover:bg-white/10 disabled:opacity-35 transition-colors"
        >
          <SkipBack className="w-4 h-4" />
        </button>

        <button
          onClick={() => onStepTo(Math.max(0, currentIndex - 1))}
          disabled={disabled || currentIndex === 0}
          title="Step Back (Left Arrow)"
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 disabled:opacity-35 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </button>

        <button
          onClick={onTogglePlay}
          disabled={disabled}
          title="Play / Pause (Space)"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-black transition-colors shadow-sm shadow-amber-500/20"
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
          title="Step Forward (Right Arrow)"
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 disabled:opacity-35 transition-colors"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>

        <button
          onClick={() => onStepTo(maxIndex)}
          disabled={disabled || currentIndex >= maxIndex}
          title="Last step"
          className="p-2 rounded-lg text-stone-300 hover:bg-white/10 disabled:opacity-35 transition-colors"
        >
          <SkipForward className="w-4 h-4" />
        </button>
      </div>

      {/* Timeline Scrubber */}
      <div className="flex-1 flex items-center gap-3 max-w-2xl">
        <span className="text-xs font-mono text-stone-400 w-24 text-right shrink-0">
          {totalSteps > 0 ? `Step ${currentIndex + 1} / ${totalSteps}` : "Step 0 / 0"}
        </span>
        <input
          type="range"
          min={0}
          max={maxIndex}
          value={currentIndex}
          disabled={disabled}
          onChange={(e) => onStepTo(Number(e.target.value))}
          className="w-full accent-amber-400 cursor-pointer disabled:opacity-35"
        />
      </div>

      {/* Speed Selector */}
      <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-lg border border-white/10">
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => onChangeSpeed(s)}
            className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
              speed === s
                ? "bg-amber-500/20 text-amber-300 font-semibold"
                : "text-stone-400 hover:text-white"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </footer>
  );
}
