<script setup lang="ts">
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import BaseCard from "./BaseCard.vue";
import { ArrowDown, ArrowUp, Building2, Server } from "lucide-vue-next";
import type { UtilizationMetric } from "../types/dashboard";

defineProps<{
  data: UtilizationMetric[];
}>();

// Helper to determine progress bar and value color
// 0 - 59%: green ('good')
// 60 - 79%: yellow ('warning')
// 80 - 100%: red ('critical')
const getStorageColorClass = (val: number) => {
  if (val >= 90) return "critical";
  if (val >= 70) return "warning";
  return "good";
};

// Sparkline configuration
const getSparkOptions = (color: string | string[]) => ({
  chart: {
    type: "line",
    sparkline: { enabled: true },
    animations: { enabled: false },
  },
  stroke: {
    curve: "smooth",
    width: 1.5,
  },
  colors: Array.isArray(color) ? color : [color],
  tooltip: { enabled: false },
});

const getLocationIcon = (location: string) => {
  if (location.toLowerCase().includes("pluit")) return Server;
  return Building2;
};

const formatVal = (val: number | string | null | undefined): string => {
  if (val == null || val === "") return "0.00";
  const num = Number(val);
  if (isNaN(num)) return "0.00";
  return num.toFixed(2);
};

const formatIspVal = (val: number | null | undefined): string =>
  val == null ? "—" : `${formatVal(val)}%`;

const getWanValueColorClass = (val: number | null | undefined): string => {
  if (val == null || !Number.isFinite(val)) return "";
  if (val >= 85) return "critical";
  if (val >= 70) return "warning";
  return "good";
};
</script>

