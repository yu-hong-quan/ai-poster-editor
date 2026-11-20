"""账号与安全：密码哈希、登录令牌、图形滑动验证码、登录失败限流。

- 密码使用 PBKDF2-SHA256（加盐、多轮迭代），数据库只存哈希。
- 登录令牌是随机字符串，数据库只保存它的 SHA-256。
- 滑动验证码在服务端随机生成背景图形与拼图缺口，缺口位置只保存在服务端，
  前端提交滑动距离和拖动轨迹，校验通过后签发一次性的验证票据（ticket），
  登录 / 注册时必须携带票据。
"""
from __future__ import annotations

import base64
import colorsys
import hashlib
import hmac
import io
import math
import random
import re
import secrets
import threading
import time

from fastapi import Header, HTTPException, Request
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from . import config, db

TOKEN_TTL = 30 * 24 * 3600  # 登录有效期 30 天
PBKDF2_ROUNDS = 200_000

PHONE_RE = re.compile(r"^1[3-9]\d{9}$")
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


# ======================= 密码与令牌 =======================

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ROUNDS)
    return f"pbkdf2_sha256${PBKDF2_ROUNDS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, rounds, salt, digest = stored.split("$")
        calc = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
        return hmac.compare_digest(calc.hex(), digest)
    except (ValueError, TypeError):
        return False


def password_problem(password: str) -> str | None:
    if not 8 <= len(password) <= 32:
        return "密码长度需为 8～32 位"
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "密码需同时包含字母和数字"
    return None


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue_token(uid: str) -> str:
    token = secrets.token_urlsafe(32)
    db.create_session(_token_hash(token), uid, TOKEN_TTL)
    return token


def revoke_token(token: str) -> None:
    db.delete_session(_token_hash(token))


