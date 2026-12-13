/**
 * Android 縦画面向けシーン・ショート編集フォームパネル
 * 4タブ（基本・セリフ / ビジュアル・音声 / 図解 / シーン操作）を提供し、
 * 入力のたびに videoData を直接更新してプレビューを即時反映します。
 */

import {
  BALLOON_STYLES,
  BALLOON_STYLE_LABELS,
  CONFIDENCE_LABELS,
  DIAGRAM_DATA_TEMPLATES,
  DIAGRAM_TYPES,
  DIAGRAM_TYPE_LABELS,
  EMOTIONS,
  EMOTION_LABELS_JP,
  SECTIONS,
  SECTION_META_MAP,
  SHORT_CAMERAS,
  SLIDE_ANIMATIONS,
  SPEAKERS,
  SPEAKER_THEMES,
  escapeHtml,
  extractAccentHexColor,
  formatActiveIndexInput,
  parseActiveIndexInput,
  parseCharacterOverlay,
} from "./constants.js";
import { applyShortSegmentPatch, buildShortSegments } from "./shortModel.js";

function renderOptionsHtml(values, currentValue, labelMapper = null) {
  return values
    .map((val) => {
      const label = labelMapper ? labelMapper(val) : val || "（なし）";
      const selected = String(val) === String(currentValue ?? "") ? "selected" : "";
      return `<option value="${escapeHtml(val)}" ${selected}>${escapeHtml(label)}</option>`;
    })
    .join("");
}

/**
 * 現在の編集対象（本編シーン または ショートセグメント）の正規化ビューを返します。
 */
function resolveEditingContext(state) {
  const { videoData, mode, sceneIndex } = state;
  if (!videoData) {
    return null;
  }

  if (mode === "main") {
    const scene = videoData.scenes?.[sceneIndex];
    if (!scene) return null;
    return {
      isMain: true,
      isShort: false,
      segmentKind: "main",
      scene,
      sourceScene: scene,
      shortId: null,
    };
  }

  const shortId = Number(mode.replace("short", "")) || 1;
  const { config, segments } = buildShortSegments(videoData, shortId);
  const seg = segments[sceneIndex];
  if (!config || !seg) return null;

  return {
    isMain: false,
    isShort: true,
    segmentKind: seg.segmentKind,
    seg,
    config,
    shortId,
    sourceScene: seg.sourceSceneRef || null,
  };
}

function updateCurrentItem(state, patch) {
  if (state.mode === "main") {
    const scene = state.videoData?.scenes?.[state.sceneIndex];
    if (!scene) return;
    Object.assign(scene, patch);
  } else {
    const shortId = Number(state.mode.replace("short", "")) || 1;
    applyShortSegmentPatch(state.videoData, shortId, state.sceneIndex, patch);
  }
}

function renderBasicTab(ctx) {
  const target = ctx.isMain ? ctx.scene : ctx.seg.rawRef;
  const isHookOrCta = ctx.segmentKind === "hook" || ctx.segmentKind === "cta";
  const dialogueValue = target.dialogue ?? "";
  const ttsTextValue = target.tts_text ?? "";

  return `
    <div class="editor-grid">
      <div class="form-row-2">
        <div class="form-field">
          <label for="ed-speaker">話者</label>
          <select id="ed-speaker" data-field="speaker">
            ${renderOptionsHtml(SPEAKERS, target.speaker, (s) => `${SPEAKER_THEMES[s].displayName} (${s})`)}
          </select>
        </div>
        <div class="form-field">
          <label for="ed-emotion">感情</label>
          <select id="ed-emotion" data-field="emotion">
            ${renderOptionsHtml(EMOTIONS, target.emotion, (e) => `${e} - ${EMOTION_LABELS_JP[e] ?? e}`)}
          </select>
        </div>
      </div>

      <div class="form-row-2">
        <div class="form-field">
          <label for="ed-balloon-style">吹き出しスタイル</label>
          <select id="ed-balloon-style" data-field="balloon_style">
            ${renderOptionsHtml(BALLOON_STYLES, target.balloon_style, (b) => BALLOON_STYLE_LABELS[b] ?? b)}
          </select>
        </div>
        <div class="form-field">
          <label for="ed-duration">再生尺（秒）</label>
          <input id="ed-duration" type="number" step="0.01" min="0.5" data-field="duration_sec" value="${escapeHtml(target.duration_sec ?? 3)}" />
        </div>
      </div>

      ${
        ctx.isMain
          ? `
        <div class="form-row-2">
          <div class="form-field">
            <label for="ed-section">セクション（幕）</label>
            <select id="ed-section" data-field="section">
              ${renderOptionsHtml(SECTIONS, target.section, (sec) => `${SECTION_META_MAP[sec].code}: ${SECTION_META_MAP[sec].label}`)}
            </select>
          </div>
          <div class="form-field">
            <label for="ed-topic-header">トピック見出し</label>
            <input id="ed-topic-header" type="text" data-field="topic_header" value="${escapeHtml(target.topic_header ?? "")}" />
          </div>
        </div>
      `
          : `
        <div class="form-info-banner">
          ${
            isHookOrCta
              ? `ショート固有パート（${escapeHtml(ctx.seg.segmentTag)}）を編集中です`
              : `本編シーン ID:${escapeHtml(ctx.seg.sourceSceneId)} を参照中（${
                  ctx.segmentKind === "custom_scene" ? "ショート独自上書き設定" : "旧scene_ids直接編集"
                }）`
          }
        </div>
      `
      }

      <div class="form-field">
        <div class="label-with-action">
          <label for="ed-dialogue">セリフ（<code>**強調**</code> / 改行対応）</label>
          <button type="button" class="btn-chip" id="btn-insert-highlight">**強調** 挿入</button>
        </div>
        <textarea id="ed-dialogue" rows="3" data-field="dialogue">${escapeHtml(dialogueValue)}</textarea>
      </div>

      <div class="form-field">
        <label for="ed-tts-text">読み上げテキスト（tts_text）</label>
        <textarea id="ed-tts-text" rows="2" data-field="tts_text">${escapeHtml(ttsTextValue)}</textarea>
      </div>
    </div>
  `;
}

