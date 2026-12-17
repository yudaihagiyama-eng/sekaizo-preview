/**
 * 汎用8種図解の簡易レンダラ
 * src/components/DiagramOverlay.tsx の正規化・強調ロジックを忠実に再現し、
 * スマホ画面でも見切れず高速に確認できる SVG/HTML レイアウトを生成します。
 */

import { CONFIDENCE_BADGE_STYLES, escapeHtml } from "./constants.js";

const DONUT_DEFAULT_PALETTE = [
  "#38BDF8",
  "#F59E0B",
  "#EC4899",
  "#34D399",
  "#A78BFA",
  "#FB923C",
];

const PEDIGREE_GROUP_PALETTE = [
  "#38BDF8",
  "#FB7185",
  "#FBBF24",
  "#34D399",
  "#A78BFA",
];

// Remotion 本番（DiagramOverlay.tsx）の pedigree_network プロット領域と同一の仮想座標サイズ
const PEDIGREE_STAGE_MAIN_WIDTH = 1144;
const PEDIGREE_STAGE_SHORT_WIDTH = 980;
const PEDIGREE_STAGE_MAIN_HEIGHT = 504;
const PEDIGREE_STAGE_MAIN_HEIGHT_WITH_CITATION = 452;
const PEDIGREE_STAGE_SHORT_HEIGHT = 542;
const PEDIGREE_STAGE_SHORT_HEIGHT_WITH_CITATION = 492;

const DEFAULT_CALLOUT_COORDS = [
  { x: 34, y: 32 },
  { x: 66, y: 34 },
  { x: 36, y: 70 },
  { x: 65, y: 72 },
];

export function resolveActiveIndices(diagram) {
  const raw =
    diagram?.active_index !== undefined
      ? diagram.active_index
      : diagram?.data?.active_index;

  if (raw === null || raw === undefined || raw === -1) {
    return null;
  }
  if (typeof raw === "number") {
    return Number.isNaN(raw) || raw < 0 ? null : new Set([raw]);
  }
  if (Array.isArray(raw)) {
    const valid = raw.map((v) => Number(v)).filter((n) => !Number.isNaN(n) && n >= 0);
    return valid.length > 0 ? new Set(valid) : null;
  }
  return null;
}

export function resolveActiveSide(diagram) {
  const raw = diagram?.active_side ?? diagram?.data?.active_side;
  if (raw === "left" || raw === "right" || raw === "both") {
    return raw;
  }
  return "both";
}

function extractNumericChartValue(rawItem) {
  if (typeof rawItem?.numeric_percent === "number" && !Number.isNaN(rawItem.numeric_percent)) {
    return rawItem.numeric_percent;
  }
  if (typeof rawItem?.value === "number" && !Number.isNaN(rawItem.value)) {
    return rawItem.value;
  }
  if (typeof rawItem?.value === "string") {
    const direct = Number(rawItem.value);
    if (!Number.isNaN(direct)) {
      return direct;
    }
    const matched = rawItem.value.match(/-?\d+(?:\.\d+)?/);
    if (matched) {
      return Number(matched[0]);
    }
  }
  return 0;
}

function formatDiagramItemAsString(item) {
  if (typeof item === "string") {
    return item;
  }
  if (item && typeof item === "object") {
    const label = item.label ? String(item.label).trim() : "";
    const val =
      item.display_value !== undefined
        ? String(item.display_value).trim()
        : item.displayValue !== undefined
          ? String(item.displayValue).trim()
          : item.value !== undefined
            ? String(item.value).trim()
            : "";
    if (label && val) {
      return `${label}：${val}`;
    }
    return label || val || JSON.stringify(item);
  }
  return String(item ?? "");
}

export function normalizeChartBars(diagram, activeIndices) {
  const data = diagram?.data ?? {};
  const objectItems =
    Array.isArray(data.bars) && data.bars.length > 0
      ? data.bars
      : Array.isArray(data.items) &&
          data.items.length > 0 &&
          typeof data.items[0] === "object" &&
          data.items[0] !== null
        ? data.items
        : null;

  if (objectItems) {
    return objectItems.map((item, idx) => {
      const numericValue = extractNumericChartValue(item);
      const explicitDisplay = String(item.display_value ?? item.displayValue ?? "").trim();
      const rawValueStr = typeof item.value === "string" ? item.value.trim() : "";
      const displayValue = explicitDisplay || rawValueStr || String(numericValue);
      return {
        label: String(item.label ?? `項目 ${idx + 1}`),
        value: numericValue,
        displayValue,
        unit: item.unit ?? (typeof data.unit === "string" ? data.unit : ""),
        highlight:
          activeIndices !== null
            ? activeIndices.has(idx)
            : Boolean(item.highlight ?? idx === 0),
      };
    });
  }

  if (Array.isArray(data.labels) && Array.isArray(data.values)) {
    return data.labels.map((label, idx) => {
      const num = Number(data.values?.[idx] ?? 0);
      const safeNum = Number.isNaN(num) ? 0 : num;
      return {
        label: String(label),
        value: safeNum,
        displayValue: String(safeNum),
        unit: typeof data.unit === "string" ? data.unit : "",
        highlight: activeIndices !== null ? activeIndices.has(idx) : idx === 0,
      };
    });
  }

  return [];
}

