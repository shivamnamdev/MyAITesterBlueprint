# Findings — Visual Learning Apps & Python Execution Tracing

## 1. What the Reference Apps Are
Apps like `protocol-explorer-alpha.vercel.app`, `aiatlas.codefirsttech.ai`, `well-structured-queries.vercel.app`, `how-its-wired.vercel.app`, `spark-to-wheels.vercel.app`, and `electronics-101-six.vercel.app` follow the **Explorable Explanations** / **Interactive Visual Simulator** paradigm:
- **UX Pattern:** Split-pane / guided-lesson layout combining a structured curriculum sidebar, an interactive visual stage (2D SVG/Canvas or 3D Three.js), and deterministic step-by-step playback controls (`Play`, `Pause`, `Step Forward`, `Step Back`, `Reset`).
- **Common Tech Stack:** React / Next.js + Tailwind CSS + Lucide icons + Framer Motion (2D state diagrams) or React Three Fiber / Three.js (3D cutaways), typically deployed on Vercel.

## 2. Applying This to Python Line-by-Line Visualization
- **Core Mechanism:** Python's built-in `sys.settrace()` / `bdb` records every `line`, `call`, `return`, and `exception` event with local variables, call stack frames, heap object references, and `stdout` snapshots.
- **Execution Options (to be decided in Discovery):**
  1. **100% Client-Side (Pyodide / WebAssembly):** Runs real Python in the browser, zero backend needed, easy to deploy to Vercel.
  2. **Local Python Backend (FastAPI/Flask + `sys.settrace`):** Full CPython support, fast startup, great for local or server-hosted labs.
- **Target Complex Topics:** Nested loops, complex `if/elif/else` & short-circuiting, function call stack & recursion, closures/LEGB scope, list/dict comprehensions, generators (`yield`), and OOP/mutable references.

