"""
Format processing service: transforms raw yt-dlp format data into structured, normalized JSON.
"""
from typing import Any


SKIP_EXTENSIONS = {"mhtml", "jpg", "png", "webp", "storyboard"}
SKIP_FORMAT_NOTE_KEYWORDS = {"storyboard", "images", "thumbnails"}


def _safe_int(val: Any, default: int | None = None) -> int | None:
    try:
        return int(val) if val not in (None, "none", "None", "") else default
    except (TypeError, ValueError):
        return default


def _safe_float(val: Any, default: float | None = None) -> float | None:
    try:
        return float(val) if val not in (None, "none", "None", "") else default
    except (TypeError, ValueError):
        return default


def _bytes_to_mb(b: Any) -> float | None:
    v = _safe_float(b)
    return round(v / 1_048_576, 2) if v else None


def _normalize_codec(codec: Any) -> str:
    if not codec or codec in ("none", "None", ""):
        return "none"
    c = str(codec).lower()
    if c.startswith("avc") or c.startswith("h264"):
        return "avc1"
    if c.startswith("hev") or c.startswith("h265") or c.startswith("hvc"):
        return "hevc"
    if c.startswith("vp9"):
        return "vp9"
    if c.startswith("vp8"):
        return "vp8"
    if c.startswith("av01") or c.startswith("av1"):
        return "av1"
    if c.startswith("mp4a") or c.startswith("aac"):
        return "aac"
    if c.startswith("opus"):
        return "opus"
    if c.startswith("mp3"):
        return "mp3"
    if c.startswith("vorbis"):
        return "vorbis"
    # Return first meaningful segment
    return c.split(".")[0]


def _detect_type(fmt: dict) -> str:
    vcodec = fmt.get("vcodec", "none")
    acodec = fmt.get("acodec", "none")
    has_video = vcodec not in (None, "none", "None", "")
    has_audio = acodec not in (None, "none", "None", "")
    if has_video and has_audio:
        return "video+audio"
    if has_video:
        return "video"
    return "audio"


def _quality_label(fmt: dict) -> str:
    h = _safe_int(fmt.get("height"))
    if h:
        return f"{h}p"
    note = fmt.get("format_note", "")
    if note:
        return note
    return "unknown"


def _codec_sort_priority(codec: str) -> int:
    """Lower = better preferred codec."""
    order = {"avc1": 0, "hevc": 1, "av1": 2, "vp9": 3, "vp8": 4}
    return order.get(codec, 99)


def _is_skip(fmt: dict) -> bool:
    ext = (fmt.get("ext") or "").lower()
    if ext in SKIP_EXTENSIONS:
        return True
    note = (fmt.get("format_note") or "").lower()
    if any(kw in note for kw in SKIP_FORMAT_NOTE_KEYWORDS):
        return True
    # Skip formats with no useful codec info AND no height (likely storyboard/image)
    vcodec = fmt.get("vcodec", "none")
    acodec = fmt.get("acodec", "none")
    height = fmt.get("height")
    if vcodec in (None, "none") and acodec in (None, "none") and not height:
        return True
    return False


def process_formats(raw_formats: list[dict]) -> list[dict]:
    result = []
    for fmt in raw_formats:
        if _is_skip(fmt):
            continue

        fmt_type = _detect_type(fmt)
        vcodec = _normalize_codec(fmt.get("vcodec"))
        acodec = _normalize_codec(fmt.get("acodec"))

        height = _safe_int(fmt.get("height"))
        quality = _quality_label(fmt)

        tbr = _safe_float(fmt.get("tbr"))
        vbr = _safe_float(fmt.get("vbr"))
        abr = _safe_float(fmt.get("abr"))

        if tbr:
            bitrate_display = f"{int(tbr)}k"
        elif vbr:
            bitrate_display = f"{int(vbr)}k"
        elif abr:
            bitrate_display = f"{int(abr)}k"
        else:
            bitrate_display = None

        size_mb = _bytes_to_mb(fmt.get("filesize")) or _bytes_to_mb(fmt.get("filesize_approx"))

        fps = _safe_int(fmt.get("fps"))

        entry = {
            "id": str(fmt.get("format_id", "")),
            "quality": quality,
            "height": height,
            "ext": fmt.get("ext", ""),
            "codec": vcodec if vcodec != "none" else None,
            "audio_codec": acodec if acodec != "none" else None,
            "bitrate": bitrate_display,
            "bitrate_raw": tbr or vbr or abr,
            "size_mb": size_mb,
            "fps": fps,
            "type": fmt_type,
            "protocol": fmt.get("protocol", ""),
            "format_note": fmt.get("format_note", ""),
        }
        result.append(entry)

    # Sort: by height desc, codec priority, bitrate desc
    def sort_key(f):
        h = f["height"] or 0
        codec_pri = _codec_sort_priority(f["codec"] or "")
        br = f["bitrate_raw"] or 0
        # type priority: video+audio > video > audio
        type_pri = {"video+audio": 0, "video": 1, "audio": 2}.get(f["type"], 3)
        return (-h, type_pri, codec_pri, -br)

    result.sort(key=sort_key)
    return result