/**
 * ノードの group 指定から視認性の高いアクセントカラーを決定します。
 * Remotion 本番（DiagramOverlay.tsx）と同じルールで決定的に割り当てます。
 */
function resolvePedigreeGroupAccentColor(group, index) {
  const g = String(group ?? "").trim().toLowerCase();
  if (!g) {
    return PEDIGREE_GROUP_PALETTE[index % PEDIGREE_GROUP_PALETTE.length];
  }
  if (/(female|mother|wife|migrant|external|woman|女性|母|外)/.test(g)) {
    return "#FB7185";
  }
  if (/(male|father|husband|local|man|男性|父|内)/.test(g)) {
    return "#38BDF8";
  }
  if (/(child|offspring|daughter|son|core|子|娘|息子)/.test(g)) {
    return "#FBBF24";
  }
  if (/(ancestor|origin|parent|親|祖)/.test(g)) {
    return "#34D399";
  }

  let hash = 0;
  for (let i = 0; i < g.length; i++) {
    hash = (hash * 31 + g.charCodeAt(i)) % PEDIGREE_GROUP_PALETTE.length;
  }
  return PEDIGREE_GROUP_PALETTE[Math.abs(hash) % PEDIGREE_GROUP_PALETTE.length];
}

/**
 * ノード数に応じた重複のない2D配置座標（0〜100%）を算出します。
 * Remotion 本番（DiagramOverlay.tsx）と同一の配置ロジックで、7ノード以上は
 * 3行（13ノード以上は4行）グリッドへ自動展開して過密・衝突を防ぎます。
 */
function computeDefaultPedigreePositions(count) {
  if (count <= 1) {
    return [{ x: 50, y: 50 }];
  }
  if (count === 2) {
    return [
      { x: 20, y: 50 },
      { x: 80, y: 50 },
    ];
  }
  if (count === 3) {
    return [
      { x: 50, y: 20 },
      { x: 16, y: 80 },
      { x: 84, y: 80 },
    ];
  }
  if (count === 4) {
    return [
      { x: 18, y: 20 },
      { x: 82, y: 20 },
      { x: 18, y: 80 },
      { x: 82, y: 80 },
    ];
  }
  if (count === 5) {
    return [
      { x: 26, y: 20 },
      { x: 74, y: 20 },
      { x: 12, y: 80 },
      { x: 50, y: 80 },
      { x: 88, y: 80 },
    ];
  }
  if (count === 6) {
    return [
      { x: 12, y: 20 },
      { x: 50, y: 20 },
      { x: 88, y: 20 },
      { x: 12, y: 80 },
      { x: 50, y: 80 },
      { x: 88, y: 80 },
    ];
  }

  // 7ノード以上は3行（13ノード以上は4行）へ均等配分し、横方向の過密・ラベル衝突を防ぐ
  const rowCount = count <= 12 ? 3 : 4;
  const basePerRow = Math.floor(count / rowCount);
  const remainder = count % rowCount;
  const positions = [];

  for (let row = 0; row < rowCount; row++) {
    const itemsInRow = basePerRow + (row < remainder ? 1 : 0);
    const yRatio = row / (rowCount - 1);
    const y = 14 + yRatio * 72;
    for (let col = 0; col < itemsInRow; col++) {
      const xRatio = itemsInRow === 1 ? 0.5 : col / (itemsInRow - 1);
      const x = itemsInRow === 1 ? 50 : 11 + xRatio * 78;
      positions.push({ x, y });
    }
  }
  return positions;
}

export function normalizePedigreeNodes(diagram) {
  const data = diagram?.data ?? {};
  const rawList =
    Array.isArray(data.nodes) && data.nodes.length > 0
      ? data.nodes
      : Array.isArray(data.items)
        ? data.items
        : [];
  if (rawList.length === 0) {
    return [];
  }
  const defaults = computeDefaultPedigreePositions(rawList.length);

  return rawList.map((raw, idx) => {
    const fallbackPos = defaults[idx] ?? { x: 50, y: 50 };
    if (typeof raw === "string") {
      return {
        id: String(idx),
        label: raw,
        sublabel: "",
        group: "",
        x: fallbackPos.x,
        y: fallbackPos.y,
        color: resolvePedigreeGroupAccentColor("", idx),
      };
    }

    const group = String(raw.group ?? "");
    // 端いっぱいまで活用しつつ異常値のみ防ぐ（最終的な見切れ防止は描画時に仮想ステージ単位で安全クランプ）
    const x =
      typeof raw.x === "number" && !Number.isNaN(raw.x)
        ? Math.min(92, Math.max(8, raw.x))
        : fallbackPos.x;
    const y =
      typeof raw.y === "number" && !Number.isNaN(raw.y)
        ? Math.min(90, Math.max(10, raw.y))
        : fallbackPos.y;

    return {
      id:
        raw.id !== undefined && String(raw.id).trim() !== ""
          ? String(raw.id)
          : String(idx),
      label: String(raw.label ?? raw.name ?? `ノード ${idx + 1}`),
      sublabel: String(raw.sublabel ?? raw.role ?? ""),
      group,
      x,
      y,
      color: resolvePedigreeGroupAccentColor(group, idx),
    };
  });
}