function renderVisualAudioTab(ctx, state) {
  const target = ctx.isMain ? ctx.scene : ctx.seg.rawRef;
  const slideImageVal = ctx.isMain
    ? target.slide_image ?? ""
    : target.slide_image !== undefined
      ? target.slide_image
      : ctx.seg.slideImage ?? "";
  const voiceVal = target.voice_filepath ?? "";
  const seVal = ctx.isMain
    ? target.se_filepath ?? ""
    : target.se_filepath !== undefined
      ? target.se_filepath
      : ctx.seg.seFilepath ?? "";

  const audioDurLabel =
    state.lastVoiceDurationSec > 0
      ? `実尺 ${state.lastVoiceDurationSec.toFixed(2)}s → +0.25s反映`
      : "音声を再生すると実尺を自動計測できます";

  return `
    <div class="editor-grid">
      <div class="form-field">
        <div class="label-with-action">
          <label for="ed-slide-image">スライド画像パス（slide_image）</label>
          <button type="button" class="btn-chip" data-pick-asset="slide_image">ドライブから選択</button>
        </div>
        <input id="ed-slide-image" type="text" data-field="slide_image" value="${escapeHtml(slideImageVal)}" placeholder="projects/001/images/slide_01.jpg" />
      </div>

      <div class="form-row-2">
        ${
          ctx.isMain
            ? `
          <div class="form-field">
            <label for="ed-slide-anim">本編アニメーション</label>
            <select id="ed-slide-anim" data-field="slide_animation">
              ${renderOptionsHtml(SLIDE_ANIMATIONS, target.slide_animation ?? "none")}
            </select>
          </div>
        `
            : ""
        }
        <div class="form-field">
          <label for="ed-short-camera">ショートカメラ</label>
          <select id="ed-short-camera" data-field="short_camera">
            ${renderOptionsHtml(SHORT_CAMERAS, target.short_camera ?? ctx.seg?.shortCamera ?? "static")}
          </select>
        </div>
      </div>

      <div class="form-field">
        <div class="label-with-action">
          <label for="ed-voice-path">セリフ音声パス（voice_filepath）</label>
          <button type="button" class="btn-chip" data-pick-asset="voice_filepath">ドライブから選択</button>
        </div>
        <input id="ed-voice-path" type="text" data-field="voice_filepath" value="${escapeHtml(voiceVal)}" placeholder="projects/006/voices/shot_001.wav" />
        <div class="inline-helper-row">
          <button type="button" class="btn-secondary-sm" id="btn-sync-voice-dur" ${
            state.lastVoiceDurationSec > 0 ? "" : "disabled"
          }>${escapeHtml(audioDurLabel)}</button>
        </div>
      </div>

      ${
        ctx.segmentKind !== "hook" && ctx.segmentKind !== "cta"
          ? `
        <div class="form-field">
          <div class="label-with-action">
            <label for="ed-se-path">効果音パス（se_filepath）</label>
            <button type="button" class="btn-chip" data-pick-asset="se_filepath">SEを選択</button>
          </div>
          <input id="ed-se-path" type="text" data-field="se_filepath" value="${escapeHtml(seVal)}" placeholder="assets/se/pop.mp3" />
        </div>
      `
          : ""
      }

      ${
        ctx.isMain
          ? `
        <div class="form-field">
          <label for="ed-citation">出典クレジット（citation_text）</label>
          <input id="ed-citation" type="text" data-field="citation_text" value="${escapeHtml(target.citation_text ?? "")}" />
        </div>
      `
          : ""
      }
    </div>
  `;
}

