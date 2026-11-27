# Elden Craft（Minecraft 統合版 / Bedrock Edition アドオン）

エルデンリングの探索・戦闘・成長体験を Minecraft 統合版（Bedrock Edition）の通常サバイバルワールドへ導入するアドオンです。  
**iPad ホスト（2〜4人マルチプレイ）対応・実験的機能（ベータAPI）OFF 対応** の安定版 Script API v2.0.0（`@minecraft/server` 2.0.0 / `@minecraft/server-ui` 2.0.0）で構成されています。

---

## 対応環境・動作前提

| 項目 | 仕様 |
| :--- | :--- |
| **対象バージョン** | Minecraft Bedrock Edition `1.21.90` 以降（App Store 最新安定版） |
| **ホスト環境** | iPad ホスト / ソロ・2〜4人マルチプレイ対応 |
| **実験的機能** | **すべて OFF で動作**（ベータAPI不要） |
| **名前空間** | `elden:` |
| **ビルド環境（Mac）** | Node.js v24+ / TypeScript / esbuild / `zip`・`unzip` コマンド |

---

## 操作一覧（iPad タッチ操作・コントローラー対応）

| 操作 | 方法 | 効果・仕様 |
| :--- | :--- | :--- |
| **通常攻撃** | 攻撃（タップ / 攻撃ボタン） | 武器ごとの基礎ダメージ + ステータス補正 + 状態異常蓄積を適用 |
| **戦技 / 魔術** | 武器を持った状態で「使用 / 長押し」 | 武器固有の戦技を発動（クールダウン制、地形破壊・味方誤爆なし） |
| **輝石の杖（2段階魔術）** | **通常使用**：輝石の礫<br>**スニーク＋使用**：彗星アズール | 通常で追尾魔力弾（CD 1.2s）、スニーク使用で3秒間の貫通ビーム（CD 10.0s） |
| **無敵回避** | **スニーク＋ジャンプ** | 短時間の無敵フレーム付与＋前方ダッシュ＋回避エフェクト（技量でCD短縮） |
| **緋雫の聖杯瓶** | 聖杯瓶を持って「使用」 | HPを大きく回復（初期3回〜黄金の種子で最大10回まで強化可能） |
| **祝福の導き** | **通常使用**：次の未撃破ボス遺跡<br>**スニーク＋使用**：最寄りの未探索小遺跡 | 対象の方角へ黄金の光条を放ち、8方位・距離(m)・遺跡名を案内 |
| **祝福（休憩・成長）** | 祝福ブロックをタップ / 調べる | リスポーン登録・HP全回復・デバフ解除・聖杯瓶補充＋メニュー（LvUP / ファストトラベル / 聖杯瓶強化 / 名前変更 / 初期アイテム再支給） |

### 初回スポーンとルーンシステム
- 初回スポーン時に **「緋雫の聖杯瓶」** と **「祝福の導き」** が自動配布されます（紛失時は祝福メニューから再支給可能）。
- 敵やボスを倒すと **ルーン** を獲得し、祝福で **生命力 (VIG) / 筋力 (STR) / 技量 (DEX) / 知力 (INT)** の 4 ステータスを強化できます。
- 死亡時は所持ルーン全額が死亡地点に **落としたルーン** として出現し、近づくと自動回収されます（回収前に再死亡すると前回分は消滅）。

---

## 収録コンテンツ一覧