export function normalizePedigreeEdges(diagram, nodes) {
  if (nodes.length < 2) {
    return [];
  }
  const data = diagram?.data ?? {};
  const rawEdges = Array.isArray(data.edges)
    ? data.edges
    : Array.isArray(data.links)
      ? data.links
      : null;

  if (!rawEdges || rawEdges.length === 0) {
    const fallback = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      fallback.push({ fromIndex: i, toIndex: i + 1, label: "", dashed: false });
    }
    return fallback;
  }

  const idToIdx = new Map();
  const labelToIdx = new Map();
  nodes.forEach((n, idx) => {
    idToIdx.set(n.id, idx);
    labelToIdx.set(n.label, idx);
  });

  const resolveRef = (ref) => {
    if (ref === undefined) return -1;
    const key = String(ref);
    if (idToIdx.has(key)) return idToIdx.get(key);
    if (labelToIdx.has(key)) return labelToIdx.get(key);
    const num = Number(ref);
    return Number.isInteger(num) && num >= 0 && num < nodes.length ? num : -1;
  };

  return rawEdges
    .map((edge) => {
      const fromIndex = resolveRef(edge.from ?? edge.source);
      const toIndex = resolveRef(edge.to ?? edge.target);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return null;
      return {
        fromIndex,
        toIndex,
        label: String(edge.label ?? ""),
        dashed: String(edge.style ?? "") === "dashed",
      };
    })
    .filter(Boolean);
}

/**
 * 日本語全角文字と半角ASCII文字の幅の差を考慮し、文字列の視覚的な文字数を概算します。
 */
function estimateVisualCharCount(text) {
  let count = 0;
  for (const ch of String(text ?? "")) {
    count += /[\u0020-\u007E]/.test(ch) ? 0.58 : 1.0;
  }
  return count;
}

/**
 * Remotion 本番（DiagramOverlay.tsx）と同一の計算式で、仮想ステージ上のノード矩形サイズを決定します。
 * リンク線の矩形境界交点計算とノード幅比率を本番と一致させるために使用します。
 */
function resolvePedigreeNodeBoxSize(node, compactMode, isDense, isVeryDense) {
  const width = compactMode
    ? isVeryDense
      ? 204
      : isDense
        ? 224
        : 284
    : isVeryDense
      ? 228
      : isDense
        ? 248
        : 340;
  const baseHeight = compactMode
    ? node.sublabel
      ? isVeryDense
        ? 82
        : 92
      : isVeryDense
        ? 66
        : 74
    : node.sublabel
      ? isVeryDense
        ? 76
        : 84
      : isVeryDense
        ? 60
        : 68;

  const textAreaWidth = compactMode ? width - 88 : width - 86;
  const labelFontSize = compactMode
    ? isVeryDense
      ? 20
      : isDense
        ? 23
        : 26
    : isVeryDense
      ? 17
      : isDense
        ? 19
        : 21;
  const sublabelFontSize = compactMode
    ? isVeryDense
      ? 16
      : 18
    : isVeryDense
      ? 14
      : 15;

  const labelCharsPerLine = Math.max(1, (textAreaWidth * 0.92) / labelFontSize);
  const labelLines = Math.max(
    1,
    Math.ceil(estimateVisualCharCount(node.label) / labelCharsPerLine)
  );

  let sublabelLines = 0;
  if (node.sublabel) {
    const sublabelCharsPerLine = Math.max(1, (textAreaWidth * 0.92) / sublabelFontSize);
    sublabelLines = Math.max(
      1,
      Math.ceil(estimateVisualCharCount(node.sublabel) / sublabelCharsPerLine)
    );
  }

  const extraLines = Math.max(0, labelLines - 1) + Math.max(0, sublabelLines - 1);
  const lineHeightStep = compactMode ? 26 : 22;

  return {
    width,
    height: baseHeight + extraLines * lineHeightStep,
  };
}

/**
 * 中心 (cx, cy)・半幅 halfW・半高 halfH の矩形から方向ベクトル (dx, dy) へ伸ばした半直線が
 * 矩形の外枠と交差する座標を算出します（リンク線が矩形内部を貫通しないように終端を境界上に留めるため）。
 */
function computeRectBoundaryPoint(cx, cy, halfW, halfH, dx, dy) {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: cx, y: cy };
  }
  const tx = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const ty = Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const t = Math.min(tx, ty);
  return {
    x: cx + dx * t,
    y: cy + dy * t,
  };
}

