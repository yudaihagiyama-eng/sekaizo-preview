/**
 * 『世界の解像度があがる話（せかいぞ）』モバイルプレビュー共通定数・純粋ヘルパー
 * Remotion 側の src/types/schema.ts・src/utils/theme.ts・DialogueBalloon.tsx と仕様を同期しています。
 */

export const SPEAKERS = ["Noa", "Milia", "Luca"];

export const SPEAKER_THEMES = {
  Noa: {
    id: "Noa",
    displayName: "ノア",
    roleLabel: "ナビゲーター",
    primaryColor: "#1E3A8A",
    accentColor: "#3B82F6",
    glowColor: "rgba(59, 130, 246, 0.55)",
    badgeBg: "linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)",
  },
  Milia: {
    id: "Milia",
    displayName: "ミリア",
    roleLabel: "インサイト・ツッコミ",
    primaryColor: "#D97706",
    accentColor: "#FBBF24",
    glowColor: "rgba(251, 191, 36, 0.55)",
    badgeBg: "linear-gradient(135deg, #EA580C 0%, #F59E0B 100%)",
  },
  Luca: {
    id: "Luca",
    displayName: "ルカ",
    roleLabel: "好奇心リスナー",
    primaryColor: "#A21CAF",
    accentColor: "#F0ABFC",
    glowColor: "rgba(217, 70, 239, 0.55)",
    badgeBg: "linear-gradient(135deg, #86198F 0%, #D946EF 100%)",
  },
};

export const EMOTIONS = [
  "Normal1",
  "Normal2",
  "Normal3",
  "Normal4",
  "Normal5",
  "Secret",
  "Surprise",
  "Angry",
  "Tease",
  "Love",
  "Blush",
];

export const EMOTION_LABELS_JP = {
  Normal1: "通常1",
  Normal2: "通常2（解説）",
  Normal3: "通常3（解説）",
  Normal4: "通常4（解説）",
  Normal5: "通常5（解説）",
  Secret: "秘密・核心",
  Surprise: "驚愕",
  Angry: "ツッコミ・怒",
  Tease: "ドヤ・からかい",
  Love: "感銘・好意",
  Blush: "照れ・共感",
};

export const BALLOON_STYLES = ["normal", "insight", "shout"];

export const BALLOON_STYLE_LABELS = {
  normal: "通常（normal）",
  insight: "ひらめき・重要（insight）",
  shout: "叫び・強調（shout）",
};

export const SECTIONS = [
  "Act1_Intro",
  "Act2_Background",
  "Act3_Core",
  "Act4_Conclusion",
];

export const SECTION_META_MAP = {
  Act1_Intro: {
    code: "ACT 01",
    label: "INTRO / 導入の違和感",
    accentColor: "#38BDF8",
    bgGradient: "linear-gradient(135deg, #0284C7 0%, #1E3A8A 100%)",
  },
  Act2_Background: {
    code: "ACT 02",
    label: "BACKGROUND / 歴史・前提構造",
    accentColor: "#F59E0B",
    bgGradient: "linear-gradient(135deg, #D97706 0%, #78350F 100%)",
  },
  Act3_Core: {
    code: "ACT 03",
    label: "CORE / 核心メカニズム",
    accentColor: "#EC4899",
    bgGradient: "linear-gradient(135deg, #DB2777 0%, #831843 100%)",
  },
  Act4_Conclusion: {
    code: "ACT 04",
    label: "CONCLUSION / 現代への示唆",
    accentColor: "#10B981",
    bgGradient: "linear-gradient(135deg, #059669 0%, #064E3B 100%)",
  },
};

export const SLIDE_ANIMATIONS = [
  "KenBurns_zoom_in",
  "KenBurns_pan",
  "fade_in",
  "none",
];

export const SHORT_CAMERAS = [
  "static",
  "zoom_in",
  "pan_left_to_right",
  "pan_right_to_left",
];

export const BACKGROUND_EFFECTS = [
  "plexus_network",
  "digital_wave",
  "cosmos_bokeh",
  "aurora_silk",
  "hex_shimmer",
];

export const DIAGRAM_TYPES = [
  "none",
  "chart",
  "comparison",
  "flow",
  "cards",
  "pedigree_network",
  "donut_chart",
  "timeline",
  "labeled_visual",
];

export const DIAGRAM_TYPE_LABELS = {
  none: "none（図解なし・スライド画像）",
  chart: "chart（棒グラフ）",
  comparison: "comparison（左右比較）",
  flow: "flow（ステップ・フロー）",
  cards: "cards（箇条書きカード）",
  pedigree_network: "pedigree_network（相関ネットワーク）",
  donut_chart: "donut_chart（ドーナツ比率）",
  timeline: "timeline（年表・時系列）",
  labeled_visual: "labeled_visual（画像＋注釈ピン）",
};

