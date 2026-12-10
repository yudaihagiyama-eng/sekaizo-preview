/**
 * Google Identity Services + Google Drive REST API v3 クライアント
 * サーバーやGASを挟まず、ブラウザから直接 Google ドライブ上の JSON・画像・音声を読み書きします。
 */

import { SPEAKERS } from "./constants.js";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const IMAGE_EXT_CANDIDATES = [".png", ".jpg", ".jpeg", ".webp"];

/**
 * Google ドライブの共有URLまたは生ID文字列からフォルダIDを抽出します。
 */
export function extractDriveFolderId(rawInput) {
  const trimmed = String(rawInput ?? "").trim();
  if (!trimmed) {
    return "";
  }
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) {
    return folderMatch[1];
  }
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch) {
    return idParamMatch[1];
  }
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }
  return trimmed;
}

/**
 * JSON・アセットパス比較用に先頭スラッシュ・`public/`・重複スラッシュを除去して正規化します。
 */
export function normalizeAssetKey(relativePath) {
  return String(relativePath ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^public\/+/, "")
    .replace(/\/{2,}/g, "/");
}

export class DriveClient {
  constructor() {
    this.clientId = "";
    this.accessToken = "";
    this.tokenExpiresAt = 0;
    this.tokenClient = null;
    this.onAuthStateChange = null;

    // 同一ルートフォルダ内ではキャラクター立ち絵とSEをエピソード間で再利用する
    this.sharedAssetsRootId = "";
    this.sharedAssetIndex = new Map();
    this.projectAssetIndex = new Map();
    this.blobUrlCache = new Map();
    this.inflightFetches = new Map();
  }

  isAuthenticated() {
    return Boolean(this.accessToken) && Date.now() < this.tokenExpiresAt - 15000;
  }

  setAuthListener(listener) {
    this.onAuthStateChange = listener;
  }

  /**
   * Google Identity Services のトークンクライアントを初期化し、ユーザー操作起点でアクセストークンを取得します。
   */
  requestAccessToken(clientId, { prompt = "" } = {}) {
    const cleanId = String(clientId ?? "").trim();
    if (!cleanId) {
      return Promise.reject(new Error("OAuth クライアントIDを入力してください。"));
    }
    if (!window.google?.accounts?.oauth2) {
      return Promise.reject(
        new Error(
          "Google Identity Services の読み込みが完了していません。通信状態を確認して再読み込みしてください。"
        )
      );
    }

    return new Promise((resolve, reject) => {
      this.clientId = cleanId;
      this.tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: cleanId,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (response?.error) {
            reject(new Error(`Google認証エラー: ${response.error}`));
            return;
          }
          if (!response?.access_token) {
            reject(new Error("アクセストークンを取得できませんでした。"));
            return;
          }
          const expiresInSec = Number(response.expires_in ?? 3600);
          this.accessToken = response.access_token;
          this.tokenExpiresAt = Date.now() + expiresInSec * 1000;
          if (typeof this.onAuthStateChange === "function") {
            this.onAuthStateChange(true);
          }
          resolve(this.accessToken);
        },
        error_callback: (err) => {
          reject(new Error(err?.message || "認証ポップアップがキャンセルまたはブロックされました。"));
        },
      });

