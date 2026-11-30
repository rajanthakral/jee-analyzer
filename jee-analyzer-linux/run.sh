#!/usr/bin/env bash
# ==============================================================================
# JEE Test Analyzer Launcher for Linux (Ubuntu, Debian, Fedora, Arch, Mint, etc.)
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=================================================================="
echo " 🚀 JEE Test Analyzer — Daily Test Series & Syllabus Tracker"
echo "    Concept Suratgarh • Preloaded 58-Test DTS Series"
echo "=================================================================="

# Check Python 3
if ! command -v python3 &> /dev/null; then
    echo "❌ Error: Python 3 is not installed on your system."
    echo "   Please install it: sudo apt install python3"
    exit 1
fi

echo "✔ Python $(python3 --version | cut -d' ' -f2) ready."

# Launch directly with Python 3 (automatically uses built-in server or fastapi)
python3 run.py
