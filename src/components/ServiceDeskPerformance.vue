<script setup lang="ts">
import BaseCard from './BaseCard.vue'
import type { ServiceDesk } from '../types/dashboard'

defineProps<{
  data: ServiceDesk
}>()
</script>

<template>
  <BaseCard title="Service Desk Performance" subtitle="(This Month)">
    <div class="perf-body">
      <div class="metrics-grid">
        <!-- Actual SLA Hours -->
        <div class="perf-cell">
          <span class="cell-val">
            {{ data.avgResolutionTime.toFixed(1) }} <span class="cell-unit">HRS</span>
          </span>
          <span class="cell-lbl">Actual SLA</span>
          <span class="cell-target">(Target &lt; {{ data.TargetHrs ?? 4 }} Hrs)</span>
        </div>

        <!-- SLA Compliance -->
        <div class="perf-cell">
          <span class="cell-val">{{ data.firstCallResolution }}%</span>
          <span class="cell-lbl">Actual SLA</span>
          <span class="cell-target">(Target &gt; {{ data.TargetSLA ?? 80 }}%)</span>
        </div>
      </div>
    </div>
  </BaseCard>
</template>


<style scoped>
.perf-body {
  height: 100%;
  min-width: 0;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  background-color: var(--color-border);
  gap: 1px;
  border-radius: var(--radius-sm);
  overflow: hidden;
  min-width: 0;
}

.perf-cell {
  background-color: #ffffff;
  min-width: 0;
  padding: 8px clamp(6px, 2.5cqi, 10px);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  justify-content: center;
  min-height: 56px;
}

.cell-val {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  flex-wrap: wrap;
  max-width: 100%;
  font-size: clamp(24px, 9cqi, 36px);
  font-weight: 800;
  color: var(--color-navy);
  line-height: 1.1;
}

.cell-val.critical-text {
  color: var(--color-critical);
}

.cell-unit {
  font-size: clamp(10px, 3cqi, 12px);
  font-weight: 700;
  color: var(--text-secondary);
}

.cell-lbl {
  font-size: clamp(10px, 3cqi, 12px);
  font-weight: 700;
  color: var(--text-primary);
  margin-top: 3px;
  line-height: 1.1;
}

.cell-target {
  font-size: clamp(10px, 3cqi, 12px);
  color: var(--text-secondary);
  margin-top: 1px;
  overflow-wrap: anywhere;
}
</style>
