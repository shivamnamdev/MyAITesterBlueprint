"""Canonical registry of all folder-wise apps in MyAITesterBlueprint."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

REPO_ROOT = Path(__file__).resolve().parent.parent.parent


@dataclass(frozen=True)
class AppSpec:
    id: str
    name: str
    folder: str
    tab: str  # "main" | "individual"
    kind: str  # "web" | "cli" | "blueprint"
    stack: str
    description: str
    port: Optional[int]
    color: str
    color_name: str
    cwd: str  # relative to REPO_ROOT
    command: List[str] = field(default_factory=list)
    env: Dict[str, str] = field(default_factory=dict)
    port_arg_style: str = "env"  # "env" | "uvicorn" | "vite" | "flask_noreload" | "none"

    def to_dict(self) -> Dict[str, object]:
        return {
            "id": self.id,
            "name": self.name,
            "folder": self.folder,
            "tab": self.tab,
            "kind": self.kind,
            "stack": self.stack,
            "description": self.description,
            "port": self.port,
            "color": self.color,
            "colorName": self.color_name,
            "cwd": self.cwd,
            "absPath": str(REPO_ROOT / self.cwd),
        }


APPS: List[AppSpec] = [
    # ------------------------------------------------------------------
    # MAIN PROJECTS (Project1 .. Project9)
    # ------------------------------------------------------------------
    AppSpec(
        id="project1-testcase-gen",
        name="Local TestCase Generator",
        folder="Project1-LocalTestCaseGenerator",
        tab="main",
        kind="web",
        stack="Node.js • Express • Ollama",
        description="Generates structured test cases from prompts & requirements using local Ollama (llama3.2).",
        port=5101,
        color="#3b82f6",
        color_name="Blue",
        cwd="Project1-LocalTestCaseGenerator",
        command=["node", "src/server.js"],
        port_arg_style="env",
    ),
    AppSpec(
        id="project2-selenium2playwright",
        name="Selenium2Playwright LLM",
        folder="Project2-Selenium2PlaywrightLLM",
        tab="main",
        kind="cli",
        stack="Python CLI • Ollama",
        description="Converts legacy Selenium Java POM scripts into Playwright TypeScript via local LLM.",
        port=None,
        color="#6366f1",
        color_name="Indigo",
        cwd="Project2-Selenium2PlaywrightLLM",
        command=[
            "bash",
            "./convert.sh",
            "ATB4xSeleniumAdvanceFramework/src/main/java/com/thetestingacademy/pages/PageObjectModel/LoginPage_POM.java",
            "playwright_output",
            "codellama:latest",
        ],
        port_arg_style="none",
    ),
    AppSpec(
        id="project3-rice-pot",
        name="Salesforce Selenium Framework",
        folder="Project3-RICE_POT_PromptFramework",
        tab="main",
        kind="cli",
        stack="Java 17 • Maven • TestNG",
        description="Enterprise Selenium WebDriver + TestNG framework for Salesforce Login UI testing.",
        port=None,
        color="#0ea5e9",
        color_name="Sky",
        cwd="Project3-RICE_POT_PromptFramework",
        command=["mvn", "clean", "test"],
        port_arg_style="none",
    ),
    AppSpec(
        id="project5-bug-report",
        name="Chat Bug Report Generator",
        folder="Project5-CaludeCodeBugReport",
        tab="main",
        kind="web",
        stack="Python • Flask • Ollama",
        description="Chat-driven structured bug report builder with Markdown/HTML/PDF export & offline fallback.",
        port=5105,
        color="#14b8a6",
        color_name="Teal",
        cwd="Project5-CaludeCodeBugReport",
        command=[".venv/bin/python", "app.py"],
        port_arg_style="env",
    ),
    AppSpec(
        id="project6-job-board",
        name="Job Tracking Board & AI Matcher",
        folder="Project6-ResumeFix_LinkedinJob",
        tab="main",
        kind="web",
        stack="Node.js • React • SQLite",
        description="Local Kanban job tracker with JD scraping, SQLite persistence, and resume-to-JD fit scoring.",
        port=5106,
        color="#22c55e",
        color_name="Green",
        cwd="Project6-ResumeFix_LinkedinJob",
        command=["node", "server/server.js"],
        port_arg_style="env",
    ),
    AppSpec(
        id="project7-jira-testplan",
        name="Test Plan & Case AI Agent (JIRA)",
        folder="Project7-TestPlan_AIAgent_JIRA",
        tab="main",
        kind="web",
        stack="Node.js • React • Claude/Gemini/Ollama",
        description="Two-stage HITL QA agent ingesting JIRA tickets & docs to produce Test Plans and Test Cases.",
        port=5107,
        color="#06b6d4",
        color_name="Cyan",
        cwd="Project7-TestPlan_AIAgent_JIRA",
        command=["node", "server/index.js"],
        port_arg_style="env",
    ),
    AppSpec(
        id="project9-linkedin-studio",
        name="LinkedIn AI Content Studio",
        folder="Project9-ContentCreation-on-Linkedin",
        tab="main",
        kind="web",
        stack="Python • FastAPI • Uvicorn",
        description="Automated LinkedIn content discovery, post/video generation, HITL approval, and scheduling.",
        port=5109,
        color="#2563eb",
        color_name="Royal Blue",
        cwd="Project9-ContentCreation-on-Linkedin",
        command=[".venv/bin/uvicorn", "app:app", "--host", "127.0.0.1"],
        port_arg_style="uvicorn",
    ),

    # ------------------------------------------------------------------
    # INDIVIDUAL PROJECTS (Each app MUST have a distinct color!)
    # ------------------------------------------------------------------
    AppSpec(
        id="ind-ultimate-prompt",
        name="Ultimate Prompt Generator",
        folder="Individual-Projects/Ultimate-Prompt-Generator",
        tab="individual",
        kind="web",
        stack="Python • Flask • Ollama",
        description="17-section deterministic prompt compiler with domain presets, toggles, and Markdown export.",
        port=5201,
        color="#8b5cf6",  # Distinct Violet
        color_name="Violet",
        cwd="Individual-Projects/Ultimate-Prompt-Generator",
        command=[".venv/bin/python", "-c"],
        port_arg_style="flask_noreload",
    ),
    AppSpec(
        id="ind-mindset-builder",
        name="Mindset Builder Agent",
        folder="Individual-Projects/Mindset-Builder-Agent",
        tab="individual",
        kind="web",
        stack="Python • Flask • Gemini/Ollama",
        description="Cognitive coaching portal with Tri-Tier Analogy Engine, 5-chapter drills, and Socratic mentoring.",
        port=5202,
        color="#10b981",  # Distinct Emerald
        color_name="Emerald",
        cwd="Individual-Projects/Mindset-Builder-Agent",
        command=[".venv/bin/python", "app.py"],
        port_arg_style="env",
    ),
    AppSpec(
        id="ind-pyflow-visual",
        name="PyFlow Visual (UX-Learning Portal)",
        folder="Individual-Projects/UX-Learning Portal",
        tab="individual",
        kind="web",
        stack="React 19 • Vite • Pyodide",
        description="Interactive line-by-line Python execution visualizer with 8 curriculum lessons & live sandbox.",
        port=5203,
        color="#f59e0b",  # Distinct Amber
        color_name="Amber",
        cwd="Individual-Projects/UX-Learning Portal/frontend",
        command=["npm", "run", "dev", "--", "--strictPort"],
        port_arg_style="vite",
    ),
    AppSpec(
        id="ind-habit-planner",
        name="Yearly Habit & Goal Command Center",
        folder="Individual-Projects/Yearly Habit and goal Planner",
        tab="individual",
        kind="web",
        stack="Python • Zero-Dep HTTP • JSON/XLSX",
        description="Interactive Yearly Command Center, 31-day Monthly Arena, 365-day heatmap, and Goals War Room seeded from Excel.",
        port=5204,
        color="#38bdf8",  # Distinct Sky Cyan
        color_name="Sky Cyan",
        cwd="Individual-Projects/Yearly Habit and goal Planner",
        command=["python3", "tools/server.py"],
        port_arg_style="env",
    ),
    AppSpec(
        id="ind-jobprep-agent",
        name="JobPrep Agent",
        folder="Individual-Projects/JobPrep-Agent",
        tab="individual",
        kind="blueprint",
        stack="B.L.A.S.T. Blueprint",
        description="Blueprint specification (BLAST.md) initialized; awaiting Phase 1 implementation.",
        port=None,
        color="#f43f5e",  # Distinct Rose
        color_name="Rose",
        cwd="Individual-Projects/JobPrep-Agent",
        command=[],
        port_arg_style="none",
    ),
]

APP_BY_ID: Dict[str, AppSpec] = {app.id: app for app in APPS}


def validate_registry() -> None:
    """Ensure all assigned ports are unique and no two Individual-Projects share a color."""
    ports = [app.port for app in APPS if app.port is not None]
    if len(ports) != len(set(ports)):
        raise ValueError(f"Duplicate ports detected in app registry: {ports}")

    ind_colors = [app.color.lower() for app in APPS if app.tab == "individual"]
    if len(ind_colors) != len(set(ind_colors)):
        raise ValueError(f"Duplicate colors detected in Individual-Projects: {ind_colors}")


validate_registry()

