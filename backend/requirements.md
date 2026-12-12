# ゴミ分別アシストアプリ Backend 要件定義書（MVP v1.0）

## 1. プロジェクト概要

### 1.1 目的
ユーザーが撮影したゴミの写真をAIで分析し、指定された市区町村（初期対象：**東京都中野区**）の分別ルールに沿って正しく捨てられるようにアシストするアプリの Backend API を構築する。

### 1.2 担当範囲・構成
- **本ドキュメントの責任範囲**：Backend（Python）および市区町村分別ルールCSVの設計・管理
- **フロントエンド**：他メンバー担当（React Native / Web・モバイル想定）
- **開発フェーズ**：プロトタイプ / MVP（スピードと動作の確実性を重視したステートレス構成）

### 1.3 スコープ
#### 今回（Phase 1：MVP）で実装すること
- 対応自治体一覧の取得 API
- ゴミ画像と自治体IDを受け取り、品目分析＋自治体CSVルール照合結果を返す API
- 東京都中野区の分別ルールCSVデータの整備
- フロントエンド結合開発用のモック応答モード
- （余裕があれば）品目名からのテキスト検索 API

#### 今回やらないこと（Phase 2以降）
- ユーザー登録・認証・DB永続化（完全ステートレス）
- 収集日カレンダー・ゴミ出しリマインド通知
- アップロード画像のサーバー保存・判定履歴機能
- GPS / 郵便番号からの自治体自動特定

---

## 2. システム構成・処理フロー

### 2.1 コア処理方針（LLM 1回呼び出し ＋ Pythonバリデーション）
表記揺れ（例：「コンビニ弁当容器」vs「プラスチック製容器包装」）や汚れ・サイズによる例外ルールに柔軟に対応するため、**1回のマルチモーダルLLM呼び出しに「ゴミの写真」と「対象自治体のCSVルール」をまとめて渡し、Pythonコード側で出力を検証する**構成を採用する。

```mermaid
flowchart LR
    FE["React Native (Frontend)"] -->|"POST /api/v1/analyze (image + municipality_id)"| API["FastAPI (Backend)"]
    CSV["市区町村CSV (起動時メモリ読込)"] --> API
    API -->|"画像リサイズ + CSVルール整形"| LLM["マルチモーダルLLM API (Gemini / OpenAI)"]
    LLM -->|"Structured Output (JSON)"| VAL["Python バリデーション (区分整合性・個数整合性チェック)"]
    VAL -->|"200 OK (JSON)"| FE
```

### 2.2 技術スタック（推奨）
- **言語**：Python 3.11+
- **Webフレームワーク**：FastAPI（OpenAPI / Swagger UI 自動生成をフロント連携仕様書として活用）
- **バリデーション**：Pydantic v2
- **画像前処理**：Pillow（長辺 1024px 程度へリサイズ・JPEG圧縮してLLMへ送信）
- **LLM API**：Gemini API（`gemini-2.5-flash` 推奨：無料枠あり・高速・Structured Output対応）または OpenAI API
  - ※LLM呼び出しは専用モジュール（`llm_client.py`）に分離し、差し替え可能にする。
- **データ管理**：ローカルCSVファイル（サーバー起動時にメモリへ読み込み）

---

## 3. 機能要件

| ID | 機能名 | 概要 | 優先度 |
|---|---|---|---|
| F-01 | ヘルスチェック | サーバー稼働状態を返す | 必須 |
| F-02 | 対応自治体一覧取得 | CSVで管理している対応市区町村（初期：中野区）を返す | 必須 |
| F-03 | ゴミ画像分析・分別判定 | 画像＋自治体IDを受け取り、検出された全ゴミの分別ルールを返す | 必須 |
| F-04 | モック応答モード | 環境変数（`MOCK_MODE=true`）でLLMを呼ばず固定JSONを返す | 推奨 |
| F-05 | 分別ルールテキスト検索 | 自治体ID＋キーワードでCSVを部分一致検索して返す | 任意 |

---

## 4. データ構造設計

### 4.1 画像分析レスポンス（コアデータ構造）

