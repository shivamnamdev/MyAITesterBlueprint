# MyAITesterBlueprint - Master Projects Execution Guide

This document contains step-by-step instructions to set up, configure, and execute all projects in the **MyAITesterBlueprint** repository.

---

## 📌 Project 1: Local TestCase Generator (`Project1-LocalTestCaseGenerator`)

### Overview
A Node.js & Express application leveraging local LLMs (via Ollama & Llama 3.2) to generate standard test cases from user prompts and feature requirements.

### Prerequisites
* **Node.js**: v18.0+
* **Ollama**: Installed and running locally (`ollama serve`)
* **Model**: Llama 3.2 (`ollama pull llama3.2`)

### Execution Steps
```bash
# 1. Navigate to Project 1 directory
cd Project1-LocalTestCaseGenerator

# 2. Install Node.js dependencies (first time only)
npm install

# 3. Start the application server
npm start

# For development mode with auto-reload:
npm run dev
```
* **Access URL**: `http://localhost:3000`

---

## 📌 Project 2: Selenium to Playwright LLM Converter (`Project2-Selenium2PlaywrightLLM`)

### Overview
A Python CLI tool operating on the B.L.A.S.T. protocol to convert legacy Selenium Java Page Object Model (POM) scripts into modern Playwright TypeScript code using local LLM models.

### Prerequisites
* **Python**: v3.10+
* **Ollama**: Running locally with target code models installed (e.g. `codellama:latest` or `llama3.2`)

### Execution Steps
```bash
# 1. Navigate to Project 2 directory
cd Project2-Selenium2PlaywrightLLM

# 2. Ensure executable permissions for convert.sh script
chmod +x convert.sh

# 3. Execute conversion CLI runner
./convert.sh ATB4xSeleniumAdvanceFramework/src/main/java/com/thetestingacademy/pages/PageObjectModel/LoginPage_POM.java playwright_output codellama:latest
```
* **Converted Output Directory**: `Project2-Selenium2PlaywrightLLM/playwright_output`

---

## 📌 Project 3: Salesforce Enterprise Selenium Framework (`Project3-RICE_POT_PromptFramework`)

### Overview
An enterprise-grade Selenium WebDriver + Java + Maven + TestNG automation framework implementing Page Object Model with `PageFactory`, 100% XPath locators, and `WebDriverWait` synchronization for Salesforce Login UI testing.

### Prerequisites
* **Java JDK**: Version 17 or higher
* **Apache Maven**: Version 3.8+
* **Google Chrome**: Installed on host machine

### Execution Steps
```bash
# 1. Navigate to Project 3 directory
cd Project3-RICE_POT_PromptFramework

# 2. Ensure Maven and Java are in PATH (macOS Homebrew example)
export PATH=$PATH:/opt/homebrew/bin

# 3. Compile and execute TestNG test suite
mvn clean test
```
* **Test Reports**: Generated under `target/surefire-reports/index.html`

---

## 📌 Project 5: Chat-Driven Bug Report Generator (`Project5-CaludeCodeBugReport`)

### Overview
A Python Flask app with a chat UI. Describe a bug in plain language and a local LLM (Ollama) builds a structured, styled bug report live (summary, steps, expected/actual, severity, etc.). Export via Copy Markdown, Download HTML, or Print/PDF. Falls back to a simple rule-based extractor if Ollama is not running.

### Prerequisites
* **Python**: v3.9+
* **Ollama** (optional, recommended): running locally with `llama3.2` (`ollama pull llama3.2`). Override with `OLLAMA_MODEL` / `OLLAMA_URL`.

### Execution Steps
```bash
# 1. Navigate to Project 5 directory
cd Project5-CaludeCodeBugReport

# 2. Create virtualenv and install dependencies (first time only)
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt

# 3. (Optional) start Ollama in another terminal
ollama serve

# 4. Start the app
.venv/bin/python app.py
```
* **Access URL**: `http://localhost:5055` (change with `PORT=xxxx`)

---

## 📌 Project 6: Job Tracking Board Assistant & AI Matcher (`Project6-ResumeFix_LinkedinJob`)