export function normalizeDonutSegments(diagram, activeIndices) {
  const data = diagram?.data ?? {};
  const rawList =
    Array.isArray(data.segments) && data.segments.length > 0
      ? data.segments
      : Array.isArray(data.bars) && data.bars.length > 0
        ? data.bars
        : Array.isArray(data.items)
          ? data.items
          : [];

  if (rawList.length === 0) {
    return [];
  }

  const parsed = rawList.map((raw, idx) => {
    if (typeof raw === "string") {
      return {
        label: raw,
        numericValue: 1,
        explicitDisplay: "",
        rawValueStr: "",
        unit: "%",
        color: DONUT_DEFAULT_PALETTE[idx % DONUT_DEFAULT_PALETTE.length],
        highlight: activeIndices !== null ? activeIndices.has(idx) : idx === 0,
      };
    }

    const numericValue = Math.max(0, extractNumericChartValue(raw));
    const explicitDisplay = String(raw.display_value ?? raw.displayValue ?? "").trim();
    const rawValueStr = typeof raw.value === "string" ? raw.value.trim() : "";
    const unit =
      typeof raw.unit === "string"
        ? raw.unit
        : typeof data.unit === "string"
          ? data.unit
          : "%";

    return {
      label: String(raw.label ?? `項目 ${idx + 1}`),
      numericValue,
      explicitDisplay,
      rawValueStr,
      unit,
      color:
        typeof raw.color === "string" && raw.color.trim() !== ""
          ? raw.color.trim()
          : DONUT_DEFAULT_PALETTE[idx % DONUT_DEFAULT_PALETTE.length],
      highlight:
        activeIndices !== null
          ? activeIndices.has(idx)
          : Boolean(raw.highlight ?? idx === 0),
    };
  });

  const total = parsed.reduce((sum, item) => sum + item.numericValue, 0);
  return parsed.map((item) => {
    const percent =
      total > 0
        ? (item.numericValue / total) * 100
        : 100 / Math.max(parsed.length, 1);
    const rounded = Math.round(percent * 10) / 10;
    const displayValue =
      item.explicitDisplay || item.rawValueStr || `${rounded}${item.unit}`;
    return {
      label: item.label,
      value: item.numericValue,
      percent,
      displayValue,
      color: item.color,
      highlight: item.highlight,
    };
  });
}

export function normalizeTimelineEvents(diagram) {
  const data = diagram?.data ?? {};
  const rawList =
    Array.isArray(data.events) && data.events.length > 0
      ? data.events
      : Array.isArray(data.steps) && data.steps.length > 0
        ? data.steps
        : Array.isArray(data.items)
          ? data.items
          : [];

  return rawList.map((raw, idx) => {
    if (typeof raw === "string") {
      const matched = raw.match(/^(.+?)\s*(?:：|:|\||｜| - |→)\s*(.+)$/);
      if (matched) {
        return {
          timeLabel: matched[1].trim(),
          title: matched[2].trim(),
          description: "",
        };
      }
      return {
        timeLabel: `STEP ${idx + 1}`,
        title: raw.trim(),
        description: "",
      };
    }

    return {
      timeLabel: String(
        raw.time_label ?? raw.time ?? raw.year ?? raw.period ?? `POINT ${idx + 1}`
      ).trim(),
      title: String(raw.title ?? raw.label ?? "").trim(),
      description: String(raw.description ?? raw.detail ?? "").trim(),
    };
  });
}

export function normalizeLabeledCallouts(diagram) {
  const data = diagram?.data ?? {};
  const rawList =
    Array.isArray(data.callouts) && data.callouts.length > 0
      ? data.callouts
      : Array.isArray(data.items)
        ? data.items
        : [];

  return rawList.map((raw, idx) => {
    const fallbackCoord = DEFAULT_CALLOUT_COORDS[idx % DEFAULT_CALLOUT_COORDS.length];
    if (typeof raw === "string") {
      const matched = raw.match(/^(.+?)\s*(?:：|:)\s*(.+)$/);
      return {
        label: matched ? matched[1].trim() : raw.trim(),
        detail: matched ? matched[2].trim() : "",
        x: fallbackCoord.x,
        y: fallbackCoord.y,
      };
    }

    const rawX =
      typeof raw.x === "number" && !Number.isNaN(raw.x) ? raw.x : fallbackCoord.x;
    const rawY =
      typeof raw.y === "number" && !Number.isNaN(raw.y) ? raw.y : fallbackCoord.y;
    return {
      label: String(raw.label ?? raw.title ?? `注目 ${idx + 1}`),
      detail: String(raw.detail ?? raw.description ?? ""),
      x: Math.min(92, Math.max(8, rawX)),
      y: Math.min(92, Math.max(8, rawY)),
    };
  });
}

function renderConfidenceBadge(label) {
  if (!label || !CONFIDENCE_BADGE_STYLES[label]) {
    return "";
  }
  const style = CONFIDENCE_BADGE_STYLES[label];
  return `
    <div class="diag-confidence-badge" style="background:${style.background};border-color:${style.borderColor};color:${style.textColor};">
      <span class="diag-confidence-icon">${escapeHtml(style.icon)}</span>
      <span>確度：${escapeHtml(label)}</span>
    </div>
  `;
}

