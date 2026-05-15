import os
import json
import asyncio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from pydantic import BaseModel
import yt_dlp

router = APIRouter()

DOWNLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "backend", "downloads")
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

# Formats that are audio-only and must NOT be merged/converted to mp4
AUDIO_FORMATS = {"mp3", "m4a", "webm", "opus", "aac", "flac", "wav"}


class DownloadRequest(BaseModel):
    url: str
    format_id: str


def is_audio_format(format_id: str) -> bool:
    """Return True if the requested format is audio-only."""
    return format_id.lower() in AUDIO_FORMATS


def build_audio_opts(format_id: str) -> dict:
    """yt-dlp options for audio-only downloads — no merging, no conversion."""
    fmt_map = {
        "mp3":  "bestaudio/best",
        "m4a":  "bestaudio[ext=m4a]/bestaudio/best",
        "webm": "bestaudio[ext=webm]/bestaudio/best",
        "opus": "bestaudio[ext=opus]/bestaudio/best",
        "aac":  "bestaudio[ext=aac]/bestaudio/best",
        "flac": "bestaudio/best",
        "wav":  "bestaudio/best",
    }
    fmt = fmt_map.get(format_id.lower(), "bestaudio/best")

    opts = {
        "format": fmt,
        "outtmpl": os.path.join(DOWNLOAD_DIR, "%(title).150s-%(id)s.%(ext)s"),
        "quiet": True,
        "noplaylist": True,
        "concurrent_fragment_downloads": 4,
        "retries": 10,
        "fragment_retries": 10,
        "ignoreerrors": True,
        "windowsfilenames": True,
        "restrictfilenames": False,
    }

    # Only add FFmpegExtractAudio for formats that need re-encoding (mp3/flac/wav)
    # if format_id.lower() in {"mp3", "flac", "wav"}:
    #     opts["postprocessors"] = [{
    #         "key": "FFmpegExtractAudio",
    #         "preferredcodec": format_id.lower(),
    #         "preferredquality": "192",
    #     }]

    return opts


def build_video_opts(format_id: str) -> dict:
    """yt-dlp options for video downloads — merge to mp4."""
    if format_id in ["best", "bv*+ba/b"]:
        fmt = format_id
    else:
        fmt = f"{format_id}+bestaudio/best"

    return {
        "format": fmt,
        "outtmpl": os.path.join(DOWNLOAD_DIR, "%(title).150s-%(id)s.%(ext)s"),
        "quiet": True,
        "merge_output_format": "mp4",
        "noplaylist": True,
        "concurrent_fragment_downloads": 4,
        "retries": 10,
        "fragment_retries": 10,
        "ignoreerrors": True,
        "windowsfilenames": True,
        "restrictfilenames": False,
        # "postprocessors": [{
        #     "key": "FFmpegVideoConvertor",
        #     "preferedformat": "mp4",
        # }],
    }


# ── REST endpoint ─────────────────────────────────────────────────────────────

@router.post("/download")
async def start_download(req: DownloadRequest):
    if is_audio_format(req.format_id):
        ydl_opts = build_audio_opts(req.format_id)
    else:
        ydl_opts = build_video_opts(req.format_id)

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(req.url, download=True)
            filename = ydl.prepare_filename(info)

            # For video downloads, the merger may rename to .mp4
            if not is_audio_format(req.format_id):
                if filename.endswith(".webm") or filename.endswith(".mkv"):
                    filename = os.path.splitext(filename)[0] + ".mp4"

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    return {
        "success": True,
        "file": os.path.basename(filename)
    }


# ── WebSocket endpoint ────────────────────────────────────────────────────────

@router.websocket("/ws/download")
async def download_ws(websocket: WebSocket):
    """WebSocket endpoint for live download progress."""
    await websocket.accept()

    try:
        data = await websocket.receive_text()
        req = json.loads(data)
        url = req.get("url")
        format_id = req.get("format_id")

        if not url or not format_id:
            await websocket.send_json({"type": "error", "message": "Missing url or format_id"})
            await websocket.close()
            return

        loop = asyncio.get_event_loop()

        def progress_hook(d):
            status = d.get("status")
            if status == "downloading":
                downloaded = d.get("downloaded_bytes", 0)
                total = d.get("total_bytes") or d.get("total_bytes_estimate", 0)
                speed = d.get("speed", 0) or 0
                eta = d.get("eta", 0) or 0
                percent = (downloaded / total * 100) if total else 0
                msg = {
                    "type": "progress",
                    "percent": round(percent, 1),
                    "downloaded_mb": round(downloaded / 1_048_576, 2),
                    "total_mb": round(total / 1_048_576, 2) if total else None,
                    "speed_kb": round(speed / 1024, 1) if speed else None,
                    "eta_sec": eta,
                    "filename": d.get("filename", ""),
                }
                asyncio.run_coroutine_threadsafe(websocket.send_json(msg), loop)
            elif status == "finished":
                msg = {"type": "finished", "filename": d.get("filename", "")}
                asyncio.run_coroutine_threadsafe(websocket.send_json(msg), loop)
            elif status == "error":
                msg = {"type": "error", "message": str(d.get("error", "Unknown error"))}
                asyncio.run_coroutine_threadsafe(websocket.send_json(msg), loop)

        if is_audio_format(format_id):
            ydl_opts = build_audio_opts(format_id)
        else:
            ydl_opts = build_video_opts(format_id)

        # Inject the progress hook
        ydl_opts["progress_hooks"] = [progress_hook]

        await websocket.send_json({"type": "started", "format_id": format_id})

        def run_download():
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([url])

        await loop.run_in_executor(None, run_download)

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
