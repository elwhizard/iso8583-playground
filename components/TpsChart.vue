<template>
  <div class="card">
    <h3 class="section-title">
      TPS Over Time
      <span v-if="peakTps != null" class="meta">Peak: {{ peakTps }}</span>
      <span v-if="data.length > maxPoints" class="meta">({{ data.length }}s, grouped)</span>
    </h3>
    <div ref="chartRef" class="chart-wrap">
      <svg :viewBox="`0 0 ${svgW} ${svgH}`" preserveAspectRatio="none" class="chart-svg">
        <polygon :points="areaPoints" class="area" />
        <polyline :points="linePoints" fill="none" class="line" stroke-width="2" vector-effect="non-scaling-stroke" />
        <line
          v-if="tooltip && points[tooltip.index]"
          :x1="points[tooltip.index].x"
          :y1="padT"
          :x2="points[tooltip.index].x"
          :y2="svgH - padB"
          class="cursor"
          stroke-dasharray="4 2"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
        <rect
          :x="padL"
          :y="padT"
          :width="chartW"
          :height="chartH"
          fill="transparent"
          @mousemove="handleChartHover"
          @mouseleave="tooltip = null"
        />
      </svg>
      <div
        v-if="tooltip"
        class="tooltip"
        :style="{ left: tooltip.x + 'px', top: tooltip.y + 'px' }"
      >
        {{ tooltip.text }}
      </div>
      <div class="axis">
        <span>0s</span>
        <span>{{ data.length }}s</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

const props = defineProps<{
  data: number[];
  peakTps?: number;
}>();

const tooltip = ref<{ text: string; x: number; y: number; index: number } | null>(null);
const chartRef = ref<HTMLDivElement | null>(null);

const maxPoints = 120;
const svgW = 800;
const svgH = 112;
const padL = 0;
const padR = 0;
const padT = 4;
const padB = 4;
const chartW = svgW - padL - padR;
const chartH = svgH - padT - padB;

const plotData = computed(() => {
  if (props.data.length <= maxPoints) {
    return props.data.map((val, i) => ({ value: val, label: `${i + 1}s: ${val} TPS` }));
  }
  const groupSize = Math.ceil(props.data.length / maxPoints);
  const grouped: { value: number; label: string }[] = [];
  for (let i = 0; i < props.data.length; i += groupSize) {
    const slice = props.data.slice(i, i + groupSize);
    const avg = Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
    const from = i + 1;
    const to = Math.min(i + groupSize, props.data.length);
    grouped.push({ value: avg, label: `${from}-${to}s: avg ${avg} TPS` });
  }
  return grouped;
});

const points = computed(() => {
  const yMax = plotData.value.reduce((max, d) => Math.max(max, d.value), 1);
  return plotData.value.map((d, i) => {
    const x =
      padL +
      (plotData.value.length === 1
        ? chartW / 2
        : (i / (plotData.value.length - 1)) * chartW);
    const y = padT + chartH - (d.value / yMax) * chartH;
    return { x, y, ...d };
  });
});

const linePoints = computed(() => points.value.map((p) => `${p.x},${p.y}`).join(" "));
const areaPoints = computed(
  () => `${padL},${svgH - padB} ${linePoints.value} ${padL + chartW},${svgH - padB}`,
);

function handleChartHover(e: MouseEvent) {
  const target = e.currentTarget as SVGRectElement;
  const svg = target.ownerSVGElement;
  const parent = chartRef.value;
  if (!svg || !parent) return;
  const svgRect = svg.getBoundingClientRect();
  const parentRect = parent.getBoundingClientRect();
  const scaleX = svgRect.width / svgW;
  const svgX = (e.clientX - svgRect.left) / scaleX;
  const ratio = Math.max(0, Math.min(1, (svgX - padL) / chartW));
  const idx = points.value.length === 1 ? 0 : Math.round(ratio * (points.value.length - 1));
  const clamped = Math.max(0, Math.min(points.value.length - 1, idx));
  const p = points.value[clamped];
  const scaleY = svgRect.height / svgH;
  tooltip.value = {
    text: p.label,
    x: svgRect.left - parentRect.left + p.x * scaleX,
    y: svgRect.top - parentRect.top + p.y * scaleY - 4,
    index: clamped,
  };
}
</script>

<style scoped>
.card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 1rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.75rem;
}

.meta {
  margin-left: 0.5rem;
  font-size: 0.78125rem;
  font-weight: 400;
  opacity: 0.5;
}

.chart-wrap {
  position: relative;
}

.chart-svg {
  width: 100%;
  height: 7rem;
}

.area {
  fill: color-mix(in srgb, var(--p-cyan-500) 20%, transparent);
}

.line {
  stroke: var(--p-cyan-500);
}

.cursor {
  stroke: var(--p-content-border-color);
}

.tooltip {
  position: absolute;
  z-index: 10;
  padding: 0.25rem 0.5rem;
  font-size: 0.78125rem;
  font-family: ui-monospace, SFMono-Regular, monospace;
  background: var(--p-text-color);
  color: var(--p-content-background);
  border-radius: 4px;
  pointer-events: none;
  white-space: nowrap;
  transform: translate(-50%, -100%);
}

.axis {
  display: flex;
  justify-content: space-between;
  font-size: 0.78125rem;
  opacity: 0.5;
  margin-top: 0.25rem;
}
</style>
