# SOP 01: Port Allocation & Process Management

## Purpose
Ensure every application in `MyAITesterBlueprint` can be started, monitored, and stopped deterministically from a single hub without port collisions.

## Port Allocation Table
| App ID | Folder | Assigned Port | Override Mechanism |
|---|---|---|---|
| `hub` | `Blueprint-App-Launcher` | `5050` | `PORT=5050` |
| `project1` | `Project1-LocalTestCaseGenerator` | `5101` | `PORT=5101` |
| `project5` | `Project5-CaludeCodeBugReport` | `5105` | `PORT=5105` |
| `project6` | `Project6-ResumeFix_LinkedinJob` | `5106` | `PORT=5106` |
| `project7` | `Project7-TestPlan_AIAgent_JIRA` | `5107` | `PORT=5107` |
| `project9` | `Project9-ContentCreation-on-Linkedin` | `5109` | `uvicorn --port 5109` |
| `ind-prompt` | `Individual-Projects/Ultimate-Prompt-Generator` | `5201` | `app.run(port=5201, debug=False)` |
| `ind-mindset` | `Individual-Projects/Mindset-Builder-Agent` | `5202` | `PORT=5202` |
| `ind-pyflow` | `Individual-Projects/UX-Learning Portal` | `5203` | `vite --port 5203 --strictPort` |
| `ind-habit-planner` | `Individual-Projects/Yearly Habit and goal Planner` | `5204` | `PORT=5204` |

## Conflict Prevention Rules
1. Before spawning a web app, probe `127.0.0.1:<port>` with a TCP socket connect/bind check.
2. If the port is occupied by an external process and `auto_resolve_port` is enabled, scan `5300..5399` for the first free port and inject it into the command/env.
3. All child processes are started in their own POSIX session (`start_new_session=True`) so `os.killpg(pgid, SIGTERM)` cleanly terminates the entire tree (Node, Vite, Uvicorn, Flask).

