import json
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

from app.schemas import (
    AICategoryDefinition,
    AIObservationItem,
    AnalyzedWasteItem,
    CatalogItemSummary,
    DisposalOutcome,
    DisposalRule,
)

DEFAULT_NAKANO_GUIDE_URL = "https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/leaflet.html"

# デモ3品目の確実なマッチング用エイリアス（英語・日本語の自然な表記揺れを吸収）
DEMO_ITEM_ALIASES: dict[str, set[str]] = {
    "nk_51d2a0789107": {
        "ペットボトル",
        "petボトル",
        "飲料用ペットボトル",
        "clear pet drink bottle",
        "pet drink bottle",
        "pet beverage bottle",
        "pet bottle",
        "plastic drink bottle",
        "plastic beverage bottle",
        "plastic water bottle",
        "water bottle",
        "drink bottle",
    },
    "nk_0e0da7e6531c": {
        "空き缶",
        "空き缶（飲食用）",
        "アルミ缶",
        "スチール缶",
        "飲料缶",
        "ビール缶",
        "ジュース缶",
        "drink can",
        "beverage can",
        "aluminum can",
        "aluminium can",
        "soda can",
        "beer can",
        "empty can",
        "empty can (for food and drink)",
        "metal drink can",
    },
    "nk_52225d581c70": {
        "食品トレイ",
        "食品トレー",
        "プラスチック食品トレイ",
        "発泡スチロールトレイ",
        "プラトレイ",
        "plastic food tray",
        "food tray",
        "foam food tray",
        "styrofoam tray",
        "plastic tray",
        "meat tray",
    },
}

# レビュー済みルール適用時の表示用カテゴリ名マッピング（phase-one-contract.json に準拠）
DEMO_SORTING_CATEGORY_OVERRIDE: dict[str, str | None] = {
    "nk_51d2a0789107": "PET bottle collection",
    "nk_0e0da7e6531c": "Can collection",
    "nk_52225d581c70": None,  # 汚れ落ちの可否で2つの outcomes を表示する
}

OUTCOME_CATEGORY_DISPLAY: dict[str, str] = {
    "recyclable_plastics": "Recyclable plastics",
    "burnable": "Combustible waste",
    "bottles_cans_pet": "Bottles, cans, and PET bottles",
}


def _normalize(text: str | None) -> str:
    if not text:
        return ""
    s = unicodedata.normalize("NFKC", text).strip().lower()
    s = re.sub(r"[\s_\-/・、。()（）]+", " ", s).strip()
    return s


def _tokens(text: str | None) -> set[str]:
    norm = _normalize(text)
    if not norm:
        return set()
    return {t for t in norm.split(" ") if len(t) >= 2}