def _bearer(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return None


def current_user(authorization: str | None = Header(default=None)) -> dict:
    """FastAPI 依赖：要求已登录，返回用户记录"""
    token = _bearer(authorization)
    user = db.session_user(_token_hash(token)) if token else None
    if not user:
        raise HTTPException(401, "请先登录")
    return user


def optional_user(authorization: str | None = Header(default=None)) -> dict | None:
    """FastAPI 依赖：已登录返回用户，未登录返回 None（不报错）"""
    token = _bearer(authorization)
    return db.session_user(_token_hash(token)) if token else None


def ai_allowed(user: dict | None) -> bool:
    """AI 是否对该用户开放：总开关打开，或账号在内测名单中"""
    if config.AI_ENABLED:
        return True
    if not user:
        return False
    return any((user.get(k) or "").lower() in config.AI_BETA_ACCOUNTS for k in ("phone", "email"))


async def ai_user(request: Request, authorization: str | None = Header(default=None)):
    """所有 AI 付费入口共用账号/IP 限流；文本调用持有并发租约，查询不扣日额度。"""
    from . import ai_guard
    user = current_user(authorization)
    if not ai_allowed(user):
        raise HTTPException(403, config.AI_BETA_MESSAGE)
    paid = request.method == 'POST'
    ai_guard.rate(user['id'], request.client.host if request.client else 'unknown', paid)
    operation = None
    if paid:
        if not config.GRSAI_API_KEY:
            raise HTTPException(400, "尚未配置 AI 服务")
        if request.url.path not in ('/api/ai/image', '/api/product-images/jobs'):
            operation = ai_guard.acquire_text(user['id'])
    try:
        yield user
    finally:
        if operation:
            ai_guard.finish(operation)


def current_token(authorization: str | None = Header(default=None)) -> str | None:
    return _bearer(authorization)


def account_field(kind: str, account: str) -> tuple[str, str]:
    """校验账号格式，返回 (字段名, 规范化后的账号)"""
    account = account.strip()
    if kind == "phone":
        if not PHONE_RE.match(account):
            raise HTTPException(400, "请输入正确的 11 位手机号")
        return "phone", account
    account = account.lower()
    if not EMAIL_RE.match(account) or len(account) > 100:
        raise HTTPException(400, "请输入正确的邮箱地址")
    return "email", account


# ======================= 登录失败限流 =======================

_fail_lock = threading.Lock()
_failures: dict[str, list[float]] = {}
FAIL_WINDOW = 15 * 60
FAIL_LIMIT = 5


def check_locked(key: str) -> None:
    now = time.time()
    with _fail_lock:
        recent = [t for t in _failures.get(key, []) if now - t < FAIL_WINDOW]
        _failures[key] = recent
    if len(recent) >= FAIL_LIMIT:
        wait = int(FAIL_WINDOW - (now - recent[0])) // 60 + 1
        raise HTTPException(429, f"密码错误次数过多，请 {wait} 分钟后再试")


def record_failure(key: str) -> int:
    """记录一次失败，返回剩余可尝试次数"""
    with _fail_lock:
        _failures.setdefault(key, []).append(time.time())
        return max(0, FAIL_LIMIT - len(_failures[key]))


def clear_failures(key: str) -> None:
    with _fail_lock:
        _failures.pop(key, None)


# ======================= 图形滑动验证码 =======================

CAPTCHA_W, CAPTCHA_H = 320, 160
PIECE = 46          # 拼图主体边长
TAB = 9             # 凸起 / 凹口半径
BOX = PIECE + TAB * 2 + 2
CAPTCHA_TTL = 120
TICKET_TTL = 180
TOLERANCE = 6       # 允许的像素误差

_cap_lock = threading.Lock()
_captchas: dict[str, dict] = {}   # id -> {x, y, exp}
_tickets: dict[str, float] = {}   # ticket -> exp


def _purge(now: float) -> None:
    for k in [k for k, v in _captchas.items() if v["exp"] < now]:
        _captchas.pop(k, None)
    for k in [k for k, v in _tickets.items() if v < now]:
        _tickets.pop(k, None)


def _rand_color(h: float, s: float, v: float, a: int = 255) -> tuple[int, int, int, int]:
    r, g, b = colorsys.hsv_to_rgb(h % 1, max(0, min(1, s)), max(0, min(1, v)))
    return int(r * 255), int(g * 255), int(b * 255), a


def _background(rng: random.Random) -> Image.Image:
    """随机背景：双色渐变 + 随机几何图形（圆、多边形、波浪线、色块）"""
    W, H = CAPTCHA_W, CAPTCHA_H
    h0 = rng.random()
    h1 = h0 + rng.uniform(0.12, 0.35)
    c0, c1 = _rand_color(h0, 0.55, 0.9), _rand_color(h1, 0.6, 0.65)
    img = Image.new("RGBA", (W, H))
    px = img.load()
    angle = rng.uniform(0, math.pi)
    ca, sa = math.cos(angle), math.sin(angle)
    span = abs(W * ca) + abs(H * sa)
    for y in range(H):
        for x in range(W):
            t = ((x - W / 2) * ca + (y - H / 2) * sa) / span + 0.5
            px[x, y] = tuple(int(c0[i] + (c1[i] - c0[i]) * t) for i in range(3)) + (255,)

    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(rng.randint(14, 22)):
        kind = rng.choice(("circle", "circle", "poly", "rect", "ring"))
        col = _rand_color(h0 + rng.uniform(-0.25, 0.5), rng.uniform(0.3, 0.9), rng.uniform(0.5, 1), rng.randint(70, 170))
        cx, cy, r = rng.uniform(-20, W + 20), rng.uniform(-20, H + 20), rng.uniform(8, 46)
        if kind == "circle":
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
        elif kind == "ring":
            d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=col, width=rng.randint(3, 7))
        elif kind == "rect":
            d.rounded_rectangle((cx - r, cy - r * 0.6, cx + r, cy + r * 0.6), radius=rng.randint(2, 10), fill=col)
        else:
            n, rot = rng.randint(3, 6), rng.uniform(0, math.tau)
            d.polygon([(cx + r * math.cos(rot + i * math.tau / n), cy + r * math.sin(rot + i * math.tau / n)) for i in range(n)], fill=col)
    for _ in range(rng.randint(2, 4)):  # 波浪线
        col = _rand_color(rng.random(), 0.3, 1, rng.randint(90, 160))
        y0, amp, freq, ph = rng.uniform(10, H - 10), rng.uniform(6, 22), rng.uniform(0.015, 0.05), rng.uniform(0, math.tau)
        d.line([(x, y0 + amp * math.sin(x * freq + ph)) for x in range(0, W + 1, 4)], fill=col, width=rng.randint(2, 4))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(0.6)))
    return img


def _piece_mask(rng: random.Random) -> Image.Image:
    """拼图形状：每条边随机为凸起 / 凹口 / 平直（至少两个凸起，保证形状可辨认）"""
    scale = 4  # 超采样抗锯齿
    S, P, T = BOX * scale, PIECE * scale, TAB * scale
    o = (TAB + 1) * scale
    m = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(m)
    d.rectangle((o, o, o + P, o + P), fill=255)
    sides = ["out", "out", rng.choice(("out", "in", "flat")), rng.choice(("in", "flat"))]
    rng.shuffle(sides)
    centers = [(o + P / 2, o), (o + P, o + P / 2), (o + P / 2, o + P), (o, o + P / 2)]  # 上右下左
    for (cx, cy), side in zip(centers, sides):
        if side == "flat":
            continue
        # 凹口圆心向内偏移，凸起圆心向外偏移
        k = 0.35 * T
        dx, dy = (cx - (o + P / 2)), (cy - (o + P / 2))
        n = math.hypot(dx, dy)
        ox, oy = dx / n * k, dy / n * k
        if side == "out":
            d.ellipse((cx + ox - T, cy + oy - T, cx + ox + T, cy + oy + T), fill=255)
        else:
            d.ellipse((cx - ox - T, cy - oy - T, cx - ox + T, cy - oy + T), fill=0)
    return m.resize((BOX, BOX), Image.LANCZOS)


