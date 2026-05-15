from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import yt_dlp
from backend.services.format_service import process_formats

router = APIRouter()


class FormatRequest(BaseModel):
    url: str


@router.post("/formats")
async def get_formats(req: FormatRequest):
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(req.url, download=False)
    except yt_dlp.utils.DownloadError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")

    raw_formats = info.get("formats", [])
    structured = process_formats(raw_formats)

    return {
        "title": info.get("title", "Unknown"),
        "thumbnail": info.get("thumbnail", ""),
        "duration": info.get("duration"),
        "uploader": info.get("uploader", ""),
        "view_count": info.get("view_count"),
        "formats": structured,
        "format_count": len(structured),
    }
