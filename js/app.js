/**
 * せかいぞ モバイルプレビュー＆編集スタジオ メインオーケストレータ
 */

import {
  BACKGROUND_EFFECTS,
  SECTION_META_MAP,
  SPEAKERS,
  SPEAKER_THEMES,
  escapeHtml,
  resolveCharacterSpritePath,
} from "./constants.js";
import { DriveClient, extractDriveFolderId } from "./driveClient.js?v=20261206-1";
import { renderEditorPanel } from "./editorPanel.js";
import { buildShortSegments } from "./shortModel.js";
import { renderStage } from "./stageRenderer.js?v=20261206-4";

const CONFIG_STORAGE_KEY = "sekaizo_mobile_preview_cfg_v1";

const driveClient = new DriveClient();

const state = {
  config: loadConfig(),
  dataSource: "none",
  episodes: [],
  currentEpisode: null,
  localFileName: "sekaizo_video.json",
  videoData: null,
  dirty: false,
  localPostFileName: "sekaizo_post.json",
  postData: null,
  postDirty: false,
  jsonModalTarget: "video",
  mode: "main",
  sceneIndex: 0,
  activeTab: "basic",
  stageCollapsed: false,
  autoPlayVoice: false,
  lastVoiceDurationSec: 0,
};

const voiceAudio = new Audio();
const seAudio = new Audio();
let voicePlayRequestId = 0;

function loadConfig() {
  let saved = { clientId: "", rootFolderId: "" };
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      saved = {
        clientId: String(parsed.clientId ?? ""),
        rootFolderId: String(parsed.rootFolderId ?? ""),
      };
    }
  } catch {
    // ストレージ不可環境でもデフォルト空設定で続行する
  }

  const params = new URLSearchParams(window.location.search);
  const qClient = params.get("client_id");
  const qRoot = params.get("root_id");
  if (qClient || qRoot) {
    saved = {
      clientId: qClient ? qClient.trim() : saved.clientId,
      rootFolderId: qRoot ? extractDriveFolderId(qRoot) : saved.rootFolderId,
    };
    saveConfig(saved);
  }
  return saved;
}

function saveConfig(cfg) {
  state.config = {
    clientId: String(cfg.clientId ?? "").trim(),
    rootFolderId: extractDriveFolderId(cfg.rootFolderId),
  };
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(state.config));
  } catch {
    // プライベートモード等で保存できない場合はメモリ上のみ保持
  }
}

const dom = {};

function cacheDomElements() {
  dom.btnEpisode = document.getElementById("btn-episode");
  dom.btnReloadDrive = document.getElementById("btn-reload-drive");
  dom.btnSave = document.getElementById("btn-save");
  dom.btnDriveSettings = document.getElementById("btn-drive-settings");
  dom.modeTabs = document.getElementById("mode-tabs");
  dom.stageWrapper = document.getElementById("stage-wrapper");
  dom.stageMount = document.getElementById("stage-mount");
  dom.btnToggleStage = document.getElementById("btn-toggle-stage");
  dom.controlStageRow = document.getElementById("control-stage-row");
  dom.charSideLeft = document.getElementById("char-side-left");
  dom.charSideRight = document.getElementById("char-side-right");
  dom.dialogueMount = document.getElementById("dialogue-mount");
  dom.controlDock = document.getElementById("control-dock");
  dom.btnPlayVoice = document.getElementById("btn-play-voice");
  dom.chkAutoPlayVoice = document.getElementById("chk-auto-play-voice");
  dom.autoPlayToggle = dom.chkAutoPlayVoice?.closest(".audio-autoplay-toggle") ?? null;
  dom.btnPlaySe = document.getElementById("btn-play-se");
  dom.voiceTimeLabel = document.getElementById("voice-time-label");
  dom.btnPrevScene = document.getElementById("btn-prev-scene");
  dom.btnNextScene = document.getElementById("btn-next-scene");
  dom.btnSceneJump = document.getElementById("btn-scene-jump");
  dom.editorTabs = document.getElementById("editor-tabs");
  dom.editorMount = document.getElementById("editor-mount");
  dom.toastContainer = document.getElementById("toast-container");

  // Modals
  dom.modalConnect = document.getElementById("modal-connect");
  dom.inputClientId = document.getElementById("input-client-id");
  dom.inputRootFolder = document.getElementById("input-root-folder");
  dom.connectStatusText = document.getElementById("connect-status-text");
  dom.btnDriveAuth = document.getElementById("btn-drive-auth");
  dom.btnDriveSignout = document.getElementById("btn-drive-signout");
  dom.btnLoadSample = document.getElementById("btn-load-sample");
  dom.inputLocalJson = document.getElementById("input-local-json");
  dom.inputLocalPostJson = document.getElementById("input-local-post-json");

  dom.modalEpisodes = document.getElementById("modal-episodes");
  dom.btnRescanEpisodes = document.getElementById("btn-rescan-episodes");
  dom.episodeListMount = document.getElementById("episode-list-mount");

  dom.modalSceneJump = document.getElementById("modal-scene-jump");
  dom.jumpSearchInput = document.getElementById("jump-search-input");
  dom.jumpSectionFilter = document.getElementById("jump-section-filter");
  dom.jumpDiagramOnly = document.getElementById("jump-diagram-only");
  dom.jumpListMount = document.getElementById("jump-list-mount");

  dom.modalAssetPicker = document.getElementById("modal-asset-picker");
  dom.assetSearchInput = document.getElementById("asset-search-input");
  dom.assetListMount = document.getElementById("asset-list-mount");

  dom.modalVideoSettings = document.getElementById("modal-video-settings");
  dom.videoSettingsMount = document.getElementById("video-settings-mount");

  dom.modalJsonPreview = document.getElementById("modal-json-preview");
  dom.jsonTargetTabs = document.getElementById("json-target-tabs");
  dom.jsonPreviewText = document.getElementById("json-preview-text");
  dom.btnDownloadJson = document.getElementById("btn-download-json");
  dom.btnOpenJsonModal = document.getElementById("btn-open-json-modal");
}

function showToast(message, type = "info", durationMs = 3200) {
  if (!dom.toastContainer) return;
  const el = document.createElement("div");
  el.className = `toast-item is-${type}`;
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.add("is-leaving");
    setTimeout(() => el.remove(), 250);
  }, durationMs);
}