function renderDiagramTab(ctx) {
  if (!ctx.isMain && (ctx.segmentKind === "hook" || ctx.segmentKind === "cta")) {
    return `
      <div class="form-info-banner">
        ショートの ${escapeHtml(ctx.seg.segmentTag)} セグメントは図解オーバーレイを使用せず、スライド画像のみ表示します。
      </div>
    `;
  }

  // ショートの中間 custom_scene では use_diagram / active_index / active_side を編集可能にしつつ、
  // 元シーンの diagram_component 本体へのショートカットも表示する
  if (!ctx.isMain && ctx.segmentKind === "custom_scene") {
    const target = ctx.seg.rawRef;
    const useDiagramChecked = target.use_diagram !== false;
    const activeIndexVal = formatActiveIndexInput(target.active_index);
    const activeSideVal = target.active_side ?? "";
    const srcDiag = ctx.sourceScene?.diagram_component;

    return `
      <div class="editor-grid">
        <label class="toggle-row">
          <input type="checkbox" id="ed-short-use-diagram" ${useDiagramChecked ? "checked" : ""} />
          <span>図解を表示する（use_diagram）</span>
        </label>

        <div class="form-row-2">
          <div class="form-field">
            <label for="ed-short-active-index">強調インデックス（active_index）</label>
            <input id="ed-short-active-index" type="text" value="${escapeHtml(activeIndexVal)}" placeholder="例: 0 または 0, 1（空欄=全表示）" />
          </div>
          <div class="form-field">
            <label for="ed-short-active-side">比較強調側（active_side）</label>
            <select id="ed-short-active-side">
              <option value="" ${activeSideVal === "" ? "selected" : ""}>（本編継承）</option>
              <option value="both" ${activeSideVal === "both" ? "selected" : ""}>both（両方）</option>
              <option value="left" ${activeSideVal === "left" ? "selected" : ""}>left（左のみ）</option>
              <option value="right" ${activeSideVal === "right" ? "selected" : ""}>right（右のみ）</option>
            </select>
          </div>
        </div>

        <div class="form-info-banner">
          継承元の本編シーン（ID:${escapeHtml(ctx.seg.sourceSceneId)}）の図解タイプ：
          <strong>${escapeHtml(srcDiag?.type || "none")}</strong>
          ${srcDiag?.title ? `／「${escapeHtml(srcDiag.title)}」` : ""}
          <br />図解の項目内容・タイトル自体を変更する場合は本編タブから該当シーンを編集してください。
        </div>
      </div>
    `;
  }

  const scene = ctx.isMain ? ctx.scene : ctx.seg.rawRef;
  const diag = scene.diagram_component ?? {
    type: "none",
    confidence_label: "",
    title: "",
    data: {},
  };

  const activeIdxValue = formatActiveIndexInput(
    diag.active_index !== undefined ? diag.active_index : diag.data?.active_index
  );
  const activeSideValue = diag.active_side ?? diag.data?.active_side ?? "both";
  const centerLabelValue = typeof diag.data?.center_label === "string" ? diag.data.center_label : "";
  const dataJsonString = JSON.stringify(diag.data ?? {}, null, 2);

  return `
    <div class="editor-grid">
      <div class="form-row-2">
        <div class="form-field">
          <label for="ed-diag-type">図解タイプ</label>
          <select id="ed-diag-type">
            ${renderOptionsHtml(DIAGRAM_TYPES, diag.type ?? "none", (t) => DIAGRAM_TYPE_LABELS[t] ?? t)}
          </select>
        </div>
        <div class="form-field">
          <label for="ed-diag-conf">確度ラベル</label>
          <select id="ed-diag-conf">
            ${renderOptionsHtml(CONFIDENCE_LABELS, diag.confidence_label ?? "", (c) => c || "（表示なし）")}
          </select>
        </div>
      </div>

      <div class="form-field">
        <label for="ed-diag-title">図解タイトル</label>
        <input id="ed-diag-title" type="text" value="${escapeHtml(diag.title ?? "")}" />
      </div>

      <div class="form-row-2">
        <div class="form-field">
          <label for="ed-diag-active-idx">強調インデックス（active_index）</label>
          <input id="ed-diag-active-idx" type="text" value="${escapeHtml(activeIdxValue)}" placeholder="例: 0 / 0, 1 / 空欄=全表示" />
        </div>
        <div class="form-field">
          <label for="ed-diag-active-side">比較強調側（comparison用）</label>
          <select id="ed-diag-active-side">
            <option value="both" ${activeSideValue === "both" ? "selected" : ""}>both（両方）</option>
            <option value="left" ${activeSideValue === "left" ? "selected" : ""}>left（左のみ）</option>
            <option value="right" ${activeSideValue === "right" ? "selected" : ""}>right（右のみ）</option>
          </select>
        </div>
      </div>

      <div class="form-field">
        <label for="ed-diag-center-label">比較中央記号（comparison用・空欄時は「⇔」）</label>
        <input
          id="ed-diag-center-label"
          type="text"
          list="comparison-center-label-presets"
          value="${escapeHtml(centerLabelValue)}"
          placeholder="空欄=⇔（比較） / ⇨（変化） / VS（対立構図）"
        />
        <datalist id="comparison-center-label-presets">
          <option value="⇔">比較（デフォルト）</option>
          <option value="⇨">変化</option>
          <option value="VS">対立構図</option>
        </datalist>
      </div>

      <div class="form-field">
        <div class="label-with-action">
          <label for="ed-diag-json">図解データ JSON（<code>diagram_component.data</code>）</label>
          <div class="chip-group">
            <button type="button" class="btn-chip" id="btn-diag-format">整形</button>
            <button type="button" class="btn-chip" id="btn-diag-template">雛形挿入</button>
          </div>
        </div>
        <textarea id="ed-diag-json" class="code-textarea" rows="8" spellcheck="false">${escapeHtml(dataJsonString)}</textarea>
        <div id="ed-diag-json-status" class="json-status is-ok">JSON構文: OK</div>
      </div>
    </div>
  `;
}

