from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import yt_dlp
from backend.services.format_service import process_formats

router = APIRouter()


class PlaylistRequest(BaseModel):
    url: str
    start: Optional[int] = 1
    end: Optional[int] = None  # None = all


@router.post("/playlist")
async def get_playlist(req: PlaylistRequest):
    """Fetch playlist metadata + per-video basic info (no full format extraction)."""
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "extract_flat": True,       # fast: don't fetch each video's formats
        "playliststart": req.start,
        "playlistend": req.end,
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(req.url, download=False)
    except yt_dlp.utils.DownloadError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    entries = info.get("entries") or []
    videos = []
    for i, e in enumerate(entries):
        if not e:
            continue
        video_id = e.get("id", "")
        # extract_flat playlist entries often return only the raw ID in "url"
        raw_url = e.get("webpage_url")

        if not raw_url:
            raw_url = f"https://www.youtube.com/watch?v={video_id}"

        videos.append({
            "index": req.start + i - 1,
            "id": video_id,
            "title": e.get("title", "Unknown"),
            "url": raw_url,
            "duration": e.get("duration"),
            "thumbnail": (
                e.get("thumbnail")
                or (e.get("thumbnails") or [{}])[0].get("url")
            ),
            "uploader": e.get("uploader") or e.get("channel", ""),
        })

    return {
        "title": info.get("title", "Playlist"),
        "uploader": info.get("uploader") or info.get("channel", ""),
        "video_count": len(videos),
        "total_count": info.get("playlist_count"),
        "thumbnail": info.get("thumbnail") or (videos[0]["thumbnail"] if videos else None),
        "videos": videos,
    }


class VideoFormatsRequest(BaseModel):
    url: str


@router.post("/video-formats")
async def get_video_formats(req: VideoFormatsRequest):
    """Get full formats for a single video (used when clicking a playlist item)."""
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(req.url, download=False)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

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
        "url": req.url,
    }