### Overview
A B.L.A.S.T.-architected local Kanban board assistant to manage your end-to-end job hunting journey. Tracks daily job search & application quotas, features smart one-click auto-fill from unstructured text or live JD URLs (online scraping), provides local SQLite ACID persistence, and evaluates resume-to-JD fit with a 1-10 rating, prospect potential bar, matching strengths, gaps, and tailoring tips via local Ollama (with instant heuristic fallback).

### Prerequisites
* **Node.js**: v18.0+ (Node v26 recommended)
* **Ollama** (optional, recommended): running locally with `llama3.2` (`ollama serve`)

### Execution Steps
```bash
# 1. Navigate to Project 6 directory
cd Project6-ResumeFix_LinkedinJob

# 2. Launch using one-click startup script (handles dependencies & build automatically)
chmod +x start.sh
./start.sh

# Or start directly with npm:
npm start

# For development mode with hot reload:
npm run dev
```
* **Access URL**: `http://localhost:5095` (change with `PORT=xxxx`)

---

## 📌 Individual Project: Ultimate Prompt Generator (`Individual-Projects/Ultimate-Prompt-Generator`)

### Overview
A B.L.A.S.T.-architected Web application and deterministic compiler based on the 10 Prompt Engineering Principles and 17-Section Master Structure. Converts raw topics, domain goals, tech stacks, and constraints into production-ready, copy-ready Ultimate Master Prompts for ChatGPT, Claude, Gemini, or local models. Features one-click domain presets, section toggles, live markdown rendering, copy-to-clipboard, export to `.md` / `.txt`, and optional local Ollama integration.

### Prerequisites
* **Python**: v3.9+
* **Ollama** (optional): running locally with `llama3.2` (`ollama serve`)

### Execution Steps
```bash
# 1. Navigate to Ultimate Prompt Generator directory
cd Individual-Projects/Ultimate-Prompt-Generator

# 2. Launch using startup script (handles virtual environment automatically)
chmod +x start.sh
./start.sh

# Or start directly with Python:
.venv/bin/python app.py
```
* **Access URL**: `http://localhost:5056` (change with `PORT=xxxx`)

---

## 📌 Project 7: Test Plan & Test Case AI Agent (`Project7-TestPlan_AIAgent_JIRA`)

### Overview
A B.L.A.S.T.-architected QA automation web application with an interactive React frontend that connects to JIRA via API tokens configured directly in the UI. Ingests JIRA project requirements, Epics, Stories, and Bugs by Ticket ID (e.g. `PROJ-101`), parses Atlassian Document Format (ADF) descriptions and Acceptance Criteria, and supports **uploading supplemental requirement documents (Microsoft Word DOCX, PDF, Markdown, TXT, JSON, YAML)**. Follows a **Two-Stage Human-in-the-Loop Workflow**: Stage 1 generates the strategic Test Plan only for review and approval; once approved, Stage 2 unlocks to generate detailed, deterministic step-by-step Test Cases using selected LLMs (Anthropic Claude 3.7 / 3.5 Sonnet, Claude 3 Opus, Claude 3.5 Haiku, local offline Ollama models, or Gemini) at temperature 0.2. Features live UI test suite filtering, multi-format exports (two-sheet Excel `.xlsx`, RFC 4180 `.csv`, Markdown `.md`, Google Docs export, `.json`), and optional JIRA issue write-back.

### Prerequisites
* **Node.js**: v18.0+
* **JIRA Account**: Base URL, email, and Atlassian API Token
* **LLM Options**:
  * **Anthropic Claude**: API Key from Anthropic Console (`console.anthropic.com`) configured in the UI or `.env`
  * **Ollama (Optional for local offline use)**: Running locally (`ollama serve`) with any model (e.g. `llama3.2`, `codellama`)
  * **Google Gemini (Optional)**: `GEMINI_API_KEY` in `.env`

### Execution Steps
```bash
# 1. Navigate to Project 7 directory
cd Project7-TestPlan_AIAgent_JIRA

# 2. Launch using one-click startup script (handles build & dependencies automatically)
chmod +x start.sh
./start.sh

# Or start directly with npm:
npm start

# For development mode with client hot reload:
npm run dev
```
* **Access URL**: `http://localhost:5080` (or `http://localhost:5174` in Vite dev mode)

---