function renderSceneOpsTab(ctx, state) {
  if (ctx.isMain) {
    const total = state.videoData.scenes.length;
    return `
      <div class="editor-grid">
        <div class="ops-button-grid">
          <button type="button" class="btn-op" id="btn-op-move-up" ${state.sceneIndex === 0 ? "disabled" : ""}>↑ 1つ前へ移動</button>
          <button type="button" class="btn-op" id="btn-op-move-down" ${state.sceneIndex >= total - 1 ? "disabled" : ""}>↓ 1つ後ろへ移動</button>
          <button type="button" class="btn-op" id="btn-op-duplicate">このシーンを複製</button>
          <button type="button" class="btn-op" id="btn-op-add-new">＋ 新規シーンを後ろに追加</button>
          <button type="button" class="btn-op is-danger" id="btn-op-delete" ${total <= 1 ? "disabled" : ""}>このシーンを削除</button>
        </div>
        <button type="button" class="btn-secondary-full" id="btn-open-video-settings">動画全体設定（タイトル・主役・背景・幕タイトル）を編集</button>
      </div>
    `;
  }

  const config = ctx.config;
  const isCustom = Array.isArray(config.scenes);
  return `
    <div class="editor-grid">
      <div class="form-field">
        <label for="ed-short-header-text">ショート上部タイトル（header_text）</label>
        <textarea id="ed-short-header-text" rows="2">${escapeHtml(config.header_text ?? "")}</textarea>
      </div>
      <div class="form-field">
        <label for="ed-short-ticker">誘導ティッカー（ticker_text）</label>
        <input id="ed-short-ticker" type="text" value="${escapeHtml(config.ticker_text ?? "")}" />
      </div>

      ${
        isCustom && ctx.segmentKind === "custom_scene"
          ? `
        <div class="ops-button-grid">
          <button type="button" class="btn-op" id="btn-op-short-dup">このBODYシーンを複製</button>
          <button type="button" class="btn-op is-danger" id="btn-op-short-del" ${config.scenes.length <= 1 ? "disabled" : ""}>このBODYシーンを削除</button>
        </div>
      `
          : `<div class="form-info-banner">Hook / CTA シーンの追加・削除はできません。内容のみ編集できます。</div>`
      }
      <button type="button" class="btn-secondary-full" id="btn-open-video-settings">動画全体設定を編集</button>
    </div>
  `;
}

