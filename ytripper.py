#!/usr/bin/env python3
"""
VFX — Video Format Explorer
Run: python run.py
Then open: http://localhost:8000
"""
import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "backend.main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        log_level="info",
    )
