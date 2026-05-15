# 🎥 **YT-RIPPER** — Ultimate Local Video & Playlist Downloader

**A beautiful, developer-first, production-grade web dashboard for yt-dlp**

Download **YouTube videos, playlists, Shorts, and 1000+ other sites** with full format control — all running locally.

![License](https://img.shields.io/badge/License-MIT-green.svg)
![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-0a8.svg)
![yt-dlp](https://img.shields.io/badge/yt--dlp-Latest-orange)

---

### ✨ **Key Highlights**

- **Full Format Explorer** — See every available quality, codec, and container
- **Smart Auto-Best** — One-click highest quality download (with merging)
- **Live Progress** — Real-time WebSocket updates with speed, ETA & progress bars
- **Playlist Support** — Download entire playlists with individual format selection
- **Modern Dark/Light UI** — Terminal-inspired yet elegant design
- **Zero Cloud** — Everything runs 100% locally

---

## 🚀 Features

### **Core**

- Full **format matrix** with rich metadata (resolution, codec, bitrate, size, FPS, protocol)
- **Smart sorting**: Resolution ↓ → Codec preference (AV1 > VP9 > AVC) → Bitrate ↓
- Filter by: **Muxed • Video-only • Audio-only**
- Instant search across formats
- **Auto-merge** video-only + best audio using ffmpeg
- Thumbnail & metadata preview

### **Advanced**

- **Playlist downloading** with progress per video
- **Download queue** system
- **Subtitles** selection & embedding
- **Custom output templates** (supports yt-dlp templates)
- **History & resume** support
- **Dark/Light mode** with smooth toggle
- Size visualization bars
- HLS/m3u8 live stream support
- **Bulk format selection** for playlists

### **Supported Sites**

YouTube, Vimeo, TikTok, Twitter/X, Instagram, Facebook, SoundCloud, Twitch, Pornhub, and **1000+ more** via yt-dlp.

---

## 📸 Screenshots

![Dashboard Preview](resources_OMIT-IT/ss1.png)
_Full format explorer with live filters and search_

![Download Progress](resources_OMIT-IT/ss2.png)
_Real-time WebSocket progress with playlist support_

---

## 🛠️Setup

### 1. Install Python dependencies

```bash
pip install -r requirements.txt
```

### 2. Install ffmpeg (required for merging video+audio)

**macOS:**

```bash
brew install ffmpeg
```

**Ubuntu/Debian:**

```bash
sudo apt install ffmpeg
```

**Windows:**
Download from https://ffmpeg.org/download.html and add to PATH.

### 3. Run

```bash
python run.py
```

Open **http://localhost:8000** in your browser.

---

## Notes

- Downloads are saved to `backend/downloads/`
- Video-only formats are automatically merged with `bestaudio` via ffmpeg
- m3u8 (HLS) streams are supported but may not have size info
- The WebSocket endpoint falls back to HTTP if unavailable

---

## Project Structure for NERDS 🤓

```
project/
├── backend/
│   ├── main.py                  # FastAPI app, CORS, routing
│   ├── routes/
│   │   ├── formats.py           # POST /api/formats
│   │   └── download.py          # POST /api/download + WS /api/ws/download
│   ├── services/
│   │   └── format_service.py    # Core format normalization logic
│   ├── utils/
│   └── downloads/               # Downloaded files saved here
│
├── frontend/
│   ├── index.html               # Dashboard UI
│   ├── app.js                   # Client logic (fetch, WebSocket, filters)
│   └── style.css                # Terminal/developer aesthetic
│
├── run.py                       # Launcher (uvicorn)
├── requirements.txt
└── README.md
```

---

## API Reference

### `POST /api/formats`

**Request:**

```json
{ "url": "https://youtube.com/watch?v=..." }
```

**Response:**

```json
{
  "title": "Video Title",
  "thumbnail": "https://...",
  "duration": 312,
  "uploader": "Channel Name",
  "view_count": 1000000,
  "format_count": 24,
  "formats": [
    {
      "id": "137",
      "quality": "1080p",
      "height": 1080,
      "ext": "mp4",
      "codec": "avc1",
      "audio_codec": null,
      "bitrate": "6611k",
      "bitrate_raw": 6611.2,
      "size_mb": 398.8,
      "fps": 30,
      "type": "video",
      "protocol": "https",
      "format_note": "1080p"
    }
  ]
}
```

### `POST /api/download`

**Request:**

```json
{ "url": "...", "format_id": "137" }
```

**Response:**

```json
{ "status": "complete", "file": "Video Title.mp4" }
```

### `WS /api/ws/download`

Send: `{ "url": "...", "format_id": "137" }`

Receive messages:

- `{ "type": "started", "format_id": "137" }`
- `{ "type": "progress", "percent": 42.3, "downloaded_mb": 112.4, "total_mb": 265.0, "speed_kb": 1240.5, "eta_sec": 121 }`
- `{ "type": "finished", "filename": "/path/to/file.mp4" }`
- `{ "type": "error", "message": "..." }`

---

## Format Processing Logic

The `format_service.py` transforms raw yt-dlp output:

1. **Filters** out storyboard/image formats (mhtml, jpg, webp, thumbnails)
2. **Normalizes** codec names (avc1/h264 → `avc1`, vp09 → `vp9`, etc.)
3. **Detects type**: video-only, audio-only, or muxed (video+audio)
4. **Converts** filesize bytes → MB
5. **Sorts** by: height ↓ → type priority → codec preference → bitrate ↓

---