<template>
  <BaseCard title="Infrastructure Utilization Summary" subtitle="">
    <div class="table-wrapper">
      <DataTable :value="data" responsiveLayout="scroll" class="p-datatable-sm custom-util-table">
        <!-- Location -->
        <Column field="location" header="Location" style="width: 120px">
          <template #body="{ data }">
            <div class="location-cell">
              <component :is="getLocationIcon(data.location)" class="loc-icon" />
              <span class="location-txt">{{ data.location }}</span>
            </div>
          </template>
        </Column>

        <!-- CPU (Avg / Peak) -->
        <Column header="CPU (Avg / Peak)">
          <template #body="{ data }">
            <div class="spark-cell">
              <div class="metric-vals">
                <span class="avg">{{ formatVal(data.cpuAvg) }}%</span>
                <span class="slash">/</span>
                <span class="peak">{{ formatVal(data.cpuPeak) }}%</span>
              </div>
              <div class="sparkline-wrapper">
                <apexchart
                  type="line"
                  height="12"
                  width="70"
                  :options="getSparkOptions('#2563EB')"
                  :series="[{ name: 'CPU', data: data.cpuSparkline }]"
                />
              </div>
            </div>
          </template>
        </Column>

        <!-- Memory (Avg / Peak) -->
        <Column header="Memory (Avg / Peak)">
          <template #body="{ data }">
            <div class="spark-cell">
              <div class="metric-vals">
                <span class="avg">{{ formatVal(data.memAvg) }}%</span>
                <span class="slash">/</span>
                <span class="peak">{{ formatVal(data.memPeak) }}%</span>
              </div>
              <div class="sparkline-wrapper">
                <apexchart
                  type="line"
                  height="12"
                  width="70"
                  :options="getSparkOptions('#6D3DB5')"
                  :series="[{ name: 'Memory', data: data.memSparkline }]"
                />
              </div>
            </div>
          </template>
        </Column>

        <!-- Storage Used -->
        <Column header="Storage Used" style="min-width: 120px">
          <template #body="{ data }">
            <div class="storage-cell">
              <div class="pct-row">
                <span class="pct-val" :class="getStorageColorClass(data.storageUsed)"
                  >{{ formatVal(data.storageUsed) }}%</span
                >
              </div>
              <div class="bar-track">
                <div
                  class="bar-fill"
                  :class="getStorageColorClass(data.storageUsed)"
                  :style="{ width: `${data.storageUsed}%` }"
                ></div>
              </div>
            </div>
          </template>
        </Column>

        <!-- ISP -->
        <Column header="WAN (AVG IN/OUT)" style="min-width: 150px">
          <template #body="{ data }">
            <div class="isp-cell">
              <div class="isp-entry">
                <div class="isp-heading">
                  <span class="isp-name">Primary</span>
                  <span class="isp-value-wrap">
                    <span
                      class="isp-value"
                      :class="getWanValueColorClass(data.ispUtilization?.linknet.value)"
                    >
                      {{ formatIspVal(data.ispUtilization?.linknet.value) }}
                    </span>
                    <ArrowDown
                      v-if="data.ispUtilization?.linknet.higherAverageDirection === 'in'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.linknet.value)"
                      class="isp-direction isp-direction-down"
                      title="In Avg % is higher"
                    />
                    <ArrowUp
                      v-else-if="data.ispUtilization?.linknet.higherAverageDirection === 'out'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.linknet.value)"
                      class="isp-direction isp-direction-up"
                      title="Out Avg % is higher"
                    />
                  </span>
                </div>
                <div class="isp-sparkline">
                  <apexchart
                    type="line"
                    height="12"
                    width="70"
                    :options="getSparkOptions('#2563EB')"
                    :series="[
                      {
                        name: 'Linknet',
                        data: data.ispUtilization?.linknet.sparkline || [],
                      },
                    ]"
                  />
                </div>
              </div>
              <div class="isp-entry">
                <div class="isp-heading">
                  <span class="isp-name">Secondary</span>
                  <span class="isp-value-wrap">
                    <span
                      class="isp-value"
                      :class="getWanValueColorClass(data.ispUtilization?.iforte.value)"
                    >
                      {{ formatIspVal(data.ispUtilization?.iforte.value) }}
                    </span>
                    <ArrowDown
                      v-if="data.ispUtilization?.iforte.higherAverageDirection === 'in'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.iforte.value)"
                      class="isp-direction isp-direction-down"
                      title="In Avg % is higher"
                    />
                    <ArrowUp
                      v-else-if="data.ispUtilization?.iforte.higherAverageDirection === 'out'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.iforte.value)"
                      class="isp-direction isp-direction-up"
                      title="Out Avg % is higher"
                    />
                  </span>
                </div>
                <div class="isp-sparkline">
                  <apexchart
                    type="line"
                    height="12"
                    width="70"
                    :options="getSparkOptions('#0F8B8D')"
                    :series="[
                      {
                        name: 'iForte',
                        data: data.ispUtilization?.iforte.sparkline || [],
                      },
                    ]"
                  />
                </div>
              </div>
            </div>
          </template>
        </Column>

        <!-- WAN Utilization (Avg) -->
        <!-- <Column header="WAN Utilization (Avg)">
          <template #body="{ data }">
            <div class="spark-cell">
              <div class="metric-vals">
                <span class="avg">{{ formatVal(data.wanAvg) }}%</span>
              </div>
              <div class="sparkline-wrapper">
                <apexchart
                  type="line"
                  height="12"
                  width="70"
                  :options="getSparkOptions('#0F8B8D')"
                  :series="[{ name: 'WAN', data: data.wanSparkline }]"
                />
              </div>
            </div>
          </template>
        </Column> -->

        <!-- Monthly ISP maximum by direction -->
        <Column header="WAN (MAX IN/OUT)" style="min-width: 150px">
          <template #body="{ data }">
            <div class="isp-cell">
              <div class="isp-entry">
                <div class="isp-heading">
                  <span class="isp-name">Primary</span>
                  <span class="isp-value-wrap">
                    <span
                      class="isp-value"
                      :class="getWanValueColorClass(data.ispUtilization?.linknet.peakValue)"
                    >
                      {{ formatIspVal(data.ispUtilization?.linknet.peakValue) }}
                    </span>
                    <ArrowDown
                      v-if="data.ispUtilization?.linknet.higherMaximumDirection === 'in'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.linknet.peakValue)"
                      class="isp-direction isp-direction-down"
                      title="In Max % is higher"
                    />
                    <ArrowUp
                      v-else-if="data.ispUtilization?.linknet.higherMaximumDirection === 'out'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.linknet.peakValue)"
                      class="isp-direction isp-direction-up"
                      title="Out Max % is higher"
                    />
                  </span>
                </div>
                <div class="isp-sparkline">
                  <apexchart
                    type="line"
                    height="12"
                    width="70"
                    :options="getSparkOptions('#2563EB')"
                    :series="[
                      {
                        name: 'Linknet Peak',
                        data: data.ispUtilization?.linknet.sparkline || [],
                      },
                    ]"
                  />
                </div>
              </div>
              <div class="isp-entry">
                <div class="isp-heading">
                  <span class="isp-name">Secondary</span>
                  <span class="isp-value-wrap">
                    <span
                      class="isp-value"
                      :class="getWanValueColorClass(data.ispUtilization?.iforte.peakValue)"
                    >
                      {{ formatIspVal(data.ispUtilization?.iforte.peakValue) }}
                    </span>
                    <ArrowDown
                      v-if="data.ispUtilization?.iforte.higherMaximumDirection === 'in'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.iforte.peakValue)"
                      class="isp-direction isp-direction-down"
                      title="In Max % is higher"
                    />
                    <ArrowUp
                      v-else-if="data.ispUtilization?.iforte.higherMaximumDirection === 'out'"
                      :size="14"
                      :class="getWanValueColorClass(data.ispUtilization?.iforte.peakValue)"
                      class="isp-direction isp-direction-up"
                      title="Out Max % is higher"
                    />
                  </span>
                </div>
                <div class="isp-sparkline">
                  <apexchart
                    type="line"
                    height="12"
                    width="70"
                    :options="getSparkOptions('#0F8B8D')"
                    :series="[
                      {
                        name: 'iForte Peak',
                        data: data.ispUtilization?.iforte.sparkline || [],
                      },
                    ]"
                  />
                </div>
              </div>
            </div>
          </template>
        </Column>

        <!-- Status -->
        <!-- <Column header="Status" style="width: 100px">
          <template #body="{ data }">
            <span class="status-cell">
              <span class="status-dot" :class="data.status.toLowerCase()"></span>
              <span class="status-txt">{{ data.status }}</span>
            </span>
          </template>
        </Column> -->
      </DataTable>
    </div>
  </BaseCard>
