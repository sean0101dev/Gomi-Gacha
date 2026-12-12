"""Seed the reference Nakano catalog using PostgreSQL's psql and libpq settings."""

import csv
import hashlib
import io
import json
import os
import subprocess
from pathlib import Path


HERE = Path(__file__).resolve().parent


def load_payload():
    catalog = json.loads((HERE / "nakano-catalog.json").read_text(encoding="utf-8"))
    contract = json.loads((HERE / "phase-one-contract.json").read_text(encoding="utf-8"))
    source_hash = hashlib.sha256((HERE / "nakano-sorting-items.csv").read_bytes()).hexdigest()
    if catalog["municipalityCode"] != "131148" or source_hash != catalog["source"]["sha256"]:
        raise ValueError("The Nakano region or source CSV does not match the catalog")
    if catalog["catalogVersion"] != contract["catalog_version"]:
        raise ValueError("The catalog and reviewed rules use different release versions")
    categories = catalog["categories"]
    items = catalog["items"]
    rules = contract["reviewed_rule_seed"]
    if len(categories) != 15 or len(items) != 942 or len(rules) != 6:
        raise ValueError("The Phase 1 Nakano seed expects 15 categories, 942 items, and six reviewed rules")
    for entries in (categories, items, rules):
        if len({entry["id"] for entry in entries}) != len(entries):
            raise ValueError("Duplicate ID in Nakano seed data")
    return {
        "region": {"id": "JP-131148", "country": "JP", "code": "131148",
                   "nameLocal": "中野区", "nameEn": "Nakano Ward", "timeZone": catalog["timeZone"]},
        "version": catalog["catalogVersion"],
        "source": catalog["source"],
        "categories": categories,
        "items": items,
        "rules": rules,
    }


def main():
    payload = json.dumps(load_payload(), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    seed_row = io.StringIO(newline="")
    csv.writer(seed_row, lineterminator="\n").writerow((payload, digest))
    sql = """BEGIN;
CREATE TEMP TABLE seed_input (payload jsonb NOT NULL, payload_sha256 text NOT NULL) ON COMMIT DROP;
COPY seed_input FROM STDIN WITH (FORMAT csv);
""" + seed_row.getvalue() + "\\.\n" + """
INSERT INTO gomi_gacha.region (region_id, country_code, municipality_code, name_local, name_en, time_zone)
SELECT payload #>> '{region,id}', payload #>> '{region,country}', payload #>> '{region,code}',
       payload #>> '{region,nameLocal}', payload #>> '{region,nameEn}', payload #>> '{region,timeZone}'
FROM seed_input
ON CONFLICT (region_id) DO NOTHING;

-- Serialize release imports for this region without locking any other region.
SELECT region_id FROM gomi_gacha.region
WHERE region_id = (SELECT payload #>> '{region,id}' FROM seed_input)
FOR UPDATE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM seed_input s JOIN gomi_gacha.catalog_release r
            ON r.region_id = s.payload #>> '{region,id}' AND r.catalog_version = s.payload ->> 'version'
        WHERE r.payload_sha256 <> s.payload_sha256
    ) THEN
        RAISE EXCEPTION 'This release already exists with different seed data. Assign a new catalog version.';
    END IF;
END $$;

INSERT INTO gomi_gacha.catalog_release
    (region_id, catalog_version, source_url, source_sha256, payload_sha256, source_retrieved_on)
SELECT payload #>> '{region,id}', payload ->> 'version', payload #>> '{source,fileUrl}',
       payload #>> '{source,sha256}', payload_sha256, (payload #>> '{source,retrievedOn}')::date
FROM seed_input
ON CONFLICT (region_id, catalog_version) DO NOTHING;

INSERT INTO gomi_gacha.waste_category
    (region_id, catalog_version, category_id, label_local, label_en, model_description)
SELECT payload #>> '{region,id}', payload ->> 'version', entry ->> 'id', entry ->> 'labelJa',
       entry ->> 'labelEn', entry ->> 'description'
FROM seed_input CROSS JOIN LATERAL jsonb_array_elements(payload -> 'categories') AS category(entry)
ON CONFLICT (region_id, catalog_version, category_id) DO NOTHING;

INSERT INTO gomi_gacha.catalog_item
    (region_id, catalog_version, item_id, name_local, name_en, reading_local, default_category_id,
     instructions_local, instructions_en, source_record)
SELECT payload #>> '{region,id}', payload ->> 'version', entry ->> 'id', entry #>> '{name,ja}',
       entry #>> '{name,en}', entry ->> 'readingJa', entry ->> 'defaultCategoryId',
       NULLIF(entry #>> '{instructions,ja}', ''), NULLIF(entry #>> '{instructions,en}', ''),
       (entry ->> 'sourceRecord')::integer
FROM seed_input CROSS JOIN LATERAL jsonb_array_elements(payload -> 'items') AS item(entry)
ON CONFLICT (region_id, catalog_version, item_id) DO NOTHING;

INSERT INTO gomi_gacha.disposal_rule
    (region_id, catalog_version, rule_id, item_id, kind, display_order, condition_text,
     result_category_id, instruction_en, source_url)
SELECT payload #>> '{region,id}', payload ->> 'version', entry ->> 'id', entry ->> 'catalog_item_id',
       entry ->> 'kind', position::integer, entry ->> 'condition', entry ->> 'category_id',
       entry ->> 'instruction_en', entry ->> 'source_url'
FROM seed_input CROSS JOIN LATERAL jsonb_array_elements(payload -> 'rules') WITH ORDINALITY AS rule(entry, position)
ON CONFLICT (region_id, catalog_version, rule_id) DO NOTHING;

INSERT INTO gomi_gacha.active_catalog_release (region_id, catalog_version)
SELECT payload #>> '{region,id}', payload ->> 'version' FROM seed_input
ON CONFLICT (region_id) DO NOTHING;
COMMIT;
"""
    subprocess.run(["psql", "-X", "-v", "ON_ERROR_STOP=1"], input=sql.encode("utf-8"),
                   env={**os.environ, "PGCLIENTENCODING": "UTF8"}, check=True)


if __name__ == "__main__":
    main()
