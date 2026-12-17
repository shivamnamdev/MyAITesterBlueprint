# Project Constitution — Blueprint App Launcher (`gemini.md`)

## 1. North Star
Provide a unified, conflict-free **Web Tool & Process Orchestrator** (`Blueprint-App-Launcher`) for all projects in `MyAITesterBlueprint`, organized into **folder-wise tabs**, where every runnable app is assigned a **unique dedicated port** (with live port-availability checks) and every app in `Individual-Projects` is rendered in a **distinct color**.

## 2. Architecture Invariants (B.L.A.S.T. + A.N.T.)
- **Layer 1 (`architecture/`)**: Technical SOPs defining port allocation, process lifecycle, and UI tab/color rules.
- **Layer 2 (`app.py`)**: Flask navigation & API server on port `5050` (configurable via `PORT`).
- **Layer 3 (`tools/`)**: Deterministic Python modules:
  - `tools/app_registry.py`: Canonical registry of all projects, folders, tabs, distinct colors, startup commands, and conflict-free ports.
  - `tools/process_manager.py`: Subprocess lifecycle manager using `os.setsid` / `os.killpg` for clean process-tree teardown, ring-buffered stdout/stderr logs, and TCP port conflict detection.

## 3. Data Schema (JSON Payloads)

### App Definition (`AppConfig`)
```json
{
  "id": "string",
  "name": "string",
  "folder": "string",
  "tab": "main | individual | cli",
  "kind": "web | cli | blueprint",
  "stack": "string",
  "description": "string",
  "port": 5101,
  "color": "#8b5cf6",
  "colorName": "Violet",
  "cwd": "relative/path",
  "command": ["arg1", "arg2"],
  "env": { "PORT": "5101" },
  "healthPath": "/"
}
```

### App Runtime Status (`AppStatus`)
```json
{
  "id": "string",
  "status": "stopped | running | completed | error | blueprint",
  "pid": 12345,
  "port": 5101,
  "portInUseExternal": false,
  "url": "http://localhost:5101",
  "startedAt": "ISO-8601 | null",
  "exitCode": null
}
```

## 4. Behavioral Rules
- Never assign duplicate ports across any two apps in `app_registry.py`.
- Always check TCP port availability before spawning; if an external process occupies the assigned port, either report `portInUseExternal` or allow auto-resolving to the next free port (`5300+`).
- Kill entire process groups (`os.killpg`) on Stop, Restart, or Hub shutdown so no orphan child processes remain.
- Every app under `Individual-Projects` MUST have a unique, high-contrast accent color (`color` hex + CSS theme variables).