function renderThumbnailEditor(containerEl, state, callbacks) {
  if (!state.postData) {
    containerEl.innerHTML = `
      <div class="editor-grid">
        <div class="form-info-banner">
          このエピソードの <code>*_post.json</code> が未読込です。スマホ内のファイルを読み込むか、新規テンプレートを作成してプレビューできます。
        </div>
        <div class="modal-btn-stack">
          <button type="button" class="btn-primary-full" id="btn-thumb-create-default">
            サムネイル設定を新規作成する
          </button>
          <button type="button" class="btn-secondary-full" id="btn-thumb-pick-local">
            スマホ内の *_post.json を読み込む
          </button>
        </div>
      </div>
    `;

    containerEl
      .querySelector("#btn-thumb-create-default")
      ?.addEventListener("click", () => {
        const themeId = state.videoData?.theme_id || "sekaizo_001";
        state.postData = {
          theme_id: themeId,
          category_playlist: state.videoData?.category_playlist || "世界の解像度があがる話",
          thumbnail: {
            copy_text: "サムネイルコピー\n2行目の強調",
            character_overlay: `${state.videoData?.lead_speaker || "Luca"}_Surprise`,
            theme_accent_color: state.videoData?.theme_accent_color || "Golden Amber (#FFBF00)",
          },
          long_video_post: {},
          short_video_posts: [],
          common_pinned_comment: "",
        };
        callbacks.onPostMutated({ refreshStage: true, refreshEditor: true });
      });

    containerEl
      .querySelector("#btn-thumb-pick-local")
      ?.addEventListener("click", () => {
        callbacks.onTriggerLocalPostUpload?.();
      });
    return;
  }

  if (!state.postData.thumbnail) {
    state.postData.thumbnail = {
      copy_text: "",
      character_overlay: "Noa_Surprise",
      theme_accent_color: "Golden Amber (#FFBF00)",
    };
  }

  const post = state.postData;
  const thumb = post.thumbnail;
  const { speaker, emotion } = parseCharacterOverlay(thumb.character_overlay);
  const accentHex = extractAccentHexColor(thumb.theme_accent_color);
  const normalizedProjectId = String(
    post.theme_id || state.currentEpisode?.projectId || "001"
  ).replace(/^sekaizo_/i, "");
  const motifPath = `projects/${normalizedProjectId}/images/thumbnail_motif.png`;
  const motifExists = callbacks.checkAssetExists ? callbacks.checkAssetExists(motifPath) : null;

  containerEl.innerHTML = `
    <div class="editor-grid">
      <div class="form-field">
        <label for="ed-thumb-copy">サムネイルコピー（<code>thumbnail.copy_text</code>・2行推奨）</label>
        <textarea id="ed-thumb-copy" rows="2">${escapeHtml(thumb.copy_text ?? "")}</textarea>
      </div>

      <div class="form-row-2">
        <div class="form-field">
          <label for="ed-thumb-speaker">キャラ話者</label>
          <select id="ed-thumb-speaker">
            ${renderOptionsHtml(SPEAKERS, speaker, (s) => `${SPEAKER_THEMES[s].displayName} (${s})`)}
          </select>
        </div>
        <div class="form-field">
          <label for="ed-thumb-emotion">キャラ感情</label>
          <select id="ed-thumb-emotion">
            ${renderOptionsHtml(EMOTIONS, emotion, (e) => `${e} - ${EMOTION_LABELS_JP[e] ?? e}`)}
          </select>
        </div>
      </div>

      <div class="form-field">
        <label for="ed-thumb-accent">テーマアクセントカラー（<code>theme_accent_color</code>）</label>
        <div class="color-input-row">
          <input id="ed-thumb-color-picker" type="color" value="${escapeHtml(accentHex)}" />
          <input id="ed-thumb-accent" type="text" value="${escapeHtml(thumb.theme_accent_color ?? "")}" placeholder="Golden Amber (#FFBF00)" />
        </div>
      </div>

      <div class="form-field">
        <label for="ed-thumb-category">カテゴリタグ（<code>category_playlist</code>）</label>
        <input id="ed-thumb-category" type="text" value="${escapeHtml(post.category_playlist ?? "")}" />
      </div>

      <div class="form-field">
        <label for="ed-thumb-prompt">画像生成プロンプトメモ（任意・<code>image_prompt</code>）</label>
        <textarea id="ed-thumb-prompt" rows="2">${escapeHtml(thumb.image_prompt ?? "")}</textarea>
      </div>

      <div class="form-info-banner">
        モチーフ画像参照先：<code>public/${escapeHtml(motifPath)}</code>
        ${
          motifExists === true
            ? "（Drive 配置済み ✓）"
            : motifExists === false
              ? "（Drive 未検出：プレースホルダー表示中）"
              : ""
        }
      </div>
    </div>
  `;

  containerEl.querySelector("#ed-thumb-copy")?.addEventListener("input", (e) => {
    thumb.copy_text = e.target.value;
    callbacks.onPostMutated({ refreshStage: true });
  });

  const syncOverlay = () => {
    const sp = containerEl.querySelector("#ed-thumb-speaker").value;
    const em = containerEl.querySelector("#ed-thumb-emotion").value;
    thumb.character_overlay = `${sp}_${em}`;
    callbacks.onPostMutated({ refreshStage: true });
  };
  containerEl.querySelector("#ed-thumb-speaker")?.addEventListener("change", syncOverlay);
  containerEl.querySelector("#ed-thumb-emotion")?.addEventListener("change", syncOverlay);

  const accentTextEl = containerEl.querySelector("#ed-thumb-accent");
  const colorPickerEl = containerEl.querySelector("#ed-thumb-color-picker");
  colorPickerEl?.addEventListener("input", () => {
    const hex = colorPickerEl.value.toUpperCase();
    thumb.theme_accent_color = hex;
    if (accentTextEl) accentTextEl.value = hex;
    callbacks.onPostMutated({ refreshStage: true });
  });
  accentTextEl?.addEventListener("input", () => {
    thumb.theme_accent_color = accentTextEl.value;
    if (colorPickerEl) colorPickerEl.value = extractAccentHexColor(accentTextEl.value);
    callbacks.onPostMutated({ refreshStage: true });
  });

  containerEl.querySelector("#ed-thumb-category")?.addEventListener("input", (e) => {
    post.category_playlist = e.target.value;
    callbacks.onPostMutated({ refreshStage: true });
  });

  containerEl.querySelector("#ed-thumb-prompt")?.addEventListener("input", (e) => {
    const val = e.target.value;
    if (val) {
      thumb.image_prompt = val;
    } else {
      delete thumb.image_prompt;
    }
    callbacks.onPostMutated({ refreshStage: true });
  });
}

