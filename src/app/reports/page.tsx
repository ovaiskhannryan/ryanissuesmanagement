'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  Clock,
  AlertTriangle,
  Download,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
  Target,
  FileBarChart,
  Sparkles,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area,
} from 'recharts'
import { useUser } from '@/components/providers/UserProvider'
import { AIReportSummary } from '@/components/reports/AIReportSummary'
import Link from 'next/link'

// Stage display names
const STAGE_DISPLAY: Record<string, string> = {
  INTAKE: 'Intake',
  TRIAGE: 'Triage',
  ANALYZE: 'Analyze',
  REMEDIATE: 'Remediate',
  SUSTAIN: 'Sustain',
  CLOSURE: 'Closure',
  COMPLETE: 'Complete',
}

// Priority display names
const PRIORITY_DISPLAY: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  VERY_HIGH: 'Very High',
  CRITICAL: 'Critical',
}

// Colors for charts
const COLORS = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DC2626', '#6366F1', '#0891B2', '#84CC16']
const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#22C55E',
  MEDIUM: '#EAB308',
  HIGH: '#F97316',
  VERY_HIGH: '#EF4444',
  CRITICAL: '#991B1B',
}
const STAGE_COLORS: Record<string, string> = {
  INTAKE: '#94A3B8',
  TRIAGE: '#60A5FA',
  ANALYZE: '#A78BFA',
  REMEDIATE: '#F472B6',
  SUSTAIN: '#34D399',
  CLOSURE: '#FBBF24',
  COMPLETE: '#22C55E',
}

interface OverviewData {
  totalIssues: number
  openIssues: number
  avgResolutionDays: number
  totalFinancialExposure: number
  slaCompliance: number
  issuesByMonth: Array<{ month: string; created: number; closed: number }>
  issuesByStage: Array<{ stage: string; count: number }>
  issuesByPriority: Array<{ priority: string; count: number }>
}

interface PracticeAreaData {
  practiceAreas: Array<{
    practiceArea: string
    totalIssues: number
    openIssues: number
    avgResolutionDays: number
    totalExposure: number
  }>
  heatmap: Array<{ practiceArea: string; rootCause: string; count: number }>
}

interface RootCauseData {
  rootCauses: Array<{
    rootCause: string
    count: number
    avgResolutionDays: number
    recurrenceRate: number
  }>
  trends: Array<Record<string, string | number>>
  topRootCauses: string[]
}

interface SLAData {
  slaByPriority: Array<{
    priority: string
    threshold: number
    totalCompleted: number
    onTimeCount: number
    compliance: number
    currentOverdue: number
  }>
  overdueIssues: Array<{
    id: string
    issueNumber: string
    title: string
    stage: string
    priority: string
    targetCloseDate: string
    daysOverdue: number
    owner?: { name: string }
  }>
  stageDurations: Array<{ stage: string; avgDays: number }>
}

interface FinancialData {
  totalOpenExposure: number
  totalProjected: number
  totalResolved: number
  exposureByPracticeArea: Array<{ practiceArea: string; exposure: number }>
  topExposureIssues: Array<{
    id: string
    issueNumber: string
    title: string
    clientName: string
    financialExposure: number
    stage: string
    priority: string
  }>
  exposureByMonth: Array<{ month: string; exposure: number }>
}

interface AgingData {
  stageAging: Array<{ stage: string; issueCount: number; avgDaysInStage: number }>
  stuckIssues: Array<{
    id: string
    issueNumber: string
    title: string
    stage: string
    daysInStage: number
    owner?: { name: string }
  }>
}

