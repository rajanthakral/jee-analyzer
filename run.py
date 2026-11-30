import subprocess
import sys
import os
import time
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).parent.resolve()
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"

def main():
    print("=" * 60)
    print("🚀 Starting JEE Test Analyzer & Mistake Vault on Localhost...")
    print("=" * 60)
    
    # 1. Start FastAPI Backend on port 8000
    print("[1/2] Launching Backend Server on http://127.0.0.1:8000 ...")
    backend_cmd = [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"]
    backend_proc = subprocess.Popen(backend_cmd, cwd=str(BACKEND_DIR))
    
    # Wait a moment for backend to warm up
    time.sleep(2)
    
    # 2. Start Vite Frontend on port 5173
    print("[2/2] Launching Frontend Interface on http://localhost:5173 ...")
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    frontend_proc = subprocess.Popen([npm_cmd, "run", "dev"], cwd=str(FRONTEND_DIR))
    
    time.sleep(2)
    url = "http://localhost:5173"
    print(f"\n✨ App is live at: {url}")
    print("Press Ctrl+C in this terminal to stop both servers.")
    
    try:
        webbrowser.open(url)
        backend_proc.wait()
        frontend_proc.wait()
    except KeyboardInterrupt:
        print("\nStopping servers...")
        backend_proc.terminate()
        frontend_proc.terminate()
        print("Done!")

if __name__ == "__main__":
    main()