/**
 * 編集パネルを描画し、入力・アクションイベントをバインドします。
 */
export function renderEditorPanel(containerEl, state, callbacks) {
  if (!containerEl) return;

  if (state.mode === "thumb") {
    renderThumbnailEditor(containerEl, state, callbacks);
    return;
  }

  if (!state.videoData) {
    containerEl.innerHTML = `
      <div class="editor-empty-state">
        JSONが読み込まれていません。右上の「接続設定」または「ローカル/サンプル読込」から開始してください。
      </div>
    `;
    return;
  }

  const ctx = resolveEditingContext(state);
  if (!ctx) {
    containerEl.innerHTML = `<div class="editor-empty-state">表示できるシーンがありません。</div>`;
    return;
  }

  let bodyHtml = "";
  if (state.activeTab === "basic") {
    bodyHtml = renderBasicTab(ctx);
  } else if (state.activeTab === "visual") {
    bodyHtml = renderVisualAudioTab(ctx, state);
  } else if (state.activeTab === "diagram") {
    bodyHtml = renderDiagramTab(ctx);
  } else {
    bodyHtml = renderSceneOpsTab(ctx, state);
  }

  containerEl.innerHTML = bodyHtml;
  bindEditorEvents(containerEl, state, ctx, callbacks);
}

