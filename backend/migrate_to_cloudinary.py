"""
One-shot migration utility: Uploads existing local PDFs to Cloudinary and updates jee_tracker.db.
Run this script once you set CLOUDINARY_URL or (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).

Usage:
  python backend/migrate_to_cloudinary.py
"""
import os
import sys
from pathlib import Path

# Add backend directory to path
sys.path.insert(0, str(Path(__file__).parent))

from database import get_connection, RESOURCE_UPLOAD_DIR
from cloud_storage import is_cloud_configured, upload_pdf_to_cloud

def migrate():
    if not is_cloud_configured():
        print("ERROR: Cloudinary credentials not configured.")
        print("Please set CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in your environment.")
        return

    conn = get_connection()
    c = conn.cursor()
    c.execute("SELECT id, title, filename, file_path FROM resources")
    rows = c.fetchall()
    
    print(f"Found {len(rows)} resources in database.")
    migrated_count = 0
    skipped_count = 0

    for row in rows:
        r_id = row["id"]
        title = row["title"]
        filename = row["filename"]
        raw_path = row["file_path"]

        # If already on Cloudinary or external URL, skip
        if raw_path.startswith("http://") or raw_path.startswith("https://"):
            print(f"[-] Skipping already cloud hosted: {title}")
            skipped_count += 1
            continue

        # Find file on disk
        candidates = [
            Path(raw_path),
            Path(__file__).parent / raw_path,
            Path(__file__).parent.parent / raw_path,
            RESOURCE_UPLOAD_DIR / "Challenges" / filename,
            RESOURCE_UPLOAD_DIR / "Physics" / filename,
            RESOURCE_UPLOAD_DIR / "Chemistry" / filename,
            RESOURCE_UPLOAD_DIR / "Mathematics" / filename,
        ]
        target_file = None
        for cand in candidates:
            if cand.exists() and cand.is_file():
                target_file = cand
                break
        
        if not target_file:
            # Recursive check
            for found in RESOURCE_UPLOAD_DIR.rglob(filename):
                if found.is_file():
                    target_file = found
                    break

        if not target_file:
            print(f"[!] File not found on disk for '{title}' ({filename}), skipping.")
            continue

        print(f"[+] Uploading '{title}' ({target_file.name})...")
        try:
            with open(target_file, "rb") as f:
                data = f.read()
            res = upload_pdf_to_cloud(data, filename)
            if res and res.get("url"):
                cloud_url = res["url"]
                c.execute("UPDATE resources SET file_path = ? WHERE id = ?", (cloud_url, r_id))
                conn.commit()
                print(f"    -> Migrated to {cloud_url}")
                migrated_count += 1
            else:
                print(f"    [X] Cloudinary upload returned empty for {title}")
        except Exception as e:
            print(f"    [X] Error uploading {title}: {e}")

    conn.close()
    print("\n==========================================")
    print(f"Migration completed! Migrated: {migrated_count}, Skipped: {skipped_count}")
    print("==========================================")

if __name__ == "__main__":
    migrate()