</template>

<style scoped>
.table-wrapper {
  width: 100%;
  min-width: 0;
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.location-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.loc-icon {
  width: 15px;
  height: 15px;
  color: var(--color-navy);
}

.location-txt {
  font-weight: 700;
  color: var(--color-navy);
  font-size: 15px;
}

.spark-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
}

.metric-vals {
  display: flex;
  align-items: baseline;
}

.metric-vals .avg {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}

.metric-vals .slash {
  font-size: 15px;
  color: var(--text-secondary);
  margin: 0 2px;
}

.metric-vals .peak {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-secondary);
}

.sparkline-wrapper {
  width: 70px;
  height: 12px;
  display: flex;
  align-items: center;
}

.storage-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  max-width: 110px;
}

.pct-row {
  display: flex;
  align-items: baseline;
  font-size: 10px;
  font-weight: 700;
}

.pct-val {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.pct-val.good {
  color: var(--color-good);
}

.pct-val.warning {
  color: var(--color-warning);
}

.pct-val.critical {
  color: var(--color-critical);
}

.bar-track {
  height: 5px;
  background-color: var(--bg-page);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
  overflow: hidden;
  width: 100%;
}

.bar-fill {
  height: 100%;
  border-radius: var(--radius-sm);
}

.bar-fill.good {
  background-color: var(--color-good);
}

.bar-fill.warning {
  background-color: var(--color-warning);
}

.bar-fill.critical {
  background-color: var(--color-critical);
}

.status-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.status-dot.good {
  background-color: var(--color-good);
}

.status-dot.warning {
  background-color: var(--color-warning);
}

.status-dot.critical {
  background-color: var(--color-critical);
}

.status-txt {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.isp-cell {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.isp-entry {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.isp-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 90px;
  font-size: 13px;
  line-height: 1.2;
}

.isp-name {
  color: var(--text-secondary);
}

.isp-value {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
}

.isp-value.good {
  color: var(--color-good);
}

.isp-value.warning {
  color: var(--color-warning);
}

.isp-value.critical {
  color: var(--color-critical);
}

.isp-value-wrap {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.isp-direction {
  flex: none;
}

.isp-direction.good {
  color: var(--color-good);
}

.isp-direction.warning {
  color: var(--color-warning);
}

.isp-direction.critical {
  color: var(--color-critical);
}

.isp-sparkline {
  width: 70px;
  height: 12px;
  display: flex;
  align-items: center;
}

/* Custom tightening of PrimeVue DataTable specifically for dashboard */
:deep(.custom-util-table.p-datatable) {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
}

:deep(.custom-util-table.p-datatable .p-datatable-table-container) {
  flex-grow: 1;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
}

:deep(.custom-util-table.p-datatable table) {
  min-width: max-content;
}

:deep(.custom-util-table.p-datatable .p-datatable-table-container::-webkit-scrollbar) {
  height: 6px;
}

:deep(.custom-util-table.p-datatable .p-datatable-table-container::-webkit-scrollbar-thumb) {
  background-color: var(--color-border);
  border-radius: var(--radius-sm);
}

:deep(.custom-util-table.p-datatable .p-datatable-tbody > tr) {
  height: 85px;
}

:deep(.custom-util-table.p-datatable .p-datatable-tbody > tr > td) {
  padding: 20px 10px !important;
  vertical-align: middle !important;
}

:deep(.custom-util-table.p-datatable .p-datatable-thead > tr > th) {
  padding: 6px 10px !important;
  font-size: 10px !important;
}
</style>
