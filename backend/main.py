import os
import json
import asyncio
import uuid
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query, BackgroundTasks, UploadFile, File, Form, Body, Header
from fastapi.responses import FileResponse, RedirectResponse
from cloud_storage import is_cloud_configured, upload_pdf_to_cloud, upload_image_to_cloud, sync_db_to_cloud, restore_db_from_cloud, get_sync_status as get_cloud_sync_status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime, timedelta

from database import init_db, get_connection, DB_PATH, UPLOAD_DIR, RESOURCE_UPLOAD_DIR
from sync_service import run_teachmint_sync, get_sync_state, SYNC_STATE

app = FastAPI(title="JEE Test Analyzer API")

# Enable CORS for frontend & Teachmint origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static uploads directory for question screenshots
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(Path(__file__).parent / "uploads")), name="uploads")

def trigger_cloud_db_sync(background_tasks: Optional[BackgroundTasks] = None):
    """Asynchronously syncs SQLite DB to Cloudinary whenever data changes."""
    if is_cloud_configured():
        if background_tasks:
            background_tasks.add_task(sync_db_to_cloud, DB_PATH)
        else:
            import threading
            threading.Thread(target=sync_db_to_cloud, args=(DB_PATH,), daemon=True).start()

@app.on_event("startup")
def startup_event():
    init_db()
    # Merge latest database & per-student JSON backups from Cloudinary if configured
    try:
        if is_cloud_configured():
            restore_db_from_cloud(DB_PATH)
    except Exception as e:
        print(f"Startup cloud restore error: {e}")

# Helper to resolve current student ID from header or query param
def resolve_student_id(x_student_id: Optional[str] = None, student_id: Optional[str] = None) -> str:
    sid = x_student_id or student_id or "CON668"
    return sid.strip()

# Student Profiles & Auth models
class StudentLogin(BaseModel):
    student_id: str
    pin: str

class StudentCreate(BaseModel):
    name: str
    institute: Optional[str] = "Concept Suratgarh"
    class_id: Optional[str] = "6458707881"
    pin: str
    student_id: Optional[str] = None

class StudentPinUpdate(BaseModel):
    student_id: str
    old_pin: str
    new_pin: str

class AdminPinReset(BaseModel):
    new_pin: str

# Pydantic models
class QuestionUpdate(BaseModel):
    status: Optional[str] = None
    mistake_reason: Optional[str] = None
    notes: Optional[str] = None
    chapter: Optional[str] = None

class SyncRequest(BaseModel):
    class_id: Optional[str] = "6458707881"
    headless: Optional[bool] = False

class IngestPayload(BaseModel):
    student_name: Optional[str] = None
    student_id: Optional[str] = None
    tests: Optional[List[Dict[str, Any]]] = []
    questions: Optional[List[Dict[str, Any]]] = []

class ProfileData(BaseModel):
    student_name: Optional[str] = None
    student_id: Optional[str] = None
    institute: Optional[str] = None
    class_id: Optional[str] = None

class TodoCreate(BaseModel):
    subject: str
    text: str
    priority: Optional[str] = "Medium"
    category: Optional[str] = "Practice"

class TodoUpdate(BaseModel):
    subject: Optional[str] = None
    text: Optional[str] = None
    completed: Optional[int] = None
    priority: Optional[str] = None
    category: Optional[str] = None

class ResourceProgressUpdate(BaseModel):
    last_page: int
    notes: Optional[str] = None

class ResourceUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    subject: Optional[str] = None
    notes: Optional[str] = None
    last_page: Optional[int] = None

class StudySyncRequest(BaseModel):
    date: str
    seconds: int
    goal_seconds: Optional[int] = 21600
    notes: Optional[str] = None

class StudyManualLogRequest(BaseModel):
    date: Optional[str] = None
    minutes: int
    note: Optional[str] = "Offline Self-Study / Coaching"

class StudyGoalRequest(BaseModel):
    goal_hours: float

class ChapterScreenshotUpdate(BaseModel):
    title: Optional[str] = None
    note: Optional[str] = None
    tag: Optional[str] = None
    revised: Optional[int] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None

def _normalize_subject(subject: str) -> str:
    s = (subject or "Physics").strip().lower()
    if s.startswith("chem"):
        return "Chemistry"
    if s.startswith("math"):
        return "Mathematics"
    return "Physics"

# --- Student Profiles & PIN Security Endpoints ---
@app.get("/api/students")
def list_students():
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id, name, institute, class_id, is_primary, created_at FROM students ORDER BY is_primary DESC, name ASC")
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.post("/api/students/verify-pin")
def verify_pin(req: StudentLogin):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id, name, institute, class_id, pin, is_primary FROM students WHERE id = ?", (req.student_id.strip(),))
    student = c.fetchone()
    conn.close()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found")
    if str(student["pin"]).strip() != str(req.pin).strip():
        raise HTTPException(status_code=401, detail="Incorrect PIN")
    return {
        "success": True,
        "student": {
            "id": student["id"],
            "name": student["name"],
            "institute": student["institute"],
            "class_id": student["class_id"],
            "is_primary": bool(student["is_primary"])
        }
    }