function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("is-hidden");
}

function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.add("is-hidden");
}

function getCurrentItems() {
  if (!state.videoData) return [];
  if (state.mode === "main") {
    return state.videoData.scenes ?? [];
  }
  const shortId = Number(state.mode.replace("short", "")) || 1;
  return buildShortSegments(state.videoData, shortId).segments;
}

function getCurrentAudioPaths() {
  if (!state.videoData) return { voice: "", se: "", durationSec: 0 };
  if (state.mode === "main") {
    const s = state.videoData.scenes?.[state.sceneIndex];
    return {
      voice: s?.voice_filepath || "",
      se: s?.se_filepath || "",
      durationSec: Number(s?.duration_sec ?? 0),
    };
  }
  const shortId = Number(state.mode.replace("short", "")) || 1;
  const seg = buildShortSegments(state.videoData, shortId).segments[state.sceneIndex];
  return {
    voice: seg?.voiceFilepath || "",
    se: seg?.seFilepath || "",
    durationSec: Number(seg?.durationSec ?? 0),
  };
}

function stopAllAudio() {
  voicePlayRequestId += 1;
  voiceAudio.pause();
  voiceAudio.currentTime = 0;
  seAudio.pause();
  seAudio.currentTime = 0;
  updateAudioBarUI();
}

function formatSec(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0.0s";
  return `${sec.toFixed(1)}s`;
}

function updateAudioBarUI() {
  const { voice, se, durationSec } = getCurrentAudioPaths();
  const isPlaying = !voiceAudio.paused && !voiceAudio.ended;
  if (dom.btnPlayVoice) {
    dom.btnPlayVoice.textContent = isPlaying ? "■ 停止" : "▶ 再生";
    dom.btnPlayVoice.disabled = !voice;
  }
  if (dom.chkAutoPlayVoice) {
    dom.chkAutoPlayVoice.checked = state.autoPlayVoice;
  }
  if (dom.autoPlayToggle) {
    dom.autoPlayToggle.classList.toggle("is-active", state.autoPlayVoice);
  }
  if (dom.btnPlaySe) {
    dom.btnPlaySe.disabled = !se;
  }
  if (dom.voiceTimeLabel) {
    const dur =
      Number.isFinite(voiceAudio.duration) && voiceAudio.duration > 0
        ? voiceAudio.duration
        : state.lastVoiceDurationSec;
    const cur = voiceAudio.currentTime || 0;
    dom.voiceTimeLabel.textContent = dur > 0
      ? `${formatSec(cur)} / ${formatSec(dur)}（JSON:${formatSec(durationSec)}）`
      : `JSON尺: ${formatSec(durationSec)}`;
  }
}

async function resolveImageUrlForStage(relativePath) {
  if (state.dataSource !== "drive" || !driveClient.isAuthenticated()) {
    return null;
  }
  return driveClient.fetchAssetBlobUrl(relativePath, "image");
}

/**
 * スマホでの連続確認を快適にするため、前後1シーンの画像・立ち絵・音声をバックグラウンドで先読みします。
 */
function prefetchAdjacentAssets() {
  if (state.dataSource !== "drive" || !driveClient.isAuthenticated()) {
    return;
  }
  const items = getCurrentItems();
  const indices = [state.sceneIndex - 1, state.sceneIndex + 1].filter(
    (idx) => idx >= 0 && idx < items.length
  );

  for (const idx of indices) {
    const item = items[idx];
    if (state.mode === "main") {
      if (item.slide_image) {
        void driveClient.fetchAssetBlobUrl(item.slide_image, "image");
      }
      if (item.voice_filepath) {
        void driveClient.fetchAssetBlobUrl(item.voice_filepath, "audio");
      }
      if (item.speaker && item.emotion) {
        void driveClient.fetchAssetBlobUrl(
          resolveCharacterSpritePath(item.speaker, item.emotion),
          "image"
        );
      }
    } else {
      if (item.slideImage) {
        void driveClient.fetchAssetBlobUrl(item.slideImage, "image");
      }
      if (item.voiceFilepath) {
        void driveClient.fetchAssetBlobUrl(item.voiceFilepath, "audio");
      }
      if (item.speaker && item.emotion) {
        void driveClient.fetchAssetBlobUrl(
          resolveCharacterSpritePath(item.speaker, item.emotion),
          "image"
        );
      }
    }
  }
}

