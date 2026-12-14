import sqlite3
import json
import os
from pathlib import Path
from datetime import datetime

DB_PATH = Path(__file__).parent / "jee_tracker.db"
UPLOAD_DIR = Path(__file__).parent / "uploads" / "questions"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
RESOURCE_UPLOAD_DIR = Path(__file__).parent / "uploads" / "resources"
RESOURCE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    # Students table for multi-user / friend profiles
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        institute TEXT DEFAULT 'Concept Suratgarh',
        class_id TEXT DEFAULT '6458707881',
        pin TEXT NOT NULL,
        is_primary INTEGER DEFAULT 0,
        created_at TEXT
    )
    """)

    # Seed Rajan as primary profile if empty
    cursor.execute("SELECT COUNT(*) FROM students")
    if cursor.fetchone()[0] == 0:
        cursor.execute("""
        INSERT INTO students (id, name, institute, class_id, pin, is_primary, created_at)
        VALUES ('CON668', 'Rajan Thakral', 'Concept Suratgarh', '6458707881', '2027', 1, '2026-11-20T10:00:00')
        """)
    
    # Tests table (Multi-student partitioned by student_id)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS tests (
        id TEXT NOT NULL,
        student_id TEXT NOT NULL DEFAULT 'CON668',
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
        status TEXT DEFAULT 'Completed',
        PRIMARY KEY (id, student_id)
    )
    """)
    
    # Questions table (Mistakes, Unattempted, and Correct)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL DEFAULT 'CON668',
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
        created_at TEXT
    )
    """)

    # 3-Column Subject-Wise To-Do List Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL DEFAULT 'CON668',
        subject TEXT NOT NULL,          -- 'Physics', 'Chemistry', 'Mathematics'
        text TEXT NOT NULL,
        completed INTEGER DEFAULT 0,    -- 0 = pending, 1 = completed
        priority TEXT DEFAULT 'Medium', -- 'High', 'Medium', 'Low'
        category TEXT DEFAULT 'Practice', -- 'Theory', 'Practice', 'Revision', 'PYQ', 'DTS Test'
        created_at TEXT,
        completed_at TEXT
    )
    """)
    
    # Settings & sync meta
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sync_meta (
        key TEXT PRIMARY KEY,
        value TEXT
    )
    """)
    
    # Resources & Challenges Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS resources (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        filename TEXT NOT NULL,
        file_path TEXT NOT NULL,
        subject TEXT NOT NULL,          -- 'Physics', 'Chemistry', 'Mathematics'
        category TEXT DEFAULT 'Challenges & PYQs', -- 'Challenges & PYQs', 'HCV Selected', 'Rank Booster', 'Special Focus', 'Notes', 'Modules'
        file_size_mb REAL DEFAULT 0,
        total_pages INTEGER DEFAULT 1,
        last_page INTEGER DEFAULT 1,    -- remembers where user left off
        notes TEXT DEFAULT '',
        created_at TEXT
    )
    """)

    # Daily Study Logs & Streaks Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS study_logs (
        date TEXT NOT NULL,
        student_id TEXT NOT NULL DEFAULT 'CON668',
        seconds INTEGER DEFAULT 0,
        goal_seconds INTEGER DEFAULT 21600, -- default 6 hours (21,600s)
        sessions_count INTEGER DEFAULT 1,
        notes TEXT DEFAULT '',
        updated_at TEXT,
        PRIMARY KEY (date, student_id)
    )
    """)

    # Chapter-wise Question Screenshot Vault Table (Multi-student partitioned)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS question_screenshots (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL DEFAULT 'CON668',
        subject TEXT NOT NULL,
        chapter TEXT NOT NULL,
        image_url TEXT NOT NULL,
        title TEXT DEFAULT '',
        note TEXT DEFAULT '',
        tag TEXT DEFAULT 'Revision',
        revised INTEGER DEFAULT 0,
        created_at TEXT
    )
    """)
    
    # Seed past 7 days of realistic study logs if table is empty
    cursor.execute("SELECT COUNT(*) FROM study_logs")
    if cursor.fetchone()[0] == 0:
        sample_logs = [
            ("2026-11-19", 19800, 21600, 3, "Rotational motion problem solving & NLM revision", "2026-11-19T22:30:00"),
            ("2026-11-20", 23400, 21600, 4, "Chemical bonding notes & DTS-04 analysis", "2026-11-20T23:15:00"),
            ("2026-11-21", 21600, 21600, 3, "Maths Definite Integrals & PYQs", "2026-11-21T21:45:00"),
            ("2026-11-22", 25200, 21600, 4, "Full length RPT test prep & Physics challenges", "2026-11-22T23:00:00"),
            ("2026-11-23", 22200, 21600, 3, "DTS-05 Review & Organic reaction mechanisms", "2026-11-23T22:00:00"),
            ("2026-11-24", 24000, 21600, 4, "DTS-06 prep, HCV Capacitors solving", "2026-11-24T22:30:00"),
            ("2026-11-25", 16200, 21600, 2, "Fluid mechanics & Vector 3D practice", "2026-11-25T20:00:00")
        ]
        cursor.executemany("""
        INSERT INTO study_logs (date, seconds, goal_seconds, sessions_count, notes, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """, sample_logs)

    # Seed initial todos if any subject is empty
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
    for item in initial_todos:
        cursor.execute("""
        INSERT OR IGNORE INTO todos (id, subject, text, completed, priority, category, created_at, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, item)
    
    conn.commit()
    conn.close()

    # Automatically scan & sync D: drive Challenges folder
    sync_local_challenges()

def sync_local_challenges():
    """
    Scans the local Physics challenges folder and ensures all PDFs are present in the resources table.
    """
    repo_challenges = RESOURCE_UPLOAD_DIR / "Challenges"
    challenge_dir = str(repo_challenges) if repo_challenges.exists() else r"d:\lacture\JEE 2027 Challenges-20261125T153613Z-1-001\JEE 2027 Challenges"
    if not os.path.exists(challenge_dir):
        return

    try:
        import pypdf
        has_pypdf = True
    except ImportError:
        has_pypdf = False

    conn = get_connection()
    c = conn.cursor()

    for root, dirs, files in os.walk(challenge_dir):
        for f in files:
            if f.lower().endswith(".pdf"):
                full_path = os.path.join(root, f)
                size_mb = round(os.path.getsize(full_path) / (1024 * 1024), 2)
                
                rel_dir = os.path.relpath(root, challenge_dir)
                if "HCV" in rel_dir or "HCV" in f:
                    cat = "HCV Selected"
                elif "Rank Booster" in f:
                    cat = "Rank Booster"
                elif "Graphical" in f or "Circuit" in f or "Instruments" in f:
                    cat = "Special Focus"
                else:
                    cat = "Challenges & PYQs"
                    
                clean_title = f[:-4].replace("_", ": ").replace("  ", " ")
                pages = 1
                if has_pypdf:
                    try:
                        reader = pypdf.PdfReader(full_path)
                        pages = len(reader.pages)
                    except Exception:
                        pass
                        
                res_id = "res_" + f.lower().replace(" ", "_").replace(".", "_")[:40]
                portable_path = f"uploads/resources/Challenges/{f}"
                
                c.execute("""
                INSERT INTO resources (id, title, filename, file_path, subject, category, file_size_mb, total_pages, last_page, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, '', ?)
                ON CONFLICT(id) DO UPDATE SET file_path = excluded.file_path
                """, (res_id, clean_title, f, portable_path, "Physics", cat, size_mb, pages, datetime.now().isoformat()))

    conn.commit()
    conn.close()

if __name__ == "__main__":
    init_db()
    print("Database initialized with todos table!")
