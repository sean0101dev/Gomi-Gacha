"""
psql コマンドなしでも DATABASE_URL へ docs/reference/nakano/schema.sql の適用と
中野区データ（15カテゴリ・942品目・6レビュー済みルール）のシードを実行するスクリプト。

使い方:
    DATABASE_URL=postgresql://user:pass@host:5432/dbname python scripts/seed_postgres.py
"""

import hashlib
import json
import os
import sys
from pathlib import Path

import psycopg

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
REF_DIR = REPO_ROOT / "docs" / "reference" / "nakano"

sys.dont_write_bytecode = True
sys.path.insert(0, str(REF_DIR))
import seed_nakano  # noqa: E402


def apply_schema_if_needed(conn: psycopg.Connection) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'gomi_gacha')"
        )
        exists = cur.fetchone()[0]
    if exists:
        print("Schema gomi_gacha already exists; skipping schema.sql.")
        return

    schema_sql = (REF_DIR / "schema.sql").read_text(encoding="utf-8")
    with conn.cursor() as cur:
        cur.execute(schema_sql)
    conn.commit()
    print("Applied docs/reference/nakano/schema.sql.")


def seed_release(conn: psycopg.Connection) -> None:
    payload_dict = seed_nakano.load_payload()
    payload_json = json.dumps(payload_dict, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(payload_json.encode("utf-8")).hexdigest()

    region = payload_dict["region"]
    version = payload_dict["version"]
    source = payload_dict["source"]

    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO gomi_gacha.region
                    (region_id, country_code, municipality_code, name_local, name_en, time_zone)
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (region_id) DO NOTHING
                """,
                (
                    region["id"],
                    region["country"],
                    region["code"],
                    region["nameLocal"],
                    region["nameEn"],
                    region["timeZone"],
                ),
            )

            cur.execute(
                "SELECT region_id FROM gomi_gacha.region WHERE region_id = %s FOR UPDATE",
                (region["id"],),
            )

            cur.execute(
                """
                SELECT payload_sha256 FROM gomi_gacha.catalog_release
                WHERE region_id = %s AND catalog_version = %s
                """,
                (region["id"], version),
            )
            existing = cur.fetchone()
            if existing is not None and existing[0] != digest:
                raise RuntimeError(
                    "This release already exists with different seed data. Assign a new catalog version."
                )

            cur.execute(
                """
                INSERT INTO gomi_gacha.catalog_release
                    (region_id, catalog_version, source_url, source_sha256, payload_sha256, source_retrieved_on)
                VALUES (%s, %s, %s, %s, %s, %s::date)
                ON CONFLICT (region_id, catalog_version) DO NOTHING
                """,
                (
                    region["id"],
                    version,
                    source["fileUrl"],
                    source["sha256"],
                    digest,
                    source["retrievedOn"],
                ),
            )

            for cat in payload_dict["categories"]:
                cur.execute(
                    """
                    INSERT INTO gomi_gacha.waste_category
                        (region_id, catalog_version, category_id, label_local, label_en, model_description)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (region_id, catalog_version, category_id) DO NOTHING
                    """,
                    (
                        region["id"],
                        version,
                        cat["id"],
                        cat["labelJa"],
                        cat["labelEn"],
                        cat["description"],
                    ),
                )

            for item in payload_dict["items"]:
                cur.execute(
                    """
                    INSERT INTO gomi_gacha.catalog_item
                        (region_id, catalog_version, item_id, name_local, name_en, reading_local,
                         default_category_id, instructions_local, instructions_en, source_record)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, NULLIF(%s, ''), NULLIF(%s, ''), %s)
                    ON CONFLICT (region_id, catalog_version, item_id) DO NOTHING
                    """,
                    (
                        region["id"],
                        version,
                        item["id"],
                        item["name"]["ja"],
                        item["name"]["en"],
                        item.get("readingJa"),
                        item["defaultCategoryId"],
                        item["instructions"].get("ja", ""),
                        item["instructions"].get("en", ""),
                        int(item["sourceRecord"]),
                    ),
                )

            for idx, rule in enumerate(payload_dict["rules"], start=1):
                cur.execute(
                    """
                    INSERT INTO gomi_gacha.disposal_rule
                        (region_id, catalog_version, rule_id, item_id, kind, display_order,
                         condition_text, result_category_id, instruction_en, source_url)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (region_id, catalog_version, rule_id) DO NOTHING
                    """,
                    (
                        region["id"],
                        version,
                        rule["id"],
                        rule["catalog_item_id"],
                        rule["kind"],
                        idx,
                        rule["condition"],
                        rule["category_id"],
                        rule["instruction_en"],
                        rule["source_url"],
                    ),
                )

            cur.execute(
                """
                INSERT INTO gomi_gacha.active_catalog_release (region_id, catalog_version)
                VALUES (%s, %s)
                ON CONFLICT (region_id) DO NOTHING
                """,
                (region["id"], version),
            )

    print(
        f"Seeded {region['id']} ({version}): "
        f"{len(payload_dict['categories'])} categories, "
        f"{len(payload_dict['items'])} items, "
        f"{len(payload_dict['rules'])} reviewed rules."
    )


def main() -> None:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url:
        # .env からの読み込みもサポート
        env_path = BACKEND_DIR / ".env"
        if env_path.exists():
            for line in env_path.read_text(encoding="utf-8").splitlines():
                if line.strip().startswith("DATABASE_URL="):
                    database_url = line.split("=", 1)[1].strip().strip('"').strip("'")
                    break
    if not database_url:
        raise SystemExit("DATABASE_URL が設定されていません。")

    with psycopg.connect(database_url) as conn:
        apply_schema_if_needed(conn)
        seed_release(conn)


if __name__ == "__main__":
    main()