function updateHeaderAndNavUI() {
  const isThumb = state.mode === "thumb";
  const isShort = state.mode.startsWith("short");
  const anyDirty = state.dirty || state.postDirty;
  const hasAnyData = Boolean(state.videoData || state.postData);

  // エピソードボタン表示
  if (dom.btnEpisode) {
    if (state.dataSource === "drive" && state.currentEpisode) {
      dom.btnEpisode.textContent = `#${state.currentEpisode.projectId}`;
    } else if (state.dataSource === "local" && (state.videoData || state.postData)) {
      const id = state.videoData?.theme_id || state.postData?.theme_id || "LOCAL";
      dom.btnEpisode.textContent = `#${id}`;
    } else {
      dom.btnEpisode.textContent = "未読込";
    }
  }

  // 保存ボタン表示
  if (dom.btnSave) {
    dom.btnSave.disabled = !hasAnyData;
    dom.btnSave.classList.toggle("is-dirty", anyDirty);
    if (state.dataSource === "drive") {
      dom.btnSave.textContent = anyDirty ? "● 保存" : "保存済";
    } else {
      dom.btnSave.textContent = anyDirty ? "● DL保存" : "DL";
    }
  }

  // Drive接続ボタン・再読込ボタン状態
  if (dom.btnDriveSettings) {
    const connected = driveClient.isAuthenticated();
    dom.btnDriveSettings.classList.toggle("is-connected", connected);
    dom.btnDriveSettings.textContent = connected ? "Drive接続済" : "接続設定";
  }
  if (dom.btnReloadDrive) {
    const canReload =
      state.dataSource === "drive" &&
      driveClient.isAuthenticated() &&
      Boolean(state.currentEpisode);
    dom.btnReloadDrive.disabled = !canReload;
  }

  // モードタブ活性制御
  if (dom.modeTabs) {
    const shortIds = new Set(
      (state.videoData?.shorts_configs ?? []).map((c) => `short${c.short_id}`)
    );
    dom.modeTabs.querySelectorAll("[data-mode]").forEach((btn) => {
      const m = btn.getAttribute("data-mode");
      btn.classList.toggle("is-active", m === state.mode);
      if (m === "main" || m === "thumb") {
        btn.disabled = false;
      } else {
        btn.disabled = !shortIds.has(m);
      }
    });
  }

  // サムネイルモード時は下部パネル＋両端キャラ行と4タブバーを隠す
  if (dom.controlStageRow) {
    dom.controlStageRow.classList.toggle("is-hidden", isThumb);
    dom.controlStageRow.classList.toggle("is-main-layout", !isShort && !isThumb);
    dom.controlStageRow.classList.toggle("is-short-layout", isShort);
  }
  dom.editorTabs?.classList.toggle("is-hidden", isThumb);

  // シーン移動バー
  const items = isThumb ? [] : getCurrentItems();
  const total = items.length;
  if (dom.btnPrevScene) {
    dom.btnPrevScene.disabled = isThumb || state.sceneIndex <= 0;
  }
  if (dom.btnNextScene) {
    dom.btnNextScene.disabled = isThumb || total === 0 || state.sceneIndex >= total - 1;
  }
  if (dom.btnSceneJump) {
    if (isThumb || total === 0) {
      dom.btnSceneJump.textContent = "0 / 0";
      dom.btnSceneJump.disabled = true;
    } else {
      const current = items[state.sceneIndex];
      const tag =
        state.mode === "main"
          ? `ID:${current.id}`
          : `${current.segmentTag}`;
      dom.btnSceneJump.textContent = `${state.sceneIndex + 1}/${total} (${tag})▼`;
      dom.btnSceneJump.disabled = false;
    }
  }

  // ステージ比率クラス（16:9 vs 9:16）
  if (dom.stageMount) {
    dom.stageMount.classList.toggle("is-short-mode", isShort);
    dom.stageMount.classList.toggle("is-main-mode", !isShort);
  }
  if (dom.stageWrapper) {
    dom.stageWrapper.classList.toggle("is-collapsed", state.stageCollapsed);
  }
  if (dom.btnToggleStage) {
    dom.btnToggleStage.textContent = state.stageCollapsed ? "プレビュー表示" : "プレビュー畳む";
  }

  // エディタタブ
  if (dom.editorTabs) {
    dom.editorTabs.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-tab") === state.activeTab);
    });
  }
}

function renderStageView() {
  return renderStage(dom.stageMount, state, resolveImageUrlForStage, {
    dialogueEl: dom.dialogueMount,
    leftEl: dom.charSideLeft,
    rightEl: dom.charSideRight,
  });
}

function renderAll({ refreshStage = true, refreshEditor = true } = {}) {
  updateHeaderAndNavUI();
  updateAudioBarUI();

  if (refreshStage) {
    void renderStageView();
    prefetchAdjacentAssets();
  }
  if (refreshEditor) {
    renderEditorPanel(dom.editorMount, state, editorCallbacks);
  }
}

const editorCallbacks = {
  onDataMutated({ refreshStage = false, refreshNav = false, refreshEditor = false } = {}) {
    state.dirty = true;
    if (refreshNav || !refreshStage) {
      updateHeaderAndNavUI();
      updateAudioBarUI();
    }
    if (refreshStage) {
      void renderStageView();
    }
    if (refreshEditor) {
      renderEditorPanel(dom.editorMount, state, editorCallbacks);
    }
  },
  onPostMutated({ refreshStage = false, refreshEditor = false } = {}) {
    state.postDirty = true;
    updateHeaderAndNavUI();
    if (refreshStage) {
      void renderStageView();
    }
    if (refreshEditor) {
      renderEditorPanel(dom.editorMount, state, editorCallbacks);
    }
  },
  onTriggerLocalPostUpload() {
    dom.inputLocalPostJson?.click();
  },
  checkAssetExists(relativePath) {
    if (state.dataSource !== "drive" || !driveClient.isAuthenticated()) {
      return null;
    }
    return Boolean(driveClient.resolveAssetEntry(relativePath, "image"));
  },
  onOpenAssetPicker(fieldName, onSelect) {
    openAssetPickerModal(fieldName, onSelect);
  },
  onOpenVideoSettings() {
    openVideoSettingsModal();
  },
};

function moveToScene(newIndex) {
  const items = getCurrentItems();
  if (items.length === 0) return;
  const clamped = Math.max(0, Math.min(items.length - 1, newIndex));
  if (clamped === state.sceneIndex && state.videoData) {
    return;
  }
  stopAllAudio();
  state.sceneIndex = clamped;
  state.lastVoiceDurationSec = 0;
  renderAll({ refreshStage: true, refreshEditor: true });

  // 自動再生がオンのときのみ、切替先シーンの音声を1回再生する
  if (state.autoPlayVoice) {
    void playCurrentVoice({ isAuto: true });
  }
}

function switchMode(newMode) {
  if (newMode === state.mode) return;
  stopAllAudio();
  state.mode = newMode;
  state.sceneIndex = 0;
  state.lastVoiceDurationSec = 0;
  renderAll({ refreshStage: true, refreshEditor: true });
}

/**
 * 現在シーンの音声を1回再生します。
 * 手動クリック時は再生中なら停止トグルとして動作し、自動再生時は未設定・未接続を静かにスキップします。
 */
async function playCurrentVoice({ isAuto = false } = {}) {
  if (!isAuto && !voiceAudio.paused && !voiceAudio.ended) {
    stopAllAudio();
    return;
  }

  const { voice } = getCurrentAudioPaths();
  if (!voice) {
    if (!isAuto) {
      showToast("音声パス（voice_filepath）が未設定です。", "warn");
    }
    return;
  }
  if (state.dataSource !== "drive" || !driveClient.isAuthenticated()) {
    if (!isAuto) {
      showToast("音声再生にはGoogleドライブ接続が必要です。", "warn");
    }
    return;
  }

  const reqId = ++voicePlayRequestId;
  if (dom.btnPlayVoice) {
    dom.btnPlayVoice.textContent = "読込中...";
  }
  try {
    const url = await driveClient.fetchAssetBlobUrl(voice, "audio");
    if (reqId !== voicePlayRequestId) return;
    if (!url) {
      if (!isAuto) {
        showToast(`音声ファイルが見つかりません: ${voice}`, "error");
      }
      updateAudioBarUI();
      return;
    }
    voiceAudio.loop = false;
    voiceAudio.currentTime = 0;
    voiceAudio.src = url;
    await voiceAudio.play();
    updateAudioBarUI();
  } catch (err) {
    // 連続切替などで破棄されたリクエストの例外は無視する
    if (reqId !== voicePlayRequestId) return;
    if (isAuto && err?.name === "NotAllowedError") {
      showToast("ブラウザの制限で自動再生できませんでした。一度再生ボタンを押してください。", "warn");
      updateAudioBarUI();
      return;
    }
    handleApiError(err, "音声の再生に失敗しました");
    updateAudioBarUI();
  }
}

