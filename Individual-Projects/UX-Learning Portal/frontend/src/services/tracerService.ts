import type { ExecutionTrace, RuntimeMode } from "../types/trace";

const DEFAULT_BACKEND_URL = "http://localhost:8000";

let workerInstance: Worker | null = null;
let requestCounter = 0;

function getPyodideWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL("../workers/pyodideWorker.ts", import.meta.url),
      { type: "module" }
    );
  }
  return workerInstance;
}

function callWorker(payload: {
  type: "init" | "trace";
  code?: string;
  maxSteps?: number;
}): Promise<{ ready?: boolean; trace?: ExecutionTrace }> {
  return new Promise((resolve, reject) => {
    const worker = getPyodideWorker();
    const id = ++requestCounter;

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.id !== id) return;
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", handleError);
      if (event.data.ok) {
        resolve(event.data);
      } else {
        reject(new Error(event.data.error || "Pyodide worker error"));
      }
    };

    const handleError = (err: ErrorEvent) => {
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", handleError);
      reject(new Error(err.message || "Pyodide worker crashed"));
    };

    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", handleError);
    worker.postMessage({ id, ...payload });
  });
}

export async function warmUpPyodide(): Promise<void> {
  await callWorker({ type: "init" });
}

export async function executeAndTrace(
  code: string,
  runtime: RuntimeMode,
  maxSteps = 500
): Promise<ExecutionTrace> {
  if (runtime === "pyodide") {
    const res = await callWorker({ type: "trace", code, maxSteps });
    if (!res.trace) {
      throw new Error("Empty trace returned from Pyodide worker.");
    }
    return res.trace;
  }

  const response = await fetch(`${DEFAULT_BACKEND_URL}/api/trace`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, maxSteps }),
  });

  if (!response.ok) {
    throw new Error(
      `Local Python API error (${response.status}). Make sure backend/server.py is running on port 8000.`
    );
  }

  return (await response.json()) as ExecutionTrace;
}