// Format currency
function formatCurrency(value: number): string {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`
  return `$${value.toFixed(0)}`
}

export default function ReportsPage() {
  const { currentUser } = useUser()
  const [activeTab, setActiveTab] = useState('overview')
  const [isLoading, setIsLoading] = useState(true)
  const [overviewData, setOverviewData] = useState<OverviewData | null>(null)
  const [practiceAreaData, setPracticeAreaData] = useState<PracticeAreaData | null>(null)
  const [rootCauseData, setRootCauseData] = useState<RootCauseData | null>(null)
  const [slaData, setSLAData] = useState<SLAData | null>(null)
  const [financialData, setFinancialData] = useState<FinancialData | null>(null)
  const [agingData, setAgingData] = useState<AgingData | null>(null)
  const [showAISummary, setShowAISummary] = useState(false)

  // Fetch report data
  const fetchReport = async (type: string) => {
    try {
      const response = await fetch(`/api/reports?type=${type}`)
      return await response.json()
    } catch (error) {
      console.error(`Failed to fetch ${type} report:`, error)
      return null
    }
  }

  // Load all data on mount
  useEffect(() => {
    async function loadData() {
      setIsLoading(true)
      const [overview, practiceArea, rootCause, sla, financial, aging] = await Promise.all([
        fetchReport('overview'),
        fetchReport('practice-area'),
        fetchReport('root-cause'),
        fetchReport('sla'),
        fetchReport('financial'),
        fetchReport('aging'),
      ])
      setOverviewData(overview)
      setPracticeAreaData(practiceArea)
      setRootCauseData(rootCause)
      setSLAData(sla)
      setFinancialData(financial)
      setAgingData(aging)
      setIsLoading(false)
    }
    loadData()
  }, [])

  // Refresh data
  const handleRefresh = async () => {
    setIsLoading(true)
    const data = await fetchReport(activeTab === 'practice-area' ? 'practice-area' : activeTab)
    switch (activeTab) {
      case 'overview':
        setOverviewData(data)
        break
      case 'practice-area':
        setPracticeAreaData(data)
        break
      case 'root-cause':
        setRootCauseData(data)
        break
      case 'sla':
        setSLAData(data)
        break
      case 'financial':
        setFinancialData(data)
        break
      case 'aging':
        setAgingData(data)
        break
    }
    setIsLoading(false)
  }

  // Custom tooltip for charts
  const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border rounded-lg shadow-lg p-3">
          <p className="font-medium text-sm">{label}</p>
          {payload.map((entry, index) => (
            <p key={index} className="text-sm" style={{ color: entry.color }}>
              {entry.name}: {entry.value}
            </p>
          ))}
        </div>
      )
    }
    return null
  }

  // Get current tab data for AI summary
  const getCurrentTabData = (): Record<string, unknown> | null => {
    switch (activeTab) {
      case 'overview':
        return overviewData as Record<string, unknown> | null
      case 'practice-area':
        return practiceAreaData as Record<string, unknown> | null
      case 'root-cause':
        return rootCauseData as Record<string, unknown> | null
      case 'sla':
        return slaData as Record<string, unknown> | null
      case 'financial':
        return financialData as Record<string, unknown> | null
      case 'aging':
        return agingData as Record<string, unknown> | null
      default:
        return null
    }
  }

  if (isLoading && !overviewData) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Reports & Analytics</h1>
            <p className="text-gray-600 mt-1">Loading insights and analytics...</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="pt-6">
                <Skeleton className="h-8 w-24 mb-2" />
                <Skeleton className="h-6 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="pt-6">
            <Skeleton className="h-[300px] w-full" />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports & Analytics</h1>
          <p className="text-gray-600 mt-1">
            View insights, trends, and performance metrics
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={showAISummary ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowAISummary(!showAISummary)}
            className={showAISummary ? 'bg-indigo-600 hover:bg-indigo-700' : ''}
          >
            <Sparkles className="h-4 w-4 mr-2" />
            AI Insights
          </Button>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="overview" className="flex items-center gap-1">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Overview</span>
          </TabsTrigger>
          <TabsTrigger value="practice-area" className="flex items-center gap-1">
            <Building2 className="h-4 w-4" />
            <span className="hidden sm:inline">Service Line</span>
          </TabsTrigger>
          <TabsTrigger value="root-cause" className="flex items-center gap-1">
            <Target className="h-4 w-4" />
            <span className="hidden sm:inline">Root Cause</span>
          </TabsTrigger>
          <TabsTrigger value="sla" className="flex items-center gap-1">
            <Clock className="h-4 w-4" />
            <span className="hidden sm:inline">SLA</span>
          </TabsTrigger>
          <TabsTrigger value="financial" className="flex items-center gap-1">
            <DollarSign className="h-4 w-4" />
            <span className="hidden sm:inline">Financial</span>
          </TabsTrigger>
          <TabsTrigger value="aging" className="flex items-center gap-1">
            <AlertTriangle className="h-4 w-4" />
            <span className="hidden sm:inline">Aging</span>
          </TabsTrigger>
        </TabsList>

        {/* AI Summary */}
        {showAISummary && (
          <div className="mt-4">
            <AIReportSummary
              tabType={activeTab}
              data={getCurrentTabData()}
              onClose={() => setShowAISummary(false)}
            />
          </div>
        )}

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          {overviewData && (
            <>
              {/* KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Total Issues</p>
                        <p className="text-2xl font-bold">{overviewData.totalIssues}</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                        <FileBarChart className="h-6 w-6 text-blue-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Open Issues</p>
                        <p className="text-2xl font-bold">{overviewData.openIssues}</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center">
                        <AlertTriangle className="h-6 w-6 text-amber-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Avg Resolution</p>
                        <p className="text-2xl font-bold">{overviewData.avgResolutionDays} days</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                        <Clock className="h-6 w-6 text-green-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Financial Exposure</p>
                        <p className="text-2xl font-bold">{formatCurrency(overviewData.totalFinancialExposure)}</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center">
                        <DollarSign className="h-6 w-6 text-purple-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">SLA Compliance</p>
                        <p className="text-2xl font-bold">{overviewData.slaCompliance}%</p>
                      </div>
                      <div className={`h-12 w-12 rounded-full ${overviewData.slaCompliance >= 80 ? 'bg-green-100' : 'bg-red-100'} flex items-center justify-center`}>
                        {overviewData.slaCompliance >= 80 ? (
                          <CheckCircle2 className="h-6 w-6 text-green-600" />
                        ) : (
                          <XCircle className="h-6 w-6 text-red-600" />
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Issues by Month */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Issue Volume Trend
                    </CardTitle>
                    <CardDescription>Issues created vs closed over the last 6 months</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={overviewData.issuesByMonth}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip content={<CustomTooltip />} />
                          <Legend />
                          <Area type="monotone" dataKey="created" name="Created" stroke="#2563EB" fill="#2563EB" fillOpacity={0.3} />
                          <Area type="monotone" dataKey="closed" name="Closed" stroke="#22C55E" fill="#22C55E" fillOpacity={0.3} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                {/* Issues by Stage */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="h-5 w-5" />
                      Open Issues by Stage
                    </CardTitle>
                    <CardDescription>Distribution across workflow stages</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overviewData.issuesByStage.map(s => ({ ...s, stage: STAGE_DISPLAY[s.stage] || s.stage }))}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="stage" />
                          <YAxis />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="count" name="Issues">
                            {overviewData.issuesByStage.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={STAGE_COLORS[entry.stage] || COLORS[index % COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Priority Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Issues by Priority</CardTitle>
                    <CardDescription>Current open issues by priority level</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={overviewData.issuesByPriority.map(p => ({ ...p, name: PRIORITY_DISPLAY[p.priority] || p.priority }))}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={100}
                            label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
                          >
                            {overviewData.issuesByPriority.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={PRIORITY_COLORS[entry.priority] || COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                {/* Quick Stats */}
                <Card>
                  <CardHeader>
                    <CardTitle>Quick Insights</CardTitle>
                    <CardDescription>Key metrics at a glance</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                          <TrendingUp className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-600">Closure Rate</p>
                          <p className="text-lg font-bold">
                            {overviewData.totalIssues > 0
                              ? Math.round(((overviewData.totalIssues - overviewData.openIssues) / overviewData.totalIssues) * 100)
                              : 0}%
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="h-5 w-5 text-green-500" />
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
                          <DollarSign className="h-5 w-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-600">Avg Exposure per Issue</p>
                          <p className="text-lg font-bold">
                            {formatCurrency(overviewData.openIssues > 0
                              ? overviewData.totalFinancialExposure / overviewData.openIssues
                              : 0)}
                          </p>
                        </div>
                      </div>
                      <ArrowDownRight className="h-5 w-5 text-red-500" />
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                          <CheckCircle2 className="h-5 w-5 text-green-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-600">Issues Closed</p>
                          <p className="text-lg font-bold">{overviewData.totalIssues - overviewData.openIssues}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        On Track
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {/* Practice Area Tab */}
        <TabsContent value="practice-area" className="space-y-6">
          {practiceAreaData && (
            <>
              {/* Service Line Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Issues by Service Line</CardTitle>
                  <CardDescription>Performance metrics across service lines</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-4 font-medium text-gray-600">Service Line</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Total</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Open</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Avg Resolution</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Exposure</th>
                        </tr>
                      </thead>
                      <tbody>
                        {practiceAreaData.practiceAreas.map((pa, index) => (
                          <tr key={pa.practiceArea} className={index % 2 === 0 ? 'bg-gray-50' : ''}>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <div
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                                />
                                <span className="font-medium">{pa.practiceArea}</span>
                              </div>
                            </td>
                            <td className="text-right py-3 px-4">{pa.totalIssues}</td>
                            <td className="text-right py-3 px-4">
                              <Badge variant={pa.openIssues > 5 ? 'destructive' : 'secondary'}>
                                {pa.openIssues}
                              </Badge>
                            </td>
                            <td className="text-right py-3 px-4">{pa.avgResolutionDays} days</td>
                            <td className="text-right py-3 px-4 font-medium">{formatCurrency(pa.totalExposure)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Service Line Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Issue Distribution</CardTitle>
                    <CardDescription>Issues by service line</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={practiceAreaData.practiceAreas} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" />
                          <YAxis dataKey="practiceArea" type="category" width={120} />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="totalIssues" name="Total Issues" fill="#2563EB" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Financial Exposure</CardTitle>
                    <CardDescription>Exposure by service line</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={practiceAreaData.practiceAreas.filter(pa => pa.totalExposure > 0)}
                            dataKey="totalExposure"
                            nameKey="practiceArea"
                            cx="50%"
                            cy="50%"
                            outerRadius={100}
                            label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
                          >
                            {practiceAreaData.practiceAreas.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {/* Root Cause Tab */}
        <TabsContent value="root-cause" className="space-y-6">
          {rootCauseData && (
            <>
              {/* Root Cause Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Root Cause Analysis</CardTitle>
                  <CardDescription>Issue patterns by root cause category</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-4 font-medium text-gray-600">Root Cause</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Count</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Avg Resolution</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Trend</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rootCauseData.rootCauses.map((rc, index) => (
                          <tr key={rc.rootCause} className={index % 2 === 0 ? 'bg-gray-50' : ''}>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <div
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                                />
                                <span className="font-medium">{rc.rootCause}</span>
                              </div>
                            </td>
                            <td className="text-right py-3 px-4">{rc.count}</td>
                            <td className="text-right py-3 px-4">{rc.avgResolutionDays} days</td>
                            <td className="text-right py-3 px-4">
                              {rc.recurrenceRate > 100 ? (
                                <span className="flex items-center justify-end gap-1 text-red-600">
                                  <ArrowUpRight className="h-4 w-4" />
                                  +{rc.recurrenceRate - 100}%
                                </span>
                              ) : rc.recurrenceRate < 100 ? (
                                <span className="flex items-center justify-end gap-1 text-green-600">
                                  <ArrowDownRight className="h-4 w-4" />
                                  -{100 - rc.recurrenceRate}%
                                </span>
                              ) : (
                                <span className="text-gray-500">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Root Cause Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Root Cause Distribution</CardTitle>
                    <CardDescription>Issues by root cause category</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={rootCauseData.rootCauses}
                            dataKey="count"
                            nameKey="rootCause"
                            cx="50%"
                            cy="50%"
                            outerRadius={100}
                            label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
                          >
                            {rootCauseData.rootCauses.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Root Cause Trends</CardTitle>
                    <CardDescription>Top root causes over time</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={rootCauseData.trends}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip content={<CustomTooltip />} />
                          <Legend />
                          {rootCauseData.topRootCauses.map((rc, index) => (
                            <Line
                              key={rc}
                              type="monotone"
                              dataKey={rc}
                              name={rc}
                              stroke={COLORS[index % COLORS.length]}
                              strokeWidth={2}
                            />
                          ))}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {/* SLA Tab */}
        <TabsContent value="sla" className="space-y-6">
          {slaData && (
            <>
              {/* SLA by Priority */}
              <Card>
                <CardHeader>
                  <CardTitle>SLA Performance by Priority</CardTitle>
                  <CardDescription>Compliance rates against priority-based SLA thresholds</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-4 font-medium text-gray-600">Priority</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">SLA (days)</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Completed</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">On Time</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Compliance</th>
                          <th className="text-right py-3 px-4 font-medium text-gray-600">Currently Overdue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {slaData.slaByPriority.map((sla, index) => (
                          <tr key={sla.priority} className={index % 2 === 0 ? 'bg-gray-50' : ''}>
                            <td className="py-3 px-4">
                              <Badge style={{ backgroundColor: PRIORITY_COLORS[sla.priority], color: 'white' }}>
                                {PRIORITY_DISPLAY[sla.priority]}
                              </Badge>
                            </td>
                            <td className="text-right py-3 px-4">{sla.threshold}</td>
                            <td className="text-right py-3 px-4">{sla.totalCompleted}</td>
                            <td className="text-right py-3 px-4">{sla.onTimeCount}</td>
                            <td className="text-right py-3 px-4">
                              <Badge variant={sla.compliance >= 80 ? 'default' : 'destructive'}>
                                {sla.compliance}%
                              </Badge>
                            </td>
                            <td className="text-right py-3 px-4">
                              {sla.currentOverdue > 0 ? (
                                <Badge variant="destructive">{sla.currentOverdue}</Badge>
                              ) : (
                                <Badge variant="outline">0</Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* SLA Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>SLA Compliance</CardTitle>
                    <CardDescription>Performance by priority level</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={slaData.slaByPriority.map(s => ({ ...s, priority: PRIORITY_DISPLAY[s.priority] }))}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="priority" />
                          <YAxis domain={[0, 100]} />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="compliance" name="Compliance %" fill="#2563EB">
                            {slaData.slaByPriority.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={entry.compliance >= 80 ? '#22C55E' : entry.compliance >= 60 ? '#EAB308' : '#EF4444'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Stage Duration</CardTitle>
                    <CardDescription>Average days in each workflow stage</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={slaData.stageDurations.map(s => ({ ...s, stage: STAGE_DISPLAY[s.stage] || s.stage }))}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="stage" />
                          <YAxis />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="avgDays" name="Avg Days" fill="#7C3AED" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Overdue Issues */}
              {slaData.overdueIssues.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-red-600 flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5" />
                      Overdue Issues
                    </CardTitle>
                    <CardDescription>Issues past their target close date</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {slaData.overdueIssues.slice(0, 5).map((issue) => (
                        <Link
                          key={issue.id}
                          href={`/issues/${issue.id}`}
                          className="flex items-center justify-between p-3 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <Badge variant="outline" className="font-mono">{issue.issueNumber}</Badge>
                            <div>
                              <p className="font-medium text-sm">{issue.title}</p>
                              <p className="text-xs text-gray-600">
                                {STAGE_DISPLAY[issue.stage]} • {issue.owner?.name || 'Unassigned'}
                              </p>
                            </div>
                          </div>
                          <Badge variant="destructive">{issue.daysOverdue} days overdue</Badge>
                        </Link>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>

        {/* Financial Tab */}
        <TabsContent value="financial" className="space-y-6">
          {financialData && (
            <>
              {/* Financial KPIs */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Open Exposure</p>
                        <p className="text-2xl font-bold text-red-600">{formatCurrency(financialData.totalOpenExposure)}</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
                        <DollarSign className="h-6 w-6 text-red-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Projected Amount</p>
                        <p className="text-2xl font-bold text-amber-600">{formatCurrency(financialData.totalProjected)}</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center">
                        <TrendingUp className="h-6 w-6 text-amber-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">Resolved Amount</p>
                        <p className="text-2xl font-bold text-green-600">{formatCurrency(financialData.totalResolved)}</p>
                      </div>
                      <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                        <CheckCircle2 className="h-6 w-6 text-green-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Financial Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Exposure by Service Line</CardTitle>
                    <CardDescription>Financial risk distribution</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={financialData.exposureByPracticeArea} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" tickFormatter={(value) => formatCurrency(value)} />
                          <YAxis dataKey="practiceArea" type="category" width={120} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Bar dataKey="exposure" name="Exposure" fill="#DC2626" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Exposure Trend</CardTitle>
                    <CardDescription>Monthly financial exposure</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={financialData.exposureByMonth}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis tickFormatter={(value) => formatCurrency(value)} />
                          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                          <Area type="monotone" dataKey="exposure" name="Exposure" stroke="#DC2626" fill="#DC2626" fillOpacity={0.3} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Top Exposure Issues */}
              <Card>
                <CardHeader>
                  <CardTitle>Highest Exposure Issues</CardTitle>
                  <CardDescription>Top 10 issues by financial exposure</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {financialData.topExposureIssues.map((issue, index) => (
                      <Link
                        key={issue.id}
                        href={`/issues/${issue.id}`}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-lg font-bold text-gray-400 w-6">#{index + 1}</span>
                          <Badge variant="outline" className="font-mono">{issue.issueNumber}</Badge>
                          <div>
                            <p className="font-medium text-sm">{issue.title}</p>
                            <p className="text-xs text-gray-600">
                              {issue.clientName} • {STAGE_DISPLAY[issue.stage]}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-red-600">{formatCurrency(issue.financialExposure)}</p>
                          <Badge style={{ backgroundColor: PRIORITY_COLORS[issue.priority], color: 'white' }} className="text-xs">
                            {PRIORITY_DISPLAY[issue.priority]}
                          </Badge>
                        </div>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* Aging Tab */}
        <TabsContent value="aging" className="space-y-6">
          {agingData && (
            <>
              {/* Stage Aging */}
              <Card>
                <CardHeader>
                  <CardTitle>Stage Aging Analysis</CardTitle>
                  <CardDescription>Average time issues spend in each stage</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b">
                            <th className="text-left py-3 px-4 font-medium text-gray-600">Stage</th>
                            <th className="text-right py-3 px-4 font-medium text-gray-600">Issues</th>
                            <th className="text-right py-3 px-4 font-medium text-gray-600">Avg Days</th>
                          </tr>
                        </thead>
                        <tbody>
                          {agingData.stageAging.map((stage, index) => (
                            <tr key={stage.stage} className={index % 2 === 0 ? 'bg-gray-50' : ''}>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-3 h-3 rounded-full"
                                    style={{ backgroundColor: STAGE_COLORS[stage.stage] }}
                                  />
                                  <span className="font-medium">{STAGE_DISPLAY[stage.stage]}</span>
                                </div>
                              </td>
                              <td className="text-right py-3 px-4">{stage.issueCount}</td>
                              <td className="text-right py-3 px-4">
                                <Badge variant={stage.avgDaysInStage > 7 ? 'destructive' : 'secondary'}>
                                  {stage.avgDaysInStage} days
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={agingData.stageAging.map(s => ({ ...s, stage: STAGE_DISPLAY[s.stage] }))}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="stage" />
                          <YAxis />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="avgDaysInStage" name="Avg Days">
                            {agingData.stageAging.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={entry.avgDaysInStage > 7 ? '#EF4444' : entry.avgDaysInStage > 3 ? '#EAB308' : '#22C55E'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Stuck Issues */}
              {agingData.stuckIssues.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-amber-600 flex items-center gap-2">
                      <Clock className="h-5 w-5" />
                      Potentially Stuck Issues
                    </CardTitle>
                    <CardDescription>Issues that may need attention</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {agingData.stuckIssues.map((issue) => (
                        <Link
                          key={issue.id}
                          href={`/issues/${issue.id}`}
                          className="flex items-center justify-between p-3 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <Badge variant="outline" className="font-mono">{issue.issueNumber}</Badge>
                            <div>
                              <p className="font-medium text-sm">{issue.title}</p>
                              <p className="text-xs text-gray-600">
                                {STAGE_DISPLAY[issue.stage]} • {issue.owner?.name || 'Unassigned'}
                              </p>
                            </div>
                          </div>
                          <Badge variant="secondary" className="bg-amber-100 text-amber-800">
                            {issue.daysInStage} days in stage
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
