"""grsai API 客户端：文本对话 + 图片生成（异步提交 / 轮询）。"""
import base64
import json
import mimetypes
import re
import uuid
from pathlib import Path

import httpx

from . import config


class GrsaiError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _headers() -> dict:
    if not config.GRSAI_API_KEY:
        raise GrsaiError("未配置 GRSAI_API_KEY，请在 server/.env 中填写", 400)
    return {
        "Authorization": f"Bearer {config.GRSAI_API_KEY}",
        "Content-Type": "application/json",
    }


def _unwrap(payload: dict) -> dict:
    """兼容 {code, data:{...}} 这类包装格式。"""
    if isinstance(payload, dict) and isinstance(payload.get("data"), dict) and "id" not in payload:
        return payload["data"]
    return payload


# ---------------- chat ----------------

def _parse_sse(text: str) -> str:
    parts: list[str] = []
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if not data or data == "[DONE]":
            continue
        try:
            chunk = json.loads(data)
        except json.JSONDecodeError:
            continue
        for ch in chunk.get("choices", []):
            delta = ch.get("delta") or ch.get("message") or {}
            if delta.get("content"):
                parts.append(delta["content"])
    return "".join(parts)


async def chat(messages: list[dict], temperature: float = 0.8, model: str | None = None) -> str:
    body = {
        "model": model or config.GRSAI_CHAT_MODEL,
        "messages": messages,
        "stream": False,
        "temperature": temperature,
        # 限制每次文本调用的最大输出，避免长文案或异常循环持续消耗上游额度。
        "max_tokens": 8192,
    }
    async with httpx.AsyncClient(timeout=httpx.Timeout(180, connect=15)) as client:
        try:
            r = await client.post(f"{config.GRSAI_BASE_URL}/v1/chat/completions", headers=_headers(), json=body)
        except httpx.HTTPError as e:
            raise GrsaiError(f"连接 grsai 失败：{e}") from e

    if r.status_code >= 400:
        raise GrsaiError(f"grsai 文本接口错误 {r.status_code}：{r.text[:300]}")

    if "text/event-stream" in r.headers.get("content-type", "") or r.text.lstrip().startswith("data:"):
        content = _parse_sse(r.text)
    else:
        data = r.json()
        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as e:
            raise GrsaiError(f"grsai 返回格式异常：{str(data)[:300]}") from e

    if not content:
        raise GrsaiError("模型没有返回内容")
    return content


def extract_json(text: str):
    """从模型输出中提取 JSON（容忍 ```json 代码块和前后废话）。"""
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    for open_c, close_c in (("{", "}"), ("[", "]")):
        s, e = text.find(open_c), text.rfind(close_c)
        if s != -1 and e > s:
            try:
                return json.loads(text[s : e + 1])
            except json.JSONDecodeError:
                continue
    raise GrsaiError("模型返回的内容不是合法 JSON，请重试")


async def chat_json(system: str, user: str, temperature: float = 0.8):
    content = await chat(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=temperature,
    )
    return extract_json(content)


# ---------------- image ----------------

def local_upload_to_data_url(url: str) -> str:
    """把 /uploads/xxx.png 转为 data URL，供参考图使用；外链原样返回。"""
    if url.startswith("/uploads/"):
        path = config.UPLOAD_DIR / Path(url).name
        if path.is_file():
            mime = mimetypes.guess_type(path.name)[0] or "image/png"
            return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"
    return url


async def submit_image(prompt: str, model: str, aspect_ratio: str, image_size: str, images: list[str]) -> str:
    body = {
        "model": model,
        "prompt": prompt,
        "images": [local_upload_to_data_url(u) for u in images],
        "aspectRatio": aspect_ratio,
        "imageSize": image_size,
        "replyType": "async",
    }
    async with httpx.AsyncClient(timeout=httpx.Timeout(60, connect=15)) as client:
        try:
            r = await client.post(f"{config.GRSAI_BASE_URL}/v1/api/generate", headers=_headers(), json=body)
        except httpx.HTTPError as e:
            raise GrsaiError(f"连接 grsai 失败：{e}") from e
    try:
        data = _unwrap(r.json())
    except ValueError:
        raise GrsaiError(f"grsai 图片接口错误 {r.status_code}：{r.text[:300]}")
    if r.status_code >= 400 or not data.get("id"):
        raise GrsaiError(f"提交生图任务失败：{data.get('error') or data.get('msg') or r.text[:300]}")
    return data["id"]


async def query_image(task_id: str) -> dict:
    async with httpx.AsyncClient(timeout=httpx.Timeout(30, connect=15)) as client:
        try:
            r = await client.get(f"{config.GRSAI_BASE_URL}/v1/api/result", headers=_headers(), params={"id": task_id})
        except httpx.HTTPError as e:
            raise GrsaiError(f"连接 grsai 失败：{e}") from e
    try:
        return _unwrap(r.json())
    except ValueError:
        raise GrsaiError(f"查询生图结果失败 {r.status_code}：{r.text[:300]}")


async def download_to_uploads(url: str) -> str:
    """把生成结果下载到本地，返回同源可访问的 /uploads 路径（避免画布跨域污染导致无法导出）。"""
    async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=15), follow_redirects=True) as client:
        r = await client.get(url)
        r.raise_for_status()
    ctype = r.headers.get("content-type", "").split(";")[0]
    ext = mimetypes.guess_extension(ctype) or Path(url.split("?")[0]).suffix or ".png"
    if ext == ".jpe":
        ext = ".jpg"
    name = f"ai_{uuid.uuid4().hex}{ext}"
    (config.UPLOAD_DIR / name).write_bytes(r.content)
    return f"/uploads/{name}"
