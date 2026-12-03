/**
 * ショート動画セグメント構築・編集書き戻しロジック
 * src/compositions/ShortVideo.tsx の buildShortSegments / resolveShortDiagramComponent と同等に動作します。
 */

const EMPTY_DIAGRAM = {
  type: "none",
  confidence_label: "",
  title: "",
  data: {},
};

function cleanDialogueForMotif(dialogue) {
  return String(dialogue || "")
    .replace(/\*\*/g, "")
    .replace(/\n/g, " ");
}

/**
 * 本編シーンの図解定義を非破壊で複製し、ショート側の active_index / active_side / use_diagram を適用します。
 * active_index === null は「全項目ハイライト」を意味するため !== undefined で厳密に判定します。
 */
export function resolveShortDiagramComponent(sourceDiagram, customScene) {
  if (customScene.use_diagram === false || !sourceDiagram) {
    return {
      type: "none",
      confidence_label: "",
      title: "",
      data: {},
    };
  }

  const clonedData = { ...(sourceDiagram.data ?? {}) };
  const cloned = {
    ...sourceDiagram,
    data: clonedData,
  };

  if (customScene.active_index !== undefined) {
    const normalized = Array.isArray(customScene.active_index)
      ? [...customScene.active_index]
      : customScene.active_index;
    cloned.active_index = normalized;
    clonedData.active_index = normalized;
  }

  if (customScene.active_side !== undefined) {
    cloned.active_side = customScene.active_side;
    clonedData.active_side = customScene.active_side;
  }

  return cloned;
}

/**
 * 指定 shortId のショート動画セグメント一覧（Hook -> 中間シーン -> CTA）を構築します。
 * 各セグメントには編集時の書き戻し先を特定するためのメタ情報を付与します。
 */
