import re
import unicodedata
from difflib import SequenceMatcher

from app.schemas import (
    AICategoryDefinition,
    AIObservationItem,
    AnalyzedWasteItem,
    CatalogItemSummary,
    DisposalOutcome,
    DisposalRule,
    DisposalRuleResponse,
    RegionInfo,
)
from app.services.image_utils import normalize_bbox
from app.services.repository import CatalogReleaseSnapshot, CatalogRepository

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


def _to_rule_response(rule: DisposalRule) -> DisposalRuleResponse:
    return DisposalRuleResponse(
        id=rule.id,
        kind=rule.kind,
        condition=rule.condition,
        category_id=rule.category_id,
        instruction_en=rule.instruction_en,
    )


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
    CatalogRepository（PostgreSQL gomi_gacha スキーマ または File フォールバック）から
    アクティブリリースを読み込み、AI観測結果 -> カタログ照合 -> ルール適用を行う。
    """

    def __init__(self, repository: CatalogRepository, default_region_id: str = "JP-131148") -> None:
        self._repository = repository
        self.default_region_id = default_region_id
        self._snapshots: dict[str, CatalogReleaseSnapshot] = {}
        self._category_by_id: dict[str, dict[str, AICategoryDefinition]] = {}
        self._item_by_id: dict[str, dict[str, CatalogItemSummary]] = {}
        self._reviewed_rules_by_item: dict[str, dict[str, list[DisposalRule]]] = {}
        # 起動時にデフォルト地域（JP-131148）をロード＆キャッシュ
        self.get_snapshot(default_region_id)

    def list_regions(self) -> list[RegionInfo]:
        return self._repository.list_regions()

    def get_snapshot(self, region_id: str | None = None) -> CatalogReleaseSnapshot:
        rid = region_id or self.default_region_id
        if rid not in self._snapshots:
            snap = self._repository.load_active_release(rid)
            self._snapshots[rid] = snap
            self._category_by_id[rid] = {c.id: c for c in snap.categories}
            self._item_by_id[rid] = {it.id: it for it in snap.items}
            rules_map: dict[str, list[DisposalRule]] = {}
            for r in snap.reviewed_rules:
                rules_map.setdefault(r.catalog_item_id, []).append(r)
            self._reviewed_rules_by_item[rid] = rules_map
        return self._snapshots[rid]

    @property
    def default_snapshot(self) -> CatalogReleaseSnapshot:
        return self.get_snapshot(self.default_region_id)

    def search_items(
        self,
        query: str,
        region_id: str | None = None,
        limit: int = 30,
    ) -> list[CatalogItemSummary]:
        snap = self.get_snapshot(region_id)
        q = _normalize(query)
        if not q:
            return snap.items[:limit]

        results: list[CatalogItemSummary] = []
        for item in snap.items:
            if (
                q in _normalize(item.name_ja)
                or q in _normalize(item.name_en)
                or q in _normalize(item.reading_ja)
            ):
                results.append(item)
                if len(results) >= limit:
                    break
        return results

    def match_catalog_item(
        self,
        obs: AIObservationItem,
        region_id: str | None = None,
    ) -> CatalogItemSummary | None:
        rid = region_id or self.default_region_id
        snap = self.get_snapshot(rid)
        item_by_id = self._item_by_id[rid]

        ja_norm = _normalize(obs.label_ja)
        en_norm = _normalize(obs.label_en)
        if not ja_norm and not en_norm:
            return None

        # 1. デモ主要品目のエイリアス完全一致を最優先
        for item_id, aliases in DEMO_ITEM_ALIASES.items():
            norm_aliases = {_normalize(a) for a in aliases}
            if (ja_norm and ja_norm in norm_aliases) or (en_norm and en_norm in norm_aliases):
                if item_id in item_by_id:
                    return item_by_id[item_id]

        # 2. 全品目スコアリング検索
        obs_en_tokens = _tokens(obs.label_en)
        best_item: CatalogItemSummary | None = None
        best_score = 0.0

        for item in snap.items:
            item_ja = _normalize(item.name_ja)
            item_en = _normalize(item.name_en)
            item_reading = _normalize(item.reading_ja)

            score = 0.0

            if ja_norm:
                if ja_norm == item_ja or ja_norm == item_reading:
                    score = max(score, 1.0)
                elif ja_norm in item_ja or item_ja in ja_norm:
                    score = max(score, 0.85)
                else:
                    score = max(score, SequenceMatcher(None, ja_norm, item_ja).ratio() * 0.8)

            if en_norm:
                if en_norm == item_en:
                    score = max(score, 1.0)
                elif en_norm in item_en or item_en in en_norm:
                    score = max(score, 0.82)
                else:
                    item_en_tokens = _tokens(item.name_en)
                    if obs_en_tokens and item_en_tokens:
                        overlap = len(obs_en_tokens & item_en_tokens) / max(
                            len(obs_en_tokens), len(item_en_tokens)
                        )
                        score = max(score, overlap * 0.85)
                    score = max(score, SequenceMatcher(None, en_norm, item_en).ratio() * 0.78)

            if obs.category_hint and item.default_category_id == obs.category_hint:
                score += 0.12

            if score > best_score:
                best_score = score
                best_item = item

        if best_score < 0.58:
            return None
        return best_item

    def build_ui_item(
        self,
        index: int,
        obs: AIObservationItem,
        region_id: str | None = None,
    ) -> AnalyzedWasteItem:
        rid = region_id or self.default_region_id
        self.get_snapshot(rid)
        category_by_id = self._category_by_id[rid]
        reviewed_rules_by_item = self._reviewed_rules_by_item[rid]

        item_dom_id = f"item-{index}"
        norm_bbox = normalize_bbox(obs.bbox)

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
                bbox=norm_bbox,
                rules=[],
                special_rules=[],
            )

        matched = self.match_catalog_item(obs, region_id=rid)
        display_name = obs.label_en or obs.label_ja or (matched.name_en if matched else None)
        confidence = (
            round(float(obs.identification_confidence), 4)
            if obs.identification_confidence is not None
            else None
        )

        # Case A: レビュー済みルール（disposal_rule / reviewed_rule_seed）がある品目
        if matched and matched.id in reviewed_rules_by_item:
            seeded = reviewed_rules_by_item[matched.id]
            standard_rules = [r for r in seeded if r.kind == "standard"]
            special_rules = [r for r in seeded if r.kind == "special"]

            outcomes: list[DisposalOutcome] = []
            for sr in special_rules:
                if sr.condition and sr.category_id:
                    cat_label = OUTCOME_CATEGORY_DISPLAY.get(
                        sr.category_id,
                        category_by_id[sr.category_id].label_en
                        if sr.category_id in category_by_id
                        else sr.category_id,
                    )
                    outcomes.append(
                        DisposalOutcome(condition=sr.condition, sorting_category=cat_label)
                    )

            preparation = [r.instruction_en for r in standard_rules] + [
                r.instruction_en for r in special_rules if r.condition is None
            ]

            sorting_category = DEMO_SORTING_CATEGORY_OVERRIDE.get(
                matched.id,
                category_by_id[matched.default_category_id].label_en,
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
                bbox=norm_bbox,
                rules=[_to_rule_response(r) for r in standard_rules],
                special_rules=[_to_rule_response(r) for r in special_rules],
            )

        # Case B: カタログ942件にマッチした通常品目
        if matched:
            cat = category_by_id.get(matched.default_category_id)
            sorting_category = cat.label_en if cat else matched.default_category_id
            inst = matched.instructions_en or matched.instructions_ja
            preparation = [inst] if inst else []
            rules = (
                [
                    DisposalRuleResponse(
                        id=f"{matched.id}.default",
                        kind="standard",
                        condition=None,
                        category_id=matched.default_category_id,
                        instruction_en=inst,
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
                bbox=norm_bbox,
                rules=rules,
                special_rules=[],
            )

        # Case C: カタログ未一致だが AI がラベル＋カテゴリヒントを返した場合（フォールバック）
        cat = category_by_id.get(obs.category_hint) if obs.category_hint else None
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
            bbox=norm_bbox,
            rules=[],
            special_rules=[],
        )