1枚の画像に写っているゴミの総数を `item_number` で返し、`items` 配列に検出された各ゴミの判定結果を格納する。

| フィールド名 | 型 | 必須 | 説明 |
|---|---|---|---|
| `item_number` | `int` | 必須 | 写真に写っているゴミの総数（常に `len(items)` と一致。ゴミなしは `0`） |
| `items` | `list[WasteItem]` | 必須 | 検出されたゴミの配列（同種が複数ある場合もそのまま個数分格納） |

#### `WasteItem` オブジェクト

| フィールド名 | 型 | 必須 | 説明 |
|---|---|---|---|
| `id` | `int` | 必須 | 検出された各ゴミの識別ID（1始まりの連番：`1, 2, ...`、Python側で自動付与） |
| `type` | `string` | 必須 | 分別区分（例：`資源（ペットボトル）`、`燃やすごみ`） |
| `confidence` | `float` | 必須 | 判定の確信度（`0.0` 〜 `1.0`） |
| `rule` | `string` | 必須 | 対象自治体の基本の捨て方ルール |
| `special_rule` | `string \| null` | 任意 | 例外・特別な注意点（該当なしの場合は `null`） |

> [!NOTE]
> フロントエンド側で「認識した具体的な品目名（例：ペットボトル）」も画面表示したい場合は、`WasteItem` に `item_name: string` を追加するだけで対応可能。

#### レスポンス例（複数ゴミ：同種2個＋別種1個の場合）
```json
{
  "item_number": 3,
  "items": [
    {
      "id": 1,
      "type": "資源（ペットボトル）",
      "confidence": 0.95,
      "rule": "キャップとラベルを外し、中を軽くすすいで潰して出す",
      "special_rule": "油汚れが落ちない場合や工作で加工したものは燃やすごみ"
    },
    {
      "id": 2,
      "type": "資源（ペットボトル）",
      "confidence": 0.93,
      "rule": "キャップとラベルを外し、中を軽くすすいで潰して出す",
      "special_rule": "油汚れが落ちない場合や工作で加工したものは燃やすごみ"
    },
    {
      "id": 3,
      "type": "資源（びん・かん）",
      "confidence": 0.91,
      "rule": "中を軽くすすいで出す",
      "special_rule": null
    }
  ]
}
```

#### レスポンス例（ゴミが写っていない場合）
```json
{
  "item_number": 0,
  "items": []
}
```

---

### 4.2 CSVデータ設計

将来の複数自治体対応を見据え、すべてのCSVに `municipality_id` を持たせる。初期データは `tokyo_nakano`（東京都中野区）を作成する。

#### ① `data/municipalities.csv`（自治体マスタ）
| カラム名 | 型 | 例 | 説明 |
|---|---|---|---|
| `municipality_id` | string | `tokyo_nakano` | 自治体の一意識別子 |
| `prefecture` | string | `東京都` | 都道府県名 |
| `city_name` | string | `中野区` | 市区町村名 |
| `official_url` | string | `https://www.city.tokyo-nakano.lg.jp/...` | 公式分別ガイドURL |

#### ② `data/categories.csv`（分別区分マスタ：中野区の分別体系）
CSVに品目が載っていないゴミでも正しく分類できるよう、自治体ごとの分別区分と基本ルールを定義する。

| カラム名 | 型 | 例 | 説明 |
|---|---|---|---|
| `municipality_id` | string | `tokyo_nakano` | 自治体ID |
| `type` | string | `燃やすごみ` | 分別区分名（LLM出力のバリデーション基準） |
| `default_rule` | string | `ふた付きの容器または中身の見える袋に入れて出す` | 区分ごとの基本ルール |
| `default_special_rule` | string | `一辺30cm以上のものは粗大ごみ` | 区分共通の例外・注意点 |