async function handlePlayVoice() {
  await playCurrentVoice({ isAuto: false });
}

async function handlePlaySe() {
  const { se } = getCurrentAudioPaths();
  if (!se) return;
  if (state.dataSource !== "drive" || !driveClient.isAuthenticated()) {
    showToast("SE再生にはGoogleドライブ接続が必要です。", "warn");
    return;
  }
  try {
    const url = await driveClient.fetchAssetBlobUrl(se, "audio");
    if (!url) {
      showToast(`SEファイルが見つかりません: ${se}`, "error");
      return;
    }
    seAudio.pause();
    seAudio.currentTime = 0;
    seAudio.src = url;
    await seAudio.play();
  } catch (err) {
    handleApiError(err, "SE再生に失敗しました");
  }
}

function handleApiError(err, fallbackMsg) {
  if (err?.message === "AUTH_EXPIRED") {
    showToast("Google認証の有効期限が切れました。再接続してください（編集中データは保持されています）。", "warn", 5500);
    updateConnectModalUI();
    openModal(dom.modalConnect);
    return;
  }
  showToast(`${fallbackMsg}: ${err?.message || err}`, "error", 4500);
}

function updateConnectModalUI() {
  if (dom.inputClientId) dom.inputClientId.value = state.config.clientId;
  if (dom.inputRootFolder) dom.inputRootFolder.value = state.config.rootFolderId;

  const authed = driveClient.isAuthenticated();
  if (dom.connectStatusText) {
    dom.connectStatusText.textContent = authed
      ? "ステータス: Googleドライブ接続中"
      : "ステータス: 未接続（OAuth認証が必要です）";
    dom.connectStatusText.className = `connect-status ${authed ? "is-ok" : "is-off"}`;
  }
  if (dom.btnDriveSignout) {
    dom.btnDriveSignout.classList.toggle("is-hidden", !authed);
  }
}

async function handleConnectAndDiscover() {
  saveConfig({
    clientId: dom.inputClientId?.value ?? "",
    rootFolderId: dom.inputRootFolder?.value ?? "",
  });

  if (!state.config.clientId) {
    showToast("OAuth クライアントIDを入力してください。", "warn");
    return;
  }
  if (!state.config.rootFolderId) {
    showToast("public フォルダのURLまたはIDを入力してください。", "warn");
    return;
  }

  dom.btnDriveAuth.disabled = true;
  dom.btnDriveAuth.textContent = "接続中...";
  try {
    await driveClient.requestAccessToken(state.config.clientId, {
      prompt: driveClient.isAuthenticated() ? "" : "consent",
    });
    updateConnectModalUI();
    showToast("Googleドライブへ接続しました。エピソードを検索しています...", "success");
    const episodes = await driveClient.discoverEpisodes(state.config.rootFolderId);
    state.episodes = episodes;

    if (episodes.length === 0) {
      showToast("projects/ 配下に *_video.json が見つかりませんでした。フォルダIDを確認してください。", "warn", 5000);
      return;
    }

    closeModal(dom.modalConnect);
    if (episodes.length === 1) {
      await loadDriveEpisode(episodes[0]);
    } else {
      openEpisodeModal();
    }
  } catch (err) {
    handleApiError(err, "Googleドライブ接続エラー");
  } finally {
    dom.btnDriveAuth.disabled = false;
    dom.btnDriveAuth.textContent = "Googleにログインして接続";
    updateHeaderAndNavUI();
  }
}

async function loadDriveEpisode(ep) {
  if (
    (state.dirty || state.postDirty) &&
    !window.confirm("未保存の変更があります。破棄して別エピソードを開きますか？")
  ) {
    return;
  }

  stopAllAudio();
  showToast(`エピソード #${ep.projectId} を読み込み中...`, "info", 2500);
  try {
    const [rawVideoText, rawPostText] = await Promise.all([
      driveClient.fetchTextFile(ep.videoFile.id),
      ep.postFile ? driveClient.fetchTextFile(ep.postFile.id) : Promise.resolve(null),
      driveClient.buildAssetIndex(state.config.rootFolderId, ep.projectFolderId, ep.projectId),
    ]);
    const parsedVideo = JSON.parse(rawVideoText);
    let parsedPost = null;
    if (rawPostText) {
      try {
        parsedPost = JSON.parse(rawPostText);
      } catch (postErr) {
        console.warn("post.json のパースに失敗しました:", postErr);
      }
    }

    state.dataSource = "drive";
    state.currentEpisode = ep;
    state.videoData = parsedVideo;
    state.postData = parsedPost;
    state.dirty = false;
    state.postDirty = false;
    state.mode = "main";
    state.sceneIndex = 0;
    state.lastVoiceDurationSec = 0;
    closeModal(dom.modalEpisodes);
    renderAll({ refreshStage: true, refreshEditor: true });
    showToast(
      `#${ep.projectId}（${ep.videoFile.name}${ep.postFile ? ` + ${ep.postFile.name}` : ""}）を読み込みました`,
      "success"
    );
  } catch (err) {
    handleApiError(err, "エピソード読込エラー");
  }
}

/**
 * Drive 上のキャッシュをすべて破棄し、現在のエピソードとアセット（画像・音声・立ち絵・SE）を
 * 現在の表示モード・シーン位置を保ったまま最新状態で再取得します。
 */