### 1. 専用 3D モデル武器（全 8 種）
| 武器名 | ID | 武器種 | 主補正 | 状態異常 | 戦技 / 魔術（CD） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **名刀月隠** | `elden:moonveil` | 刀 | DEX・INT | 出血 | **居合・光波**（14m 貫通蒼光波＋中出血 / 4.0s） |
| **屍山血河** | `elden:rivers_of_blood` | 刀 | DEX | 出血 | **死屍累々**（3連血刃＋大出血 / 5.0s） |
| **暗月の大剣** | `elden:dark_moon_greatsword` | 大剣 | STR・INT | 凍傷 | **月光剣**（15m 氷斬撃波＋大凍傷 / 4.5s） |
| **星砕きの大剣** | `elden:starscourge_greatsword` | 特大剣 | STR・INT | — | **星呼び**（周囲引き寄せ＋重力爆発打ち上げ / 7.0s） |
| **マレニアの義手刀** | `elden:hand_of_malenia` | 刀 | DEX | 出血 | **水鳥乱舞**（3段高速突進連撃＋大出血 / 8.0s） |
| **輝石の杖** | `elden:glintstone_staff` | 杖 | INT | — | **輝石の礫**（1.2s） / スニーク：**彗星アズール**（10.0s） |
| **蟻棘のレイピア** | `elden:antspur_rapier` | 刺剣 | DEX | 朱い腐敗 | **腐敗の突き**（突進貫通＋4秒間の腐敗霧 / 5.0s） |
| **断胴の大鉈** | `elden:executioners_greataxe` | 大斧 | STR | — | **獅子斬り**（跳躍叩きつけ衝撃波＋大ノックバック / 5.5s） |

### 2. 雑魚モブ（全 3 種・自然スポーン＆遺跡番兵）
| 敵名 | ID | 主な出現場所 | 特徴・レアドロップ |
| :--- | :--- | :--- | :--- |
| **失地騎士** | `elden:banished_knight` | 平原・草原・小遺跡 | 大剣斬撃＋嵐脚の周囲風圧ノックバック / `黄金の種子` |
| **忌み潰し** | `elden:omenkiller` | 森林・暗い森・遺跡 | 二刀大鉈連撃＋前方炎ブレス / `断胴の大鉈` |
| **腐敗の騎士** | `elden:cleanrot_knight` | 沼地・マングローブ・小遺跡 | 連続突き＋朱い腐敗蓄積 / `蟻棘のレイピア` |

### 3. ボス（全 3 体・独自 AI＆台座再戦対応）
| ボス名 | ID | 基礎 HP | 主な攻撃・ギミック | 撃破報酬（周囲全員に配布） |
| :--- | :--- | :--- | :--- | :--- |
| **忌み鬼、マルギット** | `elden:margit` | 350 | 光の短剣3連・跳躍ハンマー（第2形態で光の剣コンボ） | ルーン 4,500・黄金の種子・暗月の大剣 |
| **黒き剣のマリケス** | `elden:maliketh` | 650 | 死のルーン斬撃波・運命の死爆発（最大HP削りデバフ） | ルーン 12,000・黄金の種子・屍山血河・マレニアの義手刀 |
| **エルデの獣** | `elden:elden_beast` | 1000 | 黄金聖剣4連光波・星雲爆発・エルデの流星・黄金の輪（ジャンプ回避可能）・ワープ | ルーン 28,000・黄金の種子・マレニアの義手刀・エルデの追憶 |

> すべてのボスは専用アリーナ中央の **召喚台座** を調べることで、討伐後も何度でも再戦できます。

### 4. 遺跡・構造物（全 4 種・決定論的座標＆非同期建築）
| 遺跡名 | 出現位置の目安 | 内部要素 |
| :--- | :--- | :--- |
| **狭間の小遺跡** | 280m グリッドごとに点在 | 祝福・武器/黄金の種子入りチェスト・番兵 |
| **ストームヴィル城門跡** | 原点から 380〜520m | 城門アリーナ・祝福・忌み鬼の召喚台座 |
| **崩れゆくファルム・アズラ祭壇** | 原点から 950〜1,250m | 円形古代石柱アリーナ・祝福・黒き剣の召喚台座 |
| **黄金樹の聖域** | 原点から 1,650〜2,050m | 浅瀬と黄金柱アリーナ・祝福・黄金律の召喚台座 |

