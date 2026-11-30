#!/usr/bin/env python3
"""
JEE Test Analyzer & Mistake Notebook — Linux & Cross-Platform Launcher
Concept Suratgarh • Class 12 JEE Preparation
Runs out-of-the-box with Pure Python 3 (Zero pip or external packages needed!)
"""

import sys
import os
import time
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).parent.resolve()
BACKEND_DIR = ROOT_DIR / "backend"

# Ensure backend directory is in sys.path
sys.path.insert(0, str(ROOT_DIR))
sys.path.insert(0, str(BACKEND_DIR))

def main():
    print("=" * 65)
    print("🚀 JEE Test Analyzer — Daily Test Series & Syllabus Tracker")
    print("   Concept Suratgarh • 58-Test Schedule • 3-Column Study Planner")
    print("=" * 65)

    port = 8000
    host = "127.0.0.1"
    url = f"http://{host}:{port}"

    print(f"✨ Running in Zero-Dependency Pure Python Mode (No pip needed!)")
    print(f"🌐 Server URL: {url}")

    # Delayed browser opener
    def open_browser():
        time.sleep(1.2)
        print(f"🌐 Attempting to open {url} in your browser...")
        try:
            # Silence noisy OS-level stderr on minimal Linux / Chrome Remote Desktop
            devnull = os.open(os.devnull, os.O_WRONLY)
            old_stderr = os.dup(2)
            os.dup2(devnull, 2)
            webbrowser.open(url)
            os.dup2(old_stderr, 2)
            os.close(devnull)
            os.close(old_stderr)
        except Exception:
            pass
        print(f"💡 NOTE: If browser didn't pop up automatically, just open Chrome/Firefox and visit:\n   👉 {url}\n")

    import threading
    t = threading.Thread(target=open_browser)
    t.daemon = True
    t.start()

    print("\n🟢 Analyzer is running! Press Ctrl+C in this terminal to stop.")
    print("-" * 65)

    import server
    server.run_server(host=host, port=port)

if __name__ == "__main__":
    main()
