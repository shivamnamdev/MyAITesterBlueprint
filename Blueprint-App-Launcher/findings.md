# Findings — Workspace Discovery

1. **Port Conflicts in Existing Defaults**:
   - `Project6-ResumeFix_LinkedinJob` (`EXECUTION_STEPS.md` lists `5095`, `start.sh` defaults to `5070`) vs `Individual-Projects/Mindset-Builder-Agent` (`5095`).
   - `Project9-ContentCreation-on-Linkedin` (`8000`) vs `Individual-Projects/UX-Learning Portal` optional backend (`8000`).
   - **Resolution**: Assign dedicated non-overlapping ports `5101–5109` for Main Projects and `5201–5209` for Individual Projects, with Hub itself on `5050` (avoiding macOS AirPlay Receiver on `5000`).

2. **Individual Projects Discovered**:
   - `Individual-Projects/Ultimate-Prompt-Generator` (Flask, `.venv`, `debug=True` in `app.py` — launch with `FLASK_DEBUG=0` or direct `app.run(..., debug=False)` to avoid Werkzeug reloader fork).
   - `Individual-Projects/Mindset-Builder-Agent` (Flask, `.venv`, `PORT` env).
   - `Individual-Projects/UX-Learning Portal` (Vite React in `frontend/`, `node_modules` present; supports `--port <N> --strictPort`).
   - `Individual-Projects/JobPrep-Agent` (Contains `BLAST.md` blueprint only; no runnable code yet).

3. **Main Projects Discovered**:
   - `Project1-LocalTestCaseGenerator` (Node/Express, `node_modules` present, `PORT` env).
   - `Project2-Selenium2PlaywrightLLM` (Python CLI `convert.sh`).
   - `Project3-RICE_POT_PromptFramework` (Java/Maven/TestNG `mvn test`).
   - `Project5-CaludeCodeBugReport` (Flask, `.venv`, `PORT` env).
   - `Project6-ResumeFix_LinkedinJob` (Node/Express + built `dist/`, `node_modules` present, `PORT` env).
   - `Project7-TestPlan_AIAgent_JIRA` (Node/Express + built `dist/`, `node_modules` present, `PORT` env).
   - `Project9-ContentCreation-on-Linkedin` (FastAPI/uvicorn, `.venv`, `--port <N>`).

