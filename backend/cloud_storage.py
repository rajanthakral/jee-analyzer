import io
import json
import os
import sqlite3
import threading
import urllib.request
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any, List

# Pre-sanitize CLOUDINARY_URL from environment to prevent crash on import
# (Handles user copy-pasting "CLOUDINARY_URL=cloudinary://...", quotes, or extra spaces)
if "CLOUDINARY_URL" in os.environ and os.environ["CLOUDINARY_URL"]:
    raw_val = os.environ["CLOUDINARY_URL"].strip().strip('"').strip("'")
    if "cloudinary://" in raw_val:
        os.environ["CLOUDINARY_URL"] = raw_val[raw_val.find("cloudinary://"):]
    else:
        del os.environ["CLOUDINARY_URL"]

try:
    import cloudinary
    import cloudinary.uploader
    import cloudinary.api
    import cloudinary.utils
    has_cloudinary = True
except Exception as e:
    print(f"[Cloudinary Init Warning] Could not initialize Cloudinary: {e}")
    has_cloudinary = False

_db_sync_lock = threading.Lock()

SYNC_STATUS: Dict[str, Any] = {
    "last_sync_ok": None,
    "last_sync_time": None,
    "last_sync_error": None,
    "last_restore_ok": None,
    "last_restore_time": None,
    "last_restore_error": None,
    "restored_students_count": 0,
    "restored_sources": [],
}

CLOUD_DB_PUBLIC_ID = "jee_tracker_db_backup"
LEGACY_CLOUD_DB_PUBLIC_ID = "jee_database/jee_tracker.db"


def is_cloud_configured() -> bool:
    """
    Checks if Cloudinary credentials are set and valid in environment variables.
    Supports either CLOUDINARY_URL or (CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET).
    """
    if not has_cloudinary:
        return False
    if os.environ.get("CLOUDINARY_URL"):
        url = os.environ.get("CLOUDINARY_URL", "").strip()
        return url.startswith("cloudinary://") and "@" in url and ":" in url
    return bool(
        os.environ.get("CLOUDINARY_CLOUD_NAME") and
        os.environ.get("CLOUDINARY_API_KEY") and
        os.environ.get("CLOUDINARY_API_SECRET")
    )


def get_configured_cloud_name() -> Optional[str]:
    if not is_cloud_configured():
        return None
    if os.environ.get("CLOUDINARY_CLOUD_NAME"):
        return os.environ.get("CLOUDINARY_CLOUD_NAME")
    url = os.environ.get("CLOUDINARY_URL", "")
    if "@" in url:
        return url.split("@")[-1].split("/")[0]
    return None


def configure_cloudinary():
    """Configures Cloudinary SDK if credentials exist."""
    if not has_cloudinary:
        return
    try:
        if os.environ.get("CLOUDINARY_URL"):
            url = os.environ.get("CLOUDINARY_URL", "").strip()
            if url.startswith("cloudinary://"):
                cloudinary.config(cloudinary_url=url)
        elif is_cloud_configured():
            cloudinary.config(
                cloud_name=os.environ.get("CLOUDINARY_CLOUD_NAME"),
                api_key=os.environ.get("CLOUDINARY_API_KEY"),
                api_secret=os.environ.get("CLOUDINARY_API_SECRET"),
                secure=True
            )
    except Exception as e:
        print(f"[Cloudinary Config Warning] {e}")


def get_sync_status() -> Dict[str, Any]:
    return {
        **SYNC_STATUS,
        "cloud_configured": is_cloud_configured(),
        "cloud_name": get_configured_cloud_name(),
    }