@app.post("/api/students/create")
def create_student(req: StudentCreate, background_tasks: BackgroundTasks):
    name = req.name.strip()
    pin = req.pin.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Name is required")
    if len(pin) < 4:
        raise HTTPException(status_code=400, detail="PIN must be at least 4 digits")
    
    req_sid = getattr(req, "student_id", None)
    student_id = req_sid.strip() if req_sid and str(req_sid).strip() else f"STU_{uuid.uuid4().hex[:4].upper()}"
    now_str = datetime.now().isoformat()
    inst = req.institute.strip() if req.institute else "Concept Suratgarh"
    cls_id = req.class_id.strip() if req.class_id else "6458707881"
    
    # If browser auto-heal passed an existing student_id and it's missing locally, check cloud backups first!
    if req_sid and str(req_sid).strip() and is_cloud_configured():
        try:
            conn_chk = get_connection()
            cur_chk = conn_chk.cursor()
            cur_chk.execute("SELECT id FROM students WHERE id = ?", (student_id,))
            found_locally = cur_chk.fetchone()
            conn_chk.close()
            if not found_locally:
                restore_db_from_cloud(DB_PATH)
        except Exception as rec_err:
            print(f"Pre-heal cloud restore warning: {rec_err}")

    conn = get_connection()
    c = conn.cursor()
    try:
        c.execute("SELECT id FROM students WHERE id = ?", (student_id,))
        existing = c.fetchone()
        if existing:
            c.execute("""
            UPDATE students SET name = ?, institute = ?, class_id = ?, pin = ? WHERE id = ?
            """, (name, inst, cls_id, pin, student_id))
        else:
            c.execute("""
            INSERT INTO students (id, name, institute, class_id, pin, is_primary, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """, (student_id, name, inst, cls_id, pin, now_str))
            
            # Seed initial starter todos for this friend
            initial_friend_todos = [
                (f"todo_{uuid.uuid4().hex[:8]}", student_id, "Physics", "Revise Rotational Motion: Moment of Inertia formulas", 0, "High", "Theory", now_str, None),
                (f"todo_{uuid.uuid4().hex[:8]}", student_id, "Physics", "Solve 15 PYQs on Mechanics & Work Power Energy", 0, "Medium", "Practice", now_str, None),
                (f"todo_{uuid.uuid4().hex[:8]}", student_id, "Chemistry", "Periodic Table trends & Chemical Bonding revision", 0, "High", "Revision", now_str, None),
                (f"todo_{uuid.uuid4().hex[:8]}", student_id, "Chemistry", "Practice GOC stability order problems", 0, "Medium", "Practice", now_str, None),
                (f"todo_{uuid.uuid4().hex[:8]}", student_id, "Mathematics", "Vector 3D: Shortest distance between skew lines", 0, "High", "Theory", now_str, None),
                (f"todo_{uuid.uuid4().hex[:8]}", student_id, "Mathematics", "Definite Integrals: Kings property practice", 0, "Medium", "Practice", now_str, None),
            ]
            c.executemany("""
            INSERT INTO todos (id, student_id, subject, text, completed, priority, category, created_at, completed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, initial_friend_todos)
            
        conn.commit()
        c.execute("SELECT id, name, institute, class_id, is_primary, created_at FROM students WHERE id = ?", (student_id,))
        row = c.fetchone()
        new_student = dict(row) if row else {"id": student_id, "name": name, "institute": inst, "class_id": cls_id, "is_primary": 0, "created_at": now_str}
    except Exception as e:
        conn.rollback()
        conn.close()
        raise HTTPException(status_code=500, detail=f"Database error creating profile: {str(e)}")
    finally:
        conn.close()
        
    # Immediately sync database + student JSON to cloud so the friend profile survives server restarts
    cloud_synced = sync_db_to_cloud(DB_PATH, student_id=student_id) if is_cloud_configured() else False
    new_student["cloud_synced"] = cloud_synced
    return new_student

@app.put("/api/students/pin")
def update_student_pin(req: StudentPinUpdate, background_tasks: BackgroundTasks):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT pin FROM students WHERE id = ?", (req.student_id.strip(),))
    student = c.fetchone()
    if not student:
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found")
    if str(student["pin"]).strip() != str(req.old_pin).strip():
        conn.close()
        raise HTTPException(status_code=401, detail="Incorrect current PIN")
    if len(str(req.new_pin).strip()) < 4:
        conn.close()
        raise HTTPException(status_code=400, detail="New PIN must be at least 4 digits")
    
    c.execute("UPDATE students SET pin = ? WHERE id = ?", (str(req.new_pin).strip(), req.student_id.strip()))
    conn.commit()
    conn.close()
    trigger_cloud_db_sync(background_tasks)
    return {"success": True, "message": "PIN updated successfully"}

# --- Admin-Only Endpoints (Strictly Restricted to Rajan / CON668 + Admin PIN) ---
def _verify_admin_access(x_student_id: Optional[str], x_admin_pin: Optional[str]):
    if (x_student_id or "").strip() != "CON668":
        raise HTTPException(status_code=403, detail="Admin access denied. Restricted to primary admin account (CON668).")
    if not x_admin_pin or not str(x_admin_pin).strip():
        raise HTTPException(status_code=401, detail="Admin PIN required.")
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT pin, is_primary FROM students WHERE id = 'CON668'")
    admin_row = c.fetchone()
    conn.close()
    if not admin_row or not admin_row["is_primary"]:
        raise HTTPException(status_code=403, detail="Primary admin account not found.")
    if str(admin_row["pin"]).strip() != str(x_admin_pin).strip():
        raise HTTPException(status_code=403, detail="Incorrect Admin PIN.")

@app.get("/api/admin/students")
def admin_list_students_with_pins(
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    x_admin_pin: Optional[str] = Header(None, alias="X-Admin-Pin")
):
    _verify_admin_access(x_student_id, x_admin_pin)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id, name, institute, class_id, pin, is_primary, created_at FROM students ORDER BY is_primary DESC, created_at ASC")
    students = []
    for r in c.fetchall():
        d = dict(r)
        sid = d["id"]
        c.execute("SELECT COUNT(*), SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END), AVG(CASE WHEN status = 'Completed' THEN marks_obtained END), MAX(CASE WHEN status = 'Completed' THEN marks_obtained END) FROM tests WHERE student_id = ?", (sid,))
        t_row = c.fetchone()
        c.execute("SELECT COUNT(*) FROM questions WHERE student_id = ?", (sid,))
        q_cnt = c.fetchone()[0]
        c.execute("SELECT COUNT(*) FROM todos WHERE student_id = ?", (sid,))
        td_cnt = c.fetchone()[0]
        c.execute("SELECT COALESCE(SUM(seconds), 0) FROM study_logs WHERE student_id = ?", (sid,))
        study_sec = c.fetchone()[0] or 0

        d["tests_count"] = t_row[0] or 0
        d["completed_tests"] = t_row[1] or 0
        d["avg_marks"] = round(t_row[2] or 0, 1)
        d["max_marks"] = round(t_row[3] or 0, 1)
        d["questions_count"] = q_cnt or 0
        d["todos_count"] = td_cnt or 0
        d["study_hours"] = round(study_sec / 3600, 1)
        students.append(d)
    conn.close()
    return {
        "students": students,
        "cloud_status": get_cloud_sync_status()
    }

@app.put("/api/admin/students/{student_id}/pin")
def admin_reset_student_pin(
    student_id: str,
    req: AdminPinReset,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    x_admin_pin: Optional[str] = Header(None, alias="X-Admin-Pin")
):
    _verify_admin_access(x_student_id, x_admin_pin)
    new_pin = str(req.new_pin).strip()
    if len(new_pin) < 4:
        raise HTTPException(status_code=400, detail="New PIN must be at least 4 digits")
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id FROM students WHERE id = ?", (student_id.strip(),))
    if not c.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found")
    c.execute("UPDATE students SET pin = ? WHERE id = ?", (new_pin, student_id.strip()))
    conn.commit()
    conn.close()
    if is_cloud_configured():
        sync_db_to_cloud(DB_PATH, student_id=student_id.strip())
    return {"success": True, "student_id": student_id.strip(), "new_pin": new_pin}

@app.delete("/api/admin/students/{student_id}")
def admin_delete_student(
    student_id: str,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    x_admin_pin: Optional[str] = Header(None, alias="X-Admin-Pin")
):
    _verify_admin_access(x_student_id, x_admin_pin)
    target_sid = student_id.strip()
    if target_sid == "CON668":
        raise HTTPException(status_code=400, detail="Cannot delete primary admin account (CON668)")
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id FROM students WHERE id = ?", (target_sid,))
    if not c.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found")
    c.execute("DELETE FROM tests WHERE student_id = ?", (target_sid,))
    c.execute("DELETE FROM questions WHERE student_id = ?", (target_sid,))
    c.execute("DELETE FROM todos WHERE student_id = ?", (target_sid,))
    c.execute("DELETE FROM study_logs WHERE student_id = ?", (target_sid,))
    c.execute("DELETE FROM students WHERE id = ?", (target_sid,))
    conn.commit()
    conn.close()
    if is_cloud_configured():
        sync_db_to_cloud(DB_PATH)
    return {"success": True, "deleted_student_id": target_sid}

@app.get("/api/schedule")
def get_schedule(
    phase: Optional[str] = None,
    search: Optional[str] = None,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    
    # Dynamically determine today & tomorrow in local date (YYYY-MM-DD)
    today_str = datetime.now().strftime("%Y-%m-%d")
    tomorrow_str = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
    
    # Get completed tests and marks from tests table FOR THIS SPECIFIC STUDENT
    c.execute("SELECT id, marks_obtained, status FROM tests WHERE student_id = ?", (sid,))
    completed_map = {r[0]: (r[1], r[2]) for r in c.fetchall()}
    
    query = "SELECT * FROM schedule WHERE 1=1"
    params = []
    if phase and phase != "All":
        query += " AND phase LIKE ?"
        params.append(f"%{phase}%")
    if search:
        query += " AND (test LIKE ? OR physics LIKE ? OR chemistry LIKE ? OR maths LIKE ? OR date LIKE ?)"
        s = f"%{search}%"
        params.extend([s, s, s, s, s])
    query += " ORDER BY date ASC"
    c.execute(query, params)
    
    rows = []
    for r in c.fetchall():
        d = dict(r)
        tid = d["id"]
        tdate = d["date"]
        
        # Calculate dynamic status automatically based on real date and completion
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
    return rows

@app.get("/api/stats")
def get_stats(
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    
    # Tests summary (Completed tests)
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
    WHERE student_id = ? AND status = 'Completed'
    """, (sid,))
    row = dict(c.fetchone() or {})
    
    # Total tests overall for this student
    c.execute("SELECT COUNT(*) FROM tests WHERE student_id = ?", (sid,))
    total_tests_overall = c.fetchone()[0]
    
    # Unattempted tests count for this student
    c.execute("SELECT COUNT(*) FROM tests WHERE student_id = ? AND status = 'Unattempted'", (sid,))
    unattempted_tests_count = c.fetchone()[0]
    
    # Most recent completed test benchmark for this student
    c.execute("SELECT * FROM tests WHERE student_id = ? AND status = 'Completed' ORDER BY date DESC, id DESC LIMIT 1", (sid,))
    recent_test_row = c.fetchone()
    recent_test = dict(recent_test_row) if recent_test_row else {}
    
    # Item counts by item_type for questions
    c.execute("SELECT item_type, COUNT(*) as count FROM questions WHERE student_id = ? GROUP BY item_type", (sid,))
    type_counts = {r["item_type"]: r["count"] for r in c.fetchall()}
    
    conn.close()
    
    return {
        "total_tests": total_tests_overall,
        "total_attempted_tests": row.get("total_tests_attempted") or 0,
        "unattempted_tests_count": unattempted_tests_count,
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

@app.get("/api/tests")
def get_tests(
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT * FROM tests WHERE student_id = ? ORDER BY date DESC, id DESC", (sid,))
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.get("/api/questions")
def get_questions(
    subject: Optional[str] = None,
    status: Optional[str] = None,
    item_type: Optional[str] = None,
    test_id: Optional[str] = None,
    search: Optional[str] = None,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    
    query = "SELECT * FROM questions WHERE student_id = ?"
    params = [sid]
    
    if item_type and item_type.lower() != "all":
        query += " AND LOWER(item_type) = LOWER(?)"
        params.append(item_type)

    if subject and subject.lower() != "all":
        query += " AND LOWER(subject) = LOWER(?)"
        params.append(subject)
        
    if status and status.lower() != "all":
        query += " AND LOWER(status) = LOWER(?)"
        params.append(status)
        
    if test_id and test_id.lower() != "all":
        query += " AND test_id = ?"
        params.append(test_id)
        
    if search:
        query += " AND (chapter LIKE ? OR question_text LIKE ? OR notes LIKE ?)"
        s = f"%{search}%"
        params.extend([s, s, s])
        
    query += " ORDER BY question_number ASC"
    c.execute(query, params)
    
    rows = []
    for r in c.fetchall():
        d = dict(r)
        try:
            d["options"] = json.loads(d["options_json"]) if d["options_json"] else []
        except:
            d["options"] = []
        rows.append(d)
        
    conn.close()
    return rows

@app.post("/api/ingest")
def ingest_real_data(
    payload: IngestPayload,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    """
    Ingests 100% accurate test marks and questions directly from Teachmint extraction.
    """
    sid = payload.student_id or x_student_id or "CON668"
    conn = get_connection()
    c = conn.cursor()
    
    if payload.student_name:
        c.execute("UPDATE students SET name = ? WHERE id = ?", (payload.student_name.strip(), sid))
    
    # Update or insert tests for this student
    for t in payload.tests:
        tid = t.get("id") or t.get("test_id") or ""
        ttitle = t.get("title") or t.get("test") or tid
        tid_title = (tid + " " + ttitle).lower()
        is_rpt = "rpt" in tid_title or "rbt" in tid_title
        default_max = 300 if is_rpt else 180
        default_total_q = 75 if is_rpt else 45
        
        test_max_marks = t.get("max_marks") or default_max
        test_total_q = t.get("total_questions") or default_total_q
        marks_obtained = t.get("marks_obtained", 0)
        status = t.get("status", "Completed")

        c.execute("""
        INSERT OR REPLACE INTO tests (
            id, student_id, title, date, max_marks, marks_obtained, topper_marks, your_time, topper_time,
            physics_marks, chemistry_marks, maths_marks, total_questions, correct_count,
            wrong_count, unattempted_count, accuracy, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            tid, sid, ttitle, t.get("date", ""), test_max_marks,
            marks_obtained, t.get("topper_marks", 240 if is_rpt else 154),
            t.get("your_time", "02:30:00" if is_rpt else "01:29:49"),
            t.get("topper_time", "02:15:00" if is_rpt else "01:23:01"),
            t.get("physics_marks", 0), t.get("chemistry_marks", 0), t.get("maths_marks", 0),
            test_total_q, t.get("correct_count", 0), t.get("wrong_count", 0),
            t.get("unattempted_count", 0), t.get("accuracy", 0), status
        ))
        
    # Insert or update questions for this student
    for q in payload.questions:
        options_str = json.dumps(q.get("options", [])) if isinstance(q.get("options"), list) else q.get("options_json", "[]")
        qid = q.get("id") or f"q_{sid}_{q.get('test_id')}_{q.get('question_number')}"
        c.execute("""
        INSERT OR REPLACE INTO questions (
            id, student_id, test_id, test_title, item_type, subject, section, question_number,
            question_text, options_json, given_answer, correct_answer, explanation,
            chapter, mistake_reason, difficulty, time_spent, diagram_svg, screenshot_url, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            qid, sid, q["test_id"], q.get("test_title", ""), q.get("item_type", "wrong"),
            q.get("subject", "Physics"), q.get("section", "Section 1"), q["question_number"],
            q.get("question_text", ""), options_str, q.get("given_answer", ""),
            q.get("correct_answer", ""), q.get("explanation", ""), q.get("chapter", ""),
            q.get("mistake_reason", "Conceptual Gap"), q.get("difficulty", "Medium"),
            q.get("time_spent", "1m 30s"), q.get("diagram_svg", ""), q.get("screenshot_url", ""),
            q.get("status", "to_solve"), q.get("notes", ""), datetime.now().isoformat()
        ))
        
    conn.commit()
    conn.close()
    cloud_synced = sync_db_to_cloud(DB_PATH, student_id=sid) if is_cloud_configured() else False
    cloud_err = get_cloud_sync_status().get("last_sync_error")
    return {
        "success": True,
        "tests_updated": len(payload.tests),
        "questions_updated": len(payload.questions),
        "cloud_synced": cloud_synced,
        "cloud_error": cloud_err,
    }

@app.patch("/api/questions/{question_id}")
def update_question(question_id: str, update: QuestionUpdate):
    conn = get_connection()
    c = conn.cursor()
    
    fields = []
    values = []
    
    if update.status is not None:
        fields.append("status = ?")
        values.append(update.status)
    if update.mistake_reason is not None:
        fields.append("mistake_reason = ?")
        values.append(update.mistake_reason)
    if update.notes is not None:
        fields.append("notes = ?")
        values.append(update.notes)
    if update.chapter is not None:
        fields.append("chapter = ?")
        values.append(update.chapter)
        
    if not fields:
        raise HTTPException(status_code=400, detail="No fields provided to update")
        
    values.append(question_id)
    sql = f"UPDATE questions SET {', '.join(fields)} WHERE id = ?"
    c.execute(sql, values)
    conn.commit()
    
    c.execute("SELECT * FROM questions WHERE id = ?", (question_id,))
    row = c.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=404, detail="Question not found")
        
    d = dict(row)
    d["options"] = json.loads(d["options_json"]) if d["options_json"] else []
    trigger_cloud_db_sync()
    return d

@app.post("/api/upload-screenshot")
async def upload_screenshot(
    file: UploadFile = File(...),
    question_id: Optional[str] = Form(None)
):
    contents = await file.read()
    cloud_res = upload_image_to_cloud(contents, file.filename)
    if cloud_res and cloud_res.get("url"):
        url = cloud_res["url"]
        filename = file.filename
    else:
        filename = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{file.filename}"
        file_path = UPLOAD_DIR / filename
        with open(file_path, "wb") as f:
            f.write(contents)
        url = f"/uploads/questions/{filename}"
    
    if question_id:
        conn = get_connection()
        c = conn.cursor()
        c.execute("UPDATE questions SET screenshot_url = ? WHERE id = ?", (url, question_id))
        conn.commit()
        conn.close()
        trigger_cloud_db_sync()
        
    return {"url": url, "filename": filename, "message": "Screenshot uploaded successfully"}

@app.post("/api/sync")
async def trigger_sync(background_tasks: BackgroundTasks, payload: SyncRequest = SyncRequest()):
    if SYNC_STATE["is_syncing"]:
        return {"status": "already_syncing", "message": "A sync is already in progress"}
        
    background_tasks.add_task(run_teachmint_sync, payload.class_id, payload.headless)
    return {"status": "started", "message": "Portal sync started in background"}

@app.get("/api/sync/status")
def get_sync_status():
    return get_sync_state()

# --- Todos API Endpoints (Subject-wise To-Do Tracker) ---

@app.get("/api/todos")
def get_todos(
    subject: Optional[str] = None,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    query = "SELECT * FROM todos WHERE student_id = ?"
    params = [sid]
    if subject:
        query += " AND LOWER(subject) = LOWER(?)"
        params.append(subject)
    query += " ORDER BY completed ASC, created_at DESC"
    c.execute(query, params)
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.post("/api/todos")
def create_todo(
    todo: TodoCreate,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = x_student_id or "CON668"
    conn = get_connection()
    c = conn.cursor()
    todo_id = f"todo_{uuid.uuid4().hex[:10]}"
    now = datetime.utcnow().isoformat()
    
    # Normalize subject name
    sub = todo.subject.strip()
    if sub.lower().startswith("phy"):
        sub = "Physics"
    elif sub.lower().startswith("chem"):
        sub = "Chemistry"
    elif sub.lower().startswith("math"):
        sub = "Mathematics"

    c.execute("""
    INSERT INTO todos (id, student_id, subject, text, completed, priority, category, created_at, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (todo_id, sid, sub, todo.text.strip(), 0, todo.priority or "Medium", todo.category or "Practice", now, None))
    conn.commit()

    c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
    row = dict(c.fetchone())
    conn.close()
    trigger_cloud_db_sync()
    return row

@app.put("/api/todos/{todo_id}")
def update_todo(todo_id: str, update: TodoUpdate):
    conn = get_connection()
    c = conn.cursor()
    
    c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
    current = c.fetchone()
    if not current:
        conn.close()
        raise HTTPException(status_code=404, detail="Task not found")
        
    current = dict(current)
    fields = []
    values = []
    
    if update.subject is not None:
        sub = update.subject.strip()
        if sub.lower().startswith("phy"):
            sub = "Physics"
        elif sub.lower().startswith("chem"):
            sub = "Chemistry"
        elif sub.lower().startswith("math"):
            sub = "Mathematics"
        fields.append("subject = ?")
        values.append(sub)
        
    if update.text is not None:
        fields.append("text = ?")
        values.append(update.text.strip())
        
    if update.priority is not None:
        fields.append("priority = ?")
        values.append(update.priority)
        
    if update.category is not None:
        fields.append("category = ?")
        values.append(update.category)
        
    if update.completed is not None:
        fields.append("completed = ?")
        values.append(int(update.completed))
        if update.completed == 1 and current["completed"] == 0:
            fields.append("completed_at = ?")
            values.append(datetime.utcnow().isoformat())
        elif update.completed == 0 and current["completed"] == 1:
            fields.append("completed_at = ?")
            values.append(None)
            
    if not fields:
        conn.close()
        return current
        
    values.append(todo_id)
    c.execute(f"UPDATE todos SET {', '.join(fields)} WHERE id = ?", values)
    conn.commit()
    
    c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
    updated = dict(c.fetchone())
    conn.close()
    trigger_cloud_db_sync()
    return updated

@app.delete("/api/todos/{todo_id}")
def delete_todo(todo_id: str):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id FROM todos WHERE id = ?", (todo_id,))
    if not c.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Task not found")
        
    c.execute("DELETE FROM todos WHERE id = ?", (todo_id,))
    conn.commit()
    conn.close()
    trigger_cloud_db_sync()
    return {"status": "deleted", "id": todo_id}

# --- Profile Endpoints ---
@app.get("/api/profile")
def get_profile(
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id, name, institute, class_id, is_primary FROM students WHERE id = ?", (sid,))
    student = c.fetchone()
    conn.close()
    if student:
        return {
            "student_name": student["name"],
            "student_id": student["id"],
            "institute": student["institute"],
            "class_id": student["class_id"],
            "is_primary": bool(student["is_primary"])
        }
    return {
        "student_name": "Rajan Thakral",
        "student_id": "CON668",
        "institute": "Concept Suratgarh",
        "class_id": "6458707881",
        "is_primary": True
    }

@app.post("/api/profile")
def update_profile(
    profile: ProfileData,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = profile.student_id or x_student_id or "CON668"
    conn = get_connection()
    c = conn.cursor()
    fields = []
    params = []
    if profile.student_name is not None and profile.student_name.strip():
        fields.append("name = ?")
        params.append(profile.student_name.strip())
    if profile.institute is not None and profile.institute.strip():
        fields.append("institute = ?")
        params.append(profile.institute.strip())
    if profile.class_id is not None and profile.class_id.strip():
        fields.append("class_id = ?")
        params.append(profile.class_id.strip())
    if fields:
        params.append(sid)
        c.execute(f"UPDATE students SET {', '.join(fields)} WHERE id = ?", params)
        conn.commit()
        trigger_cloud_db_sync()
    conn.close()
    return get_profile(x_student_id=sid)

# --- Resources & Challenges API Endpoints ---
@app.get("/api/resources")
def get_resources(
    subject: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None
):
    conn = get_connection()
    c = conn.cursor()
    query = "SELECT * FROM resources WHERE 1=1"
    params = []
    
    if subject and subject.lower() != "all":
        query += " AND LOWER(subject) = LOWER(?)"
        params.append(subject)
        
    if category and category.lower() != "all":
        query += " AND LOWER(category) = LOWER(?)"
        params.append(category)
        
    if search:
        query += " AND (title LIKE ? OR filename LIKE ? OR notes LIKE ?)"
        s = f"%{search}%"
        params.extend([s, s, s])
        
    query += " ORDER BY subject ASC, category ASC, title ASC"
    c.execute(query, params)
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.get("/api/resources/{resource_id}/file")
def get_resource_file(resource_id: str):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT file_path, filename FROM resources WHERE id = ?", (resource_id,))
    row = c.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Resource not found in library")
        
    raw_path = row["file_path"]
    filename = row["filename"]
    
    # If stored in Cloudinary / cloud storage, redirect directly
    if raw_path.startswith("http://") or raw_path.startswith("https://"):
        return RedirectResponse(url=raw_path)
    
    # Robust resolution across Windows, Render Linux, and relative paths
    candidates = [
        Path(raw_path),
        Path(__file__).parent / raw_path,
        Path(__file__).parent.parent / raw_path,
        RESOURCE_UPLOAD_DIR / "Challenges" / filename,
        RESOURCE_UPLOAD_DIR / "Physics" / filename,
        RESOURCE_UPLOAD_DIR / "Chemistry" / filename,
        RESOURCE_UPLOAD_DIR / "Mathematics" / filename,
        Path(r"d:\lacture\JEE 2027 Challenges-20261125T153613Z-1-001\JEE 2027 Challenges") / filename
    ]
    
    target_file = None
    for cand in candidates:
        if cand.exists() and cand.is_file():
            target_file = cand
            break
            
    if not target_file:
        # Search recursively inside RESOURCE_UPLOAD_DIR
        for found in RESOURCE_UPLOAD_DIR.rglob(filename):
            if found.is_file():
                target_file = found
                break
                
    if not target_file:
        raise HTTPException(status_code=404, detail=f"PDF document '{filename}' is not available on disk.")
        
    return FileResponse(
        path=str(target_file),
        media_type="application/pdf",
        filename=filename,
        content_disposition_type="inline"
    )

@app.put("/api/resources/{resource_id}/progress")
def update_resource_progress(resource_id: str, update: ResourceProgressUpdate):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id FROM resources WHERE id = ?", (resource_id,))
    if not c.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Resource not found")
        
    c.execute("UPDATE resources SET last_page = ? WHERE id = ?", (max(1, update.last_page), resource_id))
    if update.notes is not None:
        c.execute("UPDATE resources SET notes = ? WHERE id = ?", (update.notes, resource_id))
        
    conn.commit()
    c.execute("SELECT * FROM resources WHERE id = ?", (resource_id,))
    updated = dict(c.fetchone())
    conn.close()
    trigger_cloud_db_sync()
    return updated

@app.put("/api/resources/{resource_id}")
def update_resource(resource_id: str, update: ResourceUpdate):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id FROM resources WHERE id = ?", (resource_id,))
    if not c.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Resource not found")
    
    fields = []
    params = []
    if update.title is not None and update.title.strip():
        fields.append("title = ?")
        params.append(update.title.strip())
    if update.category is not None and update.category.strip():
        fields.append("category = ?")
        params.append(update.category.strip())
    if update.subject is not None and update.subject.strip():
        fields.append("subject = ?")
        params.append(update.subject.strip())
    if update.notes is not None:
        fields.append("notes = ?")
        params.append(update.notes.strip())
    if update.last_page is not None and update.last_page > 0:
        fields.append("last_page = ?")
        params.append(update.last_page)
        
    if fields:
        params.append(resource_id)
        c.execute(f"UPDATE resources SET {', '.join(fields)} WHERE id = ?", params)
        conn.commit()
        
    c.execute("SELECT * FROM resources WHERE id = ?", (resource_id,))
    updated = dict(c.fetchone())
    conn.close()
    if fields:
        trigger_cloud_db_sync()
    return updated

@app.get("/api/storage-status")
def get_storage_status():
    cloud_status = get_cloud_sync_status()
    cloud_ok = cloud_status.get("cloud_configured", False)
    return {
        **cloud_status,
        "provider": "Cloudinary (Free 25GB Tier)" if cloud_ok else "Local Disk (Render ephemeral)",
        "message": "Cloud storage active - profiles, marks & uploads persist across restarts" if cloud_ok else "CLOUDINARY_URL not set or invalid on server — data resets on Render sleep!"
    }

@app.post("/api/storage-sync")
def trigger_manual_cloud_sync():
    if not is_cloud_configured():
        return {"success": False, "message": "Cloudinary credentials not configured on server"}
    ok = sync_db_to_cloud(DB_PATH)
    return {"success": ok, **get_cloud_sync_status()}

@app.post("/api/cloud-recover")
def trigger_cloud_recover():
    if not is_cloud_configured():
        return {"success": False, "message": "Cloudinary credentials not configured on server"}
    ok = restore_db_from_cloud(DB_PATH)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id, name FROM students")
    students = [dict(r) for r in c.fetchall()]
    c.execute("SELECT student_id, COUNT(*) as cnt FROM tests GROUP BY student_id")
    test_counts = {r["student_id"]: r["cnt"] for r in c.fetchall()}
    conn.close()
    return {
        "success": ok,
        **get_cloud_sync_status(),
        "students": students,
        "test_counts": test_counts,
    }

@app.post("/api/resources/upload")
async def upload_resource(
    file: UploadFile = File(...),
    subject: str = Form("Physics"),
    category: str = Form("Challenges & PYQs"),
    title: Optional[str] = Form(None)
):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")
        
    # Standardize subject
    sub_clean = "Physics"
    if subject.lower().startswith("chem"):
        sub_clean = "Chemistry"
    elif subject.lower().startswith("math"):
        sub_clean = "Mathematics"
        
    contents = await file.read()
    size_mb = round(len(contents) / (1024 * 1024), 2)
    
    # Calculate pages using pypdf if available
    pages = 1
    try:
        import pypdf
        import io
        reader = pypdf.PdfReader(io.BytesIO(contents))
        pages = len(reader.pages)
    except Exception:
        pass
        
    # Cloudinary permanent cloud storage with local fallback
    cloud_res = upload_pdf_to_cloud(contents, file.filename)
    if cloud_res and cloud_res.get("url"):
        stored_path = cloud_res["url"]
        if cloud_res.get("pages") and cloud_res["pages"] > 1:
            pages = cloud_res["pages"]
    else:
        sub_dir = RESOURCE_UPLOAD_DIR / sub_clean
        sub_dir.mkdir(parents=True, exist_ok=True)
        clean_fname = file.filename.replace(" ", "_")
        target_path = sub_dir / f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{clean_fname}"
        with open(target_path, "wb") as f:
            f.write(contents)
        stored_path = str(target_path)
        
    display_title = title.strip() if title and title.strip() else file.filename[:-4].replace("_", " ")
    res_id = f"res_{uuid.uuid4().hex[:12]}"
    
    conn = get_connection()
    c = conn.cursor()
    c.execute("""
    INSERT INTO resources (id, title, filename, file_path, subject, category, file_size_mb, total_pages, last_page, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, '', ?)
    """, (res_id, display_title, file.filename, stored_path, sub_clean, category, size_mb, pages, datetime.now().isoformat()))
    conn.commit()
    c.execute("SELECT * FROM resources WHERE id = ?", (res_id,))
    new_res = dict(c.fetchone())
    conn.close()
    trigger_cloud_db_sync()
    return new_res

@app.delete("/api/resources/{resource_id}")
def delete_resource(resource_id: str):
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT file_path FROM resources WHERE id = ?", (resource_id,))
    row = c.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Resource not found")
        
    file_path = Path(row["file_path"])
    # If file was uploaded into RESOURCE_UPLOAD_DIR, remove it
    if RESOURCE_UPLOAD_DIR in file_path.parents and file_path.exists():
        try:
            file_path.unlink()
        except Exception:
            pass
            
    c.execute("DELETE FROM resources WHERE id = ?", (resource_id,))
    conn.commit()
    conn.close()
    trigger_cloud_db_sync()
    return {"status": "deleted", "id": resource_id}

# --- Daily Study Hours, Analytics & Streaks ---
@app.get("/api/study-stats")
def get_study_stats(
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT * FROM study_logs WHERE student_id = ? ORDER BY date ASC", (sid,))
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    
    today_str = datetime.now().strftime("%Y-%m-%d")
    log_map = {r["date"]: r for r in rows}
    
    today_sec = log_map.get(today_str, {}).get("seconds", 0)
    today_goal = log_map.get(today_str, {}).get("goal_seconds", 21600)
    
    # Calculate streak (minimum 1800s / 30 mins to count as active day)
    current_streak = 0
    check_date = datetime.now().date()
    if today_sec < 1800:
        check_date = check_date - timedelta(days=1)
        
    while True:
        d_str = check_date.strftime("%Y-%m-%d")
        if d_str in log_map and log_map[d_str]["seconds"] >= 1800:
            current_streak += 1
            check_date -= timedelta(days=1)
        else:
            break
            
    total_seconds = sum(r["seconds"] for r in rows)
    seven_days_ago = (datetime.now().date() - timedelta(days=6)).strftime("%Y-%m-%d")
    weekly_seconds = sum(r["seconds"] for r in rows if r["date"] >= seven_days_ago)
    active_days_count = len([r for r in rows if r["seconds"] >= 1800])
    avg_seconds = total_seconds / max(1, active_days_count) if active_days_count else 0
    
    return {
        "logs": rows,
        "today_str": today_str,
        "today_seconds": today_sec,
        "today_goal_seconds": today_goal,
        "today_percentage": min(100, round((today_sec / max(1, today_goal)) * 100)) if today_goal else 0,
        "current_streak": max(current_streak, 1 if today_sec >= 1800 else 0),
        "total_hours": round(total_seconds / 3600, 1),
        "weekly_hours": round(weekly_seconds / 3600, 1),
        "daily_avg_hours": round(avg_seconds / 3600, 1)
    }

@app.post("/api/study-stats/sync")
def sync_study_log(
    req: StudySyncRequest,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = x_student_id or "CON668"
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT seconds, goal_seconds, sessions_count FROM study_logs WHERE date = ? AND student_id = ?", (req.date, sid))
    existing = c.fetchone()
    now_str = datetime.now().isoformat()
    if existing:
        new_sec = max(existing["seconds"], req.seconds)
        goal = req.goal_seconds or existing["goal_seconds"]
        c.execute("""
        UPDATE study_logs SET seconds = ?, goal_seconds = ?, updated_at = ? WHERE date = ? AND student_id = ?
        """, (new_sec, goal, now_str, req.date, sid))
    else:
        c.execute("""
        INSERT INTO study_logs (date, student_id, seconds, goal_seconds, sessions_count, notes, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?)
        """, (req.date, sid, req.seconds, req.goal_seconds or 21600, req.notes or '', now_str))
        
    conn.commit()
    conn.close()
    trigger_cloud_db_sync()
    return {"status": "ok", "date": req.date}

@app.post("/api/study-stats/log-offline")
def log_offline_study(
    req: StudyManualLogRequest,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = x_student_id or "CON668"
    target_date = req.date or datetime.now().strftime("%Y-%m-%d")
    add_sec = max(1, req.minutes * 60)
    now_str = datetime.now().isoformat()
    
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT seconds, goal_seconds, sessions_count, notes FROM study_logs WHERE date = ? AND student_id = ?", (target_date, sid))
    existing = c.fetchone()
    if existing:
        new_sec = existing["seconds"] + add_sec
        new_count = existing["sessions_count"] + 1
        note_str = (existing["notes"] + " | " + req.note) if existing["notes"] else req.note
        c.execute("""
        UPDATE study_logs SET seconds = ?, sessions_count = ?, notes = ?, updated_at = ? WHERE date = ? AND student_id = ?
        """, (new_sec, new_count, note_str, now_str, target_date, sid))
    else:
        c.execute("""
        INSERT INTO study_logs (date, student_id, seconds, goal_seconds, sessions_count, notes, updated_at)
        VALUES (?, ?, ?, 21600, 1, ?, ?)
        """, (target_date, sid, add_sec, req.note or 'Offline Study', now_str))
        
    conn.commit()
    conn.close()
    trigger_cloud_db_sync()
    return {"status": "ok", "date": target_date, "added_seconds": add_sec}

@app.put("/api/study-stats/goal")
def set_study_goal(
    req: StudyGoalRequest,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = x_student_id or "CON668"
    new_goal_sec = int(max(1, req.goal_hours) * 3600)
    today_str = datetime.now().strftime("%Y-%m-%d")
    conn = get_connection()
    c = conn.cursor()
    c.execute("UPDATE study_logs SET goal_seconds = ? WHERE student_id = ? AND date >= ?", (new_goal_sec, sid, today_str))
    conn.commit()
    conn.close()
    trigger_cloud_db_sync()
    return {"status": "ok", "goal_seconds": new_goal_sec, "goal_hours": req.goal_hours}

# --- Chapter-wise Question Screenshot Vault Endpoints ---
@app.get("/api/chapter-screenshots")
def get_chapter_screenshots(
    subject: Optional[str] = None,
    chapter: Optional[str] = None,
    search: Optional[str] = None,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Query(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    conn = get_connection()
    c = conn.cursor()
    query = "SELECT * FROM question_screenshots WHERE student_id = ?"
    params: List[Any] = [sid]
    if subject and subject.lower() != "all":
        query += " AND LOWER(subject) = LOWER(?)"
        params.append(_normalize_subject(subject))
    if chapter and chapter.lower() != "all":
        query += " AND chapter = ?"
        params.append(chapter)
    if search and search.strip():
        s = f"%{search.strip()}%"
        query += " AND (title LIKE ? OR note LIKE ? OR chapter LIKE ? OR tag LIKE ?)"
        params.extend([s, s, s, s])
    query += " ORDER BY created_at DESC"
    c.execute(query, params)
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.post("/api/chapter-screenshots/upload")
async def upload_chapter_screenshot(
    file: UploadFile = File(...),
    subject: str = Form("Physics"),
    chapter: str = Form("Units & Measurements"),
    title: Optional[str] = Form(""),
    note: Optional[str] = Form(""),
    tag: Optional[str] = Form("Revision"),
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id"),
    student_id: Optional[str] = Form(None)
):
    sid = resolve_student_id(x_student_id, student_id)
    sub_clean = _normalize_subject(subject)
    chap_clean = chapter.strip() or "General"
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty image file")

    orig_name = file.filename or "pasted_question.png"
    cloud_res = upload_image_to_cloud(contents, orig_name, folder="jee_chapter_snaps")
    if cloud_res and cloud_res.get("url"):
        image_url = cloud_res["url"]
    else:
        snap_dir = UPLOAD_DIR / "chapter_snaps"
        snap_dir.mkdir(parents=True, exist_ok=True)
        safe_name = orig_name.replace(" ", "_")
        local_name = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}_{safe_name}"
        local_path = snap_dir / local_name
        with open(local_path, "wb") as f:
            f.write(contents)
        image_url = f"/uploads/questions/chapter_snaps/{local_name}"

    snap_id = f"snap_{uuid.uuid4().hex[:12]}"
    now_str = datetime.now().isoformat()
    conn = get_connection()
    c = conn.cursor()
    c.execute("""
    INSERT INTO question_screenshots (id, student_id, subject, chapter, image_url, title, note, tag, revised, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    """, (snap_id, sid, sub_clean, chap_clean, image_url, (title or "").strip(), (note or "").strip(), (tag or "Revision").strip(), now_str))
    conn.commit()
    c.execute("SELECT * FROM question_screenshots WHERE id = ?", (snap_id,))
    new_snap = dict(c.fetchone())
    conn.close()

    if is_cloud_configured():
        sync_db_to_cloud(DB_PATH, student_id=sid)
    return new_snap

@app.patch("/api/chapter-screenshots/{snap_id}")
def update_chapter_screenshot(
    snap_id: str,
    update: ChapterScreenshotUpdate,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = resolve_student_id(x_student_id, None)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT * FROM question_screenshots WHERE id = ? AND student_id = ?", (snap_id, sid))
    if not c.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Screenshot not found")

    fields = []
    params: List[Any] = []
    if update.title is not None:
        fields.append("title = ?")
        params.append(update.title.strip())
    if update.note is not None:
        fields.append("note = ?")
        params.append(update.note.strip())
    if update.tag is not None:
        fields.append("tag = ?")
        params.append(update.tag.strip())
    if update.revised is not None:
        fields.append("revised = ?")
        params.append(int(update.revised))
    if update.subject is not None:
        fields.append("subject = ?")
        params.append(_normalize_subject(update.subject))
    if update.chapter is not None:
        fields.append("chapter = ?")
        params.append(update.chapter.strip())

    if fields:
        params.extend([snap_id, sid])
        c.execute(f"UPDATE question_screenshots SET {', '.join(fields)} WHERE id = ? AND student_id = ?", params)
        conn.commit()

    c.execute("SELECT * FROM question_screenshots WHERE id = ?", (snap_id,))
    updated = dict(c.fetchone())
    conn.close()
    if fields:
        trigger_cloud_db_sync()
    return updated

@app.delete("/api/chapter-screenshots/{snap_id}")
def delete_chapter_screenshot(
    snap_id: str,
    x_student_id: Optional[str] = Header(None, alias="X-Student-Id")
):
    sid = resolve_student_id(x_student_id, None)
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT image_url FROM question_screenshots WHERE id = ? AND student_id = ?", (snap_id, sid))
    row = c.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Screenshot not found")

    img_url = row["image_url"] or ""
    if img_url.startswith("/uploads/questions/chapter_snaps/"):
        local_name = img_url.split("/uploads/questions/chapter_snaps/")[-1]
        local_path = UPLOAD_DIR / "chapter_snaps" / local_name
        if local_path.exists():
            try:
                local_path.unlink()
            except Exception:
                pass

    c.execute("DELETE FROM question_screenshots WHERE id = ? AND student_id = ?", (snap_id, sid))
    conn.commit()
    conn.close()
    trigger_cloud_db_sync()
    return {"status": "deleted", "id": snap_id}

# --- Serve Prebuilt React Frontend ---
# Find dist directory in parent frontend or local folder
FRONTEND_DIST = None
for candidate in [
    Path(__file__).parent.parent / "frontend" / "dist",
    Path(__file__).parent / "dist",
    Path(__file__).parent.parent / "dist",
]:
    if candidate.exists() and (candidate / "index.html").exists():
        FRONTEND_DIST = candidate
        break

if FRONTEND_DIST:
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        # Don't intercept API or upload calls
        if full_path.startswith("api/") or full_path.startswith("uploads/"):
            raise HTTPException(status_code=404, detail="Not Found")
        target_file = FRONTEND_DIST / full_path
        if full_path and target_file.exists() and target_file.is_file():
            return FileResponse(target_file)
        return FileResponse(FRONTEND_DIST / "index.html")

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    host = os.environ.get("HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=False)
