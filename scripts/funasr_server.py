"""
FunASR HTTP Server — 为 TaskFlow-AI 提供语音转录 API

启动方式：
    python3 scripts/funasr_server.py

默认监听端口 8080，支持并发转录请求。
"""

import os
import sys
import time
import logging
import traceback
import tempfile
from pathlib import Path
from typing import Optional

import uvicorn
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ── 日志 ──────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("funasr-server")

# ── FastAPI app ───────────────────────────────────────
app = FastAPI(title="FunASR Transcription Server", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── 全局模型实例 ──────────────────────────────────────
model = None
model_loaded = False

# ── 响应模型 ──────────────────────────────────────────
class RecognitionResponse(BaseModel):
    text: str
    duration: float
    error: Optional[str] = None


def load_model():
    """懒加载 FunASR 模型"""
    global model, model_loaded
    if model_loaded:
        return

    logger.info("正在加载 FunASR 模型 (paraformer-zh + fsmn-vad + ct-punc)...")
    t0 = time.time()

    try:
        from funasr import AutoModel

        model = AutoModel(
            model="paraformer-zh",
            vad_model="fsmn-vad",
            vad_kwargs={"max_single_segment_time": 30000},
            punc_model="ct-punc",
            disable_update=True,
            device="cpu",
        )
        model_loaded = True
        logger.info(f"模型加载完成，耗时 {time.time() - t0:.1f}s")
    except Exception as e:
        logger.error(f"模型加载失败: {e}")
        logger.debug(traceback.format_exc())
        raise


@app.on_event("startup")
async def startup():
    load_model()


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "model_loaded": model_loaded,
        "model": "paraformer-zh",
    }


@app.post("/recognition", response_model=RecognitionResponse)
async def recognition(audio: UploadFile = File(...)):
    """接收音频文件，返回转录文本"""
    if not model_loaded:
        load_model()

    t0 = time.time()

    # 读取上传的音频数据
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="音频文件为空")

    file_size = len(audio_bytes)
    logger.info(f"收到音频: {audio.filename}, 大小: {file_size} bytes")

    # 保存为临时文件（FunASR 需要文件路径或 bytes）
    suffix = Path(audio.filename or "audio.webm").suffix or ".webm"
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        # 调用 FunASR 推理
        # 对于 WebM/非标准格式，先尝试传入 bytes；失败则尝试传入文件路径
        try:
            result = model.generate(input=audio_bytes, hotword="")
        except Exception:
            logger.warning("bytes 推理失败，尝试文件路径推理")
            result = model.generate(input=tmp_path, hotword="")

        # 解析结果
        if isinstance(result, list) and len(result) > 0:
            # result 格式: [{"text": "识别文本", ...}, ...]
            texts = []
            for seg in result:
                if isinstance(seg, dict) and seg.get("text"):
                    texts.append(seg["text"])
            recognized_text = " ".join(texts) if texts else ""
        elif isinstance(result, dict) and result.get("text"):
            recognized_text = result["text"]
        else:
            recognized_text = str(result) if result else ""

        elapsed = time.time() - t0
        logger.info(f"转录完成: {len(recognized_text)} 字, 耗时 {elapsed:.2f}s")

        return RecognitionResponse(
            text=recognized_text,
            duration=round(elapsed, 2),
        )

    except Exception as e:
        logger.error(f"转录失败: {e}")
        logger.debug(traceback.format_exc())
        return RecognitionResponse(
            text="",
            duration=round(time.time() - t0, 2),
            error=str(e),
        )

    finally:
        # 清理临时文件
        try:
            if "tmp_path" in locals():
                os.unlink(tmp_path)
        except Exception:
            pass


if __name__ == "__main__":
    port = int(os.environ.get("FUNASR_PORT", "8080"))
    logger.info(f"启动 FunASR HTTP 服务，端口: {port}")
    uvicorn.run(app, host="0.0.0.0", port=port, log_level="info")
