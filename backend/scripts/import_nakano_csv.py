"""
中野区オープンデータ（ごみ分別一覧 CSV）をアプリ標準の data/waste_rules.csv へ変換するスクリプト。

使い方:
    python3 scripts/import_nakano_csv.py
"""

import csv
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_CSV = BASE_DIR / "data" / "raw" / "opendata_5000769.csv"
CATEGORIES_CSV = BASE_DIR / "data" / "categories.csv"
OUTPUT_CSV = BASE_DIR / "data" / "waste_rules.csv"
MUNICIPALITY_ID = "tokyo_nakano"


def main() -> None:
    if not RAW_CSV.exists():
        raise FileNotFoundError(f"公式CSVが見つかりません: {RAW_CSV}")

    # categories.csv から種別ごとのデフォルト基本ルールを読み込む
    category_defaults: dict[str, str] = {}
    with CATEGORIES_CSV.open(mode="r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            if row["municipality_id"].strip() == MUNICIPALITY_ID:
                category_defaults[row["type"].strip()] = row["default_rule"].strip()

    converted_rows: list[dict[str, str]] = []
    unknown_types: set[str] = set()

    with RAW_CSV.open(mode="r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            item_name = row["ごみの品目"].strip()
            reading = row["インデックス"].strip()
            waste_type = row["種別"].strip()
            description = row["説明"].strip()

            if not item_name or not waste_type:
                continue

            if waste_type not in category_defaults:
                unknown_types.add(waste_type)

            converted_rows.append(
                {
                    "municipality_id": MUNICIPALITY_ID,
                    "item_name": item_name,
                    "aliases": reading,
                    "type": waste_type,
                    "rule": category_defaults.get(waste_type, ""),
                    "special_rule": description,
                }
            )

    if unknown_types:
        raise ValueError(f"categories.csv に未登録の種別があります: {sorted(unknown_types)}")

    fieldnames = ["municipality_id", "item_name", "aliases", "type", "rule", "special_rule"]
    with OUTPUT_CSV.open(mode="w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(converted_rows)

    print(f"変換完了: {len(converted_rows)} 件 -> {OUTPUT_CSV}")


if __name__ == "__main__":
    main()
