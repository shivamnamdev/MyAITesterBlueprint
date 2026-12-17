/* eslint-disable no-restricted-globals */

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/";

const TRACER_BOOTSTRAP_PYTHON = `
import io
import json
import sys
import traceback
from contextlib import redirect_stdout

DEFAULT_MAX_STEPS = 500
MAX_ALLOWED_STEPS = 2000
MAX_REPR_LEN = 120
MAX_COLLECTION_ITEMS = 30

class StepLimitExceeded(Exception):
    pass

def _safe_repr(val):
    try:
        r = repr(val)
    except Exception:
        r = f"<{type(val).__name__}>"
    if len(r) > MAX_REPR_LEN:
        return r[:MAX_REPR_LEN - 3] + "..."
    return r

def _is_primitive(val):
    return val is None or isinstance(val, (bool, int, float, str, bytes))

class _HeapSerializer:
    def __init__(self):
        self.heap = {}
        self._id_map = {}
        self._counter = 0

    def encode(self, val, depth=0):
        if _is_primitive(val):
            return {
                "kind": "primitive",
                "type": type(val).__name__,
                "repr": _safe_repr(val),
            }
        py_id = id(val)
        if py_id in self._id_map:
            return {"kind": "ref", "id": self._id_map[py_id]}
        self._counter += 1
        obj_id = f"obj_{self._counter}"
        self._id_map[py_id] = obj_id
        type_name = type(val).__name__
        entry = {
            "id": obj_id,
            "type": type_name,
            "repr": _safe_repr(val),
        }
        self.heap[obj_id] = entry
        if depth >= 4:
            return {"kind": "ref", "id": obj_id}
        if isinstance(val, (list, tuple, set, frozenset)):
            items = list(val)[:MAX_COLLECTION_ITEMS]
            entry["items"] = [self.encode(item, depth + 1) for item in items]
            if len(val) > MAX_COLLECTION_ITEMS:
                entry["truncatedCount"] = len(val) - MAX_COLLECTION_ITEMS
        elif isinstance(val, dict):
            pairs = []
            for idx, (k, v) in enumerate(val.items()):
                if idx >= MAX_COLLECTION_ITEMS:
                    entry["truncatedCount"] = len(val) - MAX_COLLECTION_ITEMS
                    break
                pairs.append({"key": _safe_repr(k), "value": self.encode(v, depth + 1)})
            entry["entries"] = pairs
        elif callable(val):
            entry["name"] = getattr(val, "__name__", type_name)
        elif hasattr(val, "__dict__"):
            attrs = {}
            for k, v in list(vars(val).items())[:MAX_COLLECTION_ITEMS]:
                if not str(k).startswith("__"):
                    attrs[str(k)] = self.encode(v, depth + 1)
            entry["attributes"] = attrs
        return {"kind": "ref", "id": obj_id}

def _filter_locals(raw_locals):
    filtered = {}
    for k, v in raw_locals.items():
        if k.startswith("__") and k.endswith("__"):
            continue
        filtered[k] = v
    return filtered

def _build_explanation(event, func_name, line_no, source_lines, return_val=None):
    code_line = source_lines[line_no - 1].strip() if 1 <= line_no <= len(source_lines) else ""
    scope = "global scope" if func_name == "<module>" else f"function \`{func_name}()\`"
    if event == "call":
        return f"Entering {scope} at line {line_no}."
    if event == "return":
        if func_name == "<module>":
            return f"Finished executing module at line {line_no}."
        return f"Returning {_safe_repr(return_val)} from \`{func_name}()\`."
    if event == "exception":
        return f"Exception raised in {scope} on line {line_no}: \`{code_line}\`"
    if code_line.startswith("for ") or code_line.startswith("while "):
        return f"Evaluating loop header on line {line_no}: \`{code_line}\`"
    if code_line.startswith(("if ", "elif ", "else:")):
        return f"Evaluating branch condition on line {line_no}: \`{code_line}\`"
    if code_line.startswith("return "):
        return f"Evaluating return statement on line {line_no}: \`{code_line}\`"
    if code_line.startswith("def "):
        return f"Defining function on line {line_no}: \`{code_line}\`"
    if code_line.startswith("class "):
        return f"Defining class on line {line_no}: \`{code_line}\`"
    return f"Executing line {line_no} in {scope}: \`{code_line}\`"

def trace_python_code(code, max_steps=DEFAULT_MAX_STEPS):
    clamped_max = max(1, min(int(max_steps), MAX_ALLOWED_STEPS))
    source_lines = code.splitlines()
    steps = []
    stdout_buf = io.StringIO()
    virtual_filename = "<user_code>"
    error_info = None
    truncated = False

    def _collect_stack(frame):
        frames = []
        curr = frame
        while curr is not None:
            if curr.f_code.co_filename == virtual_filename:
                frames.append(curr)
            curr = curr.f_back
        frames.reverse()
        serializer = _HeapSerializer()
        serialized_frames = []
        for idx, f in enumerate(frames):
            raw_locals = _filter_locals(dict(f.f_locals))
            encoded_locals = {name: serializer.encode(val) for name, val in raw_locals.items()}
            serialized_frames.append({
                "frameId": f"f{idx}",
                "funcName": f.f_code.co_name,
                "line": f.f_lineno,
                "locals": encoded_locals,
            })
        return serialized_frames, serializer.heap

    def _trace_fn(frame, event, arg):
        nonlocal truncated
        if frame.f_code.co_filename != virtual_filename:
            return None
        if event not in ("line", "call", "return", "exception"):
            return _trace_fn
        if len(steps) >= clamped_max:
            truncated = True
            raise StepLimitExceeded()
        call_stack, heap = _collect_stack(frame)
        func_name = frame.f_code.co_name
        line_no = frame.f_lineno
        if steps:
            steps[-1]["nextLine"] = line_no
        step_data = {
            "stepIndex": len(steps),
            "line": line_no,
            "nextLine": None,
            "event": event,
            "funcName": func_name,
            "explanation": _build_explanation(
                event,
                func_name,
                line_no,
                source_lines,
                return_val=arg if event == "return" else None,
            ),
            "stdout": stdout_buf.getvalue(),
            "callStack": call_stack,
            "heap": heap,
        }
        if event == "return" and func_name != "<module>":
            step_data["returnValue"] = _safe_repr(arg)
        steps.append(step_data)
        return _trace_fn

    try:
        compiled = compile(code, virtual_filename, "exec")
    except SyntaxError as exc:
        return json.dumps({
            "status": "error",
            "error": {
                "type": "SyntaxError",
                "message": exc.msg or str(exc),
                "line": exc.lineno or 1,
            },
            "truncated": False,
            "maxSteps": clamped_max,
            "totalSteps": 0,
            "steps": [],
        })

    exec_globals = {"__name__": "__main__"}
    old_trace = sys.gettrace()
    try:
        with redirect_stdout(stdout_buf):
            sys.settrace(_trace_fn)
            exec(compiled, exec_globals, exec_globals)
    except StepLimitExceeded:
        truncated = True
    except Exception as exc:
        tb = traceback.extract_tb(exc.__traceback__)
        err_line = 1
        for entry in reversed(tb):
            if entry.filename == virtual_filename:
                err_line = entry.lineno or 1
                break
        error_info = {
            "type": type(exc).__name__,
            "message": str(exc),
            "line": err_line,
        }
    finally:
        sys.settrace(old_trace)

    status = "ok"
    if error_info is not None:
        status = "error"
    elif truncated:
        status = "truncated"

    return json.dumps({
        "status": status,
        "error": error_info,
        "truncated": truncated,
        "maxSteps": clamped_max,
        "totalSteps": len(steps),
        "steps": steps,
    })
`;

