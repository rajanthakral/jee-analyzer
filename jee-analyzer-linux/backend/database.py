import sqlite3
import json
import os
from pathlib import Path
from datetime import datetime

DB_PATH = Path(__file__).parent / "jee_tracker.db"
UPLOAD_DIR = Path(__file__).parent / "uploads" / "questions"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    
    # Tests table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS tests (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        date TEXT,
        max_marks INTEGER DEFAULT 180,
        marks_obtained REAL DEFAULT 0,
        topper_marks REAL DEFAULT 154,
        your_time TEXT DEFAULT '01:29:49',
        topper_time TEXT DEFAULT '01:23:01',
        physics_marks REAL DEFAULT 0,
        chemistry_marks REAL DEFAULT 0,
        maths_marks REAL DEFAULT 0,
        total_questions INTEGER DEFAULT 45,
        correct_count INTEGER DEFAULT 0,
        wrong_count INTEGER DEFAULT 0,
        unattempted_count INTEGER DEFAULT 0,
        accuracy REAL DEFAULT 0,
        status TEXT DEFAULT 'Completed'
    )
    """)
    
    # Questions table (Mistakes, Unattempted, and Correct)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        test_id TEXT NOT NULL,
        test_title TEXT NOT NULL,
        item_type TEXT DEFAULT 'wrong', -- 'wrong', 'unattempted', 'correct'
        subject TEXT NOT NULL,          -- 'Physics', 'Chemistry', 'Mathematics'
        section TEXT DEFAULT 'Section 1',
        question_number INTEGER NOT NULL,
        question_text TEXT,
        options_json TEXT,              -- JSON array of options: [{"key":"A","text":"..."},...]
        given_answer TEXT,              -- e.g. "A"
        correct_answer TEXT,            -- e.g. "C"
        explanation TEXT,
        chapter TEXT,
        mistake_reason TEXT DEFAULT 'Conceptual Gap',
        difficulty TEXT DEFAULT 'Medium', -- 'Easy', 'Medium', 'Tough'
        time_spent TEXT DEFAULT '1m 45s',
        diagram_svg TEXT,
        screenshot_url TEXT,
        status TEXT DEFAULT 'to_solve',  -- 'to_solve', 'attempted', 'mastered'
        notes TEXT DEFAULT '',
        created_at TEXT,
        FOREIGN KEY (test_id) REFERENCES tests (id)
    )
    """)

    # 3-Column Subject-Wise To-Do List Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        subject TEXT NOT NULL,          -- 'Physics', 'Chemistry', 'Mathematics'
        text TEXT NOT NULL,
        completed INTEGER DEFAULT 0,    -- 0 = pending, 1 = completed
        priority TEXT DEFAULT 'Medium', -- 'High', 'Medium', 'Low'
        category TEXT DEFAULT 'Practice', -- 'Theory', 'Practice', 'Revision', 'PYQ', 'DTS Test'
        created_at TEXT,
        completed_at TEXT
    )
    """)
    
    # Schedule table (Preloaded 58-Test Official Syllabus from PDF)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS schedule (
        id TEXT PRIMARY KEY,
        phase TEXT,
        date TEXT,
        day TEXT,
        test TEXT,
        physics TEXT,
        chemistry TEXT,
        maths TEXT,
        status TEXT
    )
    """)

    # Settings & sync meta
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sync_meta (
        key TEXT PRIMARY KEY,
        value TEXT
    )
    """)

    # Preload Schedule from official Concept Suratgarh PDF
    cursor.execute("SELECT COUNT(*) FROM schedule")
    if cursor.fetchone()[0] == 0:
        try:
            from schedule_data import SCHEDULE_DATA
            for s in SCHEDULE_DATA:
                cursor.execute("""
                INSERT OR REPLACE INTO schedule (id, phase, date, day, test, physics, chemistry, maths, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (s["id"], s["phase"], s["date"], s["day"], s["test"], s["physics"], s["chemistry"], s["maths"], s.get("status", "unattempted")))
        except Exception as e:
            print("Schedule seed note:", e)

    # Preload Tests list (All 58 tests ready to edit, mark Absent or sync - 0 default marks)
    cursor.execute("SELECT COUNT(*) FROM tests")
    if cursor.fetchone()[0] == 0:
        try:
            from schedule_data import SCHEDULE_DATA
            for s in SCHEDULE_DATA:
                cursor.execute("""
                INSERT OR REPLACE INTO tests (
                    id, title, date, max_marks, marks_obtained, topper_marks, your_time, topper_time,
                    physics_marks, chemistry_marks, maths_marks, total_questions, correct_count,
                    wrong_count, unattempted_count, accuracy, status
                ) VALUES (?, ?, ?, 180, 0, 154, '00:00:00', '01:23:01', 0, 0, 0, 45, 0, 0, 45, 0, 'Unattempted')
                """, (s["id"], s["test"], s["date"]))
        except Exception as e:
            print("Tests seed note:", e)

    # Seed default profile meta
    cursor.execute("SELECT COUNT(*) FROM sync_meta")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_name', 'Student')")
        cursor.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_id', 'CON-STUDENT')")
        cursor.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('institute', 'Concept Suratgarh')")
        cursor.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('class_id', '6458707881')")
    
    # Seed initial todos if table is empty
    cursor.execute("SELECT COUNT(*) FROM todos")
    if cursor.fetchone()[0] == 0:
        initial_todos = [
            # Physics
            ("todo_phy_1", "Physics", "Revise Rotational Motion: Moment of Inertia & Rolling constraints", 1, "High", "Theory", "2026-11-23T10:00:00", "2026-11-23T12:30:00"),
            ("todo_phy_2", "Physics", "Solve 20 PYQs on Impulse & Momentum (NLM & Collisions)", 1, "High", "Practice", "2026-11-24T08:00:00", "2026-11-24T10:15:00"),
            ("todo_phy_3", "Physics", "Review DTS-07 Syllabus: Fluid Mechanics, Elasticity, SHM & Waves", 0, "High", "DTS Test", "2026-11-24T10:30:00", None),
            ("todo_phy_4", "Physics", "Memorize Bernoullis equation and terminal velocity derivations", 0, "Medium", "Revision", "2026-11-24T11:00:00", None),

            # Chemistry
            ("todo_chem_1", "Chemistry", "Periodic Table trends: Electronegativity & Ionization Enthalpy anomalies", 1, "High", "Theory", "2026-11-23T11:00:00", "2026-11-23T13:00:00"),
            ("todo_chem_2", "Chemistry", "GOC: Hyperconjugation stability order (carbocation & alkenes)", 1, "High", "Practice", "2026-11-24T09:00:00", "2026-11-24T10:45:00"),
            ("todo_chem_3", "Chemistry", "Isomerism: Practice 15 structural and stereoisomer identification problems", 0, "Medium", "Practice", "2026-11-24T11:00:00", None),
            ("todo_chem_4", "Chemistry", "Chemical Bonding-II (MOT bond order & brown ring complex structures)", 0, "High", "Revision", "2026-11-24T11:30:00", None),

            # Mathematics
            ("todo_math_1", "Mathematics", "Vector 3D: Coplanar lines determinant & shortest distance between skew lines", 1, "High", "Theory", "2026-11-23T14:00:00", "2026-11-23T16:20:00"),
            ("todo_math_2", "Mathematics", "Definite Integrals: Master Kings Property & symmetric intervals", 0, "High", "Practice", "2026-11-24T08:30:00", None),
            ("todo_math_3", "Mathematics", "Solve 15 problems on Modulus Functions & Differentiability", 0, "Medium", "Practice", "2026-11-24T10:00:00", None),
            ("todo_math_4", "Mathematics", "Application of Derivatives: Maxima, Minima & Tangents for DTS-07", 0, "High", "DTS Test", "2026-11-24T11:15:00", None),
        ]
        cursor.executemany("""
        INSERT INTO todos (id, subject, text, completed, priority, category, created_at, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, initial_todos)
    
    conn.commit()
    conn.close()

if __name__ == "__main__":
    init_db()
    print("Database initialized with todos table!")
