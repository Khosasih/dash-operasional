<script setup lang="ts">
import { computed } from "vue";
import { Check, X } from "lucide-vue-next";
import BaseCard from "./BaseCard.vue";
import { OVERALL_SLA_TARGET } from "../constants/dashboard";

const props = withDefaults(
  defineProps<{
    value: number;
    noCard?: boolean;
  }>(),
  {
    noCard: false,
  },
);

const series = computed(() => [props.value]);
const target = computed(() => (props.noCard ? OVERALL_SLA_TARGET : 98));
const targetAchieved = computed(() => props.value >= target.value);

const chartOptions = computed(() => ({
  chart: {
    type: "radialBar",
    sparkline: {
      enabled: true,
    },
  },
  plotOptions: {
    radialBar: {
      startAngle: -120,
      endAngle: 120,
      hollow: {
        size: "72%",
      },
      track: {
        background: "rgba(6, 43, 91, 0.05)",
        strokeWidth: "95%",
      },
      dataLabels: {
        name: {
          show: true,
          color: "#64748B",
          fontSize: "9px",
          fontWeight: 600,
          offsetY: 16,
        },
        value: {
          offsetY: -15,
          fontSize: "28px",
          fontWeight: 800,
          color: "#062B5B",
          formatter: (val: number) => `${val.toFixed(2)}%`,
        },
      },
    },
  },
  fill: {
    type: "solid",
    colors: [targetAchieved.value ? "#22A447" : "#DC2626"],
  },
  stroke: {
    lineCap: "round",
  },
  labels: ["Overall SLA\nThis Month"],
}));
</script>

<template>
  <template v-if="noCard">
    <div class="gauge-container">
      <div class="chart-wrapper">
        <apexchart type="radialBar" height="145" :options="chartOptions" :series="series" />
      </div>

      <div class="target-row">
        <span class="check-box" :class="{ 'below-target': !targetAchieved }">
          <Check v-if="targetAchieved" class="check-icon" />
          <X v-else class="check-icon" />
        </span>
        <span class="target-lbl">Target &ge; {{ target.toFixed(2) }}%</span>
      </div>
    </div>
  </template>
  <BaseCard
    v-else
    title="Overall Highlight"
    subtitle="Monthly aggregated service level agreement score"
  >
    <div class="gauge-container">
      <div class="chart-wrapper">
        <apexchart type="radialBar" height="190" :options="chartOptions" :series="series" />
      </div>

      <div class="target-row-default">
        <span class="target-lbl">Target: &ge; {{ target.toFixed(2) }}%</span>
        <span class="status-badge" :class="targetAchieved ? 'good' : 'critical'">
          {{ targetAchieved ? "Good" : "Below Target" }}
        </span>
      </div>
    </div>
  </BaseCard>
</template>

<style scoped>
.gauge-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  container-type: inline-size;
}

.chart-wrapper {
  margin-top: -5px;
}

.target-row {
  margin-top: -12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: clamp(4px, 2cqi, 6px);
  width: 100%;
  max-width: 100%;
}

.target-row-default {
  margin-top: -5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-xs);
  width: 100%;
  max-width: 100%;
}

.target-lbl {
  min-width: 0;
  max-width: 100%;
  font-size: clamp(9px, 3cqi, 10.5px);
  font-weight: 700;
  color: var(--text-secondary);
  line-height: 1.25;
  text-align: center;
  overflow-wrap: normal;
}

.check-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  background-color: var(--color-good);
  border-radius: 50%;
  color: #ffffff;
}

.check-box.below-target {
  background-color: var(--color-critical);
}

.check-icon {
  width: 9px;
  height: 9px;
  stroke-width: 4;
}
</style>