export const CONFIDENCE_LABELS = ["", "論文の事実", "有力仮説", "推測"];

export const CONFIDENCE_BADGE_STYLES = {
  論文の事実: {
    background: "linear-gradient(135deg, #065F46 0%, #10B981 100%)",
    borderColor: "#34D399",
    textColor: "#ECFDF5",
    icon: "✓",
  },
  有力仮説: {
    background: "linear-gradient(135deg, #92400E 0%, #F59E0B 100%)",
    borderColor: "#FBBF24",
    textColor: "#FFFBEB",
    icon: "◆",
  },
  推測: {
    background: "linear-gradient(135deg, #4C1D95 0%, #8B5CF6 100%)",
    borderColor: "#C4B5FD",
    textColor: "#F5F3FF",
    icon: "？",
  },
};

/**
 * 図解タイプ切り替えや新規作成時に即座に検証可能なJSON構造を挿入するためのテンプレート集
 */
export const DIAGRAM_DATA_TEMPLATES = {
  none: {},
  chart: {
    orientation: "horizontal",
    unit: "%",
    bars: [
      { label: "項目A", value: 75, display_value: "75%", highlight: true },
      { label: "項目B", value: 35, display_value: "35%" },
    ],
  },
  comparison: {
    left_label: "従来説・A側",
    left_items: ["特徴1", "特徴2"],
    center_label: "⇔",
    right_label: "新知見・B側",
    right_items: ["特徴1", "特徴2"],
  },
  flow: {
    direction: "horizontal",
    nodes: ["ステップ1", "ステップ2", "ステップ3"],
  },
  cards: {
    style: "check",
    items: ["ポイント1", "ポイント2", "ポイント3"],
  },
  pedigree_network: {
    nodes: [
      { id: "n1", label: "要素A", sublabel: "起点", group: "group1", x: 24, y: 50 },
      { id: "n2", label: "要素B", sublabel: "派生", group: "group2", x: 76, y: 32 },
      { id: "n3", label: "要素C", sublabel: "結果", group: "group3", x: 76, y: 72 },
    ],
    edges: [
      { from: "n1", to: "n2", label: "影響" },
      { from: "n1", to: "n3", label: "分岐", style: "dashed" },
    ],
  },
  donut_chart: {
    center_label: "合計 100%",
    unit: "%",
    segments: [
      { label: "主要因", value: 65, display_value: "65%" },
      { label: "副次的要因", value: 25, display_value: "25%" },
      { label: "その他", value: 10, display_value: "10%" },
    ],
  },
  timeline: {
    direction: "vertical",
    events: [
      { time_label: "第1段階", title: "出来事A", description: "補足説明" },
      { time_label: "第2段階", title: "出来事B", description: "補足説明" },
    ],
  },
  labeled_visual: {
    image_path: "",
    callouts: [
      { label: "注目ポイント1", detail: "補足説明", x: 32, y: 35, position: "left" },
      { label: "注目ポイント2", detail: "補足説明", x: 68, y: 65, position: "right" },
    ],
  },
};

/**
 * JSON由来のテキストをHTMLへ安全に埋め込むためのエスケープ処理（XSS対策）
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * `theme_accent_color`（例: "Golden Amber (#FFBF00)"）からHEXカラーコードを安全に抽出します。
 */