export function buildShortSegments(videoData, shortId) {
  const configs = videoData?.shorts_configs ?? [];
  const config =
    configs.find((c) => Number(c.short_id) === Number(shortId)) ?? configs[0];

  if (!config) {
    return { config: undefined, segments: [] };
  }

  const mainScenes = videoData?.scenes ?? [];
  const mainSceneById = new Map(mainScenes.map((scene) => [scene.id, scene]));
  const hasCustomScenes = Array.isArray(config.scenes);

  const firstSourceSceneId = hasCustomScenes
    ? config.scenes?.[0]?.source_scene_id
    : config.scene_ids?.[0];
  const firstBodyScene =
    (firstSourceSceneId !== undefined
      ? mainSceneById.get(firstSourceSceneId)
      : undefined) ?? mainScenes[0];

  const segments = [];

  // 1. Hook
  if (config.hook) {
    segments.push({
      key: `short-${config.short_id}-hook`,
      segmentKind: "hook",
      segmentTag: "HOOK",
      customSceneIndex: -1,
      sourceSceneId: null,
      topicTitle:
        firstBodyScene?.topic_header ||
        String(config.header_text || "").replace(/\n/g, " "),
      subtext: "",
      speaker: config.hook.speaker,
      emotion: config.hook.emotion,
      balloonStyle: config.hook.balloon_style,
      voiceFilepath: config.hook.voice_filepath || "",
      seFilepath: "assets/se/impact.mp3",
      dialogue: config.hook.dialogue || "",
      ttsText: config.hook.tts_text || "",
      durationSec: Number(config.hook.duration_sec ?? 3),
      slideImage: config.hook.slide_image || "",
      shortCamera: config.hook.short_camera || "static",
      diagramComponent: EMPTY_DIAGRAM,
      citationText: "",
      rawRef: config.hook,
    });
  }

  // 2. Body（新仕様 scenes 優先、未定義時は後方互換 scene_ids）
  if (hasCustomScenes) {
    const customScenes = config.scenes ?? [];
    for (let index = 0; index < customScenes.length; index++) {
      const customScene = customScenes[index];
      const sourceScene = mainSceneById.get(customScene.source_scene_id);
      const diagramComponent = resolveShortDiagramComponent(
        sourceScene?.diagram_component,
        customScene
      );
      const citationText =
        customScene.use_diagram === false
          ? ""
          : sourceScene?.citation_text ?? "";

      segments.push({
        key: `short-${config.short_id}-custom-${customScene.id}-${index}`,
        segmentKind: "custom_scene",
        segmentTag: "BODY",
        customSceneIndex: index,
        sourceSceneId: customScene.source_scene_id,
        topicTitle:
          sourceScene?.topic_header ||
          String(config.header_text || "").replace(/\n/g, " "),
        subtext: cleanDialogueForMotif(customScene.dialogue),
        speaker: customScene.speaker,
        emotion: customScene.emotion,
        balloonStyle: customScene.balloon_style,
        voiceFilepath: customScene.voice_filepath || "",
        seFilepath:
          customScene.se_filepath !== undefined
            ? customScene.se_filepath
            : sourceScene?.se_filepath ?? "",
        dialogue: customScene.dialogue || "",
        ttsText: customScene.tts_text || "",
        durationSec: Number(customScene.duration_sec ?? 3),
        slideImage:
          customScene.slide_image !== undefined
            ? customScene.slide_image
            : sourceScene?.slide_image ?? "",
        shortCamera:
          customScene.short_camera ?? sourceScene?.short_camera ?? "static",
        diagramComponent,
        citationText,
        rawRef: customScene,
        sourceSceneRef: sourceScene,
      });
    }
  } else {
    for (const targetSceneId of config.scene_ids ?? []) {
      const matchedScene = mainSceneById.get(targetSceneId);
      if (!matchedScene) {
        continue;
      }
      segments.push({
        key: `short-${config.short_id}-scene-${matchedScene.id}`,
        segmentKind: "legacy_scene",
        segmentTag: "BODY",
        customSceneIndex: -1,
        sourceSceneId: matchedScene.id,
        topicTitle: matchedScene.topic_header || "",
        subtext: cleanDialogueForMotif(matchedScene.dialogue),
        speaker: matchedScene.speaker,
        emotion: matchedScene.emotion,
        balloonStyle: matchedScene.balloon_style,
        voiceFilepath: matchedScene.voice_filepath || "",
        seFilepath: matchedScene.se_filepath || "",
        dialogue: matchedScene.dialogue || "",
        ttsText: matchedScene.tts_text || "",
        durationSec: Number(matchedScene.duration_sec ?? 3),
        slideImage: matchedScene.slide_image || "",
        shortCamera: matchedScene.short_camera || "static",
        diagramComponent: matchedScene.diagram_component ?? EMPTY_DIAGRAM,
        citationText: matchedScene.citation_text || "",
        rawRef: matchedScene,
        sourceSceneRef: matchedScene,
      });
    }
  }

  // 3. CTA
  if (config.cta) {
    segments.push({
      key: `short-${config.short_id}-cta`,
      segmentKind: "cta",
      segmentTag: "CTA",
      customSceneIndex: -1,
      sourceSceneId: null,
      topicTitle: videoData?.title ?? "",
      subtext: config.ticker_text || "",
      speaker: config.cta.speaker,
      emotion: config.cta.emotion,
      balloonStyle: config.cta.balloon_style,
      voiceFilepath: config.cta.voice_filepath || "",
      seFilepath: "assets/se/pop.mp3",
      dialogue: config.cta.dialogue || "",
      ttsText: config.cta.tts_text || "",
      durationSec: Number(config.cta.duration_sec ?? 3),
      slideImage: config.cta.slide_image || "",
      shortCamera: config.cta.short_camera || "static",
      diagramComponent: EMPTY_DIAGRAM,
      citationText: "",
      rawRef: config.cta,
    });
  }

  return { config, segments };
}

/**
 * ショートセグメントへのフィールド変更を、元の JSON 構造（hook / custom_scene / legacy_scene / cta）へ正確に書き戻します。
 */
export function applyShortSegmentPatch(videoData, shortId, segmentIndex, patch) {
  const { config, segments } = buildShortSegments(videoData, shortId);
  const seg = segments[segmentIndex];
  if (!config || !seg || !seg.rawRef) {
    return false;
  }

  const target = seg.rawRef;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete target[key];
    } else {
      target[key] = value;
    }
  }
  return true;
}