interface PyodideInterface {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, value: unknown) => void;
  };
}

let pyodidePromise: Promise<PyodideInterface> | null = null;

async function ensurePyodide(): Promise<PyodideInterface> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      const pyodideModule = await import(
        /* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`
      );
      const pyodide: PyodideInterface = await pyodideModule.loadPyodide({
        indexURL: PYODIDE_INDEX_URL,
      });
      await pyodide.runPythonAsync(TRACER_BOOTSTRAP_PYTHON);
      return pyodide;
    })();
  }
  return pyodidePromise;
}

self.onmessage = async (event: MessageEvent) => {
  const { id, type, code, maxSteps } = event.data as {
    id: number;
    type: "init" | "trace";
    code?: string;
    maxSteps?: number;
  };

  try {
    const pyodide = await ensurePyodide();
    if (type === "init") {
      self.postMessage({ id, ok: true, ready: true });
      return;
    }

    pyodide.globals.set("__pyflow_user_code__", code ?? "");
    pyodide.globals.set("__pyflow_max_steps__", maxSteps ?? 500);
    const jsonResult = (await pyodide.runPythonAsync(
      "trace_python_code(__pyflow_user_code__, __pyflow_max_steps__)"
    )) as string;

    self.postMessage({ id, ok: true, trace: JSON.parse(jsonResult) });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};

