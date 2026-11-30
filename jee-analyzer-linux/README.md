# 🚀 JEE Test Analyzer & Syllabus Tracker (Linux Edition)
> **Designed for Concept Suratgarh Students • Class 12 JEE Preparation**

A standalone, preloaded test analyzer, mistake notebook, and syllabus tracker that runs out-of-the-box on ANY Linux system (Ubuntu, Debian, Fedora, Arch, Manjaro, Mint, etc.).

---

## ⚡ 1-Command Quick Start

```bash
python3 run.py
```
*(Or: `chmod +x run.sh && ./run.sh`)*

Your browser will automatically open:
👉 **`http://localhost:8000`**

> **Note:** Zero external dependencies or `pip` required! Runs natively on Python 3 standard library.

---

## 📦 What's Preloaded Inside?

| Feature | Details |
| :--- | :--- |
| **58-Test Syllabus Schedule** | Official Concept Suratgarh DTS schedule (16 Nov 2026 to 16 Jan 2027) with searchable topics for Physics, Chemistry, and Maths. |
| **Clean Tests Table** | All 58 tests ready to edit: click **"Edit Marks"** to mark **🔴 Absent**, **🟢 Present**, or enter marks. |
| **3-Column Study To-Do Tracker** | Dedicated columns for ⚛️ **Physics**, 🧪 **Chemistry**, and 📐 **Mathematics** with checkboxes and inline editing. |
| **Teachmint Sync** | 1-Click extraction to log in to your Teachmint account and sync your genuine test results and mistakes. |
| **Official PDF** | `DTS_TEST_SERIES_SYLLABUS.pdf` bundled inside the package. |

---

## 🔑 How to Sync with Your Teachmint Account

1. Open your browser to **`http://localhost:8000`** and click **"⚡ SYNC PORTAL DATA"** in the top right.
2. Click **"Open Teachmint Portal ↗"** to log in to Teachmint with your phone number & OTP.
3. Once on your test report (e.g. `DTS - 5 Report`), use either:
   - **Bookmarklet**: Drag the `⭐ Sync to Analyzer` button to your bookmarks bar, then click it on Teachmint.
   - **Console (F12)**: Press `F12` on Teachmint, go to Console, and paste:
     ```javascript
     fetch('http://localhost:8000/teachmint_extractor.js').then(r=>r.text()).then(eval)
     ```
4. All your personal marks (Physics, Chemistry, Maths), wrong questions, and accuracy will instantly populate into your analyzer!