### 5. 状態異常（全 3 種）
- **出血**：ゲージ満タンで割合大ダメージ（通常敵：最大HPの22%+6 / ボス：最大HPの10%+14）。
- **凍傷**：ゲージ満タンでバーストダメージ＋15秒間「移動速度低下＆被ダメージ +20%」。
- **朱い腐敗**：ゲージ満タンで15秒間、毎秒スリップダメージ。

---

## Mac での開発・ビルド・検証コマンド

初回のみ依存パッケージをインストールしてください：

```bash
npm install
```

開発・検証に使う主なコマンド：

```bash
# TypeScript 型チェック
npm run typecheck

# アセット生成 + Script バンドル + dist/EldenCraft.mcaddon ビルド
npm run build

# ビルド成果物・JSON・参照整合性・PNG・lang・mcaddon の自動検証
npm run validate

# 単体テスト実行（PNG 生成 / 定義整合性 / 遺跡グリッド決定論性）
npm test
```

一括で型チェック・ビルド・検証・テストを通す場合：

```bash
npm run typecheck && npm run build && npm run validate && npm test
```

---

## iPad への転送・インポート手順

1. Mac で `npm run build` を実行し、`dist/EldenCraft.mcaddon` が生成されたことを確認します。
2. Finder で `dist/EldenCraft.mcaddon` を選択し、**AirDrop** または **iCloud Drive** で iPad に送信します。
3. iPad の **「ファイル」アプリ** で `EldenCraft.mcaddon` をタップすると、Minecraft が自動起動してビヘイビアパック／リソースパックがインポートされます。
4. Minecraft のワールド設定画面で以下を行います：
   - **リソースパック**：`Elden Craft - 狭間の地アドオン` を有効化
   - **ビヘイビアパック**：`Elden Craft - 狭間の地アドオン` を有効化
   - **実験的機能**：すべて OFF のままでOK
5. ワールドを作成または開いてプレイを開始します。

> パック UUID は固定されているため、アップデート版を再インポートしても重複登録されにくい構成です（既存ワールドに上書き適用する場合は、念のため旧パックを削除してから新規インポートすると確実です）。

---

## `assets_override/` を使った 3D モデル／テクスチャ差し替えガイド

`npm run build`（内部の `tools/generate_assets.mjs`）は、自動生成された `build/BP/`・`build/RP/` の上から **`assets_override/BP/` および `assets_override/RP/` のファイルを優先上書き** します。  
Blockbench で作成した 3D モデル（`.geo.json`）や高精細テクスチャ（`.png`）を、自動生成コードを書き換えることなく差し替え可能です。

### 差し替え先のパス例

- **武器 3D モデル**：`assets_override/RP/models/entity/weapons/<shortId>.geo.json`
  - 例：`moonveil.geo.json`, `dark_moon_greatsword.geo.json`, `starscourge_greatsword.geo.json`
  - ジオメトリ ID は `geometry.elden_<shortId>`（例：`geometry.elden_moonveil`）にしてください。
- **武器 3D テクスチャ**：`assets_override/RP/textures/models/weapons/<shortId>_3d.png`
- **武器アイコン（インベントリ用）**：`assets_override/RP/textures/items/<shortId>.png`
- **モブ・ボス 3D モデル**：`assets_override/RP/models/entity/<shortId>.geo.json`
  - 例：`margit.geo.json`, `maliketh.geo.json`, `elden_beast.geo.json`
  - ジオメトリ ID は `geometry.elden_<shortId>` にしてください。
- **モブ・ボステクスチャ**：`assets_override/RP/textures/entity/<shortId>.png`
- **ブロックモデル／テクスチャ**：
  - モデル：`assets_override/RP/models/blocks/site_of_grace.geo.json`, `boss_altar.geo.json`
  - テクスチャ：`assets_override/RP/textures/blocks/site_of_grace.png`, `altar_margit.png` 等

差し替えファイルを配置したら、再度ビルド＆検証を実行してください：

```bash
npm run build && npm run validate
```