#### ③ `data/waste_rules.csv`（品目別ルールマスタ）
| カラム名 | 型 | 例 | 説明 |
|---|---|---|---|
| `municipality_id` | string | `tokyo_nakano` | 自治体ID |
| `item_name` | string | `ペットボトル` | 品目名 |
| `aliases` | string | `PETボトル\|飲料ボトル` | 別名・表記揺れ（`\|`区切り、任意） |
| `type` | string | `資源（ペットボトル）` | 分別区分名（`categories.csv` の `type` と一致） |
| `rule` | string | `キャップとラベルを外し中をすすいで潰して出す` | 基本の捨て方ルール |
| `special_rule` | string | `油汚れが落ちないものは燃やすごみ` | 例外・特別ルール（なければ空欄） |

---

## 5. API仕様

### 5.1 エンドポイント一覧

| Method | Path | 概要 |
|---|---|---|
| `GET` | `/health` | ヘルスチェック |
| `GET` | `/api/v1/municipalities` | 対応自治体一覧の取得 |
| `POST` | `/api/v1/analyze` | ゴミ画像の分析・分別ルール返却 |
| `GET` | `/api/v1/rules` | （任意）テキストによる分別ルール検索 |

### 5.2 主要エンドポイント詳細

#### `GET /api/v1/municipalities`
- **Response (`200 OK`)**：
```json
{
  "municipalities": [
    {
      "municipality_id": "tokyo_nakano",
      "prefecture": "東京都",
      "city_name": "中野区",
      "official_url": "https://www.city.tokyo-nakano.lg.jp/..."
    }
  ]
}
```

#### `POST /api/v1/analyze`
- **Content-Type**：`multipart/form-data`
- **Request パラメータ**：
  - `image`（File, 必須）：画像ファイル（JPEG / PNG / WebP、最大 10MB）
  - `municipality_id`（string, 必須）：自治体ID（例：`tokyo_nakano`）
- **Response (`200 OK`)**：セクション 4.1 の JSON 構造

### 5.3 エラーレスポンス方針
FastAPI標準形式（`{"detail": "エラーメッセージ"}`）で統一する。

| HTTP Status | 発生条件 |
|---|---|
| `400 Bad Request` | 未対応の画像形式、画像サイズ超過（10MB超）、存在しない `municipality_id` |
| `422 Unprocessable Entity` | 必須パラメータ不足 |
| `502 Bad Gateway` | LLM APIからの異常応答・パース失敗 |
| `504 Gateway Timeout` | LLM API呼び出しのタイムアウト |

---

## 6. 非機能要件・制約

- **パフォーマンス**：画像リサイズ（長辺 1024px）＋軽量マルチモーダルモデル使用により、API応答時間 **3〜6秒以内** を目標とする。
- **プライバシー**：アップロードされた画像はディスクに保存せず、メモリ上で処理してリクエスト終了時に破棄する。
- **セキュリティ**：LLMのAPIキーは環境変数（`.env`）で管理し、Gitリポジトリには含めない。
- **CORS**：React Native（Web / Expo）から接続できるよう、許可オリジンを環境変数で設定可能にする。
- **バリデーション（ハルシネーション対策）**：
  - LLMが返した各要素の `type` が `categories.csv` に存在するかをPython側で検証する。
  - `item_number` はLLMの自己申告値ではなく、検証済み `items` の長さ（`len(items)`）で上書きして整合性を保証する。

---

## 7. フロントエンド担当との確認事項チェックリスト
実装に入る前に、React Native 担当メンバーと以下をすり合わせておくとスムーズです。
- [ ] `WasteItem` に `item_name`（例：「ペットボトル」）も必要か、`type` のみで進めるか
- [ ] 画像送信形式は `multipart/form-data` で問題ないか（Expo / React Native Web からの送信確認）
- [ ] 結合テスト時の接続先（ローカル実行＋ngrok か、Render / Cloud Run 等のクラウドデプロイか）

---

## 8. 今後の拡張性（Phase 2以降）
- **他市区町村の追加**：3つのCSVに行を追加するだけでコード改修なしに対応可能。
- **CSV大規模化（数千品目対応）**：Python側でキーワード/ベクトル検索による候補絞り込み（RAG）をLLM呼び出しの前に1ステップ追加するだけで移行可能。