function bindEditorEvents(containerEl, state, ctx, callbacks) {
  // 共通フィールドの自動バインド
  containerEl.querySelectorAll("[data-field]").forEach((el) => {
    const field = el.getAttribute("data-field");
    const eventName = el.tagName === "SELECT" ? "change" : "input";
    el.addEventListener(eventName, () => {
      let val = el.value;
      if (el.type === "number") {
        const parsed = Number(val);
        val = Number.isFinite(parsed) && parsed > 0 ? parsed : 0.5;
      }
      updateCurrentItem(state, { [field]: val });
      callbacks.onDataMutated({ refreshStage: true, refreshNav: true });
    });
  });

  // **強調** 挿入ボタン
  const insertHlBtn = containerEl.querySelector("#btn-insert-highlight");
  if (insertHlBtn) {
    insertHlBtn.addEventListener("click", () => {
      const textarea = containerEl.querySelector("#ed-dialogue");
      if (!textarea) return;
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      const selected = textarea.value.slice(start, end) || "強調テキスト";
      const inserted = `**${selected}**`;
      textarea.value =
        textarea.value.slice(0, start) + inserted + textarea.value.slice(end);
      updateCurrentItem(state, { dialogue: textarea.value });
      callbacks.onDataMutated({ refreshStage: true });
      textarea.focus();
    });
  }

  // ドライブアセットピッカー呼び出し
  containerEl.querySelectorAll("[data-pick-asset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetField = btn.getAttribute("data-pick-asset");
      callbacks.onOpenAssetPicker(targetField, (selectedPath) => {
        updateCurrentItem(state, { [targetField]: selectedPath });
        callbacks.onDataMutated({ refreshStage: true, refreshEditor: true });
      });
    });
  });

  // 実尺同期ボタン
  const syncDurBtn = containerEl.querySelector("#btn-sync-voice-dur");
  if (syncDurBtn) {
    syncDurBtn.addEventListener("click", () => {
      if (!(state.lastVoiceDurationSec > 0)) return;
      const padded = Math.round((state.lastVoiceDurationSec + 0.25) * 100) / 100;
      updateCurrentItem(state, { duration_sec: padded });
      callbacks.onDataMutated({
        refreshStage: true,
        refreshNav: true,
        refreshEditor: true,
      });
    });
  }

  // ショート中間シーン用 図解上書き設定
  const shortUseDiag = containerEl.querySelector("#ed-short-use-diagram");
  if (shortUseDiag) {
    shortUseDiag.addEventListener("change", () => {
      updateCurrentItem(state, { use_diagram: shortUseDiag.checked });
      callbacks.onDataMutated({ refreshStage: true });
    });
  }
  const shortActiveIdx = containerEl.querySelector("#ed-short-active-index");
  if (shortActiveIdx) {
    shortActiveIdx.addEventListener("input", () => {
      const raw = shortActiveIdx.value.trim();
      const parsed = raw === "" ? undefined : parseActiveIndexInput(raw);
      updateCurrentItem(state, { active_index: parsed });
      callbacks.onDataMutated({ refreshStage: true });
    });
  }
  const shortActiveSide = containerEl.querySelector("#ed-short-active-side");
  if (shortActiveSide) {
    shortActiveSide.addEventListener("change", () => {
      const val = shortActiveSide.value || undefined;
      updateCurrentItem(state, { active_side: val });
      callbacks.onDataMutated({ refreshStage: true });
    });
  }

  // 本編（および旧scene_ids）用 図解フル編集
  const diagTypeEl = containerEl.querySelector("#ed-diag-type");
  if (diagTypeEl) {
    const ensureDiagramObj = () => {
      const scene = ctx.isMain ? ctx.scene : ctx.seg.rawRef;
      if (!scene.diagram_component) {
        scene.diagram_component = {
          type: "none",
          confidence_label: "",
          title: "",
          data: {},
        };
      }
      if (!scene.diagram_component.data || typeof scene.diagram_component.data !== "object") {
        scene.diagram_component.data = {};
      }
      return scene.diagram_component;
    };

    diagTypeEl.addEventListener("change", () => {
      const diag = ensureDiagramObj();
      diag.type = diagTypeEl.value;
      if (diag.type !== "none" && Object.keys(diag.data).length === 0) {
        diag.data = structuredClone(DIAGRAM_DATA_TEMPLATES[diag.type] ?? {});
        const jsonArea = containerEl.querySelector("#ed-diag-json");
        if (jsonArea) {
          jsonArea.value = JSON.stringify(diag.data, null, 2);
        }
      }
      callbacks.onDataMutated({ refreshStage: true });
    });

    const confEl = containerEl.querySelector("#ed-diag-conf");
    confEl?.addEventListener("change", () => {
      ensureDiagramObj().confidence_label = confEl.value;
      callbacks.onDataMutated({ refreshStage: true });
    });

    const titleEl = containerEl.querySelector("#ed-diag-title");
    titleEl?.addEventListener("input", () => {
      ensureDiagramObj().title = titleEl.value;
      callbacks.onDataMutated({ refreshStage: true });
    });

    const activeIdxEl = containerEl.querySelector("#ed-diag-active-idx");
    activeIdxEl?.addEventListener("input", () => {
      const diag = ensureDiagramObj();
      const parsed = parseActiveIndexInput(activeIdxEl.value);
      diag.active_index = parsed;
      if (diag.data && typeof diag.data === "object") {
        diag.data.active_index = parsed;
      }
      callbacks.onDataMutated({ refreshStage: true });
    });

    const activeSideEl = containerEl.querySelector("#ed-diag-active-side");
    activeSideEl?.addEventListener("change", () => {
      const diag = ensureDiagramObj();
      diag.active_side = activeSideEl.value;
      if (diag.data && typeof diag.data === "object") {
        diag.data.active_side = activeSideEl.value;
      }
      callbacks.onDataMutated({ refreshStage: true });
    });

    const jsonArea = containerEl.querySelector("#ed-diag-json");
    const statusEl = containerEl.querySelector("#ed-diag-json-status");

    const centerLabelEl = containerEl.querySelector("#ed-diag-center-label");
    centerLabelEl?.addEventListener("input", () => {
      const diag = ensureDiagramObj();
      const trimmed = centerLabelEl.value.trim();
      if (trimmed.length > 0) {
        diag.data.center_label = trimmed;
      } else {
        delete diag.data.center_label;
      }
      if (jsonArea) {
        jsonArea.value = JSON.stringify(diag.data, null, 2);
      }
      callbacks.onDataMutated({ refreshStage: true });
    });
    jsonArea?.addEventListener("input", () => {
      try {
        const parsed = JSON.parse(jsonArea.value || "{}");
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("ルートは JSON オブジェクト `{ ... }` である必要があります。");
        }
        ensureDiagramObj().data = parsed;
        if (centerLabelEl) {
          centerLabelEl.value = typeof parsed.center_label === "string" ? parsed.center_label : "";
        }
        if (statusEl) {
          statusEl.textContent = "JSON構文: OK";
          statusEl.className = "json-status is-ok";
        }
        callbacks.onDataMutated({ refreshStage: true });
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = `JSONエラー: ${err.message}`;
          statusEl.className = "json-status is-error";
        }
      }
    });

    containerEl.querySelector("#btn-diag-format")?.addEventListener("click", () => {
      try {
        const parsed = JSON.parse(jsonArea.value || "{}");
        jsonArea.value = JSON.stringify(parsed, null, 2);
      } catch {
        // 構文エラー時は何もしない
      }
    });

    containerEl.querySelector("#btn-diag-template")?.addEventListener("click", () => {
      const diag = ensureDiagramObj();
      const tmpl = structuredClone(DIAGRAM_DATA_TEMPLATES[diag.type] ?? {});
      diag.data = tmpl;
      jsonArea.value = JSON.stringify(tmpl, null, 2);
      if (centerLabelEl) {
        centerLabelEl.value = typeof tmpl.center_label === "string" ? tmpl.center_label : "";
      }
      if (statusEl) {
        statusEl.textContent = "テンプレートを挿入しました";
        statusEl.className = "json-status is-ok";
      }
      callbacks.onDataMutated({ refreshStage: true });
    });
  }

  // シーン操作タブ
  containerEl.querySelector("#btn-op-move-up")?.addEventListener("click", () => {
    if (state.sceneIndex <= 0) return;
    const arr = state.videoData.scenes;
    [arr[state.sceneIndex - 1], arr[state.sceneIndex]] = [
      arr[state.sceneIndex],
      arr[state.sceneIndex - 1],
    ];
    state.sceneIndex -= 1;
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  containerEl.querySelector("#btn-op-move-down")?.addEventListener("click", () => {
    const arr = state.videoData.scenes;
    if (state.sceneIndex >= arr.length - 1) return;
    [arr[state.sceneIndex + 1], arr[state.sceneIndex]] = [
      arr[state.sceneIndex],
      arr[state.sceneIndex + 1],
    ];
    state.sceneIndex += 1;
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  containerEl.querySelector("#btn-op-duplicate")?.addEventListener("click", () => {
    const arr = state.videoData.scenes;
    const copy = structuredClone(arr[state.sceneIndex]);
    const maxId = arr.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    copy.id = maxId + 1;
    arr.splice(state.sceneIndex + 1, 0, copy);
    state.sceneIndex += 1;
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  containerEl.querySelector("#btn-op-add-new")?.addEventListener("click", () => {
    const arr = state.videoData.scenes;
    const cur = arr[state.sceneIndex];
    const maxId = arr.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    const newScene = {
      id: maxId + 1,
      section: cur?.section ?? "Act1_Intro",
      short_camera: "static",
      topic_header: cur?.topic_header ?? "",
      speaker: state.videoData.lead_speaker ?? "Luca",
      emotion: "Normal1",
      balloon_style: "normal",
      voice_filepath: "",
      dialogue: "新しいセリフを入力してください。",
      tts_text: "",
      duration_sec: 3.0,
      slide_image: cur?.slide_image ?? "",
      slide_animation: "KenBurns_zoom_in",
      diagram_component: {
        type: "none",
        confidence_label: "",
        title: "",
        data: {},
      },
      citation_text: "",
      se_filepath: "",
    };
    arr.splice(state.sceneIndex + 1, 0, newScene);
    state.sceneIndex += 1;
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  containerEl.querySelector("#btn-op-delete")?.addEventListener("click", () => {
    const arr = state.videoData.scenes;
    if (arr.length <= 1) return;
    if (!window.confirm(`シーン ID:${arr[state.sceneIndex].id} を削除しますか？`)) {
      return;
    }
    arr.splice(state.sceneIndex, 1);
    state.sceneIndex = Math.min(state.sceneIndex, arr.length - 1);
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  // ショート固有メタ設定
  containerEl.querySelector("#ed-short-header-text")?.addEventListener("input", (e) => {
    ctx.config.header_text = e.target.value;
    callbacks.onDataMutated({ refreshStage: true });
  });
  containerEl.querySelector("#ed-short-ticker")?.addEventListener("input", (e) => {
    ctx.config.ticker_text = e.target.value;
    callbacks.onDataMutated({ refreshStage: true });
  });

  containerEl.querySelector("#btn-op-short-dup")?.addEventListener("click", () => {
    const scenes = ctx.config.scenes;
    const idx = ctx.seg.customSceneIndex;
    if (!Array.isArray(scenes) || idx < 0) return;
    const copy = structuredClone(scenes[idx]);
    const maxId = scenes.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    copy.id = maxId + 1;
    scenes.splice(idx + 1, 0, copy);
    state.sceneIndex += 1;
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  containerEl.querySelector("#btn-op-short-del")?.addEventListener("click", () => {
    const scenes = ctx.config.scenes;
    const idx = ctx.seg.customSceneIndex;
    if (!Array.isArray(scenes) || scenes.length <= 1 || idx < 0) return;
    if (!window.confirm("このショートBODYシーンを削除しますか？")) {
      return;
    }
    scenes.splice(idx, 1);
    state.sceneIndex = Math.max(0, state.sceneIndex - 1);
    callbacks.onDataMutated({ refreshStage: true, refreshNav: true, refreshEditor: true });
  });

  containerEl.querySelector("#btn-open-video-settings")?.addEventListener("click", () => {
    callbacks.onOpenVideoSettings();
  });
}