def upload_pdf_to_cloud(file_bytes_or_path, filename: str, folder: str = "jee_resources") -> Optional[Dict[str, Any]]:
    """
    Uploads a PDF or document to Cloudinary.
    Returns dict with secure_url, public_id, bytes, pages, or None if not configured/failed.
    """
    if not is_cloud_configured():
        return None
    try:
        configure_cloudinary()
        clean_name = Path(filename).stem.replace(" ", "_")
        res = cloudinary.uploader.upload(
            file_bytes_or_path,
            folder=folder,
            public_id=clean_name,
            resource_type="auto",
            format="pdf",
            overwrite=True
        )
        url = res.get("secure_url")
        if url and not url.lower().endswith(".pdf"):
            url = f"{url}.pdf"
        pages = res.get("pages") or 1
        return {
            "url": url,
            "public_id": res.get("public_id"),
            "bytes": res.get("bytes", 0),
            "pages": pages
        }
    except Exception as e:
        print(f"Cloudinary PDF upload error: {e}")
        return None


def upload_image_to_cloud(file_bytes_or_path, filename: str, folder: str = "jee_questions") -> Optional[Dict[str, Any]]:
    """
    Uploads a screenshot / question image to Cloudinary.
    Returns dict with secure_url, public_id, or None if not configured/failed.
    """
    if not is_cloud_configured():
        return None
    try:
        configure_cloudinary()
        clean_name = Path(filename).stem.replace(" ", "_") or "snap"
        unique_id = f"{clean_name}_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
        res = cloudinary.uploader.upload(
            file_bytes_or_path,
            folder=folder,
            public_id=unique_id,
            resource_type="image",
            overwrite=False
        )
        return {
            "url": res.get("secure_url"),
            "public_id": res.get("public_id")
        }
    except Exception as e:
        print(f"Cloudinary image upload error: {e}")
        return None


def _create_sqlite_snapshot(src_path: Path, dst_path: Path):
    """Creates an atomic consistent SQLite snapshot using SQLite backup API."""
    src_conn = sqlite3.connect(str(src_path), timeout=10)
    dst_conn = sqlite3.connect(str(dst_path), timeout=10)
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()


def _get_table_columns(conn: sqlite3.Connection, table: str) -> List[str]:
    c = conn.cursor()
    c.execute(f"PRAGMA table_info({table})")
    return [r[1] for r in c.fetchall()]