## 📌 Project: Mindset Builder Agent (`Individual-Projects/Mindset-Builder-Agent`)

### Overview
A B.L.A.S.T.-architected cognitive coaching web application and conversational agent designed to instill the deep mental models, intuition, and aptitude of ANY field or subject (e.g. QA Engineering, DevOps & SRE, Product Management, Cybersecurity, AI Prompt Engineering, Healthcare, etc.). Built on the premise that while mechanical skills are increasingly automated by AI, mindset drives over 70% of elite performance. Features a Gemini/ChatGPT-inspired web portal with an interactive HTML5 canvas rendering flowing neural network nodes and action potentials, industry certification syllabus deconstruction (e.g. ISTQB, DORA, CISSP), a Tri-Tier Analogy Engine (Easy, Medium, and Hard/Philosophical analogies with 1-to-1 cognitive mapping), a 5-chapter interactive curriculum with real-world scenario drills, continuous Socratic mentoring, and one-click Markdown Mindset Dossier export.

### Prerequisites
* **Python**: v3.9+
* **Dependencies**: Flask, Requests (included in `.venv`)
* **LLM Options**:
  * **Built-in Deterministic Engine**: 100% offline ready with pre-compiled cognitive models for major disciplines and algorithmic synthesis for arbitrary fields.
  * **Google Gemini (Optional)**: Set `GEMINI_API_KEY` in `.env`.
  * **Ollama (Optional for local offline inference)**: Set `OLLAMA_HOST` in `.env` (`http://localhost:11434`).

### Execution Steps
```bash
# 1. Navigate to Mindset Builder Agent directory
cd Individual-Projects/Mindset-Builder-Agent

# 2. Launch using one-click startup script (handles virtual environment automatically)
chmod +x start.sh
./start.sh

# Or start directly with Python:
.venv/bin/python app.py
```
* **Access URL**: `http://localhost:5095` (change with `PORT=xxxx`)

---

## 📌 Project 9: LinkedIn AI Content Studio (`Project9-ContentCreation-on-Linkedin`)

### Overview
A B.L.A.S.T.-architected LinkedIn AI Content Creation & Automation platform tailored to **Shivam Namdev**'s profile. Discovers live AI trends (HackerNews, HuggingFace Daily Papers, Dev.to, optional Tavily), generates posts rotating across 3 tones (`practical`, `storytelling`, `technical-yet-accessible`) and 2 pillars (**Architecture Breakdowns** & **Career Insights**), creates Nano Banana images & captioned MP4 videos, and enforces a strict **human-in-the-loop approval gate** before publishing via the LinkedIn API. Includes a full-CRUD Dashboard (`Content to be posted`, `Posted content`, `Failed content`, `Schedule & Trends`, `Settings`, plus **Paste / Create Post** with **Post Now** on demand) and cloud-ready alternate-day 09:00 AM scheduling.

### Prerequisites
* **Python**: v3.10+
* **Optional**: `ffmpeg` (for captioned MP4 video rendering)
* **Environment**: Copy `.env.example` to `.env` and configure `GEMINI_API_KEY`, `LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_PERSON_URN` (optional `GROQ_API_KEY`, `TAVILY_API_KEY`)

### Execution Steps
```bash
# 1. Navigate to Project 9 directory
cd Project9-ContentCreation-on-Linkedin

# 2. Verify environment & API handshakes
.venv/bin/python tools/verify_env.py

# 3. Start the Dashboard & Scheduler server
.venv/bin/uvicorn app:app --host 0.0.0.0 --port 8000

# 4. (Optional) Install local alternate-day 9:00 AM cron job
chmod +x scripts/install_local_cron.sh
./scripts/install_local_cron.sh
```
* **Access URL**: `http://localhost:8000`
* **Cloud Deployment**: Includes `Dockerfile` and `render.yaml` for Render/Railway/Fly.io deployment with `/api/cron/run`.

---

## 📌 Individual Project: PyFlow Visual — Python Execution Explorer (`Individual-Projects/UX-Learning Portal`)