async function handleReloadFromDrive() {
  if (
    state.dataSource !== "drive" ||
    !driveClient.isAuthenticated() ||
    !state.currentEpisode
  ) {
    return;
  }
  if (
    (state.dirty || state.postDirty) &&
    !window.confirm("未保存の変更があります。破棄してドライブから最新を再読込しますか？")
  ) {
    return;
  }

  const prevProjectId = state.currentEpisode.projectId;
  const prevMode = state.mode;
  const prevSceneIndex = state.sceneIndex;

  stopAllAudio();
  if (dom.btnReloadDrive) {
    dom.btnReloadDrive.disabled = true;
    dom.btnReloadDrive.classList.add("is-loading");
  }
  showToast(`#${prevProjectId} の最新データを再取得中...`, "info", 2400);

  try {
    driveClient.invalidateAllCaches();
    const episodes = await driveClient.discoverEpisodes(state.config.rootFolderId);
    state.episodes = episodes;

    const latestEp = episodes.find((e) => e.projectId === prevProjectId);
    if (!latestEp) {
      showToast(
        `エピソード #${prevProjectId} がドライブに見つかりませんでした。一覧から選び直してください。`,
        "warn",
        5000
      );
      openEpisodeModal();
      return;
    }

    const [rawVideoText, rawPostText] = await Promise.all([
      driveClient.fetchTextFile(latestEp.videoFile.id),
      latestEp.postFile ? driveClient.fetchTextFile(latestEp.postFile.id) : Promise.resolve(null),
      driveClient.buildAssetIndex(
        state.config.rootFolderId,
        latestEp.projectFolderId,
        latestEp.projectId
      ),
    ]);

    const parsedVideo = JSON.parse(rawVideoText);
    let parsedPost = null;
    if (rawPostText) {
      try {
        parsedPost = JSON.parse(rawPostText);
      } catch (postErr) {
        console.warn("post.json のパースに失敗しました:", postErr);
      }
    }

    state.currentEpisode = latestEp;
    state.videoData = parsedVideo;
    state.postData = parsedPost;
    state.dirty = false;
    state.postDirty = false;
    state.lastVoiceDurationSec = 0;

    // 再読込前と同じモード・シーン位置を範囲内で復元
    if (prevMode === "thumb" || prevMode === "main") {
      state.mode = prevMode;
    } else {
      const shortNum = Number(prevMode.replace("short", ""));
      const hasShort = (parsedVideo.shorts_configs ?? []).some(
        (c) => Number(c.short_id) === shortNum
      );
      state.mode = hasShort ? prevMode : "main";
    }

    const maxIdx = Math.max(0, getCurrentItems().length - 1);
    state.sceneIndex =
      state.mode === "thumb" ? 0 : Math.max(0, Math.min(maxIdx, prevSceneIndex));

    renderAll({ refreshStage: true, refreshEditor: true });
    showToast(`#${latestEp.projectId} を最新状態に更新しました`, "success");
  } catch (err) {
    handleApiError(err, "最新データの再読込に失敗しました");
  } finally {
    if (dom.btnReloadDrive) {
      dom.btnReloadDrive.classList.remove("is-loading");
    }
    updateHeaderAndNavUI();
  }
}

async function handleSave() {
  if (!state.videoData && !state.postData) return;

  const needSaveVideo = Boolean(state.videoData) && (state.dirty || !state.postDirty);
  const needSavePost = Boolean(state.postData) && state.postDirty;

  if (state.dataSource !== "drive" || !state.currentEpisode) {
    if (needSaveVideo) {
      downloadJsonFile(
        JSON.stringify(state.videoData, null, 2) + "\n",
        state.localFileName
      );
      state.dirty = false;
    }
    if (needSavePost) {
      downloadJsonFile(
        JSON.stringify(state.postData, null, 2) + "\n",
        state.localPostFileName
      );
      state.postDirty = false;
    }
    updateHeaderAndNavUI();
    showToast("JSONファイルをダウンロードしました。", "success");
    return;
  }

  if (!driveClient.isAuthenticated()) {
    try {
      await driveClient.requestAccessToken(state.config.clientId, { prompt: "" });
    } catch (err) {
      handleApiError(err, "再認証に失敗しました");
      return;
    }
  }

  dom.btnSave.disabled = true;
  dom.btnSave.textContent = "保存中...";
  try {
    const savedNames = [];
    if (state.dirty && state.videoData) {
      const { videoFile } = state.currentEpisode;
      await driveClient.updateJsonFile(
        videoFile.id,
        JSON.stringify(state.videoData, null, 2) + "\n",
        videoFile.mimeType
      );
      state.dirty = false;
      savedNames.push(videoFile.name);
    }

    if (state.postDirty && state.postData) {
      const { postFile, projectId } = state.currentEpisode;
      const postJsonStr = JSON.stringify(state.postData, null, 2) + "\n";
      if (postFile) {
        await driveClient.updateJsonFile(postFile.id, postJsonStr, postFile.mimeType);
        savedNames.push(postFile.name);
      } else {
        // Drive 上に post.json が存在しない新規作成時はダウンロード保存へフォールバック
        downloadJsonFile(postJsonStr, `sekaizo_${projectId}_post.json`);
        savedNames.push(`sekaizo_${projectId}_post.json (DL)`);
      }
      state.postDirty = false;
    }

    if (savedNames.length === 0) {
      showToast("変更されたファイルはありません。", "info");
    } else {
      showToast(`保存しました（${savedNames.join(", ")}）`, "success");
    }
  } catch (err) {
    handleApiError(err, "保存に失敗しました");
  } finally {
    dom.btnSave.disabled = false;
    updateHeaderAndNavUI();
  }
}

function downloadJsonFile(jsonString, filename) {
  const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "sekaizo_video.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function loadBuiltInSample() {
  if (
    (state.dirty || state.postDirty) &&
    !window.confirm("未保存の変更を破棄してサンプルを読み込みますか？")
  ) {
    return;
  }
  stopAllAudio();
  const samplePairs = [
    ["./sample/sekaizo_001_video.json", "./sample/sekaizo_001_post.json"],
    ["../src/sample/sekaizo_001_video.json", "../src/sample/sekaizo_001_post.json"],
  ];
  for (const [videoUrl, postUrl] of samplePairs) {
    try {
      const [videoRes, postRes] = await Promise.all([
        fetch(videoUrl),
        fetch(postUrl).catch(() => null),
      ]);
      if (!videoRes.ok) continue;
      const parsedVideo = await videoRes.json();
      const parsedPost = postRes && postRes.ok ? await postRes.json() : null;
      state.dataSource = "local";
      state.currentEpisode = null;
      state.localFileName = "sekaizo_001_video.json";
      state.localPostFileName = "sekaizo_001_post.json";
      state.videoData = parsedVideo;
      state.postData = parsedPost;
      state.dirty = false;
      state.postDirty = false;
      state.mode = "main";
      state.sceneIndex = 0;
      state.lastVoiceDurationSec = 0;
      closeModal(dom.modalConnect);
      renderAll({ refreshStage: true, refreshEditor: true });
      showToast("サンプルJSON（#001 本編＋サムネイル）を読み込みました", "success");
      return;
    } catch {
      // 次の候補URLを試行
    }
  }
  showToast("サンプルJSONを取得できませんでした。ローカルJSONファイル選択をご利用ください。", "error");
}

function handleLocalPostJsonUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      if (state.dataSource === "none") {
        state.dataSource = "local";
      }
      state.localPostFileName = file.name || "sekaizo_post.json";
      state.postData = parsed;
      state.postDirty = false;
      closeModal(dom.modalConnect);
      renderAll({ refreshStage: true, refreshEditor: true });
      showToast(`サムネイルJSON（${file.name}）を読み込みました`, "success");
    } catch (err) {
      showToast(`post.json の解析に失敗しました: ${err.message}`, "error");
    }
  };
  reader.readAsText(file, "utf-8");
}

function handleLocalJsonUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      stopAllAudio();
      state.dataSource = "local";
      state.currentEpisode = null;
      state.localFileName = file.name || "sekaizo_video.json";
      state.videoData = parsed;
      state.dirty = false;
      state.mode = "main";
      state.sceneIndex = 0;
      state.lastVoiceDurationSec = 0;
      closeModal(dom.modalConnect);
      renderAll({ refreshStage: true, refreshEditor: true });
      showToast(`ローカルJSON（${file.name}）を読み込みました`, "success");
    } catch (err) {
      showToast(`JSONの解析に失敗しました: ${err.message}`, "error");
    }
  };
  reader.readAsText(file, "utf-8");
}

function renderEpisodeListItems() {
  if (!dom.episodeListMount) return;
  if (state.episodes.length === 0) {
    dom.episodeListMount.innerHTML = `<div class="empty-note">エピソードが見つかりません。</div>`;
    return;
  }

  dom.episodeListMount.innerHTML = state.episodes
    .map((ep) => {
      const active = state.currentEpisode?.projectId === ep.projectId ? "is-active" : "";
      return `
        <button type="button" class="list-pick-btn ${active}" data-ep-id="${escapeHtml(ep.projectId)}">
          <span class="list-pick-title">プロジェクト #${escapeHtml(ep.projectId)}</span>
          <span class="list-pick-sub">${escapeHtml(ep.videoFile.name)}${ep.postFile ? ` + ${escapeHtml(ep.postFile.name)}` : ""}</span>
        </button>
      `;
    })
    .join("");

  dom.episodeListMount.querySelectorAll("[data-ep-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-ep-id");
      const found = state.episodes.find((e) => e.projectId === targetId);
      if (found) void loadDriveEpisode(found);
    });
  });
}

async function handleRescanEpisodes() {
  if (!driveClient.isAuthenticated() || !state.config.rootFolderId) {
    updateConnectModalUI();
    openModal(dom.modalConnect);
    return;
  }
  if (dom.btnRescanEpisodes) {
    dom.btnRescanEpisodes.disabled = true;
    dom.btnRescanEpisodes.textContent = "再スキャン中...";
  }
  try {
    const episodes = await driveClient.discoverEpisodes(state.config.rootFolderId);
    state.episodes = episodes;
    renderEpisodeListItems();
    showToast(`エピソード一覧を更新しました（${episodes.length}件）`, "success");
  } catch (err) {
    handleApiError(err, "エピソード一覧の更新に失敗しました");
  } finally {
    if (dom.btnRescanEpisodes) {
      dom.btnRescanEpisodes.disabled = false;
      dom.btnRescanEpisodes.textContent = "↻ ドライブのフォルダ一覧を再スキャン";
    }
  }
}

function openEpisodeModal() {
  if (!dom.episodeListMount) return;
  if (state.dataSource !== "drive" && !driveClient.isAuthenticated()) {
    updateConnectModalUI();
    openModal(dom.modalConnect);
    return;
  }

  renderEpisodeListItems();
  openModal(dom.modalEpisodes);
}

function renderJumpList() {
  if (!dom.jumpListMount || !state.videoData) return;
  const keyword = (dom.jumpSearchInput?.value ?? "").trim().toLowerCase();
  const secFilter = dom.jumpSectionFilter?.value ?? "";
  const diagOnly = Boolean(dom.jumpDiagramOnly?.checked);

  const items = getCurrentItems();
  const rows = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => {
      if (state.mode === "main") {
        if (secFilter && item.section !== secFilter) return false;
        const hasDiag = Boolean(item.diagram_component) && item.diagram_component.type !== "none";
        if (diagOnly && !hasDiag) return false;
        if (keyword) {
          const text = `${item.id} ${item.topic_header ?? ""} ${item.dialogue ?? ""} ${item.diagram_component?.title ?? ""}`.toLowerCase();
          if (!text.includes(keyword)) return false;
        }
        return true;
      } else {
        const hasDiag = Boolean(item.diagramComponent) && item.diagramComponent.type !== "none";
        if (diagOnly && !hasDiag) return false;
        if (keyword) {
          const text = `${item.segmentTag} ${item.topicTitle ?? ""} ${item.dialogue ?? ""}`.toLowerCase();
          if (!text.includes(keyword)) return false;
        }
        return true;
      }
    });

  if (rows.length === 0) {
    dom.jumpListMount.innerHTML = `<div class="empty-note">条件に一致するシーンはありません</div>`;
    return;
  }

  dom.jumpListMount.innerHTML = rows
    .map(({ item, idx }) => {
      const isCur = idx === state.sceneIndex;
      const speaker = item.speaker;
      const theme = SPEAKER_THEMES[speaker] ?? SPEAKER_THEMES.Noa;
      const diagType =
        state.mode === "main"
          ? item.diagram_component?.type
          : item.diagramComponent?.type;
      const badge =
        state.mode === "main"
          ? `${SECTION_META_MAP[item.section]?.code ?? ""} #${item.id}`
          : `${item.segmentTag} ${idx + 1}`;
      const previewText = String(item.dialogue ?? "").replace(/\*\*/g, "").replace(/\n/g, " ");
      return `
        <button type="button" class="jump-row ${isCur ? "is-current" : ""}" data-jump-idx="${idx}">
          <div class="jump-row-top">
            <span class="jump-badge">${escapeHtml(badge)}</span>
            <span class="jump-speaker" style="color:${theme.accentColor};">${escapeHtml(theme.displayName)}</span>
            ${diagType && diagType !== "none" ? `<span class="jump-diag-tag">${escapeHtml(diagType)}</span>` : ""}
          </div>
          <div class="jump-row-text">${escapeHtml(previewText.slice(0, 64))}</div>
        </button>
      `;
    })
    .join("");

  dom.jumpListMount.querySelectorAll("[data-jump-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-jump-idx"));
      closeModal(dom.modalSceneJump);
      moveToScene(idx);
    });
  });
}