def _merge_sqlite_into_db(target_db_path: Path, source_db_path: Path) -> Dict[str, int]:
    """
    Non-destructively merges students, tests, questions, todos, study_logs, and resources
    from source_db_path into target_db_path. Protects all existing data.
    """
    stats = {"students": 0, "tests": 0, "questions": 0, "todos": 0, "study_logs": 0, "question_screenshots": 0}
    src_conn = sqlite3.connect(str(source_db_path), timeout=10)
    src_conn.row_factory = sqlite3.Row
    dst_conn = sqlite3.connect(str(target_db_path), timeout=10)
    dst_conn.row_factory = sqlite3.Row

    try:
        sc = src_conn.cursor()
        dc = dst_conn.cursor()

        # Check integrity
        sc.execute("PRAGMA quick_check")
        chk = sc.fetchone()
        if not chk or chk[0] != "ok":
            raise RuntimeError(f"Source DB failed quick_check: {chk}")

        sc.execute("SELECT name FROM sqlite_master WHERE type='table'")
        src_tables = {r[0] for r in sc.fetchall()}
        dc.execute("SELECT name FROM sqlite_master WHERE type='table'")
        dst_tables = {r[0] for r in dc.fetchall()}

        # 1. Merge students
        if "students" in src_tables and "students" in dst_tables:
            cols = [c for c in _get_table_columns(dst_conn, "students") if c in _get_table_columns(src_conn, "students")]
            if cols:
                sc.execute(f"SELECT {', '.join(cols)} FROM students")
                for row in sc.fetchall():
                    dc.execute(f"INSERT OR IGNORE INTO students ({', '.join(cols)}) VALUES ({', '.join(['?']*len(cols))})", tuple(row))
                    if dc.rowcount > 0:
                        stats["students"] += 1

        # 2. Merge tests (upgrade empty/0 rows if source has real marks)
        if "tests" in src_tables and "tests" in dst_tables:
            cols = [c for c in _get_table_columns(dst_conn, "tests") if c in _get_table_columns(src_conn, "tests")]
            if cols and "id" in cols:
                sc.execute(f"SELECT {', '.join(cols)} FROM tests")
                for row in sc.fetchall():
                    rdict = dict(row)
                    tid = rdict["id"]
                    sid = rdict.get("student_id", "CON668")
                    dc.execute("SELECT marks_obtained, status FROM tests WHERE id = ? AND student_id = ?", (tid, sid))
                    existing = dc.fetchone()
                    if not existing:
                        dc.execute(f"INSERT OR IGNORE INTO tests ({', '.join(cols)}) VALUES ({', '.join(['?']*len(cols))})", tuple(row))
                        if dc.rowcount > 0:
                            stats["tests"] += 1
                    else:
                        ex_marks = existing["marks_obtained"] or 0
                        src_marks = rdict.get("marks_obtained") or 0
                        if (ex_marks == 0 and existing["status"] != "Completed") and (src_marks > 0 or rdict.get("status") == "Completed"):
                            upd_cols = [c for c in cols if c not in ("id", "student_id")]
                            if upd_cols:
                                set_clause = ", ".join(f"{c} = ?" for c in upd_cols)
                                vals = [rdict[c] for c in upd_cols] + [tid, sid]
                                dc.execute(f"UPDATE tests SET {set_clause} WHERE id = ? AND student_id = ?", vals)
                                stats["tests"] += 1

        # 3. Merge questions, todos, resources, question_screenshots with INSERT OR IGNORE
        for tbl in ("questions", "todos", "resources", "question_screenshots"):
            if tbl in src_tables and tbl in dst_tables:
                cols = [c for c in _get_table_columns(dst_conn, tbl) if c in _get_table_columns(src_conn, tbl)]
                if cols:
                    sc.execute(f"SELECT {', '.join(cols)} FROM {tbl}")
                    for row in sc.fetchall():
                        dc.execute(f"INSERT OR IGNORE INTO {tbl} ({', '.join(cols)}) VALUES ({', '.join(['?']*len(cols))})", tuple(row))
                        if dc.rowcount > 0 and tbl in stats:
                            stats[tbl] += 1

        # 4. Merge study_logs (keep higher seconds)
        if "study_logs" in src_tables and "study_logs" in dst_tables:
            cols = [c for c in _get_table_columns(dst_conn, "study_logs") if c in _get_table_columns(src_conn, "study_logs")]
            if cols and "date" in cols:
                sc.execute(f"SELECT {', '.join(cols)} FROM study_logs")
                for row in sc.fetchall():
                    rdict = dict(row)
                    d_str = rdict["date"]
                    sid = rdict.get("student_id", "CON668")
                    dc.execute("SELECT seconds FROM study_logs WHERE date = ? AND student_id = ?", (d_str, sid))
                    existing = dc.fetchone()
                    if not existing:
                        dc.execute(f"INSERT OR IGNORE INTO study_logs ({', '.join(cols)}) VALUES ({', '.join(['?']*len(cols))})", tuple(row))
                        if dc.rowcount > 0:
                            stats["study_logs"] += 1
                    elif (rdict.get("seconds") or 0) > (existing["seconds"] or 0):
                        dc.execute("UPDATE study_logs SET seconds = ?, notes = COALESCE(?, notes) WHERE date = ? AND student_id = ?",
                                   (rdict["seconds"], rdict.get("notes"), d_str, sid))
                        stats["study_logs"] += 1

        dst_conn.commit()
        return stats
    finally:
        src_conn.close()
        dst_conn.close()


