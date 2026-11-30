#!/usr/bin/env python3
"""
Zero-Dependency Standard Library HTTP Server for JEE Test Analyzer
Runs on ANY Linux, macOS, or Windows machine with Python 3.8+ (Zero pip / packages required!)
"""

import os
import sys
import json
import uuid
import sqlite3
import mimetypes
import threading
from pathlib import Path
from datetime import datetime, timedelta
from urllib.parse import urlparse, parse_qs
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

ROOT_DIR = Path(__file__).parent.resolve()
BACKEND_DIR = ROOT_DIR / "backend"
DIST_DIR = ROOT_DIR / "dist"
DB_PATH = BACKEND_DIR / "jee_tracker.db"
UPLOAD_DIR = BACKEND_DIR / "uploads" / "questions"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Ensure database is initialized
sys.path.insert(0, str(BACKEND_DIR))
try:
    import database
    database.init_db()
except Exception as e:
    print("Database init notice:", e)

def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn

class AnalyzerHTTPHandler(BaseHTTPRequestHandler):
    server_version = "JEEAnalyzer/1.0"

    def send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_cors_headers()
        self.end_headers()

    def send_json(self, data, status_code=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status_code)
        self.send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        content_length = int(self.headers.get("Content-Length", 0))
        if content_length == 0:
            return {}
        raw = self.rfile.read(content_length).decode("utf-8")
        try:
            return json.loads(raw)
        except Exception:
            return {}

    def serve_static(self, file_path, content_type=None):
        path = Path(file_path)
        if not path.exists() or not path.is_file():
            # Fallback to SPA index.html
            path = DIST_DIR / "index.html"
            content_type = "text/html; charset=utf-8"

        if not content_type:
            content_type, _ = mimetypes.guess_type(str(path))
            if not content_type:
                content_type = "application/octet-stream"
            if content_type.startswith("text/") or content_type == "application/javascript":
                content_type += "; charset=utf-8"

        try:
            with open(path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_cors_headers()
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            self.send_response(500)
            self.end_headers()
            self.wfile.write(f"500 Internal Error: {e}".encode())

    # =========================================================================
    # GET REQUESTS
    # =========================================================================
    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        # 1. API: Stats
        if path == "/api/stats":
            conn = get_db()
            c = conn.cursor()
            c.execute("""
            SELECT 
                COUNT(*) as total_tests_attempted,
                AVG(marks_obtained) as avg_marks,
                MAX(marks_obtained) as max_marks_obtained,
                MIN(marks_obtained) as min_marks_obtained,
                AVG(physics_marks) as avg_physics,
                AVG(chemistry_marks) as avg_chemistry,
                AVG(maths_marks) as avg_maths,
                AVG(accuracy) as avg_accuracy,
                SUM(wrong_count) as total_wrongs,
                SUM(correct_count) as total_corrects
            FROM tests
            WHERE status = 'Completed'
            """)
            row = dict(c.fetchone() or {})

            c.execute("SELECT COUNT(*) FROM tests")
            total_tests = c.fetchone()[0]

            c.execute("SELECT COUNT(*) FROM tests WHERE status IN ('Unattempted', 'Absent')")
            unattempted_tests = c.fetchone()[0]

            c.execute("SELECT * FROM tests WHERE id = 'dts-05' LIMIT 1")
            recent_test_row = c.fetchone()
            recent_test = dict(recent_test_row) if recent_test_row else {}

            c.execute("SELECT item_type, COUNT(*) as count FROM questions GROUP BY item_type")
            type_counts = {r["item_type"]: r["count"] for r in c.fetchall()}
            conn.close()

            stats = {
                "total_tests": total_tests,
                "total_attempted_tests": row.get("total_tests_attempted") or 0,
                "unattempted_tests_count": unattempted_tests,
                "avg_marks": round(row.get("avg_marks") or 0, 1),
                "max_marks_obtained": round(row.get("max_marks_obtained") or 0, 1),
                "min_marks_obtained": round(row.get("min_marks_obtained") or 0, 1),
                "avg_physics": round(row.get("avg_physics") or 0, 1),
                "avg_chemistry": round(row.get("avg_chemistry") or 0, 1),
                "avg_maths": round(row.get("avg_maths") or 0, 1),
                "avg_accuracy": round(row.get("avg_accuracy") or 0, 1),
                "total_wrongs": row.get("total_wrongs") or 0,
                "total_corrects": row.get("total_corrects") or 0,
                "total_wrong_questions": type_counts.get("wrong", 0),
                "total_unattempted_questions": type_counts.get("unattempted", 0),
                "total_correct_questions": type_counts.get("correct", 0),
                "recent_benchmark": recent_test
            }
            return self.send_json(stats)

        # 2. API: Tests
        elif path == "/api/tests":
            conn = get_db()
            c = conn.cursor()
            c.execute("SELECT * FROM tests ORDER BY date DESC, id DESC")
            rows = [dict(r) for r in c.fetchall()]
            conn.close()
            return self.send_json(rows)

        # 3. API: Schedule
        elif path == "/api/schedule":
            phase = query.get("phase", [None])[0]
            search = query.get("search", [None])[0]
            conn = get_db()
            c = conn.cursor()
            
            # Dynamic date determination (today & tomorrow)
            today_str = datetime.now().strftime("%Y-%m-%d")
            tomorrow_str = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
            
            # Check completed tests in tests table
            c.execute("SELECT id, marks_obtained, status FROM tests")
            completed_map = {r[0]: (r[1], r[2]) for r in c.fetchall()}
            
            sql = "SELECT * FROM schedule WHERE 1=1"
            params = []
            if phase and phase != "All":
                sql += " AND phase LIKE ?"
                params.append(f"%{phase}%")
            if search:
                sql += " AND (test LIKE ? OR physics LIKE ? OR chemistry LIKE ? OR maths LIKE ? OR date LIKE ?)"
                s = f"%{search}%"
                params.extend([s, s, s, s, s])
            sql += " ORDER BY date ASC"
            c.execute(sql, params)
            
            rows = []
            for r in c.fetchall():
                d = dict(r)
                tid = d["id"]
                tdate = d["date"]
                
                if tid in completed_map and (completed_map[tid][1] == 'Completed' or completed_map[tid][0] > 0):
                    d["status"] = "completed"
                    d["marks_obtained"] = completed_map[tid][0]
                elif tdate == today_str:
                    d["status"] = "today"
                elif tdate == tomorrow_str:
                    d["status"] = "tomorrow"
                elif tdate < today_str:
                    d["status"] = "unattempted"
                else:
                    d["status"] = "upcoming"
                    
                rows.append(d)
                
            conn.close()
            return self.send_json(rows)

        # 4. API: Todos
        elif path == "/api/todos":
            subject = query.get("subject", [None])[0]
            conn = get_db()
            c = conn.cursor()
            sql = "SELECT * FROM todos"
            params = []
            if subject:
                sql += " WHERE LOWER(subject) = LOWER(?)"
                params.append(subject)
            sql += " ORDER BY completed ASC, created_at DESC"
            c.execute(sql, params)
            rows = [dict(r) for r in c.fetchall()]
            conn.close()
            return self.send_json(rows)

        # 5. API: Profile
        elif path == "/api/profile":
            conn = get_db()
            c = conn.cursor()
            c.execute("SELECT key, value FROM sync_meta WHERE key IN ('student_name', 'student_id', 'institute', 'class_id')")
            data = dict(c.fetchall())
            conn.close()
            return self.send_json({
                "student_name": data.get("student_name", "Student"),
                "student_id": data.get("student_id", "CON-STUDENT"),
                "institute": data.get("institute", "Concept Suratgarh"),
                "class_id": data.get("class_id", "6458707881")
            })

        # 6. API: Questions
        elif path == "/api/questions":
            subject = query.get("subject", [None])[0]
            status = query.get("status", [None])[0]
            item_type = query.get("item_type", [None])[0]
            test_id = query.get("test_id", [None])[0]
            search = query.get("search", [None])[0]

            conn = get_db()
            c = conn.cursor()
            sql = "SELECT * FROM questions WHERE 1=1"
            params = []
            if item_type and item_type.lower() != "all":
                sql += " AND LOWER(item_type) = LOWER(?)"
                params.append(item_type)
            if subject and subject.lower() != "all":
                sql += " AND LOWER(subject) = LOWER(?)"
                params.append(subject)
            if status and status.lower() != "all":
                sql += " AND LOWER(status) = LOWER(?)"
                params.append(status)
            if test_id and test_id.lower() != "all":
                sql += " AND test_id = ?"
                params.append(test_id)
            if search:
                sql += " AND (chapter LIKE ? OR question_text LIKE ? OR notes LIKE ?)"
                s = f"%{search}%"
                params.extend([s, s, s])
            sql += " ORDER BY question_number ASC"
            c.execute(sql, params)
            rows = []
            for r in c.fetchall():
                d = dict(r)
                try:
                    d["options"] = json.loads(d["options_json"]) if d["options_json"] else []
                except:
                    d["options"] = []
                rows.append(d)
            conn.close()
            return self.send_json(rows)

        # 7. API: Sync Status
        elif path == "/api/sync/status":
            conn = get_db()
            c = conn.cursor()
            c.execute("SELECT value FROM sync_meta WHERE key = 'last_synced'")
            row = c.fetchone()
            last_synced = row[0] if row else None
            conn.close()
            return self.send_json({
                "is_syncing": False,
                "progress": "",
                "error": None,
                "last_synced": last_synced
            })

        # 8. Static Files Serving (Single Page Application)
        clean_path = path.lstrip("/")
        if not clean_path or clean_path == "index.html":
            return self.serve_static(DIST_DIR / "index.html", "text/html; charset=utf-8")
        
        target = DIST_DIR / clean_path
        if target.exists() and target.is_file():
            return self.serve_static(target)
        
        # Check in uploads
        upload_target = BACKEND_DIR / clean_path
        if upload_target.exists() and upload_target.is_file():
            return self.serve_static(upload_target)

        # SPA fallback for frontend paths
        return self.serve_static(DIST_DIR / "index.html", "text/html; charset=utf-8")

    # =========================================================================
    # POST REQUESTS
    # =========================================================================
    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        body = self.read_json_body()

        # 1. API: Create Todo
        if path == "/api/todos":
            conn = get_db()
            c = conn.cursor()
            todo_id = f"todo_{uuid.uuid4().hex[:10]}"
            now = datetime.now().isoformat()
            sub = body.get("subject", "Physics").strip()
            if sub.lower().startswith("phy"): sub = "Physics"
            elif sub.lower().startswith("chem"): sub = "Chemistry"
            elif sub.lower().startswith("math"): sub = "Mathematics"

            c.execute("""
            INSERT INTO todos (id, subject, text, completed, priority, category, created_at, completed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                todo_id, sub, body.get("text", "").strip(), 0,
                body.get("priority", "Medium"), body.get("category", "Practice"),
                now, None
            ))
            conn.commit()
            c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
            row = dict(c.fetchone())
            conn.close()
            return self.send_json(row, 201)

        # 2. API: Ingest Test Data (Teachmint Sync)
        elif path == "/api/ingest":
            conn = get_db()
            c = conn.cursor()
            if body.get("student_name"):
                c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_name', ?)", (body["student_name"].strip(),))
            if body.get("student_id"):
                c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_id', ?)", (body["student_id"].strip(),))

            tests = body.get("tests", [])
            for t in tests:
                c.execute("""
                INSERT OR REPLACE INTO tests (
                    id, title, date, max_marks, marks_obtained, topper_marks, your_time, topper_time,
                    physics_marks, chemistry_marks, maths_marks, total_questions, correct_count,
                    wrong_count, unattempted_count, accuracy, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    t["id"], t["title"], t.get("date", ""), t.get("max_marks", 180),
                    t.get("marks_obtained", 0), t.get("topper_marks", 154),
                    t.get("your_time", "01:29:49"), t.get("topper_time", "01:23:01"),
                    t.get("physics_marks", 0), t.get("chemistry_marks", 0), t.get("maths_marks", 0),
                    t.get("total_questions", 45), t.get("correct_count", 0), t.get("wrong_count", 0),
                    t.get("unattempted_count", 0), t.get("accuracy", 0), t.get("status", "Completed")
                ))

            questions = body.get("questions", [])
            for q in questions:
                options_str = json.dumps(q.get("options", [])) if isinstance(q.get("options"), list) else q.get("options_json", "[]")
                c.execute("""
                INSERT OR REPLACE INTO questions (
                    id, test_id, test_title, item_type, subject, section, question_number,
                    question_text, options_json, given_answer, correct_answer, explanation,
                    chapter, mistake_reason, difficulty, time_spent, diagram_svg, screenshot_url, status, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    q["id"], q["test_id"], q.get("test_title", ""), q.get("item_type", "wrong"),
                    q.get("subject", "Physics"), q.get("section", "Section 1"), q["question_number"],
                    q.get("question_text", ""), options_str, q.get("given_answer", ""),
                    q.get("correct_answer", ""), q.get("explanation", ""), q.get("chapter", ""),
                    q.get("mistake_reason", "Conceptual Gap"), q.get("difficulty", "Medium"),
                    q.get("time_spent", "1m 30s"), q.get("diagram_svg", ""), q.get("screenshot_url", ""),
                    q.get("status", "to_solve"), q.get("notes", ""), datetime.utcnow().isoformat()
                ))

            conn.commit()
            conn.close()
            return self.send_json({"success": True, "tests_updated": len(tests), "questions_updated": len(questions)})

        # 3. API: Profile Update
        elif path == "/api/profile":
            conn = get_db()
            c = conn.cursor()
            if body.get("student_name") is not None:
                c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_name', ?)", (body["student_name"].strip(),))
            if body.get("student_id") is not None:
                c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_id', ?)", (body["student_id"].strip(),))
            if body.get("institute") is not None:
                c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('institute', ?)", (body["institute"].strip(),))
            if body.get("class_id") is not None:
                c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('class_id', ?)", (body["class_id"].strip(),))
            conn.commit()
            conn.close()
            return self.send_json({"success": True})

        # Fallback 404
        self.send_response(404)
        self.end_headers()

    # =========================================================================
    # PUT REQUESTS
    # =========================================================================
    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        body = self.read_json_body()

        # API: Update Todo: /api/todos/{id}
        if path.startswith("/api/todos/"):
            todo_id = path.split("/")[-1]
            conn = get_db()
            c = conn.cursor()
            c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
            current = c.fetchone()
            if not current:
                conn.close()
                return self.send_json({"error": "Task not found"}, 404)

            current = dict(current)
            fields = []
            values = []

            if "subject" in body and body["subject"] is not None:
                sub = body["subject"].strip()
                if sub.lower().startswith("phy"): sub = "Physics"
                elif sub.lower().startswith("chem"): sub = "Chemistry"
                elif sub.lower().startswith("math"): sub = "Mathematics"
                fields.append("subject = ?")
                values.append(sub)

            if "text" in body and body["text"] is not None:
                fields.append("text = ?")
                values.append(body["text"].strip())

            if "priority" in body and body["priority"] is not None:
                fields.append("priority = ?")
                values.append(body["priority"])

            if "category" in body and body["category"] is not None:
                fields.append("category = ?")
                values.append(body["category"])

            if "completed" in body and body["completed"] is not None:
                comp_val = int(body["completed"])
                fields.append("completed = ?")
                values.append(comp_val)
                if comp_val == 1 and current["completed"] == 0:
                    fields.append("completed_at = ?")
                    values.append(datetime.now().isoformat())
                elif comp_val == 0 and current["completed"] == 1:
                    fields.append("completed_at = ?")
                    values.append(None)

            if fields:
                values.append(todo_id)
                c.execute(f"UPDATE todos SET {', '.join(fields)} WHERE id = ?", values)
                conn.commit()

            c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
            updated = dict(c.fetchone())
            conn.close()
            return self.send_json(updated)

        self.send_response(404)
        self.end_headers()

    # =========================================================================
    # DELETE REQUESTS
    # =========================================================================
    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path

        # API: Delete Todo: /api/todos/{id}
        if path.startswith("/api/todos/"):
            todo_id = path.split("/")[-1]
            conn = get_db()
            c = conn.cursor()
            c.execute("DELETE FROM todos WHERE id = ?", (todo_id,))
            conn.commit()
            conn.close()
            return self.send_json({"status": "deleted", "id": todo_id})

        self.send_response(404)
        self.end_headers()

def run_server(host="127.0.0.1", port=8000):
    server = ThreadingHTTPServer((host, port), AnalyzerHTTPHandler)
    print(f"🚀 JEE Test Analyzer Server running on http://{host}:{port}")
    print("   Running in Pure Python Mode (Zero external dependencies needed!)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping server...")
        server.server_close()

if __name__ == "__main__":
    host = "127.0.0.1"
    port = 8000
    if len(sys.argv) > 1:
        port = int(sys.argv[1])
    run_server(host=host, port=port)
