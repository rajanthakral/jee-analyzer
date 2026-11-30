import os
import json
import asyncio
import uuid
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query, BackgroundTasks, UploadFile, File, Form, Body
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime

from database import init_db, get_connection, UPLOAD_DIR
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

@app.on_event("startup")
def startup_event():
    init_db()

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

@app.get("/api/schedule")
def get_schedule(phase: Optional[str] = None, search: Optional[str] = None):
    conn = get_connection()
    c = conn.cursor()
    query = "SELECT * FROM schedule WHERE 1=1"
    params = []
    if phase and phase != "All":
        query += " AND phase LIKE ?"
        params.append(f"%{phase}%")
    if search:
        query += " AND (test LIKE ? OR physics LIKE ? OR chemistry LIKE ? OR maths LIKE ?)"
        s = f"%{search}%"
        params.extend([s, s, s, s])
    query += " ORDER BY date ASC"
    c.execute(query, params)
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.get("/api/stats")
def get_stats():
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
    WHERE status = 'Completed'
    """)
    row = dict(c.fetchone())
    
    # Total tests overall (including unattempted DTS-06)
    c.execute("SELECT COUNT(*) FROM tests")
    total_tests_overall = c.fetchone()[0]
    
    # Unattempted tests count
    c.execute("SELECT COUNT(*) FROM tests WHERE status = 'Unattempted'")
    unattempted_tests_count = c.fetchone()[0]
    
    # Most recent completed test benchmark
    c.execute("SELECT * FROM tests WHERE id = 'dts-05' LIMIT 1")
    recent_test_row = c.fetchone()
    recent_test = dict(recent_test_row) if recent_test_row else {}
    
    # Item counts by item_type for questions
    c.execute("SELECT item_type, COUNT(*) as count FROM questions GROUP BY item_type")
    type_counts = {r["item_type"]: r["count"] for r in c.fetchall()}
    
    conn.close()
    
    return {
        "total_tests": total_tests_overall,
        "total_attempted_tests": row["total_tests_attempted"] or 0,
        "unattempted_tests_count": unattempted_tests_count,
        "avg_marks": round(row["avg_marks"] or 0, 1),
        "max_marks_obtained": round(row["max_marks_obtained"] or 0, 1),
        "min_marks_obtained": round(row["min_marks_obtained"] or 0, 1),
        "avg_physics": round(row["avg_physics"] or 0, 1),
        "avg_chemistry": round(row["avg_chemistry"] or 0, 1),
        "avg_maths": round(row["avg_maths"] or 0, 1),
        "avg_accuracy": round(row["avg_accuracy"] or 0, 1),
        "total_wrongs": row["total_wrongs"] or 0,
        "total_corrects": row["total_corrects"] or 0,
        "total_wrong_questions": type_counts.get("wrong", 0),
        "total_unattempted_questions": type_counts.get("unattempted", 0),
        "total_correct_questions": type_counts.get("correct", 0),
        "recent_benchmark": recent_test
    }

@app.get("/api/tests")
def get_tests():
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT * FROM tests ORDER BY date DESC, id DESC")
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.get("/api/questions")
def get_questions(
    subject: Optional[str] = None,
    status: Optional[str] = None,
    item_type: Optional[str] = None,
    test_id: Optional[str] = None,
    search: Optional[str] = None
):
    conn = get_connection()
    c = conn.cursor()
    
    query = "SELECT * FROM questions WHERE 1=1"
    params = []
    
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
def ingest_real_data(payload: IngestPayload):
    """
    Ingests 100% accurate test marks and questions directly from Teachmint extraction.
    """
    conn = get_connection()
    c = conn.cursor()
    
    if payload.student_name:
        c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_name', ?)", (payload.student_name.strip(),))
    if payload.student_id:
        c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_id', ?)", (payload.student_id.strip(),))
    
    # Update or insert tests
    for t in payload.tests:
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
        
    # Insert or update questions
    for q in payload.questions:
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
            q.get("status", "to_solve"), q.get("notes", ""), datetime.now().isoformat()
        ))
        
    conn.commit()
    conn.close()
    return {"success": True, "tests_updated": len(payload.tests), "questions_updated": len(payload.questions)}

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
    return d

@app.post("/api/upload-screenshot")
async def upload_screenshot(
    file: UploadFile = File(...),
    question_id: Optional[str] = Form(None)
):
    filename = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{file.filename}"
    file_path = UPLOAD_DIR / filename
    
    contents = await file.read()
    with open(file_path, "wb") as f:
        f.write(contents)
        
    url = f"/uploads/questions/{filename}"
    
    if question_id:
        conn = get_connection()
        c = conn.cursor()
        c.execute("UPDATE questions SET screenshot_url = ? WHERE id = ?", (url, question_id))
        conn.commit()
        conn.close()
        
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
def get_todos(subject: Optional[str] = None):
    conn = get_connection()
    c = conn.cursor()
    query = "SELECT * FROM todos"
    params = []
    if subject:
        query += " WHERE LOWER(subject) = LOWER(?)"
        params.append(subject)
    query += " ORDER BY completed ASC, created_at DESC"
    c.execute(query, params)
    rows = [dict(r) for r in c.fetchall()]
    conn.close()
    return rows

@app.post("/api/todos")
def create_todo(todo: TodoCreate):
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
    INSERT INTO todos (id, subject, text, completed, priority, category, created_at, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (todo_id, sub, todo.text.strip(), 0, todo.priority or "Medium", todo.category or "Practice", now, None))
    conn.commit()

    c.execute("SELECT * FROM todos WHERE id = ?", (todo_id,))
    row = dict(c.fetchone())
    conn.close()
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
    return {"status": "deleted", "id": todo_id}

# --- Profile Endpoints ---
@app.get("/api/profile")
def get_profile():
    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT key, value FROM sync_meta WHERE key IN ('student_name', 'student_id', 'institute', 'class_id')")
    data = dict(c.fetchall())
    conn.close()
    return {
        "student_name": data.get("student_name", "Rajan Thakral"),
        "student_id": data.get("student_id", "CON668"),
        "institute": data.get("institute", "Concept Suratgarh"),
        "class_id": data.get("class_id", "6458707881")
    }

@app.post("/api/profile")
def update_profile(profile: ProfileData):
    conn = get_connection()
    c = conn.cursor()
    if profile.student_name is not None:
        c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_name', ?)", (profile.student_name.strip(),))
    if profile.student_id is not None:
        c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('student_id', ?)", (profile.student_id.strip(),))
    if profile.institute is not None:
        c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('institute', ?)", (profile.institute.strip(),))
    if profile.class_id is not None:
        c.execute("INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('class_id', ?)", (profile.class_id.strip(),))
    conn.commit()
    conn.close()
    return get_profile()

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
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