def _export_student_json_bytes(db_path: Path, student_id: str) -> Optional[bytes]:
    conn = sqlite3.connect(str(db_path), timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        c = conn.cursor()
        c.execute("SELECT * FROM students WHERE id = ?", (student_id,))
        stu = c.fetchone()
        if not stu:
            return None
        c.execute("SELECT * FROM tests WHERE student_id = ?", (student_id,))
        tests = [dict(r) for r in c.fetchall()]
        c.execute("SELECT * FROM questions WHERE student_id = ?", (student_id,))
        questions = [dict(r) for r in c.fetchall()]
        c.execute("SELECT * FROM todos WHERE student_id = ?", (student_id,))
        todos = [dict(r) for r in c.fetchall()]
        c.execute("SELECT * FROM study_logs WHERE student_id = ?", (student_id,))
        study_logs = [dict(r) for r in c.fetchall()]
        c.execute("SELECT * FROM question_screenshots WHERE student_id = ?", (student_id,))
        question_screenshots = [dict(r) for r in c.fetchall()]
        payload = {
            "exported_at": datetime.now().isoformat(),
            "student": dict(stu),
            "tests": tests,
            "questions": questions,
            "todos": todos,
            "study_logs": study_logs,
            "question_screenshots": question_screenshots,
        }
        return json.dumps(payload).encode("utf-8")
    finally:
        conn.close()


def _merge_student_json_into_db(db_path: Path, data: Dict[str, Any]) -> Dict[str, int]:
    stats = {"students": 0, "tests": 0, "questions": 0, "todos": 0, "study_logs": 0, "question_screenshots": 0}
    stu = data.get("student")
    if not stu or not stu.get("id"):
        return stats

    sid = stu["id"]
    conn = sqlite3.connect(str(db_path), timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        c = conn.cursor()
        c.execute(
            "INSERT OR IGNORE INTO students (id, name, institute, class_id, pin, is_primary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (sid, stu.get("name", "Student"), stu.get("institute", "Concept Suratgarh"),
             stu.get("class_id", "6458707881"), stu.get("pin", "2027"), stu.get("is_primary", 0),
             stu.get("created_at", datetime.now().isoformat()))
        )
        if c.rowcount > 0:
            stats["students"] += 1

        for t in data.get("tests", []):
            tid = t.get("id")
            if not tid:
                continue
            c.execute("SELECT marks_obtained, status FROM tests WHERE id = ? AND student_id = ?", (tid, sid))
            ex = c.fetchone()
            if not ex:
                c.execute("""
                INSERT OR IGNORE INTO tests (
                    id, student_id, title, date, max_marks, marks_obtained, topper_marks, your_time, topper_time,
                    physics_marks, chemistry_marks, maths_marks, total_questions, correct_count,
                    wrong_count, unattempted_count, accuracy, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    tid, sid, t.get("title", tid), t.get("date", ""), t.get("max_marks", 180),
                    t.get("marks_obtained", 0), t.get("topper_marks", 154), t.get("your_time", "01:29:49"),
                    t.get("topper_time", "01:23:01"), t.get("physics_marks", 0), t.get("chemistry_marks", 0),
                    t.get("maths_marks", 0), t.get("total_questions", 45), t.get("correct_count", 0),
                    t.get("wrong_count", 0), t.get("unattempted_count", 0), t.get("accuracy", 0), t.get("status", "Completed")
                ))
                if c.rowcount > 0:
                    stats["tests"] += 1
            elif ((ex["marks_obtained"] or 0) == 0 and ex["status"] != "Completed") and ((t.get("marks_obtained") or 0) > 0 or t.get("status") == "Completed"):
                c.execute("""
                UPDATE tests SET title=?, date=?, max_marks=?, marks_obtained=?, physics_marks=?, chemistry_marks=?, maths_marks=?, status=?
                WHERE id=? AND student_id=?
                """, (
                    t.get("title", tid), t.get("date", ""), t.get("max_marks", 180), t.get("marks_obtained", 0),
                    t.get("physics_marks", 0), t.get("chemistry_marks", 0), t.get("maths_marks", 0),
                    t.get("status", "Completed"), tid, sid
                ))
                stats["tests"] += 1

        for q in data.get("questions", []):
            qid = q.get("id")
            if not qid:
                continue
            c.execute("""
            INSERT OR IGNORE INTO questions (
                id, student_id, test_id, test_title, item_type, subject, section, question_number,
                question_text, options_json, given_answer, correct_answer, explanation,
                chapter, mistake_reason, difficulty, time_spent, diagram_svg, screenshot_url, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                qid, sid, q.get("test_id", ""), q.get("test_title", ""), q.get("item_type", "wrong"),
                q.get("subject", "Physics"), q.get("section", "Section 1"), q.get("question_number", 1),
                q.get("question_text", ""), q.get("options_json", "[]"), q.get("given_answer", ""),
                q.get("correct_answer", ""), q.get("explanation", ""), q.get("chapter", ""),
                q.get("mistake_reason", "Conceptual Gap"), q.get("difficulty", "Medium"),
                q.get("time_spent", "1m 30s"), q.get("diagram_svg", ""), q.get("screenshot_url", ""),
                q.get("status", "to_solve"), q.get("notes", ""), q.get("created_at", datetime.now().isoformat())
            ))
            if c.rowcount > 0:
                stats["questions"] += 1

        for td in data.get("todos", []):
            tdid = td.get("id")
            if not tdid:
                continue
            c.execute("""
            INSERT OR IGNORE INTO todos (id, student_id, subject, text, completed, priority, category, created_at, completed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                tdid, sid, td.get("subject", "Physics"), td.get("text", ""), td.get("completed", 0),
                td.get("priority", "Medium"), td.get("category", "Practice"),
                td.get("created_at", datetime.now().isoformat()), td.get("completed_at")
            ))
            if c.rowcount > 0:
                stats["todos"] += 1

        for sl in data.get("study_logs", []):
            d_str = sl.get("date")
            if not d_str:
                continue
            c.execute("SELECT seconds FROM study_logs WHERE date = ? AND student_id = ?", (d_str, sid))
            ex = c.fetchone()
            if not ex:
                c.execute("""
                INSERT OR IGNORE INTO study_logs (date, student_id, seconds, goal_seconds, sessions_count, notes, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (
                    d_str, sid, sl.get("seconds", 0), sl.get("goal_seconds", 21600),
                    sl.get("sessions_count", 1), sl.get("notes", ""), sl.get("updated_at", datetime.now().isoformat())
                ))
                if c.rowcount > 0:
                    stats["study_logs"] += 1
            elif (sl.get("seconds") or 0) > (ex["seconds"] or 0):
                c.execute("UPDATE study_logs SET seconds = ? WHERE date = ? AND student_id = ?", (sl["seconds"], d_str, sid))
                stats["study_logs"] += 1

        for qs in data.get("question_screenshots", []):
            qsid = qs.get("id")
            if not qsid:
                continue
            c.execute("""
            INSERT OR IGNORE INTO question_screenshots (id, student_id, subject, chapter, image_url, title, note, tag, revised, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                qsid, sid, qs.get("subject", "Physics"), qs.get("chapter", "General"),
                qs.get("image_url", ""), qs.get("title", ""), qs.get("note", ""),
                qs.get("tag", "Revision"), qs.get("revised", 0), qs.get("created_at", datetime.now().isoformat())
            ))
            if c.rowcount > 0:
                stats["question_screenshots"] = stats.get("question_screenshots", 0) + 1

        conn.commit()
        return stats
    finally:
        conn.close()


def sync_student_json_to_cloud(db_path: Path, student_id: str) -> bool:
    """Uploads an isolated per-student JSON backup to Cloudinary."""
    if not is_cloud_configured() or not db_path.exists() or not student_id:
        return False
    try:
        raw_bytes = _export_student_json_bytes(db_path, student_id)
        if not raw_bytes:
            return False
        configure_cloudinary()
        cloudinary.uploader.upload(
            io.BytesIO(raw_bytes),
            resource_type="raw",
            public_id=f"jee_student_{student_id}.json",
            overwrite=True,
            invalidate=True,
            type="upload"
        )
        return True
    except Exception as e:
        print(f"[Cloudinary Student JSON Sync] Warning for {student_id}: {e}")
        return False


def sync_db_to_cloud(db_path: Path, student_id: Optional[str] = None) -> bool:
    """
    Uploads a consistent snapshot of the SQLite database file (and per-student JSON backup) to Cloudinary.
    Preserves all friend profiles, marks, and tests across Render restarts.
    """
    if not is_cloud_configured():
        SYNC_STATUS["last_sync_ok"] = False
        SYNC_STATUS["last_sync_error"] = "Cloudinary credentials not configured"
        return False
    if not db_path.exists():
        return False

    snapshot_path = db_path.parent / "jee_tracker_snapshot_tmp.db"
    with _db_sync_lock:
        try:
            configure_cloudinary()

            # Before overwriting cloud DB, if startup restore had failed with a network error, try merging remote first!
            if SYNC_STATUS.get("last_restore_ok") is False and SYNC_STATUS.get("last_restore_error") not in (None, "No cloud backup found yet"):
                print("[Cloudinary Sync] Previous restore had error; attempting non-destructive cloud merge before upload...")
                restore_db_from_cloud(db_path)

            _create_sqlite_snapshot(db_path, snapshot_path)

            print(f"[Cloudinary Sync] Uploading consistent snapshot of {db_path.name}...")
            res = cloudinary.uploader.upload(
                str(snapshot_path),
                resource_type="raw",
                public_id=CLOUD_DB_PUBLIC_ID,
                overwrite=True,
                invalidate=True,
                type="upload"
            )

            # Also upload per-student JSON snapshots so individual students can never be wiped by another action
            s_conn = sqlite3.connect(str(snapshot_path))
            s_cur = s_conn.cursor()
            s_cur.execute("SELECT id FROM students")
            all_sids = [r[0] for r in s_cur.fetchall()]
            s_cur.execute("SELECT count(*) FROM tests")
            total_tests = s_cur.fetchone()[0]
            s_conn.close()

            target_sids = [student_id] if student_id else all_sids
            for sid in target_sids:
                sync_student_json_to_cloud(snapshot_path, sid)

            SYNC_STATUS["last_sync_ok"] = True
            SYNC_STATUS["last_sync_time"] = datetime.now().isoformat()
            SYNC_STATUS["last_sync_error"] = None
            SYNC_STATUS["synced_students"] = len(all_sids)
            SYNC_STATUS["synced_tests"] = total_tests
            print(f"[Cloudinary Sync] Database synced to cloud: {res.get('secure_url')}")
            return True
        except Exception as e:
            SYNC_STATUS["last_sync_ok"] = False
            SYNC_STATUS["last_sync_error"] = str(e)
            print(f"[Cloudinary Sync] DB upload failed: {e}")
            return False
        finally:
            if snapshot_path.exists():
                try:
                    snapshot_path.unlink()
                except Exception:
                    pass


def _download_bytes_from_cloudinary(pid: str, secure_url: Optional[str]) -> bytes:
    last_err = None
    if secure_url:
        try:
            req = urllib.request.Request(secure_url, headers={"User-Agent": "Mozilla/5.0 (JEE-Tracker-Sync)"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                return resp.read()
        except Exception as e:
            last_err = e

    # Signed API download fallback
    try:
        signed_url = cloudinary.utils.private_download_url(
            pid,
            None,
            resource_type="raw",
            type="upload"
        )
        req = urllib.request.Request(signed_url, headers={"User-Agent": "Mozilla/5.0 (JEE-Tracker-Sync)"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.read()
    except Exception as e:
        raise RuntimeError(f"Download failed for {pid}: public={last_err}, signed={e}")


def restore_db_from_cloud(db_path: Path) -> bool:
    """
    Scans Cloudinary for all database backups (current, legacy, and per-student JSON backups)
    and non-destructively merges all students, tests, questions, todos, and study logs into db_path.
    """
    if not is_cloud_configured():
        SYNC_STATUS["last_restore_ok"] = False
        SYNC_STATUS["last_restore_error"] = "Cloudinary credentials not configured"
        return False

    try:
        configure_cloudinary()
        print("[Cloudinary Restore] Scanning Cloudinary for database & student backups...")

        # 1. Discover all raw assets on Cloudinary (both current DB, legacy DB, and per-student JSONs)
        discovered: Dict[str, Optional[str]] = {}
        try:
            listing = cloudinary.api.resources(resource_type="raw", type="upload", max_results=100)
            for item in listing.get("resources", []):
                pid = item.get("public_id")
                if pid and (pid.startswith("jee_") or pid in (CLOUD_DB_PUBLIC_ID, LEGACY_CLOUD_DB_PUBLIC_ID)):
                    discovered[pid] = item.get("secure_url")
        except Exception as list_err:
            print(f"[Cloudinary Restore] Resource listing warning: {list_err}")

        # Always explicitly check known DB public IDs even if listing was empty or filtered
        for known_pid in (CLOUD_DB_PUBLIC_ID, LEGACY_CLOUD_DB_PUBLIC_ID):
            if known_pid not in discovered:
                try:
                    res = cloudinary.api.resource(known_pid, resource_type="raw")
                    if res and res.get("secure_url"):
                        discovered[known_pid] = res.get("secure_url")
                except Exception:
                    pass

        if not discovered:
            print("[Cloudinary Restore] No remote database backup found on Cloudinary yet.")
            SYNC_STATUS["last_restore_ok"] = False
            SYNC_STATUS["last_restore_error"] = "No cloud backup found yet"
            return False

        # Ensure DB schema exists before merging if db_path doesn't exist yet
        if not db_path.exists():
            from database import init_db
            init_db()

        restored_sources: List[str] = []
        last_dl_error = None

        # 2. Merge SQLite backups first (legacy + current)
        db_pids = [p for p in discovered if not p.endswith(".json")]
        for pid in db_pids:
            temp_db = db_path.parent / f"jee_dl_{pid.replace('/', '_')}.db"
            try:
                raw_bytes = _download_bytes_from_cloudinary(pid, discovered[pid])
                with open(temp_db, "wb") as f:
                    f.write(raw_bytes)
                merge_stats = _merge_sqlite_into_db(db_path, temp_db)
                restored_sources.append(f"{pid} (+{merge_stats['tests']} tests)")
                print(f"[Cloudinary Restore] Merged {pid}: {merge_stats}")
            except Exception as e:
                last_dl_error = str(e)
                print(f"[Cloudinary Restore] Warning merging {pid}: {e}")
            finally:
                if temp_db.exists():
                    try:
                        temp_db.unlink()
                    except Exception:
                        pass

        # 3. Merge per-student JSON backups
        json_pids = [p for p in discovered if p.endswith(".json")]
        for pid in json_pids:
            try:
                raw_bytes = _download_bytes_from_cloudinary(pid, discovered[pid])
                data = json.loads(raw_bytes.decode("utf-8"))
                merge_stats = _merge_student_json_into_db(db_path, data)
                restored_sources.append(f"{pid} (+{merge_stats['tests']} tests)")
                print(f"[Cloudinary Restore] Merged student JSON {pid}: {merge_stats}")
            except Exception as e:
                last_dl_error = str(e)
                print(f"[Cloudinary Restore] Warning merging JSON {pid}: {e}")

        # Count students and tests now in db_path
        conn = sqlite3.connect(str(db_path))
        c = conn.cursor()
        c.execute("SELECT count(*) FROM students")
        total_students = c.fetchone()[0]
        c.execute("SELECT count(*) FROM tests")
        total_tests = c.fetchone()[0]
        conn.close()

        if restored_sources:
            SYNC_STATUS["last_restore_ok"] = True
            SYNC_STATUS["last_restore_time"] = datetime.now().isoformat()
            SYNC_STATUS["last_restore_error"] = None
            SYNC_STATUS["restored_students_count"] = total_students
            SYNC_STATUS["synced_students"] = total_students
            SYNC_STATUS["synced_tests"] = total_tests
            SYNC_STATUS["restored_sources"] = restored_sources
            print(f"[Cloudinary Restore] SUCCESS! DB now has {total_students} students and {total_tests} tests.")
            return True
        else:
            SYNC_STATUS["last_restore_ok"] = False
            SYNC_STATUS["last_restore_error"] = last_dl_error or "Could not restore any cloud backup"
            return False
    except Exception as e:
        SYNC_STATUS["last_restore_ok"] = False
        SYNC_STATUS["last_restore_error"] = str(e)
        print(f"[Cloudinary Restore] Error restoring database: {e}")
        return False
