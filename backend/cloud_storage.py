import os
import sqlite3
import urllib.request
from pathlib import Path
from typing import Optional, Dict, Any

# Pre-sanitize CLOUDINARY_URL from environment to prevent crash on import
# (Handles user copy-pasting "CLOUDINARY_URL=cloudinary://...", quotes, or extra spaces)
if "CLOUDINARY_URL" in os.environ and os.environ["CLOUDINARY_URL"]:
    raw_val = os.environ["CLOUDINARY_URL"].strip().strip('"').strip("'")
    if "cloudinary://" in raw_val:
        os.environ["CLOUDINARY_URL"] = raw_val[raw_val.find("cloudinary://"):]
    else:
        # Invalid scheme or placeholder - delete to avoid crashing Cloudinary SDK on import
        del os.environ["CLOUDINARY_URL"]

try:
    import cloudinary
    import cloudinary.uploader
    import cloudinary.api
    has_cloudinary = True
except Exception as e:
    print(f"[Cloudinary Init Warning] Could not initialize Cloudinary: {e}")
    has_cloudinary = False

def is_cloud_configured() -> bool:
    """
    Checks if Cloudinary credentials are set and valid in environment variables.
    Supports either CLOUDINARY_URL or (CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET).
    """
    if not has_cloudinary:
        return False
    if os.environ.get("CLOUDINARY_URL"):
        url = os.environ.get("CLOUDINARY_URL", "").strip()
        return url.startswith("cloudinary://")
    return bool(
        os.environ.get("CLOUDINARY_CLOUD_NAME") and
        os.environ.get("CLOUDINARY_API_KEY") and
        os.environ.get("CLOUDINARY_API_SECRET")
    )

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

def sync_db_to_cloud(db_path: Path) -> bool:
    """
    Uploads the SQLite database file to Cloudinary as a raw asset.
    Preserves all friend profiles, marks, and tests across Render restarts.
    """
    if not is_cloud_configured():
        return False
    if not db_path.exists():
        return False
    try:
        configure_cloudinary()
        print(f"[Cloudinary Sync] Uploading {db_path.name} to Cloudinary...")
        res = cloudinary.uploader.upload(
            str(db_path),
            resource_type="raw",
            public_id="jee_database/jee_tracker.db",
            overwrite=True,
            invalidate=True
        )
        print(f"[Cloudinary Sync] Database successfully synced to cloud: {res.get('secure_url')}")
        return True
    except Exception as e:
        print(f"[Cloudinary Sync] DB upload failed: {e}")
        return False

def restore_db_from_cloud(db_path: Path) -> bool:
    """
    Downloads the latest SQLite database backup from Cloudinary on startup.
    Validates the database before replacing local file to protect Rajan's primary profile.
    """
    if not is_cloud_configured():
        return False
    try:
        configure_cloudinary()
        print("[Cloudinary Restore] Checking for existing cloud database backup...")
        try:
            res = cloudinary.api.resource("jee_database/jee_tracker.db", resource_type="raw")
        except Exception:
            print("[Cloudinary Restore] No remote database backup found on Cloudinary yet.")
            return False

        cloud_url = res.get("secure_url")
        if not cloud_url:
            return False

        temp_db = db_path.parent / "jee_tracker_downloaded.db"
        print(f"[Cloudinary Restore] Downloading cloud database from {cloud_url}...")
        urllib.request.urlretrieve(cloud_url, str(temp_db))

        # Verify integrity of downloaded database
        conn = sqlite3.connect(str(temp_db))
        c = conn.cursor()
        c.execute("SELECT id FROM students WHERE id = 'CON668'")
        rajan = c.fetchone()
        c.execute("SELECT count(*) FROM students")
        total_students = c.fetchone()[0]
        conn.close()

        if not rajan:
            print("[Cloudinary Restore] Safety check failed: Downloaded DB missing primary student CON668. Aborting restore.")
            if temp_db.exists():
                temp_db.unlink()
            return False

        # Replace local database with cloud database
        if db_path.exists():
            backup_local = db_path.parent / "jee_tracker.db.local_pre_restore"
            db_path.replace(backup_local)
        temp_db.replace(db_path)
        print(f"[Cloudinary Restore] SUCCESS! Restored database with {total_students} student profiles.")
        return True
    except Exception as e:
        print(f"[Cloudinary Restore] Error restoring database: {e}")
        return False