function openSceneJumpModal() {
  if (dom.jumpSectionFilter) {
    dom.jumpSectionFilter.closest(".jump-filter-row")?.classList.toggle("is-hidden", state.mode !== "main");
  }
  renderJumpList();
  openModal(dom.modalSceneJump);
}

let pendingAssetCallback = null;
let currentAssetFilterPaths = [];

function renderAssetPickerList() {
  if (!dom.assetListMount) return;
  const kw = (dom.assetSearchInput?.value ?? "").trim().toLowerCase();
  const filtered = kw
    ? currentAssetFilterPaths.filter((p) => p.toLowerCase().includes(kw))
    : currentAssetFilterPaths;

  if (filtered.length === 0) {
    dom.assetListMount.innerHTML = `<div class="empty-note">候補ファイルがドライブインデックスに見つかりません（手入力も可能です）</div>`;
    return;
  }

  dom.assetListMount.innerHTML = filtered
    .map(
      (p) => `
      <button type="button" class="list-pick-btn" data-asset-choice="${escapeHtml(p)}">
        <span class="list-pick-title">${escapeHtml(p.split("/").pop())}</span>
        <span class="list-pick-sub">${escapeHtml(p)}</span>
      </button>
    `
    )
    .join("");

  dom.assetListMount.querySelectorAll("[data-asset-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = btn.getAttribute("data-asset-choice");
      closeModal(dom.modalAssetPicker);
      if (pendingAssetCallback && chosen !== null) {
        pendingAssetCallback(chosen);
      }
    });
  });
}

function openAssetPickerModal(fieldName, onSelect) {
  pendingAssetCallback = onSelect;
  const projectId = state.currentEpisode?.projectId;
  let paths = [];

  if (fieldName === "slide_image") {
    paths = driveClient
      .listIndexedPaths(projectId ? `projects/${projectId}/images/` : "")
      .filter((p) => /\.(png|jpe?g|webp)$/i.test(p));
  } else if (fieldName === "voice_filepath") {
    const projectVoicePaths = driveClient
      .listIndexedPaths(projectId ? `projects/${projectId}/` : "")
      .filter((p) => /\.(wav|mp3|ogg|m4a)$/i.test(p));
    const commonVoicePaths = driveClient
      .listIndexedPaths("assets/common/")
      .filter((p) => /\.(wav|mp3|ogg|m4a)$/i.test(p));
    paths = [...projectVoicePaths, ...commonVoicePaths];
  } else if (fieldName === "se_filepath") {
    paths = driveClient
      .listIndexedPaths("assets/se/")
      .filter((p) => /\.(wav|mp3|ogg|m4a)$/i.test(p));
  }

  currentAssetFilterPaths = paths;
  if (dom.assetSearchInput) dom.assetSearchInput.value = "";
  renderAssetPickerList();
  openModal(dom.modalAssetPicker);
}

function openVideoSettingsModal() {
  if (!state.videoData || !dom.videoSettingsMount) return;
  const vd = state.videoData;
  const actTitles = vd.act_titles ?? {};

  dom.videoSettingsMount.innerHTML = `
    <div class="editor-grid">
      <div class="form-field">
        <label for="vs-title">動画タイトル（title）</label>
        <input id="vs-title" type="text" value="${escapeHtml(vd.title ?? "")}" />
      </div>
      <div class="form-row-2">
        <div class="form-field">
          <label for="vs-lead">メイン解説役（lead_speaker）</label>
          <select id="vs-lead">
            ${SPEAKERS.map(
              (s) =>
                `<option value="${s}" ${vd.lead_speaker === s ? "selected" : ""}>${escapeHtml(SPEAKER_THEMES[s].displayName)} (${s})</option>`
            ).join("")}
          </select>
        </div>
        <div class="form-field">
          <label for="vs-accent">アクセントカラー</label>
          <input id="vs-accent" type="text" value="${escapeHtml(vd.theme_accent_color ?? "")}" placeholder="Golden Amber (#FFBF00)" />
        </div>
      </div>
      <div class="form-field">
        <label for="vs-bg">背景エフェクト（background_effect）</label>
        <select id="vs-bg">
          <option value="" ${!vd.background_effect ? "selected" : ""}>（自動決定）</option>
          ${BACKGROUND_EFFECTS.map(
            (b) =>
              `<option value="${b}" ${vd.background_effect === b ? "selected" : ""}>${escapeHtml(b)}</option>`
          ).join("")}
        </select>
      </div>
      <div class="form-field">
        <label>幕タイトル（act_titles）</label>
        <div class="editor-grid">
          <input id="vs-act1" type="text" value="${escapeHtml(actTitles.Act1_Intro ?? "")}" placeholder="Act1_Intro" />
          <input id="vs-act2" type="text" value="${escapeHtml(actTitles.Act2_Background ?? "")}" placeholder="Act2_Background" />
          <input id="vs-act3" type="text" value="${escapeHtml(actTitles.Act3_Core ?? "")}" placeholder="Act3_Core" />
          <input id="vs-act4" type="text" value="${escapeHtml(actTitles.Act4_Conclusion ?? "")}" placeholder="Act4_Conclusion" />
        </div>
      </div>
    </div>
  `;

  const applyMeta = () => {
    vd.title = dom.videoSettingsMount.querySelector("#vs-title").value;
    vd.lead_speaker = dom.videoSettingsMount.querySelector("#vs-lead").value;
    vd.theme_accent_color = dom.videoSettingsMount.querySelector("#vs-accent").value;
    const bg = dom.videoSettingsMount.querySelector("#vs-bg").value;
    if (bg) {
      vd.background_effect = bg;
    } else {
      delete vd.background_effect;
    }
    vd.act_titles = {
      Act1_Intro: dom.videoSettingsMount.querySelector("#vs-act1").value,
      Act2_Background: dom.videoSettingsMount.querySelector("#vs-act2").value,
      Act3_Core: dom.videoSettingsMount.querySelector("#vs-act3").value,
      Act4_Conclusion: dom.videoSettingsMount.querySelector("#vs-act4").value,
    };
    state.dirty = true;
    renderAll({ refreshStage: true, refreshEditor: true });
  };

  dom.videoSettingsMount.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener(el.tagName === "SELECT" ? "change" : "input", applyMeta);
  });

  openModal(dom.modalVideoSettings);
}