export function extractAccentHexColor(rawColorText) {
  if (!rawColorText) {
    return "#FFBF00";
  }
  const match = String(rawColorText).match(/#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})\b/);
  return match ? match[0].toUpperCase() : "#FFBF00";
}

/**
 * `**強調テキスト**` を検出し、HTMLエスケープ後に赤文字＋白フチのハイライトspanへ変換します。
 */
export function renderHighlightedTextHtml(lineText) {
  const segments = String(lineText ?? "").split(/(\*\*.*?\*\*)/g);
  return segments
    .map((segment) => {
      if (segment.startsWith("**") && segment.endsWith("**") && segment.length > 4) {
        const inner = escapeHtml(segment.slice(2, -2));
        return `<span class="hl-text">${inner}</span>`;
      }
      return `<span>${escapeHtml(segment)}</span>`;
    })
    .join("");
}

/**
 * ショート動画向けに長い1行を自然な位置で2行へ分割します（DialogueBalloon.tsx 準拠）。
 */
export function splitLineAtHalfpoint(lineText) {
  const segments = String(lineText ?? "").split(/(\*\*.*?\*\*)/g);
  const tokens = [];

  for (const segment of segments) {
    if (segment.startsWith("**") && segment.endsWith("**") && segment.length > 4) {
      for (const ch of Array.from(segment.slice(2, -2))) {
        tokens.push({ char: ch, bold: true });
      }
    } else {
      for (const ch of Array.from(segment)) {
        tokens.push({ char: ch, bold: false });
      }
    }
  }

  if (tokens.length <= 15) {
    return [lineText];
  }

  const midpoint = Math.ceil(tokens.length / 2);
  const minIdx = Math.max(4, midpoint - 4);
  const maxIdx = Math.min(tokens.length - 4, midpoint + 4);

  const isForbiddenLineStart = (ch) =>
    /^[、。！？!?,.)）」』】・ー〜っッぁぃぅぇぉゃゅょ]/.test(ch);
  const isForbiddenLineEnd = (ch) => /^[（「『【(]/.test(ch);

  let bestIdx = -1;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let idx = minIdx; idx <= maxIdx; idx++) {
    const prevChar = tokens[idx - 1].char;
    const nextChar = tokens[idx].char;
    if (isForbiddenLineStart(nextChar) || isForbiddenLineEnd(prevChar)) {
      continue;
    }

    let score = Math.abs(idx - midpoint) * 2;
    if (/^[、。！？!?）」』]/.test(prevChar)) {
      score -= 10;
    } else if (tokens[idx - 1].bold !== tokens[idx].bold) {
      score -= 5;
    } else if (
      /^[はがをにでとものてばやか]/.test(prevChar) &&
      !/^[はがをにでとものてばやか]/.test(nextChar)
    ) {
      score -= 4;
    }

    if (score < bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  if (bestIdx === -1) {
    bestIdx = midpoint;
    while (
      bestIdx < tokens.length - 2 &&
      isForbiddenLineStart(tokens[bestIdx].char)
    ) {
      bestIdx++;
    }
  }

  const rebuildWithBold = (slice) => {
    let result = "";
    let inBold = false;
    for (const token of slice) {
      if (token.bold && !inBold) {
        result += "**";
        inBold = true;
      } else if (!token.bold && inBold) {
        result += "**";
        inBold = false;
      }
      result += token.char;
    }
    if (inBold) {
      result += "**";
    }
    return result;
  };

  return [
    rebuildWithBold(tokens.slice(0, bestIdx)),
    rebuildWithBold(tokens.slice(bestIdx)),
  ];
}

/**
 * フォーム入力文字列（例: "", "null", "0", "0, 1", "[0, 2]"）を
 * スキーマ互換の ActiveDiagramIndex（undefined | null | number | number[]）へ変換します。
 */
export function parseActiveIndexInput(rawText) {
  const trimmed = String(rawText ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "null") {
    return null;
  }
  if (trimmed.toLowerCase() === "undefined") {
    return undefined;
  }
  const stripped = trimmed.replace(/^\[|\]$/g, "");
  const parts = stripped
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return null;
  }

  const nums = parts.map((p) => Number(p)).filter((n) => Number.isInteger(n) && n >= 0);
  if (nums.length === 0) {
    return null;
  }
  return nums.length === 1 ? nums[0] : nums;
}

/**
 * ActiveDiagramIndex をフォーム入力用の表示文字列へ整形します。
 */
export function formatActiveIndexInput(value) {
  if (value === undefined || value === null) {
    return "";
  }
  if (Array.isArray(value)) {
    return value.join(", ");
  }
  return String(value);
}

/**
 * サムネイルの `character_overlay`（例: "Luca_Surprise", "Noa_Tease"）を
 * Speaker と Emotion に分解します（src/utils/theme.ts 準拠）。
 */
export function parseCharacterOverlay(overlaySpec) {
  if (!overlaySpec || typeof overlaySpec !== "string" || !overlaySpec.includes("_")) {
    return { speaker: "Noa", emotion: "Surprise" };
  }

  const [rawSpeaker, rawEmotion] = overlaySpec.split("_");
  const speaker = SPEAKERS.includes(rawSpeaker) ? rawSpeaker : "Noa";
  const normalizedEmotion = rawEmotion === "Normal" ? "Normal1" : rawEmotion;
  const emotion = EMOTIONS.includes(normalizedEmotion) ? normalizedEmotion : "Surprise";

  return { speaker, emotion };
}

/**
 * 立ち絵アセットの候補パスを解決します。
 * 実ファイル側の既存タイポ（Luca/Blash_base.png）をここで吸収し、
 * サムネイル用に `variant = "open"`（口開け差分）も指定できるようにします。
 */
export function resolveCharacterSpritePath(speaker, emotion, variant = "base") {
  const safeSpeaker = SPEAKERS.includes(speaker) ? speaker : "Noa";
  const safeEmotion = EMOTIONS.includes(emotion) ? emotion : "Normal1";
  const safeVariant = variant === "open" ? "open" : "base";
  const fileName =
    safeSpeaker === "Luca" && safeEmotion === "Blush" && safeVariant === "base"
      ? "Blash_base.png"
      : `${safeEmotion}_${safeVariant}.png`;
  return `assets/characters/${safeSpeaker}/${fileName}`;
}
