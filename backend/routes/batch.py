from fastapi import APIRouter
from pydantic import BaseModel
from typing import List
import yt_dlp
import tempfile
import zipfile
import shutil
import os
import uuid

router = APIRouter()

DOWNLOAD_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "backend", "downloads")
os.makedirs(DOWNLOAD_ROOT, exist_ok=True)


class BatchRequest(BaseModel):
    urls: List[str]
    format_id: str = "best"


@router.post("/batch-download")
def batch_download(req: BatchRequest):

    batch_id = str(uuid.uuid4())
    temp_dir = tempfile.mkdtemp(prefix="playlist_")

    try:
        if req.format_id in ["best", "bv*+ba/b"]:
            fmt = req.format_id
        else:
            fmt = f"{req.format_id}+bestaudio/best"

        ydl_opts = {
            "format": fmt,
            "outtmpl": os.path.join(temp_dir, "%(playlist_index)s - %(title)s.%(ext)s"),
            "quiet": True,
            "noplaylist": True,
            "retries": 10,
            "fragment_retries": 10,
            "concurrent_fragment_downloads": 4,
            "merge_output_format": "mp4",
        }

        for url in req.urls:
            try:
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    ydl.download([url])
            except Exception as e:
                print(f"Failed: {url} -> {e}")

        zip_name = f"{batch_id}.zip"
        zip_path = os.path.join(DOWNLOAD_ROOT, zip_name)

        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zipf:
            for root, dirs, files in os.walk(temp_dir):
                for file in files:
                    full_path = os.path.join(root, file)
                    arcname = os.path.relpath(full_path, temp_dir)
                    zipf.write(full_path, arcname)

        return {
            "success": True,
            "zip": f"/downloads/{zip_name}"
        }

    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)