function renderChartBody(diagram) {
  const activeIndices = resolveActiveIndices(diagram);
  const bars = normalizeChartBars(diagram, activeIndices);
  if (bars.length === 0) {
    return `<div class="diag-empty">グラフデータ（bars / items）が未設定です</div>`;
  }
  const maxVal = Math.max(1, ...bars.map((b) => Math.max(0, b.value)));

  return `
    <div class="diag-chart-list">
      ${bars
        .map((bar, idx) => {
          const pct = Math.max(4, Math.min(100, Math.round((Math.max(0, bar.value) / maxVal) * 100)));
          const isActive = activeIndices === null ? bar.highlight : activeIndices.has(idx);
          const dimClass = activeIndices !== null && !isActive ? "is-dimmed" : "";
          const activeClass = isActive ? "is-highlighted" : "";
          const hasUnit = bar.unit && !bar.displayValue.includes(bar.unit);
          const valLabel = hasUnit ? `${bar.displayValue}${bar.unit}` : bar.displayValue;

          return `
            <div class="diag-chart-row ${activeClass} ${dimClass}">
              <div class="diag-chart-meta">
                <span class="diag-chart-label">${escapeHtml(bar.label)}</span>
                <span class="diag-chart-value">${escapeHtml(valLabel)}</span>
              </div>
              <div class="diag-chart-track">
                <div class="diag-chart-fill" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderComparisonBody(diagram, compactMode) {
  const data = diagram?.data ?? {};
  const leftLabel = data.left_label ?? "比較対象 A";
  const rightLabel = data.right_label ?? "比較対象 B";
  const rawCenterLabel = typeof data.center_label === "string" ? data.center_label.trim() : "";
  const centerLabel = rawCenterLabel.length > 0 ? rawCenterLabel : "⇔";
  const leftItems = Array.isArray(data.left_items) ? data.left_items : [];
  const rightItems = Array.isArray(data.right_items) ? data.right_items : [];

  const activeIndices = resolveActiveIndices(diagram);
  const activeSide = resolveActiveSide(diagram);
  const isLeftActive = activeSide === "both" || activeSide === "left";
  const isRightActive = activeSide === "both" || activeSide === "right";

  const renderRows = (items, side, isSideActive) => {
    const maxRequested =
      activeIndices && activeIndices.size > 0
        ? Math.max(...Array.from(activeIndices))
        : -1;
    return items
      .map((text, idx) => {
        const isMatched =
          activeIndices === null
            ? true
            : activeIndices.has(idx) ||
              (items.length > 0 && idx === items.length - 1 && maxRequested >= items.length);
        const hasFilter = activeIndices !== null || activeSide !== "both";
        const isHl = hasFilter && isSideActive && isMatched;
        const isVisible = isSideActive && isMatched;
        const bullet = side === "left" ? "●" : "▲";
        return `
          <div class="diag-comp-item ${isHl ? "is-highlighted" : ""} ${!isVisible ? "is-dimmed" : ""}">
            <span class="diag-comp-bullet">${bullet}</span>
            <span>${escapeHtml(formatDiagramItemAsString(text))}</span>
          </div>
        `;
      })
      .join("");
  };

  return `
    <div class="diag-comparison ${compactMode ? "is-stacked" : ""}">
      <div class="diag-comp-col is-left ${!isLeftActive ? "is-dimmed" : ""}">
        <div class="diag-comp-header">${escapeHtml(leftLabel)}</div>
        <div class="diag-comp-items">${renderRows(leftItems, "left", isLeftActive)}</div>
      </div>
      <div class="diag-comp-vs">${escapeHtml(centerLabel)}</div>
      <div class="diag-comp-col is-right ${!isRightActive ? "is-dimmed" : ""}">
        <div class="diag-comp-header">${escapeHtml(rightLabel)}</div>
        <div class="diag-comp-items">${renderRows(rightItems, "right", isRightActive)}</div>
      </div>
    </div>
  `;
}

function renderFlowBody(diagram) {
  const rawNodes = Array.isArray(diagram?.data?.nodes) ? diagram.data.nodes : [];
  const nodes = rawNodes
    .map((n) => (typeof n === "string" ? n : String(n?.label ?? n?.name ?? "")))
    .filter((t) => t.trim() !== "");

  if (nodes.length === 0) {
    return `<div class="diag-empty">ステップデータ（nodes）が未設定です</div>`;
  }

  const activeIndices = resolveActiveIndices(diagram);

  return `
    <div class="diag-flow-list">
      ${nodes
        .map((text, idx) => {
          const isHl = activeIndices !== null && activeIndices.has(idx);
          const isDim = activeIndices !== null && !isHl;
          const arrow =
            idx < nodes.length - 1 ? `<div class="diag-flow-arrow">↓</div>` : "";
          return `
            <div class="diag-flow-step ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}">
              <span class="diag-flow-badge">STEP ${idx + 1}</span>
              <span class="diag-flow-text">${escapeHtml(text)}</span>
            </div>
            ${arrow}
          `;
        })
        .join("")}
    </div>
  `;
}

function renderCardsBody(diagram) {
  const rawItems = Array.isArray(diagram?.data?.items) ? diagram.data.items : [];
  const items = rawItems.map(formatDiagramItemAsString);
  if (items.length === 0) {
    return `<div class="diag-empty">カード項目（items）が未設定です</div>`;
  }

  const useNumber = diagram?.data?.style === "number";
  const activeIndices = resolveActiveIndices(diagram);

  return `
    <div class="diag-cards-list">
      ${items
        .map((text, idx) => {
          const isHl = activeIndices !== null && activeIndices.has(idx);
          const isDim = activeIndices !== null && !isHl;
          const marker = useNumber ? `${idx + 1}` : "✓";
          return `
            <div class="diag-card-item ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}">
              <span class="diag-card-marker">${escapeHtml(marker)}</span>
              <span class="diag-card-text">${escapeHtml(text)}</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderPedigreeNetworkBody(diagram, { compactMode = false, hasCitation = false } = {}) {
  const nodes = normalizePedigreeNodes(diagram);
  if (nodes.length === 0) {
    return `<div class="diag-empty">ノードデータ（nodes）が未設定です</div>`;
  }
  const edges = normalizePedigreeEdges(diagram, nodes);
  const activeIndices = resolveActiveIndices(diagram);
  const isDense = nodes.length >= 5;
  const isVeryDense = nodes.length >= 7;
  const isUltraDense = nodes.length >= 13;

  const stageWidth = compactMode ? PEDIGREE_STAGE_SHORT_WIDTH : PEDIGREE_STAGE_MAIN_WIDTH;
  const stageHeight = compactMode
    ? hasCitation
      ? PEDIGREE_STAGE_SHORT_HEIGHT_WITH_CITATION
      : PEDIGREE_STAGE_SHORT_HEIGHT
    : hasCitation
      ? PEDIGREE_STAGE_MAIN_HEIGHT_WITH_CITATION
      : PEDIGREE_STAGE_MAIN_HEIGHT;

  const edgePaddingX = 8;
  const edgePaddingY = 8;

  const nodeLayouts = nodes.map((node, idx) => {
    const boxSize = resolvePedigreeNodeBoxSize(node, compactMode, isDense, isVeryDense);
    const isHl = activeIndices !== null && activeIndices.has(idx);
    const isDim = activeIndices !== null && !isHl;
    const nodeScale = isHl ? 1.04 : 1;
    const halfW = (boxSize.width / 2) * nodeScale;
    const halfH = (boxSize.height / 2) * nodeScale;

    // ステージ端いっぱいまで活用しつつ、ノード矩形がカード枠外へはみ出さないよう仮想ステージ単位で安全クランプする
    const rawCx = (node.x / 100) * stageWidth;
    const rawCy = (node.y / 100) * stageHeight;
    const minCx = Math.min(stageWidth / 2, halfW + edgePaddingX);
    const maxCx = Math.max(stageWidth / 2, stageWidth - halfW - edgePaddingX);
    const minCy = Math.min(stageHeight / 2, halfH + edgePaddingY);
    const maxCy = Math.max(stageHeight / 2, stageHeight - halfH - edgePaddingY);
    const cx = Math.min(maxCx, Math.max(minCx, rawCx));
    const cy = Math.min(maxCy, Math.max(minCy, rawCy));

    return {
      node,
      idx,
      boxSize,
      isHl,
      isDim,
      cx,
      cy,
      halfW,
      halfH,
    };
  });

  const edgeGeometries = edges.map((edge) => {
    const fromLayout = nodeLayouts[edge.fromIndex];
    const toLayout = nodeLayouts[edge.toIndex];
    const dx = toLayout.cx - fromLayout.cx;
    const dy = toLayout.cy - fromLayout.cy;
    const start = computeRectBoundaryPoint(
      fromLayout.cx,
      fromLayout.cy,
      fromLayout.halfW,
      fromLayout.halfH,
      dx,
      dy
    );
    const end = computeRectBoundaryPoint(
      toLayout.cx,
      toLayout.cy,
      toLayout.halfW,
      toLayout.halfH,
      -dx,
      -dy
    );
    const hasVisibleSpan = (end.x - start.x) * dx + (end.y - start.y) * dy > 0;
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;

    // 片方のノードのみがハイライト対象のときに無関係な隣接リンクまで強調される誤誘導を防ぐため、
    // 両端のノードがいずれも activeIndices に含まれる場合のみリンクを強調状態とする
    const isEdgeConnectedToActive =
      activeIndices === null
        ? false
        : activeIndices.has(edge.fromIndex) && activeIndices.has(edge.toIndex);

    return {
      edge,
      start,
      end,
      midX,
      midY,
      hasVisibleSpan,
      isEdgeConnectedToActive,
    };
  });

  const edgesSvg = edgeGeometries
    .map(({ edge, start, end, hasVisibleSpan, isEdgeConnectedToActive }) => {
      if (!hasVisibleSpan) {
        return "";
      }
      const edgeOpacity =
        activeIndices === null ? 0.85 : isEdgeConnectedToActive ? 1.0 : 0.25;
      const strokeColor = isEdgeConnectedToActive ? "#FBBF24" : "#60A5FA";
      const strokeWidth = isEdgeConnectedToActive ? 4.5 : 3;
      const terminalRadius = isEdgeConnectedToActive ? 5.5 : 4;
      return `
        <g opacity="${edgeOpacity}">
          <line
            x1="${start.x.toFixed(1)}" y1="${start.y.toFixed(1)}"
            x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}"
            stroke="${strokeColor}"
            stroke-width="${strokeWidth}"
            stroke-linecap="round"
            ${edge.dashed ? 'stroke-dasharray="10 7"' : ""}
          />
          <circle
            cx="${start.x.toFixed(1)}" cy="${start.y.toFixed(1)}"
            r="${terminalRadius}"
            fill="${strokeColor}"
            stroke="#090E1C"
            stroke-width="1.5"
          />
          <circle
            cx="${end.x.toFixed(1)}" cy="${end.y.toFixed(1)}"
            r="${terminalRadius}"
            fill="${strokeColor}"
            stroke="#090E1C"
            stroke-width="1.5"
          />
        </g>
      `;
    })
    .join("");

  const edgeLabelsHtml = edgeGeometries
    .map(({ edge, midX, midY, hasVisibleSpan, isEdgeConnectedToActive }) => {
      if (!edge.label || !hasVisibleSpan) {
        return "";
      }
      const isEdgeActive = activeIndices === null ? true : isEdgeConnectedToActive;
      const leftPct = (midX / stageWidth) * 100;
      const topPct = (midY / stageHeight) * 100;
      return `
        <div
          class="diag-pedigree-edge-label ${isEdgeActive ? "is-active" : "is-dimmed"}"
          style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%;"
        >
          ${escapeHtml(edge.label)}
        </div>
      `;
    })
    .join("");

  const nodesHtml = nodeLayouts
    .map(({ node, idx, boxSize, isHl, isDim, cx, cy }) => {
      const leftPct = (cx / stageWidth) * 100;
      const topPct = (cy / stageHeight) * 100;
      const widthPct = (boxSize.width / stageWidth) * 100;
      const borderColor = isHl
        ? "#FBBF24"
        : activeIndices === null
          ? `${node.color}99`
          : `${node.color}40`;
      return `
        <div
          class="diag-pedigree-node ${isHl ? "is-highlighted" : ""} ${isDim ? "is-node-dimmed" : ""}"
          style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;border-color:${borderColor};"
        >
          <div class="diag-pedigree-badge" style="background:${node.color};">${idx + 1}</div>
          <div class="diag-pedigree-text">
            <div class="diag-pedigree-label">${escapeHtml(node.label)}</div>
            ${node.sublabel ? `<div class="diag-pedigree-sub">${escapeHtml(node.sublabel)}</div>` : ""}
          </div>
        </div>
      `;
    })
    .join("");

  const densityClasses = [
    isDense ? "is-dense" : "",
    isVeryDense ? "is-very-dense" : "",
    isUltraDense ? "is-ultra-dense" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <div class="diag-pedigree-canvas ${densityClasses}">
      <svg class="diag-pedigree-svg" viewBox="0 0 ${stageWidth} ${stageHeight}" preserveAspectRatio="none">
        ${edgesSvg}
      </svg>
      ${nodesHtml}
      ${edgeLabelsHtml}
    </div>
  `;
}

function renderDonutChartBody(diagram) {
  const activeIndices = resolveActiveIndices(diagram);
  const segments = normalizeDonutSegments(diagram, activeIndices);
  if (segments.length === 0) {
    return `<div class="diag-empty">セグメント（segments）が未設定です</div>`;
  }

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  const arcsSvg = segments
    .map((seg, idx) => {
      const dashLen = (seg.percent / 100) * circumference;
      const isHl = activeIndices !== null ? activeIndices.has(idx) : seg.highlight;
      const opacity = activeIndices === null ? 1 : isHl ? 1 : 0.35;
      const strokeWidth = isHl ? 14 : 11;
      const circle = `
        <circle
          cx="50" cy="50" r="${radius}"
          fill="transparent"
          stroke="${escapeHtml(seg.color)}"
          stroke-width="${strokeWidth}"
          stroke-dasharray="${dashLen} ${circumference}"
          stroke-dashoffset="${-offsetAcc}"
          opacity="${opacity}"
        />
      `;
      offsetAcc += dashLen;
      return circle;
    })
    .join("");

  const centerLabel = diagram?.data?.center_label ?? "";

  return `
    <div class="diag-donut-wrap">
      <div class="diag-donut-ring">
        <svg viewBox="0 0 100 100" class="diag-donut-svg">
          <g transform="rotate(-90 50 50)">
            ${arcsSvg}
          </g>
        </svg>
        ${
          centerLabel
            ? `<div class="diag-donut-center">${escapeHtml(centerLabel)}</div>`
            : ""
        }
      </div>
      <div class="diag-donut-legend">
        ${segments
          .map((seg, idx) => {
            const isHl = activeIndices !== null ? activeIndices.has(idx) : seg.highlight;
            const isDim = activeIndices !== null && !isHl;
            return `
              <div class="diag-donut-item ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}">
                <span class="diag-donut-dot" style="background:${escapeHtml(seg.color)};"></span>
                <span class="diag-donut-name">${escapeHtml(seg.label)}</span>
                <span class="diag-donut-val">${escapeHtml(seg.displayValue)}</span>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderTimelineBody(diagram) {
  const events = normalizeTimelineEvents(diagram);
  if (events.length === 0) {
    return `<div class="diag-empty">年表イベント（events）が未設定です</div>`;
  }
  const activeIndices = resolveActiveIndices(diagram);

  return `
    <div class="diag-timeline-list">
      ${events
        .map((ev, idx) => {
          const isHl = activeIndices !== null && activeIndices.has(idx);
          const isDim = activeIndices !== null && !isHl;
          return `
            <div class="diag-timeline-row ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}">
              <div class="diag-timeline-dot"></div>
              <div class="diag-timeline-card">
                <div class="diag-timeline-time">${escapeHtml(ev.timeLabel)}</div>
                <div class="diag-timeline-title">${escapeHtml(ev.title)}</div>
                ${ev.description ? `<div class="diag-timeline-desc">${escapeHtml(ev.description)}</div>` : ""}
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderLabeledVisualBody(diagram, fallbackSlideImage) {
  const callouts = normalizeLabeledCallouts(diagram);
  const imagePath = String(diagram?.data?.image_path || fallbackSlideImage || "").trim();
  const activeIndices = resolveActiveIndices(diagram);

  const pinsHtml = callouts
    .map((c, idx) => {
      const isHl = activeIndices !== null && activeIndices.has(idx);
      const isDim = activeIndices !== null && !isHl;
      return `
        <div
          class="diag-lv-pin ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}"
          style="left:${c.x}%;top:${c.y}%;"
        >
          <span class="diag-lv-pin-num">${idx + 1}</span>
        </div>
      `;
    })
    .join("");

  const legendHtml = callouts
    .map((c, idx) => {
      const isHl = activeIndices !== null && activeIndices.has(idx);
      const isDim = activeIndices !== null && !isHl;
      return `
        <div class="diag-lv-item ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}">
          <span class="diag-lv-badge">${idx + 1}</span>
          <div>
            <div class="diag-lv-label">${escapeHtml(c.label)}</div>
            ${c.detail ? `<div class="diag-lv-detail">${escapeHtml(c.detail)}</div>` : ""}
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="diag-lv-wrap">
      <div class="diag-lv-image-box">
        ${
          imagePath
            ? `<img class="diag-lv-img is-hidden" data-asset-path="${escapeHtml(imagePath)}" data-asset-category="image" alt="" />`
            : ""
        }
        <div class="diag-lv-placeholder" data-asset-fallback-for="${escapeHtml(imagePath)}">
          <span>${imagePath ? escapeHtml(imagePath) : "ベース画像未指定"}</span>
        </div>
        ${pinsHtml}
      </div>
      <div class="diag-lv-legend">
        ${legendHtml || `<div class="diag-empty">注釈ピン（callouts）が未設定です</div>`}
      </div>
    </div>
  `;
}

/**
 * 図解コンテナ全体の HTML を生成します。
 * type === "none" または未定義の場合は空文字を返します。
 */
export function renderDiagramHtml(
  diagram,
  { citationText = "", compactMode = false, fallbackSlideImage = "" } = {}
) {
  if (!diagram || !diagram.type || diagram.type === "none") {
    return "";
  }

  let bodyHtml = "";
  switch (diagram.type) {
    case "chart":
      bodyHtml = renderChartBody(diagram);
      break;
    case "comparison":
      bodyHtml = renderComparisonBody(diagram, compactMode);
      break;
    case "flow":
      bodyHtml = renderFlowBody(diagram);
      break;
    case "cards":
      bodyHtml = renderCardsBody(diagram);
      break;
    case "pedigree_network":
      bodyHtml = renderPedigreeNetworkBody(diagram, {
        compactMode,
        hasCitation: Boolean(citationText && String(citationText).trim() !== ""),
      });
      break;
    case "donut_chart":
      bodyHtml = renderDonutChartBody(diagram);
      break;
    case "timeline":
      bodyHtml = renderTimelineBody(diagram);
      break;
    case "labeled_visual":
      bodyHtml = renderLabeledVisualBody(diagram, fallbackSlideImage);
      break;
    default:
      bodyHtml = `<div class="diag-empty">未対応の図解タイプ: ${escapeHtml(diagram.type)}</div>`;
  }

  const isPedigree = diagram.type === "pedigree_network";
  return `
    <div class="diag-overlay-card ${compactMode ? "is-compact" : ""} ${isPedigree ? "is-pedigree" : ""}">
      <div class="diag-header">
        <div class="diag-title">${escapeHtml(diagram.title || "図解")}</div>
        ${renderConfidenceBadge(diagram.confidence_label)}
      </div>
      <div class="diag-body">
        ${bodyHtml}
      </div>
      ${
        citationText
          ? `<div class="diag-citation">出典：${escapeHtml(citationText)}</div>`
          : ""
      }
    </div>
  `;
}
