# せかいぞ モバイル簡易プレビュー＆編集スタジオ 導入手順書

PC を起動せずに **Android スマホの Chrome だけ** で Google ドライブ上の台本 JSON・スライド画像・立ち絵・音声を確認し、その場で JSON を修正・上書き保存するための導入ガイドです。

> [!NOTE]
> アプリ本体（`mobile-preview/` の静的 HTML / JS / CSS）は GitHub Pages や Cloudflare Pages に配置しますが、**台本・画像・音声データは一切アップロードされません**。スマホのブラウザが Google Drive API を通じてあなたの Google ドライブへ直接アクセスする仕組みです。

---

## Step 1：Google Cloud で無料 OAuth クライアント ID を発行する（初回のみ）

1. PC またはスマホで [Google Cloud Console](https://console.cloud.google.com/) を開き、Google ドライブと同じ Google アカウントでログインします。
2. 画面上部のプロジェクト選択で、利用するプロジェクトを選びます。
   - すでに Gemini API 用などで作成済みの**個人用既存プロジェクトがある場合は、そのまま流用して構いません**。
   - もし既存プロジェクトで別の一般公開（本番審査済み）OAuth アプリを運用している場合のみ、影響を避けるため **「新しいプロジェクト」**（例：`sekaizo-mobile-preview`）を作成してください。
3. 左メニュー **「APIとサービス」→「ライブラリ」** を開き、`Google Drive API` を検索して **「有効にする」** をクリックします。
4. 左メニュー **「Google Auth Platform」（または「OAuth 同意画面」）** を開きます。
   - **対象（User Type）**: `外部` を選択して作成
   - **アプリ名**: `せかいぞ Preview`（任意）
   - **ユーザーサポートメール / デベロッパー連絡先**: 自分のメールアドレス
   - **スコープ（任意設定可）**: 必要なら `https://www.googleapis.com/auth/drive` を追加
   - **テストユーザー**: **自分の Google アカウントのメールアドレスを必ず追加**（※公開設定を「テスト」のまま使うため、ここに登録した本人だけがログインできます）
5. 左メニュー **「クライアント」（または「認証情報」→「認証情報を作成」→「OAuth クライアント ID」）** を開きます。
   - **アプリケーションの種類**: `ウェブ アプリケーション`
   - **承認済みの JavaScript 生成元**: アプリを公開する URL のオリジンを登録します（例：GitHub Pages なら `https://<ユーザー名>.github.io`、ローカルテストもするなら `http://localhost:8787` も追加）
   - **承認済みのリダイレクト URI**: 空欄で構いません（GIS ポップアップ方式のため不要）
6. 作成後に表示される **クライアント ID**（`484791307119-ddnp6q742nflcv6r7jovggueouk7brnd.apps.googleusercontent.com`）を控えておきます。



---

## Step 2：アプリ本体（`mobile-preview/`）を GitHub Pages で公開する

> [!IMPORTANT]
> 無料版の GitHub Pages は **Public（公開）リポジトリ** が必要ですが、アップロードするのは **`mobile-preview/` の中身（アプリ画面のコード）だけ** です。
> `.env`・台本 JSON・画像・音声・OAuth クライアント ID・ドライブのフォルダ ID などの個人データは一切含めないため安全です。

### 1. GitHub で新規リポジトリを作る
1. GitHub にログインし、右上の **「＋」→「New repository」** を開きます。
2. 以下を入力して **「Create repository」** をクリックします。
   - **Repository name**: `sekaizo-preview` など好きな半角英数字（これが URL の一部になります）
   - **Public / Private**: **`Public`** を選択（無料枠で Pages を使うため必須）

### 2. `mobile-preview/` の中身をアップロードする（ブラウザだけで完結）
1. 作成直後の画面にある **「uploading an existing file」** リンク（すでにファイルがある場合は右上 **「Add file」→「Upload files」**）をクリックします。
2. エクスプローラーで `mobile-preview/` フォルダを開き、**中にある以下4つをまとめてドラッグ＆ドロップ**します（※`SETUP.md` はアップロード不要です）。
   - `index.html`
   - `styles.css`
   - `manifest.json`
   - `js` フォルダ（フォルダごとドロップすると中の `.js` ファイルもまとめてアップロードされます）
   > ※ `mobile-preview` フォルダ自体ではなく、**中身をリポジトリ直下に配置**すると公開 URL が短くなります。
3. 画面下の **「Commit changes」** ボタンをクリックします。

### 3. GitHub Pages を有効化する
1. リポジトリ上部の **「Settings」** タブを開き、左メニューの **「Pages」** をクリックします。
2. **「Build and deployment」** を以下のように設定して **「Save」** をクリックします。
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` ／ 隣のフォルダ選択は **`/ (root)`**
3. **1〜2分ほど待ってから画面を再読み込み**すると、上部に公開 URL が表示されます（例：`https://<あなたのGitHubユーザー名>.github.io/sekaizo-preview/`）。
4. その URL を開いて「せかいぞ Preview」の画面が表示されれば公開完了です。

### 4. Google Cloud の OAuth 設定に URL を登録する（重要）
公開 URL が決まったら、Step 1 で作成した OAuth クライアント ID の編集画面を開き、**「承認済みの JavaScript 生成元」** に以下を登録して保存します（反映まで数分かかる場合があります）。

- **入力する値（正解）**: `https://<あなたのGitHubユーザー名>.github.io`
- **よくある NG 例（認証エラーになります）**:
  - ❌ `https://<ユーザー名>.github.io/sekaizo-preview/`（リポジトリ名や末尾の `/` は入れない）
  - ❌ `http://<ユーザー名>.github.io`（`https://` にする）

### 今後のアップデート方法
今後アプリを機能追加・修正した場合は、GitHub のリポジトリ画面で **「Add file」→「Upload files」** から更新されたファイル（`index.html` や `js/` フォルダ等）をドラッグ＆ドロップして **「Commit changes」** するだけで、1〜2分後に自動で反映されます。

---

## Step 3：Google ドライブの `public` フォルダ ID を確認する

1. ブラウザで Google ドライブを開き、Remotion プロジェクトの **`public` フォルダ**（直下に `projects/` と `assets/` があるフォルダ）を開きます。
2. URL バーの `https://drive.google.com/drive/folders/【ここがフォルダID】`、またはフォルダの共有リンク URL そのものを控えます。

---

## Step 4：Android スマホで接続・ホーム画面に追加（PWA）

1. Android の **Chrome** で公開した URL を開きます。
2. 自動で「Google ドライブ接続・読込設定」モーダルが開いたら以下を入力します。
   - **Google OAuth クライアントID**: Step 1 で取得した ID
   - **public フォルダのURLまたはID**: Step 3 で取得した URL または ID
   - 💡 **ワンタップURL共有のコツ**: `https://<公開URL>/?client_id=<クライアントID>&root_id=<フォルダID>` の形式でブックマークや自分宛メモに保存しておくと、初回入力を省略して自動保存できます。
3. **「Googleにログインして接続」** をタップし、確認画面が出たら「続行」を押してドライブへのアクセスを許可します。
4. 接続後、`projects/` 配下のエピソード一覧（`001`, `002`...）が表示されるので、確認したい回を選択します。
5. Chrome 右上のメニュー **「⋮」→「ホーム画面に追加」** を選ぶと、アプリのように全画面起動できるようになります。

---

## よくある運用上の注意点

- **トークン有効期限（約1時間）**: Google の仕様上、テスト公開の OAuth トークンは約1時間で切れます。再生や保存時に「認証期限切れ」と出た場合も、**編集中のセリフ・図解データはそのまま画面上に保持されています**ので、再ログイン後に「保存」を押してください。
- **保存仕様**: Drive 接続時は元の `*_video.json` / `*_video.json.txt`（本編・ショート）および `*_post.json` / `*_post.json.txt`（サムネイル）を直接上書き更新します。大きな変更前にバックアップを取りたい場合は、ヘッダー右上の **「JSON」→「JSONファイルをダウンロード」** から端末に控えを保存できます。
- **PCでのローカル動作確認**: リポジトリルートで `npm run mobile-preview` を実行すると、`http://localhost:8787/` でローカルテストできます（接続モーダルから「サンプルJSON（#001）を読み込む」で Drive 接続なしでも画面・編集・図解描画を試せます）。