class NakanoCatalogService:
    """
    docs/reference/nakano/ の nakano-catalog.json および phase-one-contract.json を読み込み、
    AI観測結果 -> カタログ照合 -> レビュー済みルール適用 -> フロント向けカード生成を行う。
    """

    def __init__(self, reference_dir: Path) -> None:
        self._reference_dir = reference_dir
        self.catalog_version: str = ""
        self.municipality: str = "Nakano City, Tokyo"
        self.ai_instruction: str = ""
        self.categories: list[AICategoryDefinition] = []
        self._category_by_id: dict[str, AICategoryDefinition] = {}
        self.items: list[CatalogItemSummary] = []
        self._item_by_id: dict[str, CatalogItemSummary] = {}
        self._reviewed_rules_by_item: dict[str, list[DisposalRule]] = {}
        self._load()

    def _load(self) -> None:
        catalog_path = self._reference_dir / "nakano-catalog.json"
        contract_path = self._reference_dir / "phase-one-contract.json"

        catalog_raw = json.loads(catalog_path.read_text(encoding="utf-8"))
        contract_raw = json.loads(contract_path.read_text(encoding="utf-8"))

        self.catalog_version = catalog_raw["catalogVersion"]
        self.ai_instruction = contract_raw["example_ai_request"]["instruction"]

        self.categories = [
            AICategoryDefinition(
                id=c["id"],
                label_ja=c["labelJa"],
                label_en=c["labelEn"],
                description=c["description"],
            )
            for c in catalog_raw["categories"]
        ]
        self._category_by_id = {c.id: c for c in self.categories}

        self.items = [
            CatalogItemSummary(
                id=it["id"],
                name_ja=it["name"]["ja"],
                name_en=it["name"]["en"],
                reading_ja=it.get("readingJa", ""),
                default_category_id=it["defaultCategoryId"],
                instructions_ja=it["instructions"].get("ja", ""),
                instructions_en=it["instructions"].get("en", ""),
            )
            for it in catalog_raw["items"]
        ]
        self._item_by_id = {it.id: it for it in self.items}

        self._reviewed_rules_by_item.clear()
        for rule_dict in contract_raw.get("reviewed_rule_seed", []):
            rule = DisposalRule(**rule_dict)
            self._reviewed_rules_by_item.setdefault(rule.catalog_item_id, []).append(rule)

    def search_items(self, query: str, limit: int = 30) -> list[CatalogItemSummary]:
        q = _normalize(query)
        if not q:
            return self.items[:limit]

        results: list[CatalogItemSummary] = []
        for item in self.items:
            if (
                q in _normalize(item.name_ja)
                or q in _normalize(item.name_en)
                or q in _normalize(item.reading_ja)
            ):
                results.append(item)
                if len(results) >= limit:
                    break
        return results

    def match_catalog_item(self, obs: AIObservationItem) -> CatalogItemSummary | None:
        ja_norm = _normalize(obs.label_ja)
        en_norm = _normalize(obs.label_en)
        if not ja_norm and not en_norm:
            return None

        # 1. デモ主要品目のエイリアス完全一致を最優先
        for item_id, aliases in DEMO_ITEM_ALIASES.items():
            norm_aliases = {_normalize(a) for a in aliases}
            if (ja_norm and ja_norm in norm_aliases) or (en_norm and en_norm in norm_aliases):
                if item_id in self._item_by_id:
                    return self._item_by_id[item_id]

        # 2. 全942件スコアリング検索
        obs_en_tokens = _tokens(obs.label_en)
        best_item: CatalogItemSummary | None = None
        best_score = 0.0

        for item in self.items:
            item_ja = _normalize(item.name_ja)
            item_en = _normalize(item.name_en)
            item_reading = _normalize(item.reading_ja)

            score = 0.0

            # 日本語一致
            if ja_norm:
                if ja_norm == item_ja or ja_norm == item_reading:
                    score = max(score, 1.0)
                elif ja_norm in item_ja or item_ja in ja_norm:
                    score = max(score, 0.85)
                else:
                    score = max(score, SequenceMatcher(None, ja_norm, item_ja).ratio() * 0.8)

            # 英語一致
            if en_norm:
                if en_norm == item_en:
                    score = max(score, 1.0)
                elif en_norm in item_en or item_en in en_norm:
                    score = max(score, 0.82)
                else:
                    item_en_tokens = _tokens(item.name_en)
                    if obs_en_tokens and item_en_tokens:
                        overlap = len(obs_en_tokens & item_en_tokens) / max(len(obs_en_tokens), len(item_en_tokens))
                        score = max(score, overlap * 0.85)
                    score = max(score, SequenceMatcher(None, en_norm, item_en).ratio() * 0.78)

            # category_hint が一致していればブースト
            if obs.category_hint and item.default_category_id == obs.category_hint:
                score += 0.12

            if score > best_score:
                best_score = score
                best_item = item

        # 閾値未満なら未マッチ扱い
        if best_score < 0.58:
            return None
        return best_item

    def build_ui_item(self, index: int, obs: AIObservationItem) -> AnalyzedWasteItem:
        item_dom_id = f"item-{index}"

        # 識別不能なアイテムは retake_photo を返す
        if not obs.label_ja and not obs.label_en:
            return AnalyzedWasteItem(
                id=item_dom_id,
                catalog_item_id=None,
                status="unidentified",
                name=None,
                sorting_category=None,
                preparation=[],
                outcomes=[],
                source_url=None,
                next_action="retake_photo",
                identification_confidence=obs.identification_confidence,
                rules=[],
                special_rules=[],
            )

        matched = self.match_catalog_item(obs)
        display_name = obs.label_en or obs.label_ja or (matched.name_en if matched else None)
        confidence = (
            round(float(obs.identification_confidence), 4)
            if obs.identification_confidence is not None
            else None
        )

        # Case A: レビュー済みルール（reviewed_rule_seed）がある品目（デモ3品目）
        if matched and matched.id in self._reviewed_rules_by_item:
            seeded = self._reviewed_rules_by_item[matched.id]
            standard_rules = [r for r in seeded if r.kind == "standard"]
            special_rules = [r for r in seeded if r.kind == "special"]

            outcomes: list[DisposalOutcome] = []
            for sr in special_rules:
                if sr.condition and sr.category_id:
                    cat_label = OUTCOME_CATEGORY_DISPLAY.get(
                        sr.category_id,
                        self._category_by_id[sr.category_id].label_en
                        if sr.category_id in self._category_by_id
                        else sr.category_id,
                    )
                    outcomes.append(
                        DisposalOutcome(condition=sr.condition, sorting_category=cat_label)
                    )

            # preparation: 標準ルール + 条件なしの特別ルール（例: PETキャップ・ラベル）
            preparation = [r.instruction_en for r in standard_rules] + [
                r.instruction_en for r in special_rules if r.condition is None
            ]

            sorting_category = DEMO_SORTING_CATEGORY_OVERRIDE.get(
                matched.id,
                self._category_by_id[matched.default_category_id].label_en,
            )
            source_url = seeded[0].source_url if seeded else DEFAULT_NAKANO_GUIDE_URL

            return AnalyzedWasteItem(
                id=item_dom_id,
                catalog_item_id=matched.id,
                status="conditional" if outcomes else "identified",
                name=display_name,
                sorting_category=sorting_category,
                preparation=preparation,
                outcomes=outcomes,
                source_url=source_url,
                next_action=None,
                identification_confidence=confidence,
                rules=standard_rules,
                special_rules=special_rules,
            )

        # Case B: カタログ942件にマッチした通常品目
        if matched:
            cat = self._category_by_id.get(matched.default_category_id)
            sorting_category = cat.label_en if cat else matched.default_category_id
            inst = matched.instructions_en or matched.instructions_ja
            preparation = [inst] if inst else []
            rules = (
                [
                    DisposalRule(
                        id=f"{matched.id}.default",
                        catalog_item_id=matched.id,
                        kind="standard",
                        condition=None,
                        category_id=matched.default_category_id,
                        instruction_en=inst,
                        source_url=DEFAULT_NAKANO_GUIDE_URL,
                    )
                ]
                if inst
                else []
            )
            return AnalyzedWasteItem(
                id=item_dom_id,
                catalog_item_id=matched.id,
                status="identified",
                name=display_name,
                sorting_category=sorting_category,
                preparation=preparation,
                outcomes=[],
                source_url=DEFAULT_NAKANO_GUIDE_URL,
                next_action=None,
                identification_confidence=confidence,
                rules=rules,
                special_rules=[],
            )

        # Case C: カタログ未一致だが AI がラベル＋カテゴリヒントを返した場合（フォールバック）
        cat = self._category_by_id.get(obs.category_hint) if obs.category_hint else None
        return AnalyzedWasteItem(
            id=item_dom_id,
            catalog_item_id=None,
            status="identified",
            name=display_name,
            sorting_category=cat.label_en if cat else None,
            preparation=[
                "Check Nakano City's official household sorting guide to confirm local handling."
            ],
            outcomes=[],
            source_url=DEFAULT_NAKANO_GUIDE_URL,
            next_action=None,
            identification_confidence=confidence,
            rules=[],
            special_rules=[],
        )
