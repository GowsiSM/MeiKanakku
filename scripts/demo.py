"""Seed and run the local API and Vite frontend for a live demo."""

from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
DATABASE = BACKEND / "data" / "demo.db"


def stop(process: subprocess.Popen | None) -> None:
    if process is None or process.poll() is not None:
        return
    try:
        if os.name == "nt":
            process.send_signal(signal.CTRL_BREAK_EVENT)
        else:
            process.terminate()
        process.wait(timeout=10)
    except (OSError, subprocess.TimeoutExpired):
        process.kill()
        process.wait()


def main() -> int:
    env = os.environ.copy()
    env["DATABASE_PATH"] = str(DATABASE)
    env.setdefault("TEACHER_PIN", "2468")
    env.setdefault("REPORT_SIGNING_SECRET", "demo-only-change-this-secret-before-deployment")
    subprocess.run([sys.executable, "seed_demo.py"], cwd=BACKEND, env=env, check=True)
    flags = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0
    backend = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=BACKEND, env=env, creationflags=flags,
    )
    frontend = None
    try:
        deadline = time.monotonic() + 40
        while time.monotonic() < deadline:
            if backend.poll() is not None:
                raise RuntimeError("Backend exited before becoming ready.")
            try:
                with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=1):
                    break
            except (urllib.error.URLError, TimeoutError):
                time.sleep(0.25)
        else:
            raise RuntimeError("Backend did not become ready within 40 seconds.")

        npm = shutil.which("npm")
        if not npm:
            raise RuntimeError("npm was not found; install Node.js and try again.")
        command = [npm, "run", "dev", "--", "--host", "127.0.0.1"]
        if os.name == "nt":
            command = [os.environ.get("ComSpec", "cmd.exe"), "/c", subprocess.list2cmdline(command)]
        frontend = subprocess.Popen(command, cwd=FRONTEND, env=env, creationflags=flags)
        print("Demo is running at http://127.0.0.1:5173 (teacher PIN: 2468 by default). Press Ctrl+C to stop.")
        webbrowser.open("http://127.0.0.1:5173")
        while backend.poll() is None and frontend.poll() is None:
            time.sleep(0.5)
        return 0
    except KeyboardInterrupt:
        return 0
    except (OSError, RuntimeError) as exc:
        print(f"Could not start demo: {exc}", file=sys.stderr)
        return 1
    finally:
        stop(frontend)
        stop(backend)


if __name__ == "__main__":
    raise SystemExit(main())