      this.tokenClient.requestAccessToken({ prompt });
    });
  }

  signOut() {
    if (this.accessToken && window.google?.accounts?.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(this.accessToken);
      } catch {
        // revoke 失敗時もローカル状態は確実にクリアする
      }
    }
    this.accessToken = "";
    this.tokenExpiresAt = 0;
    if (typeof this.onAuthStateChange === "function") {
      this.onAuthStateChange(false);
    }
  }

  clearMediaCaches() {
    for (const url of this.blobUrlCache.values()) {
      if (url) {
        URL.revokeObjectURL(url);
      }
    }
    this.blobUrlCache.clear();
    this.inflightFetches.clear();
  }

  /**
   * プロジェクト固有および共通アセット（立ち絵・SE）のキャッシュをすべて破棄し、
   * 次回アクセス時に Google ドライブから最新の一覧とバイナリを取得させます。
   */
  invalidateAllCaches() {
    this.sharedAssetsRootId = "";
    this.sharedAssetIndex.clear();
    this.projectAssetIndex.clear();
    this.clearMediaCaches();
  }

  async authorizedFetch(url, options = {}) {
    if (!this.accessToken) {
      throw new Error("Googleドライブ未接続です。右上の接続設定からログインしてください。");
    }

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${this.accessToken}`);

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      this.accessToken = "";
      this.tokenExpiresAt = 0;
      if (typeof this.onAuthStateChange === "function") {
        this.onAuthStateChange(false);
      }
      throw new Error("AUTH_EXPIRED");
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`Drive API エラー (${response.status}): ${errBody.slice(0, 200)}`);
    }

    return response;
  }

  /**
   * 指定フォルダ直下の子ファイル・サブフォルダ一覧をページネーション含め全件取得します。
   */
  async listFolderChildren(folderId) {
    const cleanId = extractDriveFolderId(folderId);
    if (!cleanId) {
      return [];
    }

    const allFiles = [];
    let pageToken = "";

    do {
      const query = `'${cleanId}' in parents and trashed = false`;
      const params = new URLSearchParams({
        q: query,
        fields: "nextPageToken, files(id, name, mimeType, size, modifiedTime)",
        pageSize: "1000",
        orderBy: "name",
        includeItemsFromAllDrives: "true",
        supportsAllDrives: "true",
      });
      if (pageToken) {
        params.set("pageToken", pageToken);
      }
      const res = await this.authorizedFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
      const json = await res.json();
      if (Array.isArray(json.files)) {
        allFiles.push(...json.files);
      }
      pageToken = json.nextPageToken || "";
    } while (pageToken);

    return allFiles;
  }

  async findChildFolder(parentId, folderName) {
    const children = await this.listFolderChildren(parentId);
    return (
      children.find(
        (item) =>
          item.mimeType === FOLDER_MIME &&
          item.name.toLowerCase() === folderName.toLowerCase()
      ) || null
    );
  }

  /**
   * `public`（または `projects`）ルートフォルダ配下から利用可能なエピソード（001, 002...）を検出します。
   * 各フォルダ直下の `*_video.json(.txt)` および `*_post.json(.txt)` を自動認識します。
   */
  async discoverEpisodes(rootFolderId) {
    const rootChildren = await this.listFolderChildren(rootFolderId);
    const projectsFolder = rootChildren.find(
      (item) => item.mimeType === FOLDER_MIME && item.name.toLowerCase() === "projects"
    );

    const targetProjectsParentId = projectsFolder ? projectsFolder.id : rootFolderId;
    const candidateFolders = projectsFolder
      ? await this.listFolderChildren(projectsFolder.id)
      : rootChildren;

    const projectDirs = candidateFolders.filter(
      (item) =>
        item.mimeType === FOLDER_MIME &&
        !item.name.startsWith("bk_") &&
        !item.name.startsWith(".") &&
        item.name.toLowerCase() !== "assets"
    );

    const episodes = [];
    await Promise.all(
      projectDirs.map(async (dir) => {
        const files = await this.listFolderChildren(dir.id);
        const videoCandidates = files.filter((f) =>
          /_video\.json(\.txt)?$/i.test(f.name)
        );
        if (videoCandidates.length === 0) {
          return;
        }
        // `.json` と `.json.txt` が共存する場合は `.json` を優先する
        videoCandidates.sort((a, b) => a.name.length - b.name.length);
        const videoFile = videoCandidates[0];

        const postCandidates = files.filter((f) =>
          /_post\.json(\.txt)?$/i.test(f.name)
        );
        postCandidates.sort((a, b) => a.name.length - b.name.length);
        const postFile = postCandidates[0] || null;

        episodes.push({
          projectId: dir.name,
          projectFolderId: dir.id,
          projectsParentId: targetProjectsParentId,
          videoFile,
          postFile,
        });
      })
    );

    episodes.sort((a, b) =>
      a.projectId.localeCompare(b.projectId, "ja", { numeric: true })
    );
    return episodes;
  }

  /**
   * エピソード固有ファイル（projects/{id}/, projects/{id}/images/, projects/{id}/voices/）と
   * 共通アセット（assets/characters/, assets/se/, assets/common/）を索引化します。
   */
  async buildAssetIndex(rootFolderId, projectFolderId, projectId) {
    this.projectAssetIndex.clear();
    this.clearMediaCaches();

    // 1. エピソード直下（過去回001〜005の直下.wav等）と images/・voices/ サブフォルダ
    const projectFiles = await this.listFolderChildren(projectFolderId);
    let imagesFolder = null;
    let voicesFolder = null;
    for (const file of projectFiles) {
      if (file.mimeType === FOLDER_MIME) {
        const lowerName = file.name.toLowerCase();
        if (lowerName === "images") {
          imagesFolder = file;
        } else if (lowerName === "voices") {
          voicesFolder = file;
        }
        continue;
      }
      const key = normalizeAssetKey(`projects/${projectId}/${file.name}`);
      this.projectAssetIndex.set(key, file);
    }

    if (imagesFolder) {
      const imageFiles = await this.listFolderChildren(imagesFolder.id);
      for (const imgFile of imageFiles) {
        if (imgFile.mimeType === FOLDER_MIME) continue;
        const key = normalizeAssetKey(`projects/${projectId}/images/${imgFile.name}`);
        this.projectAssetIndex.set(key, imgFile);
      }
    }

    if (voicesFolder) {
      const voiceFiles = await this.listFolderChildren(voicesFolder.id);
      for (const voiceFile of voiceFiles) {
        if (voiceFile.mimeType === FOLDER_MIME) continue;
        const key = normalizeAssetKey(`projects/${projectId}/voices/${voiceFile.name}`);
        this.projectAssetIndex.set(key, voiceFile);
      }
    }

    // 2. 共通アセット（assets/characters/, assets/se/, assets/common/）をルート単位で一度だけ索引化
    const cleanRootId = extractDriveFolderId(rootFolderId);
    if (this.sharedAssetsRootId !== cleanRootId) {
      this.sharedAssetIndex.clear();
      this.sharedAssetsRootId = cleanRootId;

      const assetsFolder = await this.findChildFolder(cleanRootId, "assets");
      if (assetsFolder) {
        const assetSubdirs = await this.listFolderChildren(assetsFolder.id);
        const charsFolder = assetSubdirs.find(
          (f) => f.mimeType === FOLDER_MIME && f.name.toLowerCase() === "characters"
        );
        const seFolder = assetSubdirs.find(
          (f) => f.mimeType === FOLDER_MIME && f.name.toLowerCase() === "se"
        );
        const commonFolder = assetSubdirs.find(
          (f) => f.mimeType === FOLDER_MIME && f.name.toLowerCase() === "common"
        );

        if (charsFolder) {
          const charSubdirs = await this.listFolderChildren(charsFolder.id);
          await Promise.all(
            charSubdirs
              .filter((d) => d.mimeType === FOLDER_MIME && SPEAKERS.includes(d.name))
              .map(async (speakerDir) => {
                const sprites = await this.listFolderChildren(speakerDir.id);
                for (const sprite of sprites) {
                  if (sprite.mimeType === FOLDER_MIME) continue;
                  const key = normalizeAssetKey(
                    `assets/characters/${speakerDir.name}/${sprite.name}`
                  );
                  this.sharedAssetIndex.set(key, sprite);
                }
              })
          );
        }

        if (seFolder) {
          const seFiles = await this.listFolderChildren(seFolder.id);
          for (const se of seFiles) {
            if (se.mimeType === FOLDER_MIME) continue;
            const key = normalizeAssetKey(`assets/se/${se.name}`);
            this.sharedAssetIndex.set(key, se);
          }
        }

        if (commonFolder) {
          const commonFiles = await this.listFolderChildren(commonFolder.id);
          for (const commonFile of commonFiles) {
            if (commonFile.mimeType === FOLDER_MIME) continue;
            const key = normalizeAssetKey(`assets/common/${commonFile.name}`);
            this.sharedAssetIndex.set(key, commonFile);
          }
        }
      }
    }
  }

  /**
   * インデックスから指定相対パスの Drive ファイルエントリを解決します。
   * 画像は拡張子フォールバック（.png/.jpg/.jpeg/.webp）および Luca/Blush 既存タイポに対応します。
   */
  resolveAssetEntry(relativePath, category = "image") {
    const normalized = normalizeAssetKey(relativePath);
    if (!normalized) {
      return null;
    }

    const lookup = (candidate) =>
      this.projectAssetIndex.get(candidate) || this.sharedAssetIndex.get(candidate) || null;

    const direct = lookup(normalized);
    if (direct) {
      return direct;
    }

    if (category === "image") {
      // 立ち絵の _open.png が未配置の場合は _base.png へフォールバックする
      if (/_open\.png$/i.test(normalized)) {
        const baseFallback = normalized.replace(/_open\.png$/i, "_base.png");
        const baseHit = lookup(baseFallback);
        if (baseHit) return baseHit;
        if (baseFallback.endsWith("/Blush_base.png")) {
          const typoBase = lookup(baseFallback.replace("/Blush_base.png", "/Blash_base.png"));
          if (typoBase) return typoBase;
        }
      }

      // Luca/Blush_base.png <-> Blash_base.png の既存ファイル名差異を吸収
      if (normalized.endsWith("/Blush_base.png")) {
        const typoAlt = lookup(normalized.replace("/Blush_base.png", "/Blash_base.png"));
        if (typoAlt) return typoAlt;
      }

      const withoutExt = normalized.replace(/\.(png|jpe?g|webp)$/i, "");
      for (const ext of IMAGE_EXT_CANDIDATES) {
        const hit = lookup(`${withoutExt}${ext}`);
        if (hit) return hit;
      }
    }

    if (category === "audio") {
      // 第6回以降の新構成（projects/{id}/voices/*.wav）⇔ 過去回（projects/{id}/*.wav）の相互フォールバック
      const voicesMatch = normalized.match(/^projects\/([^/]+)\/voices\/([^/]+)$/i);
      if (voicesMatch) {
        const legacyHit = lookup(`projects/${voicesMatch[1]}/${voicesMatch[2]}`);
        if (legacyHit) return legacyHit;
      }
      const legacyMatch = normalized.match(
        /^projects\/([^/]+)\/([^/]+\.(?:wav|mp3|ogg|m4a|aac))$/i
      );
      if (legacyMatch) {
        const voicesHit = lookup(`projects/${legacyMatch[1]}/voices/${legacyMatch[2]}`);
        if (voicesHit) return voicesHit;
      }
    }

    return null;
  }

  /**
   * ピッカーUI用に、カテゴリ別のアセット相対パス一覧を返します。
   */
  listIndexedPaths(filterPrefix = "") {
    const keys = [
      ...Array.from(this.projectAssetIndex.keys()),
      ...Array.from(this.sharedAssetIndex.keys()),
    ];
    const filtered = filterPrefix
      ? keys.filter((k) => k.startsWith(filterPrefix))
      : keys;
    return filtered.sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
  }

  async fetchTextFile(fileId) {
    const res = await this.authorizedFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`
    );
    return res.text();
  }

  /**
   * 画像・音声バイナリを Single-Flight で取得し、インメモリ Blob URL としてキャッシュ返却します。
   */
  async fetchAssetBlobUrl(relativePath, category = "image") {
    const entry = this.resolveAssetEntry(relativePath, category);
    if (!entry) {
      return null;
    }

    const cacheKey = `${entry.id}:${category}`;
    if (this.blobUrlCache.has(cacheKey)) {
      return this.blobUrlCache.get(cacheKey);
    }

    if (this.inflightFetches.has(cacheKey)) {
      return this.inflightFetches.get(cacheKey);
    }

    const task = (async () => {
      try {
        const res = await this.authorizedFetch(
          `${DRIVE_API_BASE}/files/${encodeURIComponent(entry.id)}?alt=media&supportsAllDrives=true`
        );
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        this.blobUrlCache.set(cacheKey, url);
        return url;
      } catch (error) {
        console.warn(`[DriveClient] アセット取得失敗 (${relativePath}):`, error);
        return null;
      } finally {
        this.inflightFetches.delete(cacheKey);
      }
    })();

    this.inflightFetches.set(cacheKey, task);
    return task;
  }

  /**
   * 編集後の JSON 文字列で Google ドライブ上の元ファイルを直接上書き保存します。
   */
  async updateJsonFile(fileId, jsonString, originalMimeType = "application/json") {
    const contentType =
      originalMimeType && originalMimeType.includes("text/")
        ? "text/plain; charset=utf-8"
        : "application/json; charset=utf-8";

    const res = await this.authorizedFetch(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=media&supportsAllDrives=true`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": contentType,
        },
        body: jsonString,
      }
    );
    return res.json();
  }
}
