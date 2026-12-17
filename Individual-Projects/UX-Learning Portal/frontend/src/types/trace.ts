export type EncodedValue =
  | {
      kind: "primitive";
      type: string;
      repr: string;
    }
  | {
      kind: "ref";
      id: string;
    };

export interface DictEntry {
  key: string;
  value: EncodedValue;
}

export interface HeapObject {
  id: string;
  type: string;
  repr: string;
  items?: EncodedValue[];
  entries?: DictEntry[];
  attributes?: Record<string, EncodedValue>;
  name?: string;
  truncatedCount?: number;
}

export interface StackFrame {
  frameId: string;
  funcName: string;
  line: number;
  locals: Record<string, EncodedValue>;
}

export type TraceEvent = "line" | "call" | "return" | "exception";

export interface TraceStep {
  stepIndex: number;
  line: number;
  nextLine: number | null;
  event: TraceEvent;
  funcName: string;
  explanation: string;
  stdout: string;
  callStack: StackFrame[];
  heap: Record<string, HeapObject>;
  returnValue?: string;
}

export interface TraceError {
  type: string;
  message: string;
  line: number;
}

export interface ExecutionTrace {
  status: "ok" | "error" | "truncated";
  error: TraceError | null;
  truncated: boolean;
  maxSteps: number;
  totalSteps: number;
  steps: TraceStep[];
}

export type RuntimeMode = "pyodide" | "backend";

export type LessonCategory =
  | "Control Flow"
  | "Functions & Stack"
  | "Advanced Python";

export interface LessonModule {
  id: string;
  title: string;
  category: LessonCategory;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  description: string;
  watchFor: string;
  concepts: string[];
  starterCode: string;
}

