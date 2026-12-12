BEGIN;

CREATE SCHEMA gomi_gacha;

CREATE TABLE gomi_gacha.region (
    region_id text PRIMARY KEY,
    country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
    municipality_code text NOT NULL,
    name_local text NOT NULL,
    name_en text,
    time_zone text NOT NULL,
    UNIQUE (country_code, municipality_code)
);

CREATE TABLE gomi_gacha.catalog_release (
    region_id text NOT NULL REFERENCES gomi_gacha.region (region_id),
    catalog_version text NOT NULL,
    source_url text NOT NULL,
    source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
    payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
    source_retrieved_on date NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (region_id, catalog_version)
);

CREATE TABLE gomi_gacha.active_catalog_release (
    region_id text PRIMARY KEY,
    catalog_version text NOT NULL,
    FOREIGN KEY (region_id, catalog_version)
        REFERENCES gomi_gacha.catalog_release (region_id, catalog_version)
);

CREATE TABLE gomi_gacha.waste_category (
    region_id text NOT NULL,
    catalog_version text NOT NULL,
    category_id text NOT NULL,
    label_local text NOT NULL,
    label_en text,
    model_description text NOT NULL,
    PRIMARY KEY (region_id, catalog_version, category_id),
    FOREIGN KEY (region_id, catalog_version)
        REFERENCES gomi_gacha.catalog_release (region_id, catalog_version)
);

CREATE TABLE gomi_gacha.catalog_item (
    region_id text NOT NULL,
    catalog_version text NOT NULL,
    item_id text NOT NULL,
    name_local text NOT NULL,
    name_en text,
    reading_local text,
    default_category_id text NOT NULL,
    instructions_local text,
    instructions_en text,
    source_record integer NOT NULL CHECK (source_record > 0),
    PRIMARY KEY (region_id, catalog_version, item_id),
    UNIQUE (region_id, catalog_version, source_record),
    FOREIGN KEY (region_id, catalog_version, default_category_id)
        REFERENCES gomi_gacha.waste_category (region_id, catalog_version, category_id)
);

CREATE INDEX catalog_item_local_name_idx
    ON gomi_gacha.catalog_item (region_id, catalog_version, name_local);
CREATE INDEX catalog_item_reading_idx
    ON gomi_gacha.catalog_item (region_id, catalog_version, reading_local);
CREATE INDEX catalog_item_english_name_idx
    ON gomi_gacha.catalog_item (region_id, catalog_version, lower(name_en));

CREATE TABLE gomi_gacha.disposal_rule (
    region_id text NOT NULL,
    catalog_version text NOT NULL,
    rule_id text NOT NULL,
    item_id text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('standard', 'special')),
    display_order integer NOT NULL CHECK (display_order > 0),
    condition_text text CHECK (kind = 'special' OR condition_text IS NULL),
    result_category_id text,
    instruction_en text NOT NULL,
    source_url text NOT NULL,
    PRIMARY KEY (region_id, catalog_version, rule_id),
    UNIQUE (region_id, catalog_version, item_id, display_order),
    FOREIGN KEY (region_id, catalog_version, item_id)
        REFERENCES gomi_gacha.catalog_item (region_id, catalog_version, item_id),
    FOREIGN KEY (region_id, catalog_version, result_category_id)
        REFERENCES gomi_gacha.waste_category (region_id, catalog_version, category_id)
);

COMMIT;