def _png(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def new_captcha() -> dict:
    rng = random.Random(secrets.randbits(64))
    bg = _background(rng)
    mask = _piece_mask(rng)
    x = rng.randint(BOX + 30, CAPTCHA_W - BOX - 8)
    y = rng.randint(8, CAPTCHA_H - BOX - 8)

    # 拼图块：从背景上按形状抠出，加白色描边和阴影
    region = bg.crop((x, y, x + BOX, y + BOX))
    piece = Image.new("RGBA", (BOX, BOX), (0, 0, 0, 0))
    piece.paste(region, (0, 0), mask)
    edge = ImageChops.subtract(mask.filter(ImageFilter.MaxFilter(3)), mask.filter(ImageFilter.MinFilter(3)))
    piece.paste(Image.new("RGBA", (BOX, BOX), (255, 255, 255, 235)), (0, 0), edge)

    # 背景缺口：半透明暗色 + 内描边
    hole = Image.new("RGBA", (BOX, BOX), (0, 0, 0, 0))
    hole.paste(Image.new("RGBA", (BOX, BOX), (0, 0, 0, 120)), (0, 0), mask)
    hole.paste(Image.new("RGBA", (BOX, BOX), (255, 255, 255, 170)), (0, 0), edge)
    bg.alpha_composite(hole, (x, y))
    # 干扰缺口：在另一位置放一个更淡、形状不同的假缺口，增加机器识别难度
    if rng.random() < 0.7:
        fake = _piece_mask(rng).rotate(rng.choice((90, 180, 270)))
        fx = rng.randint(BOX + 30, CAPTCHA_W - BOX - 8)
        if abs(fx - x) > BOX:
            fy = rng.randint(8, CAPTCHA_H - BOX - 8)
            ghost = Image.new("RGBA", (BOX, BOX), (0, 0, 0, 0))
            ghost.paste(Image.new("RGBA", (BOX, BOX), (255, 255, 255, 55)), (0, 0), fake)
            bg.alpha_composite(ghost, (fx, fy))

    cid = secrets.token_urlsafe(16)
    now = time.time()
    with _cap_lock:
        _purge(now)
        if len(_captchas) > 5000:  # 防止被刷爆内存
            raise HTTPException(429, "请求过于频繁，请稍后再试")
        _captchas[cid] = {"x": x, "y": y, "exp": now + CAPTCHA_TTL}
    return {
        "id": cid,
        "bg": _png(bg.convert("RGB")),
        "piece": _png(piece),
        "y": y,
        "width": CAPTCHA_W,
        "height": CAPTCHA_H,
        "pieceSize": BOX,
    }


def _human_like(track: list[list[float]]) -> bool:
    """粗略判断拖动轨迹是否像人：耗时合理、采样点足够、速度有变化"""
    if len(track) < 5:
        return False
    ts = [p[2] for p in track]
    duration = ts[-1] - ts[0]
    if duration < 180 or duration > 30_000:
        return False
    speeds = []
    for a, b in zip(track, track[1:]):
        dt = b[2] - a[2]
        if dt > 0:
            speeds.append((b[0] - a[0]) / dt)
    if len(speeds) < 3:
        return False
    mean = sum(speeds) / len(speeds)
    var = sum((s - mean) ** 2 for s in speeds) / len(speeds)
    return var > 1e-6  # 完全匀速的轨迹通常是脚本


def verify_captcha(cid: str, x: float, track: list[list[float]]) -> str:
    """每个验证码只能尝试一次；通过后返回一次性票据"""
    now = time.time()
    with _cap_lock:
        _purge(now)
        cap = _captchas.pop(cid, None)
    if not cap:
        raise HTTPException(400, "验证已过期，请重新验证")
    if abs(x - cap["x"]) > TOLERANCE or not _human_like(track):
        raise HTTPException(400, "验证未通过，请重试")
    ticket = secrets.token_urlsafe(24)
    with _cap_lock:
        _tickets[ticket] = now + TICKET_TTL
    return ticket


def consume_ticket(ticket: str | None) -> None:
    with _cap_lock:
        exp = _tickets.pop(ticket or "", None)
    if not exp or exp < time.time():
        raise HTTPException(400, "请先完成滑动验证")