### Overview
A B.L.A.S.T.-architected dark-mode Explorable Explanation web app for learning Python line-by-line. Features 8 interactive curriculum lessons (nested loops, complex branching, `break`/`continue`/`for...else`, recursion & call stack, closures, generators/`yield`, heap aliasing, and decorators) plus a Free-Form Sandbox where users can edit or paste any Python code mid-lesson. Supports dual runtimes: **100% in-browser Python via Pyodide Web Worker** (Vercel-ready) and an optional **local FastAPI + `sys.settrace` API**, with deterministic step-back/step-forward/play/scrub controls and `MAX_STEPS` infinite-loop protection.

### Prerequisites
* **Node.js**: v18.0+ (v26 verified)
* **Python** (optional, only for Local Python API mode or running tracer unit tests): v3.10+

### Execution Steps
```bash
# 1. Start the React frontend (Pyodide browser runtime works out of the box)
cd "Individual-Projects/UX-Learning Portal/frontend"
npm install
npm run dev

# 2. (Optional) Start the local FastAPI Python tracer backend on port 8000
cd "Individual-Projects/UX-Learning Portal"
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.server:app --reload --port 8000

# 3. Run Python tracer unit tests
python3 -m unittest discover -s "Individual-Projects/UX-Learning Portal/tools" -p "test_*.py" -v
```
* **Access URL**: `http://localhost:5173` (or `http://localhost:8000/api/health` for optional backend)

---

## 📌 Tool: Blueprint App Launcher Hub (`Blueprint-App-Launcher`)

### Overview
A B.L.A.S.T.-architected, zero-dependency Web Tool & Process Orchestrator that displays all `MyAITesterBlueprint` applications organized by folder-wise tabs (`All Apps`, `Main Projects`, `Individual Projects`, `CLI & Test Suites`). Each app in `Individual-Projects` is rendered in a distinct color, and every runnable web app is assigned a dedicated conflict-free port (`5101–5109` for Main Projects, `5201–5209` for Individual Projects, with automatic `5300+` fallback if a port is occupied externally). Supports one-click Start, Stop, Restart, Start All Web Apps, Stop All, and live log streaming.

### Prerequisites
* **Python**: v3.9+ (uses Python standard library only; no external `pip` packages required)
* **Project Dependencies**: Each target app uses its own pre-configured `.venv` or `node_modules`

### Execution Steps
```bash
# 1. Navigate to Blueprint App Launcher directory
cd Blueprint-App-Launcher

# 2. Launch using startup script (default port 5050)
chmod +x start.sh
./start.sh

# Or start directly with Python (override port via PORT=xxxx):
python3 app.py

# Optional CLI mode (list apps, check port availability, or start an app):
python3 tools/cli.py ports
python3 tools/cli.py list
```
* **Access URL**: `http://localhost:5050` (change with `PORT=xxxx`)

---

## 📌 Individual Project: Yearly Habit & Goal Command Center (`Individual-Projects/Yearly Habit and goal Planner`)

### Overview
A B.L.A.S.T.-architected interactive **Yearly Habit & Goal Planner** dashboard seeded from `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx` (`Dec 2025` – `Dec 2026` monthly habit/task trackers + `BONUS Goal Tracker`). Features an aggressive dark-obsidian/crimson/emerald theme, **Yearly Command Center** (KPI rings, monthly trend chart, 365-day heatmap, Top 10 consistent habits), **Monthly Arena** (interactive 31-day habit matrix with live streak & daily progress charts, plus week-filtered Daily Tasks & 1-click Rollover), **Goals War Room** (Areas of Life progress, goal cards with rewards, deadlines, and checkable steps), **Flow & Vault** (Conversational Quick-Command Bar with optional voice input, Daily Energy Check-In, Side Quests & 7-Day Sprints, Trophy & Medal Vault, and PWA installability), and optional Excel merge/JSON backup with local persistence in `data/planner_data.json`. Habits can be renamed and given a new monthly goal, and the layout adapts to tablet screens (SOP 15).

### Prerequisites
* **Python**: v3.9+ (uses Python standard library only; no external `pip` packages required)

