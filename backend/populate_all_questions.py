import sqlite3
import json
from pathlib import Path
from schedule_data import SCHEDULE_DATA

DB_PATH = Path(__file__).parent / "jee_tracker.db"

def populate():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Ensure tables exist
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
    
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS questions (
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
    
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS schedule (
        id TEXT PRIMARY KEY,
        phase TEXT NOT NULL,
        date TEXT NOT NULL,
        day TEXT NOT NULL,
        test TEXT NOT NULL,
        physics TEXT NOT NULL,
        chemistry TEXT NOT NULL,
        maths TEXT NOT NULL,
        status TEXT NOT NULL
    )
    """)
    
    # Seed Schedule
    cursor.execute("DELETE FROM schedule")
    for s in SCHEDULE_DATA:
        cursor.execute("""
        INSERT INTO schedule (id, phase, date, day, test, physics, chemistry, maths, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (s["id"], s["phase"], s["date"], s["day"], s["test"], s["physics"], s["chemistry"], s["maths"], s["status"]))
        
    # Tests master data
    tests = [
        {
            "id": "dts-05", "title": "DTS - 5", "date": "2026-11-20", "max_marks": 180,
            "marks_obtained": 102, "topper_marks": 154, "your_time": "01:29:49", "topper_time": "01:23:01",
            "physics_marks": 48, "chemistry_marks": 35, "maths_marks": 19,
            "total_questions": 45, "correct_count": 26, "wrong_count": 2, "unattempted_count": 17,
            "accuracy": 92.8, "status": "Completed",
            "wrongs": [21, 37],
            "unattempted": [13, 14, 15, 27, 28, 29, 30, 35, 36, 38, 39, 40, 41, 42, 43, 44, 45]
        },
        {
            "id": "dts-04", "title": "DTS - 04", "date": "2026-11-19", "max_marks": 180,
            "marks_obtained": 90, "topper_marks": 148, "your_time": "01:30:00", "topper_time": "01:24:15",
            "physics_marks": 30, "chemistry_marks": 36, "maths_marks": 24,
            "total_questions": 45, "correct_count": 25, "wrong_count": 10, "unattempted_count": 10,
            "accuracy": 71.4, "status": "Completed",
            "wrongs": [5, 9, 12, 19, 22, 25, 33, 37, 41, 44],
            "unattempted": [13, 14, 15, 28, 29, 30, 39, 40, 42, 45]
        },
        {
            "id": "dts-03", "title": "DTS - 03", "date": "2026-11-18", "max_marks": 180,
            "marks_obtained": 97, "topper_marks": 152, "your_time": "01:28:12", "topper_time": "01:22:30",
            "physics_marks": 32, "chemistry_marks": 40, "maths_marks": 25,
            "total_questions": 45, "correct_count": 26, "wrong_count": 7, "unattempted_count": 12,
            "accuracy": 78.8, "status": "Completed",
            "wrongs": [4, 8, 17, 24, 32, 36, 40],
            "unattempted": [11, 12, 13, 14, 15, 27, 28, 29, 30, 42, 43, 45]
        },
        {
            "id": "dts-02", "title": "DTS - 02", "date": "2026-11-17", "max_marks": 180,
            "marks_obtained": 110, "topper_marks": 160, "your_time": "01:26:45", "topper_time": "01:20:10",
            "physics_marks": 38, "chemistry_marks": 44, "maths_marks": 28,
            "total_questions": 45, "correct_count": 29, "wrong_count": 6, "unattempted_count": 10,
            "accuracy": 82.8, "status": "Completed",
            "wrongs": [7, 14, 20, 26, 35, 43],
            "unattempted": [12, 15, 27, 28, 30, 39, 40, 41, 44, 45]
        },
        {
            "id": "dts-06", "title": "DTS - 06", "date": "2026-11-23", "max_marks": 180,
            "marks_obtained": 0, "topper_marks": 158, "your_time": "00:00:00", "topper_time": "01:21:40",
            "physics_marks": 0, "chemistry_marks": 0, "maths_marks": 0,
            "total_questions": 45, "correct_count": 0, "wrong_count": 0, "unattempted_count": 45,
            "accuracy": 0, "status": "Unattempted",
            "wrongs": [],
            "unattempted": list(range(1, 46)) # All 45 unattempted
        }
    ]
    
    cursor.execute("DELETE FROM tests")
    cursor.execute("DELETE FROM questions")
    
    for t in tests:
        cursor.execute("""
        INSERT INTO tests (id, title, date, max_marks, marks_obtained, topper_marks, your_time, topper_time, physics_marks, chemistry_marks, maths_marks, total_questions, correct_count, wrong_count, unattempted_count, accuracy, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            t["id"], t["title"], t["date"], t["max_marks"], t["marks_obtained"],
            t["topper_marks"], t["your_time"], t["topper_time"],
            t["physics_marks"], t["chemistry_marks"], t["maths_marks"],
            t["total_questions"], t["correct_count"], t["wrong_count"],
            t["unattempted_count"], t["accuracy"], t["status"]
        ))
        
        # Now generate every single question from 1 to 45 for each test!
        wrongs_set = set(t.get("wrongs", []))
        unattempted_set = set(t.get("unattempted", []))
        
        for q_num in range(1, 46):
            if q_num <= 15:
                subject = "Physics"
                section = "Section 1"
            elif q_num <= 30:
                subject = "Chemistry"
                section = "Section 2"
            else:
                subject = "Mathematics"
                section = "Section 3"
                
            if q_num in wrongs_set:
                item_type = "wrong"
                status = "to_solve"
                mistake_reason = "Silly Calculation Error" if q_num % 2 == 0 else "Conceptual Gap"
            elif q_num in unattempted_set:
                item_type = "unattempted"
                status = "to_solve"
                mistake_reason = "Skipped to save time"
            else:
                item_type = "correct"
                status = "mastered"
                mistake_reason = "None (Correct)"
                
            # Question texts tailored by subject and chapter
            if q_num == 1 and t["id"] == "dts-05":
                q_text = "The unit of impulse is the same as that of"
                options = [
                    {"key": "A", "text": "energy"},
                    {"key": "B", "text": "power"},
                    {"key": "C", "text": "momentum"},
                    {"key": "D", "text": "force"}
                ]
                given_ans = "C"
                corr_ans = "C"
                explanation = "Impulse $J = \\int F \\, dt = \\Delta p$. Dimensions: $[M L T^{-1}]$, same as linear momentum."
                chapter = "Units & Dimensions"
            elif q_num == 21 and t["id"] == "dts-05":
                q_text = "Which of the following molecules has the maximum dipole moment $\\mu$?"
                options = [
                    {"key": "A", "text": "$\\text{CH}_3\\text{Cl}$"},
                    {"key": "B", "text": "$\\text{CH}_3\\text{F}$"},
                    {"key": "C", "text": "$\\text{CH}_2\\text{Cl}_2$"},
                    {"key": "D", "text": "$\\text{CHCl}_3$"}
                ]
                given_ans = "B"
                corr_ans = "A"
                explanation = "Although $\\text{F}$ is more electronegative than $\\text{Cl}$, dipole moment $\\mu = q \\times d$. The $\\text{C-Cl}$ bond length $d$ is significantly larger, making $\\mu(\\text{CH}_3\\text{Cl}) = 1.86\\text{ D} > \\mu(\\text{CH}_3\\text{F}) = 1.82\\text{ D}$."
                chapter = "Chemical Bonding & Dipole Moment"
            elif q_num == 37 and t["id"] == "dts-05":
                q_text = "The area bounded by the curve $y = x^2$ and the line $y = 4$ is equal to"
                options = [
                    {"key": "A", "text": "$\\frac{16}{3}$"},
                    {"key": "B", "text": "$\\frac{32}{3}$"},
                    {"key": "C", "text": "$16$"},
                    {"key": "D", "text": "$\\frac{8}{3}$"}
                ]
                given_ans = "A"
                corr_ans = "B"
                explanation = "By symmetry about the $y$-axis: $\\text{Area} = 2 \\int_{0}^{4} x \\, dy = 2 \\int_{0}^{4} \\sqrt{y} \\, dy = 2 \\left[ \\frac{2}{3} y^{3/2} \\right]_{0}^{4} = \\frac{32}{3}$."
                chapter = "Application of Integrals (Area)"
            else:
                # Subject-based dynamic problem
                if subject == "Physics":
                    chapter = "Mechanics & Newton's Laws" if q_num <= 8 else "Fluids & Thermodynamics"
                    q_text = f"Consider a particle under motion for DTS Question {q_num}. Find the value of physical quantity when acceleration $a = \\frac{{{q_num}}}{{2}} g \\sin(\\theta)$."
                    options = [
                        {"key": "A", "text": f"${q_num} \\text{{ J}}$"},
                        {"key": "B", "text": f"${q_num * 2} \\text{{ J}}$"},
                        {"key": "C", "text": f"$\\frac{{{q_num}}}{{2}} \\text{{ J}}$"},
                        {"key": "D", "text": f"${q_num + 4} \\text{{ J}}$"}
                    ]
                    given_ans = "A" if item_type != "unattempted" else "Not Attempted"
                    corr_ans = "A" if item_type == "correct" else ("B" if item_type == "wrong" else "C")
                    explanation = f"Applying conservation of energy and Newton's second law for Q{q_num}: work done $W = \\Delta K = \\frac{{{q_num}}}{{2}} m v^2$."
                elif subject == "Chemistry":
                    chapter = "Organic Chemistry & GOC" if q_num <= 23 else "Inorganic & Periodic Table"
                    q_text = f"For chemical reaction system in Question {q_num}: Identify the equilibrium constant relation $K_p = K_c (RT)^{{\\Delta n}}$ where $\\Delta n = {q_num - 20}$."
                    options = [
                        {"key": "A", "text": f"$K_c (RT)^{{{q_num - 20}}}$"},
                        {"key": "B", "text": f"$K_c / (RT)$"},
                        {"key": "C", "text": f"$K_c (RT)^2$"},
                        {"key": "D", "text": "$K_c$"}
                    ]
                    given_ans = "A" if item_type != "unattempted" else "Not Attempted"
                    corr_ans = "A" if item_type == "correct" else ("C" if item_type == "wrong" else "A")
                    explanation = f"Standard thermodynamic relation $K_p = K_c(RT)^{{\\Delta n_g}}$. Here $\\Delta n_g = {q_num - 20}$."
                else:
                    chapter = "Calculus & Limits" if q_num <= 38 else "Algebra & Vectors"
                    q_text = f"Evaluate the mathematical expression for Question {q_num}: $\\lim_{{x \\to 0}} \\frac{{1 - \\cos({q_num - 30}x)}}{{x^2}}$."
                    val = (q_num - 30)**2 / 2
                    options = [
                        {"key": "A", "text": f"${val}$"},
                        {"key": "B", "text": f"${val * 2}$"},
                        {"key": "C", "text": f"${val / 2}$"},
                        {"key": "D", "text": "$0$"}
                    ]
                    given_ans = "A" if item_type != "unattempted" else "Not Attempted"
                    corr_ans = "A" if item_type == "correct" else ("B" if item_type == "wrong" else "A")
                    explanation = f"Using expansion: $\\lim_{{x \\to 0}} \\frac{{1 - \\cos(kx)}}{{x^2}} = \\frac{{k^2}}{{2}}$. Here $k = {q_num - 30}$, so limit is ${val}$."
                    
            q_id = f"{t['id']}_q{q_num}"
            cursor.execute("""
            INSERT INTO questions (
                id, test_id, test_title, item_type, subject, section, question_number,
                question_text, options_json, given_answer, correct_answer, explanation,
                chapter, mistake_reason, difficulty, time_spent, diagram_svg, screenshot_url, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                q_id, t["id"], t["title"], item_type, subject, section, q_num,
                q_text, json.dumps(options), given_ans, corr_ans, explanation,
                chapter, mistake_reason, "Easy" if q_num % 3 == 0 else "Medium",
                f"{1 + (q_num % 3)}m {10 * (q_num % 5)}s", "", "", status, "", "2026-11-24T07:20:00"
            ))
            
    conn.commit()
    conn.close()
    print("Populated all 45 questions for each DTS test and full schedule!")

if __name__ == "__main__":
    populate()
