import os
import sqlite3
import threading
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any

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
        clean_name = Path(filename).stem.replace(" ", "_")
        res = cloudinary.uploader.upload(
            file_bytes_or_path,
            folder=folder,
            public_id=clean_name,
            resource_type="image",
            overwrite=True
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


def sync_db_to_cloud(db_path: Path) -> bool:
    """
    Uploads a consistent snapshot of the SQLite database file to Cloudinary as a raw asset.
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
            SYNC_STATUS["last_sync_ok"] = True
            SYNC_STATUS["last_sync_time"] = datetime.now().isoformat()
            SYNC_STATUS["last_sync_error"] = None
            try:
                s_conn = sqlite3.connect(str(snapshot_path))
                s_cur = s_conn.cursor()
                s_cur.execute("SELECT count(*) FROM students")
                SYNC_STATUS["synced_students"] = s_cur.fetchone()[0]
                s_cur.execute("SELECT count(*) FROM tests")
                SYNC_STATUS["synced_tests"] = s_cur.fetchone()[0]
                s_conn.close()
            except Exception:
                pass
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


def _download_file(url: str, dest_path: Path):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (JEE-Tracker-Sync)"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = resp.read()
    with open(dest_path, "wb") as f:
        f.write(data)


def restore_db_from_cloud(db_path: Path) -> bool:
    """
    Downloads the latest SQLite database backup from Cloudinary on startup.
    Validates the database before replacing local file to protect Rajan's primary profile.
    """
    if not is_cloud_configured():
        SYNC_STATUS["last_restore_ok"] = False
        SYNC_STATUS["last_restore_error"] = "Cloudinary credentials not configured"
        return False

    try:
        configure_cloudinary()
        print("[Cloudinary Restore] Checking for existing cloud database backup...")
        res = None
        found_pid = None
        for pid in (CLOUD_DB_PUBLIC_ID, LEGACY_CLOUD_DB_PUBLIC_ID):
            try:
                res = cloudinary.api.resource(pid, resource_type="raw")
                if res and res.get("secure_url"):
                    found_pid = pid
                    break
            except Exception:
                res = None

        if not res or not res.get("secure_url"):
            print("[Cloudinary Restore] No remote database backup found on Cloudinary yet.")
            SYNC_STATUS["last_restore_ok"] = False
            SYNC_STATUS["last_restore_error"] = "No cloud backup found yet"
            return False

        cloud_url = res.get("secure_url")
        temp_db = db_path.parent / "jee_tracker_downloaded.db"
        print(f"[Cloudinary Restore] Downloading cloud database from {cloud_url}...")
        try:
            _download_file(cloud_url, temp_db)
        except Exception as dl_err:
            print(f"[Cloudinary Restore] Public URL download failed ({dl_err}), trying signed API download...")
            signed_url = cloudinary.utils.private_download_url(
                found_pid,
                None,
                resource_type="raw",
                type="upload"
            )
            _download_file(signed_url, temp_db)

        # Verify integrity of downloaded database
        conn = sqlite3.connect(str(temp_db))
        c = conn.cursor()
        c.execute("PRAGMA quick_check")
        check_res = c.fetchone()
        if not check_res or check_res[0] != "ok":
            conn.close()
            raise RuntimeError(f"SQLite integrity check failed: {check_res}")

        c.execute("SELECT id FROM students WHERE id = 'CON668'")
        rajan = c.fetchone()
        c.execute("SELECT count(*) FROM students")
        total_students = c.fetchone()[0]
        conn.close()

        if not rajan:
            print("[Cloudinary Restore] Safety check failed: Downloaded DB missing primary student CON668.")
            if temp_db.exists():
                temp_db.unlink()
            SYNC_STATUS["last_restore_ok"] = False
            SYNC_STATUS["last_restore_error"] = "Downloaded DB missing CON668"
            return False

        if db_path.exists():
            backup_local = db_path.parent / "jee_tracker.db.local_pre_restore"
            if backup_local.exists():
                backup_local.unlink()
            db_path.replace(backup_local)
        temp_db.replace(db_path)

        SYNC_STATUS["last_restore_ok"] = True
        SYNC_STATUS["last_restore_time"] = datetime.now().isoformat()
        SYNC_STATUS["last_restore_error"] = None
        SYNC_STATUS["restored_students_count"] = total_students
        print(f"[Cloudinary Restore] SUCCESS! Restored database with {total_students} student profiles.")
        return True
    except Exception as e:
        SYNC_STATUS["last_restore_ok"] = False
        SYNC_STATUS["last_restore_error"] = str(e)
        print(f"[Cloudinary Restore] Error restoring database: {e}")
        return False
