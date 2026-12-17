"""
Optional local FastAPI server for PyFlow Visual.
Provides POST /api/trace using tools/python_tracer.py so learners can also run
against full local CPython 3.x in addition to browser Pyodide.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

TOOLS_DIR = Path(__file__).resolve().parent.parent / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from python_tracer import DEFAULT_MAX_STEPS, trace_python_code  # noqa: E402

app = FastAPI(title="PyFlow Visual Tracer API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class TraceRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=25000)
    maxSteps: Optional[int] = Field(default=DEFAULT_MAX_STEPS, ge=1, le=2000)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "pythonVersion": sys.version.split()[0]}


@app.post("/api/trace")
def run_trace(req: TraceRequest) -> dict:
    return trace_python_code(req.code, max_steps=req.maxSteps or DEFAULT_MAX_STEPS)