function refreshJsonPreviewText() {
  if (!dom.jsonPreviewText) return;
  const targetData =
    state.jsonModalTarget === "post" ? state.postData : state.videoData;
  dom.jsonPreviewText.value = targetData
    ? JSON.stringify(targetData, null, 2)
    : "（このJSONファイルは未読込です）";

  dom.jsonTargetTabs?.querySelectorAll("[data-json-target]").forEach((btn) => {
    btn.classList.toggle(
      "is-active",
      btn.getAttribute("data-json-target") === state.jsonModalTarget
    );
  });
}

function openJsonPreviewModal() {
  if (!state.videoData && !state.postData) return;
  state.jsonModalTarget = state.mode === "thumb" && state.postData ? "post" : "video";
  refreshJsonPreviewText();
  openModal(dom.modalJsonPreview);
}

function bindGlobalEvents() {
  driveClient.setAuthListener(() => {
    updateHeaderAndNavUI();
    updateConnectModalUI();
  });

  voiceAudio.addEventListener("loadedmetadata", () => {
    if (Number.isFinite(voiceAudio.duration) && voiceAudio.duration > 0) {
      state.lastVoiceDurationSec = voiceAudio.duration;
      updateAudioBarUI();
      if (state.activeTab === "visual") {
        renderEditorPanel(dom.editorMount, state, editorCallbacks);
      }
    }
  });
  voiceAudio.addEventListener("timeupdate", updateAudioBarUI);
  voiceAudio.addEventListener("ended", updateAudioBarUI);

  dom.btnEpisode?.addEventListener("click", openEpisodeModal);
  dom.btnRescanEpisodes?.addEventListener("click", () => void handleRescanEpisodes());
  dom.btnReloadDrive?.addEventListener("click", () => void handleReloadFromDrive());
  dom.btnSave?.addEventListener("click", () => void handleSave());
  dom.btnDriveSettings?.addEventListener("click", () => {
    updateConnectModalUI();
    openModal(dom.modalConnect);
  });

  dom.btnToggleStage?.addEventListener("click", () => {
    state.stageCollapsed = !state.stageCollapsed;
    updateHeaderAndNavUI();
  });

  dom.modeTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mode]");
    if (!btn || btn.disabled) return;
    switchMode(btn.getAttribute("data-mode"));
  });

  dom.editorTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    state.activeTab = btn.getAttribute("data-tab");
    renderAll({ refreshStage: false, refreshEditor: true });
  });

  dom.btnPlayVoice?.addEventListener("click", () => void handlePlayVoice());
  dom.chkAutoPlayVoice?.addEventListener("change", () => {
    state.autoPlayVoice = Boolean(dom.chkAutoPlayVoice.checked);
    updateAudioBarUI();
  });
  dom.btnPlaySe?.addEventListener("click", () => void handlePlaySe());
  dom.btnPrevScene?.addEventListener("click", () => moveToScene(state.sceneIndex - 1));
  dom.btnNextScene?.addEventListener("click", () => moveToScene(state.sceneIndex + 1));
  dom.btnSceneJump?.addEventListener("click", openSceneJumpModal);

  dom.btnDriveAuth?.addEventListener("click", () => void handleConnectAndDiscover());
  dom.btnDriveSignout?.addEventListener("click", () => {
    driveClient.signOut();
    updateConnectModalUI();
    showToast("ログアウトしました。", "info");
  });
  dom.btnLoadSample?.addEventListener("click", () => void loadBuiltInSample());
  dom.inputLocalJson?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    handleLocalJsonUpload(file);
    e.target.value = "";
  });
  dom.inputLocalPostJson?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    handleLocalPostJsonUpload(file);
    e.target.value = "";
  });

  dom.jumpSearchInput?.addEventListener("input", renderJumpList);
  dom.jumpSectionFilter?.addEventListener("change", renderJumpList);
  dom.jumpDiagramOnly?.addEventListener("change", renderJumpList);
  dom.assetSearchInput?.addEventListener("input", renderAssetPickerList);

  dom.btnOpenJsonModal?.addEventListener("click", openJsonPreviewModal);
  dom.jsonTargetTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-json-target]");
    if (!btn) return;
    state.jsonModalTarget = btn.getAttribute("data-json-target");
    refreshJsonPreviewText();
  });
  dom.btnDownloadJson?.addEventListener("click", () => {
    const isPost = state.jsonModalTarget === "post";
    const data = isPost ? state.postData : state.videoData;
    if (!data) return;
    const filename = isPost
      ? state.currentEpisode?.postFile?.name || state.localPostFileName || "sekaizo_post.json"
      : state.currentEpisode?.videoFile?.name || state.localFileName || "sekaizo_video.json";
    downloadJsonFile(JSON.stringify(data, null, 2) + "\n", filename);
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeModal(btn.closest(".modal-backdrop"));
    });
  });

  window.addEventListener("beforeunload", (e) => {
    if (state.dirty || state.postDirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

function init() {
  cacheDomElements();
  bindGlobalEvents();
  renderAll({ refreshStage: true, refreshEditor: true });

  // 初回訪問時は接続・読み込み案内モーダルを自動で開く
  if (!state.videoData) {
    updateConnectModalUI();
    openModal(dom.modalConnect);
  }
}

document.addEventListener("DOMContentLoaded", init);
