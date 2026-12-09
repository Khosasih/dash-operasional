import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { dashboardApi } from '../services/dashboardApi'
import { parseExcelWorkbook } from '../services/excelParser'
import { OVERALL_SLA_TARGET } from '../constants/dashboard'
import type { DashboardData, PicaActionItem, UtilizationMetric } from '../types/dashboard'

export const useDashboardStore = defineStore('dashboard', () => {
  // State
  const periods = ref<string[]>([])
  const periodMetaList = ref<import('../services/dashboardApi').PeriodMetaItem[]>([])
  const selectedPeriod = ref<string>('Juli 2026')
  const dashboardData = ref<DashboardData | null>(null)
  const loading = ref<boolean>(false)
  const error = ref<string | null>(null)
  const canUndo = ref<boolean>(typeof window !== 'undefined' ? dashboardApi.hasUndo() : false)

  // Local location filter state
  const selectedLocation = ref<string>('All')

  // Date selection overrides if the user overrides "Data As Of" locally
  const dataAsOfOverride = ref<string | null>(null)

  // Getters
  const currentData = computed(() => dashboardData.value)
  const isLoaded = computed(() => dashboardData.value !== null)

  const displayAsOfDate = computed({
    get: () => dataAsOfOverride.value || dashboardData.value?.dataAsOf || '',
    set: (val: string) => {
      dataAsOfOverride.value = val
    },
  })

  // Filtered utilization data based on selected location
  const filteredUtilization = computed(() => {
    if (!dashboardData.value) return []
    if (selectedLocation.value === 'All') return dashboardData.value.utilization
    return dashboardData.value.utilization.filter((u) =>
      u.location.toLowerCase().includes(selectedLocation.value.toLowerCase()),
    )
  })

  // Computed Overall SLA: (SLA network + SLA server + SLA application + SLA security service) / 4
  const computedOverallSla = computed(() => {
    if (!dashboardData.value?.services || dashboardData.value.services.length === 0) {
      return dashboardData.value?.overallSla || 0
    }
    const net =
      dashboardData.value.services.find((s) => s.name.toLowerCase() === 'network')?.sla ?? 0
    const srv =
      dashboardData.value.services.find((s) => s.name.toLowerCase() === 'server')?.sla ?? 0
    const app =
      dashboardData.value.services.find((s) => s.name.toLowerCase() === 'application')?.sla ?? 0
    const sec =
      dashboardData.value.services.find((s) => s.name.toLowerCase().includes('security'))?.sla ?? 0
    return Number(((net + srv + app + sec) / 4).toFixed(2))
  })

  // Actions
  async function loadPeriods() {
    try {
      periods.value = await dashboardApi.getPeriods()
      if (periods.value.length > 0) {
        // Selalu update selectedPeriod ke periode terbaru (pertama setelah sort desc)
        selectedPeriod.value = periods.value[0] || 'Juli 2026'
      }
      canUndo.value = dashboardApi.hasUndo()
      await loadPeriodMetaList()
    } catch (err: unknown) {
      console.error('Error fetching periods:', err)
      error.value = 'Failed to load periods.'
    }
  }

  async function loadPeriodMetaList() {
    try {
      periodMetaList.value = await dashboardApi.getPeriodMetadataList()
    } catch (err: unknown) {
      console.error('Error fetching period meta list:', err)
    }
  }

  const monthMap: Record<string, string> = {
    januari: '01',
    februari: '02',
    maret: '03',
    april: '04',
    mei: '05',
    juni: '06',
    juli: '07',
    agustus: '08',
    september: '09',
    oktober: '10',
    november: '11',
    desember: '12',
  }

  async function loadDashboardData() {
    loading.value = true
    error.value = null
    try {
      const data = await dashboardApi.getDashboardData(selectedPeriod.value)

      // Override Network SLA with dynamic data
      try {
        const [monthName = '', year = ''] = selectedPeriod.value.split(' ')
        const monthNum = monthMap[monthName.toLowerCase()] || '01'
        const periodQuery = `${year}-${monthNum}`

        // 1. Ambil SLA Network
        const resSla = await fetch(`/api/sla-network?period=${periodQuery}`)
        if (resSla.ok) {
          const apiData = await resSla.json()
          if (apiData?.data?.[0]?.SLA != null) {
            const networkService = data.services.find((s) => s.name.toLowerCase() === 'network')
            if (networkService) {
              const slaNum = Number(Number(apiData.data[0].SLA).toFixed(2))
              networkService.sla = slaNum
              networkService.status =
                slaNum >= networkService.target
                  ? 'good'
                  : slaNum >= networkService.target - 2
                    ? 'warning'
                    : 'critical'
              networkService.sparklineData = [
                Number((slaNum - 0.2).toFixed(2)),
                Number((slaNum + 0.1).toFixed(2)),
                Number((slaNum - 0.1).toFixed(2)),
                Number((slaNum + 0.2).toFixed(2)),
                slaNum,
              ]
            }
          }
        }

        // 2. Ambil Infra Health Network Devices
        const resInfra = await fetch(`/api/infra-health?period=${periodQuery}`)
        if (resInfra.ok) {
          const apiData = await resInfra.json()
          if (apiData?.data?.[0]?.Health) {
            const netDevices = data.infraHealth?.find((i) => i.name === 'Network Devices')
            if (netDevices) {
              netDevices.value = Number(apiData.data[0].Health)
            }
          }
        }

        // 2.1 Ambil Server SLA & Server Health (Grafana API)
        try {
          const resServer = await fetch(`/api/server-sla?period=${periodQuery}`)
          if (resServer.ok) {
            const apiData = await resServer.json()
            const serverVal =
              apiData?.uptime != null
                ? Number(apiData.uptime)
                : apiData?.data?.values?.[0]?.[0] != null
                  ? Number(apiData.data.values[0][0])
                  : null

            if (serverVal != null) {
              const serverService = data.services.find((s) => s.name.toLowerCase() === 'server')
              if (serverService) {
                serverService.sla = serverVal
                serverService.status =
                  serverVal >= serverService.target
                    ? 'good'
                    : serverVal >= serverService.target - 2
                      ? 'warning'
                      : 'critical'
                serverService.sparklineData = [
                  Number((serverVal - 0.5).toFixed(2)),
                  Number((serverVal + 0.3).toFixed(2)),
                  Number((serverVal - 0.2).toFixed(2)),
                  Number((serverVal + 0.4).toFixed(2)),
                  serverVal,
                ]
              }

              const servers = data.infraHealth?.find((i) => i.name === 'Servers')
              if (servers) {
                servers.value = serverVal
              }
            }
          }
        } catch (serverErr) {
          console.error('Gagal mengambil data Server SLA/Health dari Grafana:', serverErr)
        }

        // 2.15 Ambil Application SLA (Webhook: http://10.10.10.204:5678/webhook/sla_application?month={{month}}&year={{year}})
        try {
          const monthInt = parseInt(monthNum, 10)
          const resApp = await fetch(`/api/application-sla?month=${monthInt}&year=${year}`)
          if (resApp.ok) {
            const apiData = await resApp.json()
            if (apiData?.sla != null) {
              const appVal = Number(Number(apiData.sla).toFixed(2))
              const appService = data.services.find((s) => s.name.toLowerCase() === 'application')
              if (appService) {
                appService.sla = appVal
                appService.status =
                  appVal >= appService.target
                    ? 'good'
                    : appVal >= appService.target - 2
                      ? 'warning'
                      : 'critical'
                appService.sparklineData = [
                  Number((appVal - 0.3).toFixed(2)),
                  Number((appVal + 0.2).toFixed(2)),
                  Number((appVal - 0.1).toFixed(2)),
                  Number((appVal + 0.3).toFixed(2)),
                  appVal,
                ]
              }
            }
          }
        } catch (appErr) {
          console.error('Gagal mengambil data Application SLA:', appErr)
        }

        // 2.16 Ambil Security Services SLA (Webhook: http://10.10.10.204:5678/webhook/security_service?month={{month}}&year={{year}})
        try {
          const monthInt = parseInt(monthNum, 10)
          const resSec = await fetch(`/api/security-service-sla?month=${monthInt}&year=${year}`)
          if (resSec.ok) {
            const apiData = await resSec.json()
            if (apiData?.sla != null) {
              const secVal = Number(Number(apiData.sla).toFixed(2))
              const secService = data.services.find((s) =>
                s.name.toLowerCase().includes('security'),
              )
              if (secService) {
                secService.sla = secVal
                secService.status =
                  secVal >= secService.target
                    ? 'good'
                    : secVal >= secService.target - 2
                      ? 'warning'
                      : 'critical'
                secService.sparklineData = [
                  Number((secVal - 0.2).toFixed(2)),
                  Number((secVal + 0.1).toFixed(2)),
                  Number((secVal - 0.3).toFixed(2)),
                  Number((secVal + 0.2).toFixed(2)),
                  secVal,
                ]
              }
            }
          }
        } catch (secErr) {
          console.error('Gagal mengambil data Security Services SLA:', secErr)
        }

        // 2.17 Ambil Security Summary untuk bulan yang dipilih
        try {
          const monthInt = parseInt(monthNum, 10)
          const response = await fetch(`/api/security-summary?month=${monthInt}&year=${year}`)
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`)
          }

          const apiData: {
            criticalSecurityIncidents?: number | string | null
            criticalVulnerabilitiesOpen?: number | string | null
            patchCompliance?: number | string | null
          } = await response.json()
          const parseMetric = (value: number | string | null | undefined): number | null => {
            if (value == null) return null
            const parsed = Number(String(value).replace(/,/g, '.').replace(/%/g, '').trim())
            return Number.isFinite(parsed) ? parsed : null
          }

          const criticalIncidents = parseMetric(apiData.criticalSecurityIncidents)
          const criticalVulnerabilities = parseMetric(apiData.criticalVulnerabilitiesOpen)
          const patchCompliance = parseMetric(apiData.patchCompliance)

          if (criticalIncidents != null) {
            data.security.criticalSecurityIncidents = criticalIncidents

            const securityHighlight = data.highlights.find((highlight) =>
              /security incidents?/i.test(highlight.text),
            )
            if (securityHighlight) {
              securityHighlight.text = `${criticalIncidents} Security Incidents Solved`
            } else {
              let id = String(data.highlights.length + 1)
              while (data.highlights.some((highlight) => highlight.id === id)) {
                id = String(Number(id) + 1)
              }
              data.highlights.push({
                id,
                text: `${criticalIncidents} Security Incidents Solved`,
              })
            }
          }

          if (criticalVulnerabilities != null) {
            data.security.criticalVulnerabilitiesOpen = criticalVulnerabilities
          }
          if (patchCompliance != null) {
            data.security.patchCompliance = patchCompliance
          }
        } catch (securitySummaryErr) {
          console.error('Gagal mengambil Security Summary:', securitySummaryErr)
        }

        // 2.5 Ambil CPU Utilization (Pluit, Semanggi, BSD)
        // Endpoint: http://10.10.10.64:8088/cpu?from=${__from}&to=${__to}
        // Request bulanan (from: awal bulan, to: akhir bulan dalam epoch ms)
        const startOfMonthMs = new Date(Number(year), Number(monthNum) - 1, 1, 0, 0, 0, 0).getTime()
        const endOfMonthMs = new Date(Number(year), Number(monthNum), 0, 23, 59, 59, 999).getTime()

        try {
          const resCpu = await fetch(
            `/api/cpu-utilization?period=${periodQuery}&from=${startOfMonthMs}&to=${endOfMonthMs}`,
          )
          if (resCpu.ok) {
            const cpuData = await resCpu.json()
            const cpuList: Array<{
              lokasi: string
              cpu_avg: number | null
              cpu_peak: number | null
            }> = Array.isArray(cpuData) ? cpuData : cpuData?.data || []

            for (const cpuItem of cpuList) {
              const loc = (cpuItem.lokasi || '').toLowerCase().trim()
              const util = data.utilization?.find(
                (u) =>
                  u.location.toLowerCase().trim() === loc ||
                  u.location.toLowerCase().includes(loc) ||
                  loc.includes(u.location.toLowerCase().trim()),
              )

              const avgVal = cpuItem.cpu_avg != null ? Number(cpuItem.cpu_avg) : 0
              const peakVal = cpuItem.cpu_peak != null ? Number(cpuItem.cpu_peak) : 0

              if (util) {
                util.cpuAvg = avgVal
                util.cpuPeak = peakVal
                util.cpuSparkline = [
                  Math.round(Math.max(0, avgVal * 0.8) * 100) / 100,
                  Math.round(Math.max(0, avgVal * 0.9) * 100) / 100,
                  avgVal,
                  Math.round(Math.max(0, avgVal * 0.95) * 100) / 100,
                  peakVal > 0 ? peakVal : Math.round(avgVal * 1.2 * 100) / 100,
                ]
              } else if (data.utilization) {
                data.utilization.push({
                  location: cpuItem.lokasi,
                  cpuAvg: avgVal,
                  cpuPeak: peakVal,
                  memAvg: 0,
                  memPeak: 0,
                  storageUsed: 0,
                  wanAvg: 0,
                  wanPeak: 0,
                  wanInMax: 0,
                  wanOutMax: 0,
                  wanInSparkline: [0, 0, 0, 0, 0],
                  wanOutSparkline: [0, 0, 0, 0, 0],
                  status: 'Good',
                  cpuSparkline: [
                    Math.round(Math.max(0, avgVal * 0.8) * 100) / 100,
                    Math.round(Math.max(0, avgVal * 0.9) * 100) / 100,
                    avgVal,
                    Math.round(Math.max(0, avgVal * 0.95) * 100) / 100,
                    peakVal > 0 ? peakVal : Math.round(avgVal * 1.2 * 100) / 100,
                  ],
                  memSparkline: [0, 0, 0, 0, 0],
                  wanSparkline: [0, 0, 0, 0, 0],
                })
              }
            }
          }
        } catch (cpuErr) {
          console.error('Gagal mengambil data CPU Utilization:', cpuErr)
        }

        // 2.6 Ambil RAM / Memory Utilization (Semanggi, BSD, Pluit)
        // Nilai Average untuk AVG dan Max untuk PEAK
        try {
          const resRam = await fetch(`/api/ram-utilization?period=${periodQuery}`)
          if (resRam.ok) {
            const ramJson = await resRam.json()
            const ramList: Array<{
              lokasi?: string
              Lokasi?: string
              average?: number | null
              Average?: number | null
              max?: number | null
              Max?: number | null
              avgPercent?: number | null
              peakPercent?: number | null
            }> = Array.isArray(ramJson) ? ramJson : ramJson?.data || []

            for (const ramItem of ramList) {
              const loc = (ramItem.lokasi || ramItem.Lokasi || '').toLowerCase().trim()
              const util = data.utilization?.find(
                (u) =>
                  u.location.toLowerCase().trim() === loc ||
                  u.location.toLowerCase().includes(loc) ||
                  loc.includes(u.location.toLowerCase().trim()),
              )

              // Nilai Average untuk AVG dan Max untuk PEAK
              const rawAvg =
                ramItem.average != null
                  ? ramItem.average
                  : ramItem.Average != null
                    ? ramItem.Average
                    : ramItem.avgPercent
              const rawPeak =
                ramItem.max != null
                  ? ramItem.max
                  : ramItem.Max != null
                    ? ramItem.Max
                    : ramItem.peakPercent

              let avgVal = 0
              if (rawAvg != null) {
                const num = Number(rawAvg)
                avgVal =
                  num <= 1 && num > 0 ? Number((num * 100).toFixed(2)) : Number(num.toFixed(2))
              }

              let peakVal = 0
              if (rawPeak != null) {
                const num = Number(rawPeak)
                peakVal =
                  num <= 1 && num > 0 ? Number((num * 100).toFixed(2)) : Number(num.toFixed(2))
              }

              if (util) {
                util.memAvg = avgVal
                util.memPeak = peakVal
                util.memSparkline = [
                  Math.round(Math.max(0, avgVal * 0.85) * 10) / 10,
                  Math.round(Math.max(0, avgVal * 0.92) * 10) / 10,
                  avgVal,
                  Math.round(Math.max(0, avgVal * 0.96) * 10) / 10,
                  peakVal > 0 ? peakVal : Math.round(avgVal * 1.1 * 10) / 10,
                ]
              }
            }
          }
        } catch (ramErr) {
          console.error('Gagal mengambil data RAM Utilization:', ramErr)
        }

        // 2.7 Ambil Storage Utilization (Semanggi, BSD, Pluit)
        // Mengambil data Usage (%) untuk Storage Used
        try {
          const resStorage = await fetch(`/api/storage-utilization?period=${periodQuery}`)
          if (resStorage.ok) {
            const storageJson = await resStorage.json()
            const storageList: Array<{
              lokasi?: string
              Lokasi?: string
              usage?: number | null
              'Usage (%)'?: number | null
              storageUsed?: number | null
            }> = Array.isArray(storageJson) ? storageJson : storageJson?.data || []

            for (const item of storageList) {
              const loc = (item.lokasi || item.Lokasi || '').toLowerCase().trim()
              const util = data.utilization?.find(
                (u) =>
                  u.location.toLowerCase().trim() === loc ||
                  u.location.toLowerCase().includes(loc) ||
                  loc.includes(u.location.toLowerCase().trim()),
              )

              const rawStorage =
                item.storageUsed != null
                  ? item.storageUsed
                  : item.usage != null
                    ? item.usage
                    : item['Usage (%)']

              let storageVal = 0
              if (rawStorage != null) {
                const num = Number(rawStorage)
                storageVal =
                  num <= 1 && num > 0 ? Number((num * 100).toFixed(2)) : Number(num.toFixed(2))
              }

              if (util) {
                util.storageUsed = storageVal
              } else if (data.utilization) {
                data.utilization.push({
                  location: item.lokasi || item.Lokasi || 'Unknown',
                  cpuAvg: 0,
                  cpuPeak: 0,
                  memAvg: 0,
                  memPeak: 0,
                  storageUsed: storageVal,
                  wanAvg: 0,
                  wanPeak: 0,
                  wanInMax: 0,
                  wanOutMax: 0,
                  wanInSparkline: [0, 0, 0, 0, 0],
                  wanOutSparkline: [0, 0, 0, 0, 0],
                  status: 'Good',
                  cpuSparkline: [0, 0, 0, 0, 0],
                  memSparkline: [0, 0, 0, 0, 0],
                  wanSparkline: [0, 0, 0, 0, 0],
                })
              }
            }

            // Hitung Storage Healthy pada Infrastructure Health:
            // 100% - Rata-rata dari (Semanggi Storage Used + BSD Storage Used + Pluit Storage Used) / 3
            const semanggiStorage =
              data.utilization?.find((u) => u.location.toLowerCase().includes('semanggi'))
                ?.storageUsed || 0
            const bsdStorage =
              data.utilization?.find((u) => u.location.toLowerCase().includes('bsd'))
                ?.storageUsed || 0
            const pluitStorage =
              data.utilization?.find((u) => u.location.toLowerCase().includes('pluit'))
                ?.storageUsed || 0

            const avgStorageUsed = (semanggiStorage + bsdStorage + pluitStorage) / 3
            const storageHealthyVal = Number((100 - avgStorageUsed).toFixed(2))

            const storageHealth = data.infraHealth?.find((i) =>
              i.name.toLowerCase().includes('storage'),
            )
            if (storageHealth) {
              storageHealth.name = 'Free Storage'
              storageHealth.value = storageHealthyVal
            } else if (data.infraHealth) {
              data.infraHealth.push({ name: 'Free Storage', value: storageHealthyVal })
            }
          }
        } catch (storageErr) {
          console.error('Gagal mengambil data Storage Utilization:', storageErr)
        }

        // Helper status
        const getWanStatus = (val: number): 'Good' | 'Warning' | 'Critical' => {
          if (val >= 85) return 'Critical'
          if (val >= 70) return 'Warning'
          return 'Good'
        }

        // Ambil WAN dan ISP Utilization untuk bulan terpilih.
        const wanLocations = ['semanggi', 'pluit', 'bsd'] as const
        await Promise.all(
          wanLocations.map(async (location) => {
            const utilization = data.utilization?.find(
              (item) => item.location.trim().toLowerCase() === location,
            )
            if (!utilization) return

            const ispUtilization: NonNullable<UtilizationMetric['ispUtilization']> = {
              linknet: {
                value: null,
                sparkline: [],
                higherAverageDirection: null,
                peakValue: null,
                higherMaximumDirection: null,
              },
              iforte: {
                value: null,
                sparkline: [],
                higherAverageDirection: null,
                peakValue: null,
                higherMaximumDirection: null,
              },
            }
            utilization.ispUtilization = ispUtilization

            const requests = [
              {
                url: `/api/wan-utilization?period=${periodQuery}&location=${location}`,
                apply: (apiData: {
                  avg?: number | string | null
                  peak?: number | string | null
                  inMaxPercent?: number | string | null
                  outMaxPercent?: number | string | null
                  inSparkline?: number[]
                  outSparkline?: number[]
                }) => {
                  if (apiData.inMaxPercent != null) {
                    utilization.wanInMax = Number(apiData.inMaxPercent)
                  }
                  if (apiData.outMaxPercent != null) {
                    utilization.wanOutMax = Number(apiData.outMaxPercent)
                  }
                  if (apiData.inSparkline) {
                    utilization.wanInSparkline = apiData.inSparkline
                  }
                  if (apiData.outSparkline) {
                    utilization.wanOutSparkline = apiData.outSparkline
                  }
                  if (apiData.avg == null) return
                  utilization.wanAvg = Number(apiData.avg)
                  if (apiData.peak != null) {
                    utilization.wanPeak = Number(apiData.peak)
                  }
                  utilization.status = getWanStatus(utilization.wanAvg)
                  utilization.wanSparkline = [
                    Number((utilization.wanAvg * 0.8).toFixed(2)),
                    Number((utilization.wanAvg * 0.9).toFixed(2)),
                    utilization.wanAvg,
                    Number((utilization.wanAvg * 0.95).toFixed(2)),
                    utilization.wanPeak || Number((utilization.wanAvg * 1.1).toFixed(2)),
                  ]
                },
              },
            ]

            const wanRequests = requests.map(async ({ url, apply }) => {
              try {
                const response = await fetch(url)
                if (!response.ok) {
                  throw new Error(`HTTP ${response.status}`)
                }
                apply(await response.json())
              } catch (wanErr) {
                console.error(`Gagal mengambil data WAN ${location}:`, wanErr)
              }
            })

            const ispRequests = (['linknet', 'iforte'] as const).map(async (isp) => {
              try {
                const response = await fetch(
                  `/api/isp-utilization?period=${periodQuery}&location=${location}&isp=${isp}`,
                )
                if (!response.ok) {
                  throw new Error(`HTTP ${response.status}`)
                }
                const apiData: {
                  value?: number | null
                  sparkline?: number[]
                  inAvgPercent?: number | null
                  outAvgPercent?: number | null
                  inMaxPercent?: number | null
                  outMaxPercent?: number | null
                } = await response.json()
                if (apiData.value != null) {
                  ispUtilization[isp].value = Number(apiData.value)
                }
                if (apiData.sparkline) {
                  ispUtilization[isp].sparkline = apiData.sparkline
                }
                if (
                  apiData.inAvgPercent != null &&
                  apiData.outAvgPercent != null &&
                  apiData.inAvgPercent !== apiData.outAvgPercent
                ) {
                  ispUtilization[isp].higherAverageDirection =
                    apiData.inAvgPercent > apiData.outAvgPercent ? 'in' : 'out'
                }
                if (apiData.inMaxPercent != null && apiData.outMaxPercent != null) {
                  if (apiData.inMaxPercent !== apiData.outMaxPercent) {
                    ispUtilization[isp].higherMaximumDirection =
                      apiData.inMaxPercent > apiData.outMaxPercent ? 'in' : 'out'
                  }
                  ispUtilization[isp].peakValue = Math.max(
                    apiData.inMaxPercent,
                    apiData.outMaxPercent,
                  )
                }
              } catch (ispErr) {
                console.error(`Gagal mengambil data ISP ${isp} ${location}:`, ispErr)
              }
            })

            await Promise.all([...wanRequests, ...ispRequests])
          }),
        )
      } catch (err) {
        console.error('Gagal mengambil data dinamis:', err)
      }

      const netSla = data.services.find((service) => service.name.toLowerCase() === 'network')?.sla ?? 0
      const serverSla = data.services.find((service) => service.name.toLowerCase() === 'server')?.sla ?? 0
      const appSla =
        data.services.find((service) => service.name.toLowerCase() === 'application')?.sla ?? 0
      const securitySla =
        data.services.find((service) => service.name.toLowerCase().includes('security'))?.sla ?? 0
      data.overallSla = Number(((netSla + serverSla + appSla + securitySla) / 4).toFixed(2))

      const overallHighlight = data.highlights.find((highlight) =>
        /overall\s*sla/i.test(highlight.text),
      )
      const targetStatus =
        data.overallSla >= OVERALL_SLA_TARGET ? 'Above Target' : 'Below Target'
      const overallHighlightText = `Overall SLA ${data.overallSla.toFixed(2)}% - ${targetStatus}`
      if (overallHighlight) {
        overallHighlight.text = overallHighlightText
      } else {
        let id = String(data.highlights.length + 1)
        while (data.highlights.some((highlight) => highlight.id === id)) {
          id = String(Number(id) + 1)
        }
        data.highlights.unshift({ id, text: overallHighlightText })
      }

      dashboardData.value = data
      dataAsOfOverride.value = null
      canUndo.value = dashboardApi.hasUndo()
    } catch (err: unknown) {
      console.error('Error fetching dashboard data:', err)
      error.value = 'Failed to load dashboard data.'
    } finally {
      loading.value = false
    }
  }

  async function selectPeriod(period: string) {
    selectedPeriod.value = period
    await loadDashboardData()
  }

  async function importExcelFile(file: File, targetPeriodName?: string): Promise<string[]> {
    loading.value = true
    error.value = null
    try {
      const arrayBuffer = await file.arrayBuffer()
      const { periods: parsedPeriods, dataMap } = await parseExcelWorkbook(
        arrayBuffer,
        targetPeriodName,
      )
      if (parsedPeriods.length === 0) {
        throw new Error('No valid dashboard data found in the uploaded Excel file.')
      }
      const physicalSaved = await dashboardApi.savePhysicalExcelFile(file, targetPeriodName)
      const fileSize = `${(file.size / 1024).toFixed(1)} KB`
      const registered = await dashboardApi.registerMultiplePeriods(dataMap, selectedPeriod.value, {
        fileName: physicalSaved.fileName,
        filePath: physicalSaved.filePath,
        fileSize,
      })
      canUndo.value = true
      await loadPeriods()
      const targetToSelect = targetPeriodName || (registered.length > 0 ? registered[0] : null)
      if (targetToSelect) {
        await selectPeriod(targetToSelect)
      }
      return registered
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to parse Excel file.'
      error.value = msg
      console.error('Error importing Excel file:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function deletePeriod(period: string): Promise<string> {
    loading.value = true
    error.value = null
    try {
      const nextActivePeriod = await dashboardApi.deletePeriod(period)
      await loadPeriods()
      if (selectedPeriod.value === period) {
        await selectPeriod(nextActivePeriod)
      } else {
        await loadDashboardData()
      }
      return nextActivePeriod
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete period.'
      error.value = msg
      console.error('Error deleting period:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function undo(): Promise<string | null> {
    loading.value = true
    error.value = null
    try {
      const result = await dashboardApi.undo()
      await loadPeriods()
      if (result?.restoredPeriod) {
        await selectPeriod(result.restoredPeriod)
      } else {
        await loadDashboardData()
      }
      canUndo.value = dashboardApi.hasUndo()
      return result?.restoredPeriod || null
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to undo.'
      error.value = msg
      console.error('Error in undo:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function resetToDefault(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await dashboardApi.resetToDefault()
      await loadPeriods()
      const first = periods.value[0] || 'Juli 2026'
      await selectPeriod(first)
      canUndo.value = false
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset data.'
      error.value = msg
      console.error('Error in reset:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function savePica(item: PicaActionItem) {
    if (!selectedPeriod.value) return
    try {
      const updatedItem = await dashboardApi.savePicaItem(selectedPeriod.value, item)
      if (dashboardData.value) {
        if (!dashboardData.value.picaItems) {
          dashboardData.value.picaItems = []
        }
        const index = dashboardData.value.picaItems.findIndex((p) => p.id === updatedItem.id)
        if (index > -1) {
          dashboardData.value.picaItems[index] = updatedItem
        } else {
          dashboardData.value.picaItems.push(updatedItem)
        }
      }
    } catch (err) {
      console.error('Error saving PICA item:', err)
      throw err
    }
  }

  async function deletePica(itemId: string) {
    if (!selectedPeriod.value) return
    try {
      const success = await dashboardApi.deletePicaItem(selectedPeriod.value, itemId)
      if (success && dashboardData.value) {
        dashboardData.value.picaItems = dashboardData.value.picaItems.filter((p) => p.id !== itemId)
      }
    } catch (err) {
      console.error('Error deleting PICA item:', err)
      throw err
    }
  }

  return {
    periods,
    periodMetaList,
    selectedPeriod,
    selectedLocation,
    dashboardData,
    loading,
    error,
    canUndo,
    currentData,
    isLoaded,
    displayAsOfDate,
    filteredUtilization,
    computedOverallSla,
    loadPeriods,
    loadPeriodMetaList,
    loadDashboardData,
    selectPeriod,
    importExcelFile,
    deletePeriod,
    undo,
    resetToDefault,
    savePica,
    deletePica,
  }
})
