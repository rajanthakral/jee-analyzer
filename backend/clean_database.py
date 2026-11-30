import sqlite3
import json
from pathlib import Path
from schedule_data import SCHEDULE_DATA

DB_PATH = Path(__file__).parent / "jee_tracker.db"

def clean_and_populate_genuine_data():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("DROP TABLE IF EXISTS questions")
    cursor.execute("""
    CREATE TABLE questions (
        id TEXT PRIMARY KEY,
        test_id TEXT NOT NULL,
        test_title TEXT NOT NULL,
        item_type TEXT DEFAULT 'wrong',
        subject TEXT NOT NULL,
        section TEXT DEFAULT 'Section 1',
        question_number INTEGER NOT NULL,
        question_text TEXT,
        options_json TEXT,
        given_answer TEXT,
        correct_answer TEXT,
        explanation TEXT,
        chapter TEXT,
        mistake_reason TEXT DEFAULT 'None',
        difficulty TEXT DEFAULT 'Medium',
        time_spent TEXT DEFAULT '1m 30s',
        diagram_svg TEXT,
        screenshot_url TEXT,
        status TEXT DEFAULT 'to_solve',
        notes TEXT DEFAULT '',
        created_at TEXT,
        FOREIGN KEY (test_id) REFERENCES tests (id)
    )
    """)
    
    # Genuine question extracted from user's DTS-05 Teachmint screenshot
    real_questions = [
        {
            "id": "dts5_real_q1",
            "test_id": "dts-05",
            "test_title": "DTS - 5",
            "item_type": "correct",
            "subject": "Physics",
            "section": "Section 1",
            "question_number": 1,
            "question_text": "The unit of impulse is the same as that of",
            "options_json": json.dumps([
                {"key": "A", "text": "energy"},
                {"key": "B", "text": "power"},
                {"key": "C", "text": "momentum"},
                {"key": "D", "text": "force"}
            ]),
            "given_answer": "C",
            "correct_answer": "C",
            "explanation": "Impulse is defined as $J = \\int F \\, dt = \\Delta p$. Dimensions: $[M L T^{-1}]$, which is identical to linear momentum.",
            "chapter": "Units & Dimensions",
            "mistake_reason": "None (Correct)",
            "difficulty": "Easy",
            "time_spent": "0m 35s",
            "status": "mastered",
            "notes": "Verified from Teachmint DTS-5 Report screenshot."
        }
    ]
    
    for q in real_questions:
        cursor.execute("""
        INSERT INTO questions (
            id, test_id, test_title, item_type, subject, section, question_number,
            question_text, options_json, given_answer, correct_answer, explanation,
            chapter, mistake_reason, difficulty, time_spent, diagram_svg, screenshot_url, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            q["id"], q["test_id"], q["test_title"], q["item_type"],
            q["subject"], q["section"], q["question_number"],
            q["question_text"], q["options_json"], q["given_answer"],
            q["correct_answer"], q["explanation"], q["chapter"],
            q["mistake_reason"], q["difficulty"], q["time_spent"],
            "", "", q["status"], q["notes"], "2026-11-24T07:35:00"
        ))
        
    conn.commit()
    conn.close()
    print("Database purged of fake questions. Only genuine questions retained.")

if __name__ == "__main__":
    clean_and_populate_genuine_data()
