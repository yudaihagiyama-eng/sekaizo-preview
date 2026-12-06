/**
 * 本編（16:9）・ショート（9:16）の簡易プレビューステージ描画モジュール
 * 画像（スライド・立ち絵・labeled_visualベース画像）は非同期解決して差し替え、
 * 未配置時は代替プレースホルダーを表示します。
 */

import {
  EMOTION_LABELS_JP,
  SECTION_META_MAP,
  SPEAKERS,
  SPEAKER_THEMES,
  escapeHtml,
  extractAccentHexColor,
  parseCharacterOverlay,
  renderHighlightedTextHtml,
  resolveCharacterSpritePath,
  splitLineAtHalfpoint,
} from "./constants.js";
import { renderDiagramHtml } from "./diagramRenderer.js";
import { buildShortSegments } from "./shortModel.js";

/** 連続シーン切替時の非同期画像差し替え競合を防ぐ世代トークン */
let currentRenderGeneration = 0;

/**
 * CharacterStage.tsx と同一ルールで本編左（lead_speaker）と右（聞き手1名）のキャラ・感情を決定します。
 */
function resolveMainStageCharacters(videoData, sceneIndex) {
  const scenes = videoData?.scenes ?? [];
  const currentScene = scenes[sceneIndex];
  const leadSpeaker = SPEAKERS.includes(videoData?.lead_speaker)
    ? videoData.lead_speaker
    : "Luca";
  const listeners = SPEAKERS.filter((s) => s !== leadSpeaker);
  const listenerA = listeners[0] ?? "Milia";
  const listenerB = listeners[1] ?? "Luca";

  const activeSpeaker = currentScene.speaker;
  let rightSpeaker = listenerA;

  if (activeSpeaker === listenerA || activeSpeaker === listenerB) {
    rightSpeaker = activeSpeaker;
  } else {
    let found = false;
    for (let i = sceneIndex - 1; i >= 0; i--) {
      const prev = scenes[i]?.speaker;
      if (prev === listenerA || prev === listenerB) {
        rightSpeaker = prev;
        found = true;
        break;
      }
    }
    if (!found) {
      for (let i = sceneIndex + 1; i < scenes.length; i++) {
        const next = scenes[i]?.speaker;
        if (next === listenerA || next === listenerB) {
          rightSpeaker = next;
          break;
        }
      }
    }
  }

  const getEmotionForSpeaker = (targetSpeaker) => {
    if (currentScene.speaker === targetSpeaker) {
      return currentScene.emotion || "Normal1";
    }
    for (let i = sceneIndex - 1; i >= 0; i--) {
      if (scenes[i]?.speaker === targetSpeaker) {
        return scenes[i].emotion || "Normal1";
      }
    }
    return "Normal1";
  };

  return {
    left: {
      speaker: leadSpeaker,
      emotion: getEmotionForSpeaker(leadSpeaker),
      isSpeaking: activeSpeaker === leadSpeaker,
    },
    right: {
      speaker: rightSpeaker,
      emotion: getEmotionForSpeaker(rightSpeaker),
      isSpeaking: activeSpeaker === rightSpeaker,
    },
    speakerSide: activeSpeaker === leadSpeaker ? "left" : "right",
  };
}

function renderSideCharacterCardHtml(charInfo) {
  const theme = SPEAKER_THEMES[charInfo.speaker] ?? SPEAKER_THEMES.Noa;
  const spritePath = resolveCharacterSpritePath(charInfo.speaker, charInfo.emotion);
  const emotionJp = EMOTION_LABELS_JP[charInfo.emotion] ?? charInfo.emotion;
  const speakingClass = charInfo.isSpeaking ? "is-speaking" : "is-listening";

  return `
    <div class="side-char-card ${speakingClass}" style="--char-accent:${escapeHtml(theme.accentColor)};">
      <div class="side-char-media">
        <img
          class="stage-char-img is-hidden"
          data-asset-path="${escapeHtml(spritePath)}"
          data-asset-category="image"
          alt="${escapeHtml(theme.displayName)}"
        />
        <div class="stage-char-fallback" data-asset-fallback-for="${escapeHtml(spritePath)}" style="border-color:${escapeHtml(theme.accentColor)};">
          <div class="stage-char-fallback-name" style="color:${escapeHtml(theme.accentColor)};">${escapeHtml(theme.displayName)}</div>
          <div class="stage-char-fallback-emo">${escapeHtml(emotionJp)}</div>
        </div>
      </div>
      <div class="side-char-label">
        <div class="side-char-name" style="color:${escapeHtml(theme.accentColor)};">${escapeHtml(theme.displayName)}</div>
        <div class="side-char-emo">${escapeHtml(charInfo.emotion)}</div>
      </div>
    </div>
  `;
}

