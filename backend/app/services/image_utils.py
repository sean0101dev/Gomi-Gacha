import io
from PIL import Image, UnidentifiedImageError

try:
    from pillow_heif import register_heif_opener

    register_heif_opener()
except ImportError:
    pass

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO", "HEIF", "HEIC"}


class ImageValidationError(ValueError):
    """アップロード画像のバリデーション失敗時の例外"""


def validate_and_preprocess_image(
    raw_bytes: bytes,
    max_size_bytes: int,
    max_dimension: int = 1024,
) -> tuple[bytes, str]:
    """
    画像を検証し、LLM送信用にリサイズ・JPEG圧縮して返す。
    iPhone写真（HEIC/HEIF/MPO）も含めメモリ上でJPEGへ統一する。
    """
    if not raw_bytes:
        raise ImageValidationError("画像ファイルが空です。")

    if len(raw_bytes) > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise ImageValidationError(f"画像サイズが上限（{max_mb}MB）を超えています。")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            if img.format not in ALLOWED_FORMATS:
                raise ImageValidationError(
                    f"未対応の画像形式です（検出: {img.format} / 対応: JPEG, PNG, WEBP, HEIC）。"
                )

            if img.mode != "RGB":
                img = img.convert("RGB")

            # 長辺を max_dimension 以内にリサイズ（アスペクト比維持）
            img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)

            output = io.BytesIO()
            img.save(output, format="JPEG", quality=85, optimize=True)
            return output.getvalue(), "image/jpeg"
    except UnidentifiedImageError as exc:
        raise ImageValidationError("有効な画像ファイルとして読み込めませんでした。") from exc


def normalize_bbox(raw_bbox: list[float] | None) -> list[float] | None:
    """
    モデルが返した bbox を [x1, y1, x2, y2] (0.0〜1.0) に安全正規化する。
    0〜1000 スケールで返ってきた場合も自動補正する。
    """
    if not raw_bbox or len(raw_bbox) != 4:
        return None
    try:
        vals = [float(v) for v in raw_bbox]
    except (TypeError, ValueError):
        return None

    # 1.0 を超える値が含まれていれば 0〜1000 スケールとみなして正規化
    if any(v > 1.0 for v in vals):
        vals = [v / 1000.0 for v in vals]

    x1 = max(0.0, min(1.0, min(vals[0], vals[2])))
    y1 = max(0.0, min(1.0, min(vals[1], vals[3])))
    x2 = max(0.0, min(1.0, max(vals[0], vals[2])))
    y2 = max(0.0, min(1.0, max(vals[1], vals[3])))

    if (x2 - x1) < 0.01 or (y2 - y1) < 0.01:
        return None

    return [round(x1, 4), round(y1, 4), round(x2, 4), round(y2, 4)]