### Execution Steps
```bash
# 1. Navigate to Yearly Habit and Goal Planner directory
cd "Individual-Projects/Yearly Habit and goal Planner"

# 2. (Optional) Re-parse Excel workbook into data/planner_data.json
#    Only runs if planner_data.json does not exist yet; it refuses to overwrite existing data.
#    To pull new items from Excel, use the sync button in the app (Merge New Items from Excel).
python3 tools/parse_workbook.py

# 3. Launch the interactive dashboard server (default port 8765)
chmod +x start.sh
./start.sh

# Or start directly with Python (override port via PORT=xxxx):
python3 tools/server.py
```
* **Access URL**: `http://127.0.0.1:8765` (change with `PORT=xxxx`)
* **Look**: floating glass with a sidebar everywhere (SOP `architecture/14d_app_look.md`); 🎨 changes the colour palette, and the Today layout (Focus is the default).
* **Tests**: from the project folder, `python3 -m unittest` (155 tests, ~50 s; the calendar tests need Node; uses temporary data, never your `planner_data.json`).
* **Cloud app (multi-user, Vercel + Google sign-in + Upstash Redis; SOP 08)**: `PLANNER_MODE=cloud` with `GOOGLE_CLIENT_ID`, `SESSION_SECRET` (32+ random characters) and `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (in `.env` or the environment) turns the same server into the login-protected multi-user app; without it everything above is unchanged. Optional `ALLOWED_EMAILS` makes it invite-only. Deploy (from the planner folder, with `VERCEL_TOKEN` exported from `.env`): `npx vercel deploy --yes` (add `--prod` for production). Project env vars are set once with `npx vercel env add <NAME> --environment production --value "$VALUE" --sensitive --yes`. Live site: https://habit-planner-amber.vercel.app. One-off import of your own data after you have signed in once on the site: `python3 tools/import_user_data.py you@gmail.com` (refuses if that planner already has data).
* **Goal mindmap (SOP 17)**: Goals tab → *Mindmap* → *Use the starter map*, then tap a branch to add goals. Tap a goal to add repeating habits and tasks (SOP 18). *Money* holds monthly income, expenditure and saving (SOP 19).
* **Install as an app (SOP 16)**: on the live site, Android/Chrome menu → *Install app*; iPhone/iPad Safari → Share → *Add to Home Screen*. Needs an internet connection (no offline mode).
* **New month**: use **Start <month>** on the Today banner or in the Week/Month month bar to create a month that is not in the Excel file.

---


### Tutorial video (Yearly Habit & Goal Planner, `tools/tutorial/`)
**Overview:** Regenerates the narrated walkthrough video from the real app using only fictional sample data (SOP `architecture/09_tutorial_video.md`).
**Prerequisites:** Python 3, Node 22+, Google Chrome, `ffmpeg`/`ffprobe`, macOS `say` voice (Samantha).
**Execution Steps:**
```bash
cd "Individual-Projects/Yearly Habit and goal Planner"
node tools/tutorial/make_tutorial.mjs        # ports 18990/18991 must be free
```
**Output:** `.tmp/tutorial/habit-planner-tutorial.mp4` and `captions.vtt` (gitignored).

### Device ingest (BYOD, Yearly Habit & Goal Planner)
**Overview:** A phone, watch or script pushes steps / sleep / heart rate into Today with a personal key (SOP `architecture/13_byod_device_ingest.md`). Keys are created in the app: Today → Device → *Connect a device*.
**Prerequisites:** the planner running (local `./start.sh`, port 8765, or the deployed app) and a key from the modal.
**Execution Steps:**
```bash
curl -X POST http://localhost:8765/api/ingest \
  -H "Authorization: Bearer nap_YOUR_KEY" -H "Content-Type: application/json" \
  -d '{"date":"2026-12-22","source":"my-phone","metrics":{"steps":8421,"sleep_h":7.2,"move_min":34}}'
```
**Notes:** metrics allowed: `steps, sleep_h, move_min, active_kcal, resting_hr, hrv_ms, weight_kg, mindful_min`. Local keys are stored (hashed) in `data/device_tokens.json` (gitignored).

## ⚙️ Maintainer Instructions for AI & Contributors

> [!IMPORTANT]
> Whenever a new project or module is added to `MyAITesterBlueprint`:
> 1. Update this `EXECUTION_STEPS.md` file with the project title, prerequisites, directory path, and exact shell execution commands.
> 2. Ensure all commands are verified and runnable from the repository root or project directory.