/**
 * コメント欄（吹き出し）および、コメント欄〜下部操作パネルを縦に跨ぐ左右両端のキャラクターカードの HTML を生成します。
 * 本編は中央吹き出し＋左右2名、ショートは中央吹き出し＋左1名、サムネイルや未読込時はすべて空を返します。
 */
export function renderSideCharactersHtml(videoData, mode, sceneIndex) {
  if (!videoData || mode === "thumb") {
    return { dialogueHtml: "", leftHtml: "", rightHtml: "" };
  }

  if (mode === "main") {
    const scene = videoData.scenes?.[sceneIndex];
    if (!scene) {
      return { dialogueHtml: "", leftHtml: "", rightHtml: "" };
    }
    const chars = resolveMainStageCharacters(videoData, sceneIndex);
    const dialogueHtml = `
      <div class="stage-balloon-wrap is-main">
        ${renderDialogueBalloonHtml({
          speaker: scene.speaker,
          balloonStyle: scene.balloon_style,
          dialogue: scene.dialogue,
          speakerSide: chars.speakerSide,
          compactMode: false,
        })}
      </div>
    `;
    return {
      dialogueHtml,
      leftHtml: renderSideCharacterCardHtml(chars.left),
      rightHtml: renderSideCharacterCardHtml(chars.right),
    };
  }

  const shortId = Number(String(mode).replace("short", "")) || 1;
  const { segments } = buildShortSegments(videoData, shortId);
  const seg = segments[sceneIndex];
  if (!seg) {
    return { dialogueHtml: "", leftHtml: "", rightHtml: "" };
  }

  const dialogueHtml = `
    <div class="stage-balloon-wrap is-short">
      ${renderDialogueBalloonHtml({
        speaker: seg.speaker,
        balloonStyle: seg.balloonStyle,
        dialogue: seg.dialogue,
        speakerSide: "left",
        compactMode: true,
      })}
    </div>
  `;

  return {
    dialogueHtml,
    leftHtml: renderSideCharacterCardHtml({
      speaker: seg.speaker,
      emotion: seg.emotion,
      isSpeaking: true,
    }),
    rightHtml: "",
  };
}

