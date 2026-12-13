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

const PEDIGREE_GROUP_COLORS = ["#38BDF8", "#F59E0B", "#EC4899", "#34D399", "#A78BFA"];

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

function computeDefaultPedigreePositions(count) {
  const positions = [];
  for (let i = 0; i < count; i++) {
    if (count === 1) {
      positions.push({ x: 50, y: 50 });
    } else if (count === 2) {
      positions.push({ x: i === 0 ? 28 : 72, y: 50 });
    } else if (count <= 4) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      positions.push({ x: col === 0 ? 28 : 72, y: row === 0 ? 30 : 72 });
    } else {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      positions.push({
        x: Math.round(50 + Math.cos(angle) * 32),
        y: Math.round(50 + Math.sin(angle) * 28),
      });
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
  const groupColorMap = new Map();

  return rawList.map((raw, idx) => {
    const fallbackPos = defaults[idx] ?? { x: 50, y: 50 };
    if (typeof raw === "string") {
      return {
        id: String(idx),
        label: raw,
        sublabel: "",
        x: fallbackPos.x,
        y: fallbackPos.y,
        color: PEDIGREE_GROUP_COLORS[idx % PEDIGREE_GROUP_COLORS.length],
      };
    }

    const group = String(raw.group ?? "");
    let color = PEDIGREE_GROUP_COLORS[idx % PEDIGREE_GROUP_COLORS.length];
    if (group) {
      if (!groupColorMap.has(group)) {
        groupColorMap.set(
          group,
          PEDIGREE_GROUP_COLORS[groupColorMap.size % PEDIGREE_GROUP_COLORS.length]
        );
      }
      color = groupColorMap.get(group);
    }

    const x =
      typeof raw.x === "number" && !Number.isNaN(raw.x)
        ? Math.min(86, Math.max(14, raw.x))
        : fallbackPos.x;
    const y =
      typeof raw.y === "number" && !Number.isNaN(raw.y)
        ? Math.min(82, Math.max(18, raw.y))
        : fallbackPos.y;

    return {
      id:
        raw.id !== undefined && String(raw.id).trim() !== ""
          ? String(raw.id)
          : String(idx),
      label: String(raw.label ?? raw.name ?? `ノード ${idx + 1}`),
      sublabel: String(raw.sublabel ?? raw.role ?? ""),
      x,
      y,
      color,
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
      if (fromIndex < 0 || toIndex < 0) return null;
      return {
        fromIndex,
        toIndex,
        label: String(edge.label ?? ""),
        dashed: String(edge.style ?? "") === "dashed",
      };
    })
    .filter(Boolean);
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

function renderPedigreeNetworkBody(diagram) {
  const nodes = normalizePedigreeNodes(diagram);
  if (nodes.length === 0) {
    return `<div class="diag-empty">ノードデータ（nodes）が未設定です</div>`;
  }
  const edges = normalizePedigreeEdges(diagram, nodes);
  const activeIndices = resolveActiveIndices(diagram);

  const edgesSvg = edges
    .map((edge) => {
      const from = nodes[edge.fromIndex];
      const to = nodes[edge.toIndex];
      const isActive =
        activeIndices === null ||
        activeIndices.has(edge.fromIndex) ||
        activeIndices.has(edge.toIndex);
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      return `
        <line
          x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}"
          stroke="${isActive ? "#38BDF8" : "rgba(148,163,184,0.35)"}"
          stroke-width="0.9"
          ${edge.dashed ? 'stroke-dasharray="2.5 2"' : ""}
        />
        ${
          edge.label
            ? `<text x="${midX}" y="${midY - 1.5}" text-anchor="middle" fill="#FEF08A" font-size="3.4" font-weight="700">${escapeHtml(edge.label)}</text>`
            : ""
        }
      `;
    })
    .join("");

  const nodesHtml = nodes
    .map((node, idx) => {
      const isHl = activeIndices !== null && activeIndices.has(idx);
      const isDim = activeIndices !== null && !isHl;
      return `
        <div
          class="diag-pedigree-node ${isHl ? "is-highlighted" : ""} ${isDim ? "is-dimmed" : ""}"
          style="left:${node.x}%;top:${node.y}%;border-color:${node.color};"
        >
          <div class="diag-pedigree-label">${escapeHtml(node.label)}</div>
          ${node.sublabel ? `<div class="diag-pedigree-sub">${escapeHtml(node.sublabel)}</div>` : ""}
        </div>
      `;
    })
    .join("");

  return `
    <div class="diag-pedigree-canvas">
      <svg class="diag-pedigree-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        ${edgesSvg}
      </svg>
      ${nodesHtml}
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
      bodyHtml = renderPedigreeNetworkBody(diagram);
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

  return `
    <div class="diag-overlay-card ${compactMode ? "is-compact" : ""}">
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
