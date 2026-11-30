import os
from pathlib import Path
from typing import Optional, Dict, Any

try:
    import cloudinary
    import cloudinary.uploader
    has_cloudinary = True
except ImportError:
    has_cloudinary = False

def is_cloud_configured() -> bool:
    """
    Checks if Cloudinary credentials are set in environment variables.
    Supports either CLOUDINARY_URL or (CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET).
    """
    if not has_cloudinary:
        return False
    if os.environ.get("CLOUDINARY_URL"):
        return True
    return bool(
        os.environ.get("CLOUDINARY_CLOUD_NAME") and
        os.environ.get("CLOUDINARY_API_KEY") and
        os.environ.get("CLOUDINARY_API_SECRET")
    )

def configure_cloudinary():
    """Configures Cloudinary SDK if credentials exist."""
    if not has_cloudinary:
        return
    if os.environ.get("CLOUDINARY_URL"):
        cloudinary.config(cloudinary_url=os.environ.get("CLOUDINARY_URL"))
    elif is_cloud_configured():
        cloudinary.config(
            cloud_name=os.environ.get("CLOUDINARY_CLOUD_NAME"),
            api_key=os.environ.get("CLOUDINARY_API_KEY"),
            api_secret=os.environ.get("CLOUDINARY_API_SECRET"),
            secure=True
        )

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