function renderDialogueBalloonHtml({
  speaker,
  balloonStyle,
  dialogue,
  speakerSide,
  compactMode = false,
}) {
  const theme = SPEAKER_THEMES[speaker] ?? SPEAKER_THEMES.Noa;
  const rawLines = String(dialogue ?? "").split("\n");
  const lines = compactMode
    ? rawLines.flatMap((line) => splitLineAtHalfpoint(line))
    : rawLines;

  const styleClass =
    balloonStyle === "insight"
      ? "is-insight"
      : balloonStyle === "shout"
        ? "is-shout"
        : "is-normal";

  const bgCss =
    balloonStyle === "insight"
      ? `linear-gradient(135deg, rgba(15, 23, 42, 0.96) 0%, ${theme.primaryColor}E6 55%, rgba(88, 28, 135, 0.94) 100%)`
      : balloonStyle === "shout"
        ? `linear-gradient(135deg, #090D16 0%, ${theme.primaryColor}F5 100%)`
        : `linear-gradient(180deg, rgba(11, 17, 34, 0.95) 0%, ${theme.primaryColor}DF 100%)`;

  const borderCss =
    balloonStyle === "insight" || balloonStyle === "shout"
      ? "#FDE047"
      : theme.accentColor;

  return `
    <div class="stage-balloon ${styleClass} ${compactMode ? "is-compact" : ""} side-${speakerSide}" style="background:${bgCss};border-color:${borderCss};">
      <div class="stage-balloon-speaker" style="background:${theme.badgeBg};border-color:${borderCss};">
        ${escapeHtml(theme.displayName)}
      </div>
      <div class="stage-balloon-lines">
        ${lines
          .map(
            (line) =>
              `<div class="stage-balloon-line">${renderHighlightedTextHtml(line)}</div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

export function renderMainStageHtml(videoData, sceneIndex) {
  const scenes = videoData?.scenes ?? [];
  const scene = scenes[sceneIndex];
  if (!scene) {
    return `<div class="stage-empty">シーンデータがありません</div>`;
  }

  const accentHex = extractAccentHexColor(videoData.theme_accent_color);
  const sectionMeta = SECTION_META_MAP[scene.section] ?? SECTION_META_MAP.Act1_Intro;
  const hasDiagram = Boolean(scene.diagram_component) && scene.diagram_component.type !== "none";

  const diagramHtml = hasDiagram
    ? renderDiagramHtml(scene.diagram_component, {
        citationText: scene.citation_text,
        compactMode: false,
        fallbackSlideImage: scene.slide_image,
      })
    : "";

  const slideCardHtml = !hasDiagram
    ? `
      <div class="stage-slide-card">
        ${
          scene.slide_image
            ? `<img class="stage-slide-img is-hidden" data-asset-path="${escapeHtml(scene.slide_image)}" data-asset-category="image" alt="" />`
            : ""
        }
        <div class="stage-slide-placeholder" data-asset-fallback-for="${escapeHtml(scene.slide_image || "")}">
          <div class="stage-slide-ph-badge">${escapeHtml(scene.slide_animation || "none")}</div>
          <div class="stage-slide-ph-path">${escapeHtml(scene.slide_image || "スライド画像未設定")}</div>
        </div>
      </div>
    `
    : "";

  return `
    <div class="stage-stack">
      <div class="stage-canvas stage-main" style="--theme-accent:${escapeHtml(accentHex)};">
        <div class="stage-bg-glow"></div>

        <div class="stage-top-meta">
          <span class="stage-section-badge" style="background:${sectionMeta.bgGradient};">${escapeHtml(sectionMeta.code)}</span>
          <span class="stage-topic-pill">${escapeHtml(scene.topic_header || "")}</span>
          <span class="stage-scene-meta">ID:${escapeHtml(scene.id)} / ${escapeHtml(scene.duration_sec ?? 0)}s</span>
        </div>

        <div class="stage-visual-zone">
          ${hasDiagram ? diagramHtml : slideCardHtml}
        </div>
      </div>
    </div>
  `;
}

export function renderShortStageHtml(videoData, shortId, segmentIndex) {
  const { config, segments } = buildShortSegments(videoData, shortId);
  const seg = segments[segmentIndex];
  if (!config || !seg) {
    return `<div class="stage-empty">ショート #${escapeHtml(shortId)} のデータがありません</div>`;
  }

  const accentHex = extractAccentHexColor(videoData.theme_accent_color);
  const hasDiagram =
    Boolean(seg.diagramComponent) && seg.diagramComponent.type !== "none";
  const headerLines = String(config.header_text || "").split("\n");

  const diagramHtml = hasDiagram
    ? renderDiagramHtml(seg.diagramComponent, {
        citationText: seg.citationText,
        compactMode: true,
        fallbackSlideImage: seg.slideImage,
      })
    : "";

  const slideCardHtml = !hasDiagram
    ? `
      <div class="stage-slide-card is-short">
        ${
          seg.slideImage
            ? `<img class="stage-slide-img is-hidden" data-asset-path="${escapeHtml(seg.slideImage)}" data-asset-category="image" alt="" />`
            : ""
        }
        <div class="stage-slide-placeholder" data-asset-fallback-for="${escapeHtml(seg.slideImage || "")}">
          <div class="stage-slide-ph-badge">${escapeHtml(seg.shortCamera || "static")}</div>
          <div class="stage-slide-ph-path">${escapeHtml(seg.slideImage || "スライド画像未設定")}</div>
        </div>
      </div>
    `
    : "";

  return `
    <div class="stage-stack">
      <div class="stage-canvas stage-short" style="--theme-accent:${escapeHtml(accentHex)};">
        <div class="stage-bg-glow"></div>

        <div class="short-header-band">
          <div class="short-series-tag">
            <span>#${escapeHtml(videoData.theme_id || "")}</span>
            <span class="short-seg-badge tag-${escapeHtml(seg.segmentTag.toLowerCase())}">${escapeHtml(seg.segmentTag)}</span>
            <span>${escapeHtml(seg.durationSec)}s</span>
          </div>
          <div class="short-header-title">
            ${headerLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
          </div>
          <div class="short-ticker">${escapeHtml(config.ticker_text || "")}</div>
        </div>

        <div class="stage-visual-zone">
          ${hasDiagram ? diagramHtml : slideCardHtml}
        </div>
      </div>
    </div>
  `;
}

/**
 * サムネイル静止画（ThumbnailStill - 16:9）の簡易ステージ HTML を生成します。
 */
export function renderThumbnailStageHtml(postData, fallbackProjectId = "") {
  if (!postData || !postData.thumbnail) {
    return `<div class="stage-empty">サムネイル設定（*_post.json）が未読込です</div>`;
  }

  const thumb = postData.thumbnail;
  const accentHex = extractAccentHexColor(thumb.theme_accent_color);
  const { speaker, emotion } = parseCharacterOverlay(thumb.character_overlay);
  const speakerTheme = SPEAKER_THEMES[speaker] ?? SPEAKER_THEMES.Noa;
  const spritePath = resolveCharacterSpritePath(speaker, emotion, "open");

  const normalizedProjectId = String(
    postData.theme_id || fallbackProjectId || "001"
  ).replace(/^sekaizo_/i, "");
  const motifPath = `projects/${normalizedProjectId}/images/thumbnail_motif.png`;
  const copyLines = String(thumb.copy_text ?? "").split("\n");
  const fallbackPrompt = String(thumb.image_prompt ?? "").trim();

  return `
    <div class="stage-canvas stage-thumb" style="--theme-accent:${escapeHtml(accentHex)};">
      <div class="thumb-bg-glow" style="background:radial-gradient(circle, ${escapeHtml(accentHex)}44 0%, transparent 70%);"></div>

      <div class="thumb-motif-layer">
        <img
          class="thumb-motif-img is-hidden"
          data-asset-path="${escapeHtml(motifPath)}"
          data-asset-category="image"
          alt="Thumbnail Motif"
        />
        <div class="thumb-motif-gradient"></div>
        <div class="thumb-motif-placeholder" data-asset-fallback-for="${escapeHtml(motifPath)}">
          <div class="thumb-ph-circle" style="border-color:${escapeHtml(accentHex)};">
            <div class="thumb-ph-tag" style="color:${escapeHtml(accentHex)};">THUMBNAIL MOTIF</div>
            <div class="thumb-ph-path">public/${escapeHtml(motifPath)}</div>
            ${
              fallbackPrompt
                ? `<div class="thumb-ph-prompt">${escapeHtml(fallbackPrompt.slice(0, 90))}</div>`
                : ""
            }
          </div>
        </div>
      </div>

      <div class="thumb-copy-zone">
        <div class="thumb-category-pill" style="border-color:${escapeHtml(accentHex)};">
          <span class="thumb-category-dot" style="background:${escapeHtml(accentHex)};"></span>
          <span>${escapeHtml(postData.category_playlist || "世界の解像度があがる話")}</span>
        </div>
        <div class="thumb-copy-lines">
          ${copyLines
            .map((line, idx) => {
              const color = idx >= 1 ? accentHex : "#FFFFFF";
              return `<div class="thumb-copy-line" style="color:${escapeHtml(color)};">${escapeHtml(line)}</div>`;
            })
            .join("")}
        </div>
      </div>

      <div class="thumb-char-wipe">
        <div
          class="thumb-char-circle"
          style="border-color:${escapeHtml(accentHex)};background:radial-gradient(circle, ${escapeHtml(accentHex)}55 0%, ${speakerTheme.primaryColor}CC 65%, #050816 100%);"
        ></div>
        <img
          class="thumb-char-img is-hidden"
          data-asset-path="${escapeHtml(spritePath)}"
          data-asset-category="image"
          alt="${escapeHtml(speakerTheme.displayName)}"
        />
        <div class="thumb-char-fallback" data-asset-fallback-for="${escapeHtml(spritePath)}" style="border-color:${escapeHtml(accentHex)};">
          <div style="color:${escapeHtml(accentHex)};font-weight:900;">${escapeHtml(speakerTheme.displayName)}</div>
          <div style="font-size:8px;color:#cbd5e1;">${escapeHtml(emotion)}</div>
        </div>
      </div>

      <div class="thumb-outer-frame" style="border-color:${escapeHtml(accentHex)}55;"></div>
    </div>
  `;
}

/**
 * 現在のモード（main / short1 / short2 / short3 / thumb）に応じたステージおよび
 * 下部操作パネル両端のキャラクター枠を描画し、画像スロットを非同期ロードします。
 */
export async function renderStage(containerEl, state, resolveImageUrl, sideTargets = null) {
  if (!containerEl) {
    return;
  }

  const generation = ++currentRenderGeneration;

  if (state.mode === "thumb") {
    const fallbackId =
      state.currentEpisode?.projectId ||
      String(state.videoData?.theme_id || "").replace(/^sekaizo_/i, "");
    containerEl.innerHTML = renderThumbnailStageHtml(state.postData, fallbackId);
  } else if (!state.videoData) {
    containerEl.innerHTML = `<div class="stage-empty">エピソードまたはJSONを読み込んでください</div>`;
  } else if (state.mode === "main") {
    containerEl.innerHTML = renderMainStageHtml(state.videoData, state.sceneIndex);
  } else {
    const shortId = Number(state.mode.replace("short", "")) || 1;
    containerEl.innerHTML = renderShortStageHtml(
      state.videoData,
      shortId,
      state.sceneIndex
    );
  }

  if (sideTargets?.dialogueEl || sideTargets?.leftEl || sideTargets?.rightEl) {
    const { dialogueHtml, leftHtml, rightHtml } = renderSideCharactersHtml(
      state.videoData,
      state.mode,
      state.sceneIndex
    );
    if (sideTargets.dialogueEl) sideTargets.dialogueEl.innerHTML = dialogueHtml;
    if (sideTargets.leftEl) sideTargets.leftEl.innerHTML = leftHtml;
    if (sideTargets.rightEl) sideTargets.rightEl.innerHTML = rightHtml;
  }

  if (typeof resolveImageUrl !== "function") {
    return;
  }

  const targetRoots = [containerEl, sideTargets?.leftEl, sideTargets?.rightEl].filter(Boolean);
  const imgNodes = targetRoots.flatMap((root) =>
    Array.from(root.querySelectorAll("img[data-asset-path]"))
  );
  await Promise.all(
    imgNodes.map(async (imgEl) => {
      const assetPath = imgEl.getAttribute("data-asset-path");
      if (!assetPath) {
        return;
      }
      const url = await resolveImageUrl(assetPath);
      // 非同期取得中に別シーンへ切り替わった場合は古いDOM操作を破棄する
      if (generation !== currentRenderGeneration) {
        return;
      }
      if (!url) {
        return;
      }

      imgEl.onload = () => {
        if (generation !== currentRenderGeneration) {
          return;
        }
        imgEl.classList.remove("is-hidden");
        const fallback = imgEl.parentElement?.querySelector(
          `[data-asset-fallback-for]`
        );
        if (fallback) {
          fallback.classList.add("is-hidden");
        }
      };
      imgEl.src = url;
    })
  );
}
