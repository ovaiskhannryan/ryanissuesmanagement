'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useUser } from '@/components/providers/UserProvider'
import { getDisplayRole } from '@/lib/constants'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertCircle,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  DollarSign,
  Users,
  FileText,
  BarChart3,
  Activity,
  Target,
  Zap,
  PlusCircle,
  MessageSquare,
  User,
  ChevronRight,
  ExternalLink,
} from 'lucide-react'
import { formatDistanceToNow, format } from 'date-fns'
import { STAGE_CONFIG, RISK_THRESHOLDS } from '@/lib/constants'
import type { Stage, Priority, RiskRating } from '@prisma/client'
import { cn } from '@/lib/utils'

interface DashboardData {
  stats: {
    totalIssues: number
    openIssues: number
    pendingApprovals: number
    overdueItems: number
  }
  issuesByStage: Record<Stage, number>
  issuesByPriority: Record<Priority, number>
  issuesByPracticeArea: Array<{
    practiceArea: string
    count: number
    totalExposure: number
  }>
  recentActivity: Array<{
    id: string
    type: string
    description: string
    issueId: string | null
    issueNumber: string
    actorName: string
    createdAt: string
  }>
  financialSummary: Record<string, {
    count: number
    exposure: number
    projected: number
    final: number
  }>
  topOverdueIssues: Array<{
    id: string
    issueNumber: string
    title: string
    stage: Stage
    priority: Priority
    targetCloseDate: string | null
    financialExposure: number | null
    clientName: string | null
    owner: { id: string; name: string } | null
  }>
  issueTrend: Array<{ date: string; count: number }>
  myOpenIssues: Array<{
    id: string
    issueNumber: string
    title: string
    stage: Stage
    priority: Priority
    createdAt: string
    targetCloseDate: string | null
  }>
  userRole: string | null
}

const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: 'bg-green-100 text-green-700',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  VERY_HIGH: 'bg-red-100 text-red-700',
  CRITICAL: 'bg-purple-100 text-purple-700',
}

const STAGE_COLORS: Record<Stage, string> = {
  INTAKE: 'bg-indigo-100 text-indigo-700',
  TRIAGE: 'bg-amber-100 text-amber-700',
  ANALYZE: 'bg-blue-100 text-blue-700',
  REMEDIATE: 'bg-emerald-100 text-emerald-700',
  SUSTAIN: 'bg-violet-100 text-violet-700',
  CLOSURE: 'bg-pink-100 text-pink-700',
  COMPLETE: 'bg-gray-100 text-gray-700',
}

const activityIcons: Record<string, React.ReactNode> = {
  ISSUE_CREATED: <PlusCircle className="h-4 w-4 text-green-500" />,
  STAGE_ADVANCED: <ArrowRight className="h-4 w-4 text-blue-500" />,
  COMMENT_ADDED: <MessageSquare className="h-4 w-4 text-gray-500" />,
  APPROVAL_GRANTED: <CheckCircle2 className="h-4 w-4 text-green-500" />,
  APPROVAL_REJECTED: <AlertTriangle className="h-4 w-4 text-red-500" />,
  ASSIGNMENT: <User className="h-4 w-4 text-purple-500" />,
  AI_TRIAGE: <Zap className="h-4 w-4 text-amber-500" />,
}

export default function DashboardPage() {
  const { currentUser, isLoading: userLoading } = useUser()
  const [data, setData] = useState<DashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchDashboard() {
      if (!currentUser) return

      setIsLoading(true)
      setError(null)

      try {
        const response = await fetch('/api/dashboard')
        if (!response.ok) throw new Error('Failed to fetch dashboard data')
        const result = await response.json()
        setData(result)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        setIsLoading(false)
      }
    }

    fetchDashboard()
  }, [currentUser])

  if (userLoading || isLoading) {
    return <DashboardSkeleton />
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-gray-900">Failed to load dashboard</h2>
          <p className="text-gray-600 mt-1">{error}</p>
          <Button onClick={() => window.location.reload()} className="mt-4">
            Try Again
          </Button>
        </div>
      </div>
    )
  }

  if (!data || !currentUser) {
    return null
  }

  // Render different dashboards based on role
  const role = currentUser.role

  if (role === 'REPORTER') {
    return <ReporterDashboard data={data} user={currentUser} />
  }

  if (role === 'QA_BP') {
    return <QABPDashboard data={data} user={currentUser} />
  }

  if (role === 'QA_VP' || role === 'PRACTICE_LEAD') {
    return <TeamLeadDashboard data={data} user={currentUser} />
  }

  if (role === 'LEADERSHIP') {
    return <ExecutiveDashboard data={data} user={currentUser} />
  }

  // ADMIN, ISSUES_MANAGEMENT, LEGAL, AR_FINANCE get full dashboard
  return <FullDashboard data={data} user={currentUser} />
}

// Reporter Dashboard - Simple view of their reported issues
function ReporterDashboard({ data, user }: { data: DashboardData; user: { name: string; role: string } }) {
  const resolvedCount = data.issuesByStage.COMPLETE
  const openCount = data.stats.openIssues

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Reported Issues</h1>
        <p className="text-gray-600 mt-1">
          Welcome back, {user.name}. Here's an overview of your issue submissions.
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          title="My Total Issues"
          value={data.stats.totalIssues}
          icon={<FileText className="h-5 w-5" />}
          description="All time submissions"
          href="/issues"
        />
        <StatCard
          title="Open Issues"
          value={openCount}
          icon={<Clock className="h-5 w-5" />}
          description="Currently being processed"
          className="border-l-4 border-l-blue-500"
          href="/issues?assigned=me"
        />
        <StatCard
          title="Resolved"
          value={resolvedCount}
          icon={<CheckCircle2 className="h-5 w-5" />}
          description="Successfully closed"
          className="border-l-4 border-l-green-500"
          href="/issues?stage=COMPLETE"
        />
      </div>

      {/* My Issues List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Issues</CardTitle>
            <CardDescription>Your latest issue submissions</CardDescription>
          </div>
          <Button asChild>
            <Link href="/issues/new">
              <PlusCircle className="h-4 w-4 mr-2" />
              Report New Issue
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <IssuesList issues={data.myOpenIssues} emptyMessage="You haven't reported any issues yet." />
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <Link href="/issues/new">
            <CardContent className="flex items-center gap-4 p-6">
              <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center">
                <PlusCircle className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold">Report a New Issue</h3>
                <p className="text-sm text-gray-500">Start the intake process with AI assistance</p>
              </div>
              <ChevronRight className="h-5 w-5 text-gray-400 ml-auto" />
            </CardContent>
          </Link>
        </Card>
        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <Link href="/issues?filter=mine">
            <CardContent className="flex items-center gap-4 p-6">
              <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                <FileText className="h-6 w-6 text-purple-600" />
              </div>
              <div>
                <h3 className="font-semibold">View All My Issues</h3>
                <p className="text-sm text-gray-500">Track the progress of your submissions</p>
              </div>
              <ChevronRight className="h-5 w-5 text-gray-400 ml-auto" />
            </CardContent>
          </Link>
        </Card>
      </div>
    </div>
  )
}

// QA Business Partner Dashboard - Queue focused
function QABPDashboard({ data, user }: { data: DashboardData; user: { name: string; role: string } }) {
  const inQueue = data.issuesByStage.INTAKE + data.issuesByStage.TRIAGE
  const awaitingReview = data.stats.pendingApprovals

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Queue</h1>
        <p className="text-gray-600 mt-1">
          Welcome back, {user.name}. Manage your assigned issues and triage new submissions.
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard
          title="In Queue"
          value={inQueue}
          icon={<AlertCircle className="h-5 w-5" />}
          description="Intake & Triage"
          className="border-l-4 border-l-amber-500"
          href="/issues?stage=INTAKE,TRIAGE"
        />
        <StatCard
          title="Awaiting Review"
          value={awaitingReview}
          icon={<Clock className="h-5 w-5" />}
          description="Pending your decision"
          className="border-l-4 border-l-blue-500"
          href="/approvals"
        />
        <StatCard
          title="My Active Issues"
          value={data.myOpenIssues.length}
          icon={<FileText className="h-5 w-5" />}
          description="Assigned to me"
          href="/issues?assigned=me"
        />
        <StatCard
          title="Overdue"
          value={data.stats.overdueItems}
          icon={<AlertTriangle className="h-5 w-5" />}
          description="Past SLA deadline"
          className="border-l-4 border-l-red-500"
          href="/issues?sortBy=targetCloseDate&sortOrder=asc"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* My Assigned Issues */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Assigned Issues</CardTitle>
              <CardDescription>Sorted by priority</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/issues?assigned=me">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <IssuesList
              issues={data.myOpenIssues.sort((a, b) => {
                const priorityOrder = { CRITICAL: 0, VERY_HIGH: 1, HIGH: 2, MEDIUM: 3, LOW: 4 }
                return priorityOrder[a.priority] - priorityOrder[b.priority]
              })}
              emptyMessage="No issues assigned to you."
              showPriority
            />
          </CardContent>
        </Card>

        {/* Issues by Stage */}
        <Card>
          <CardHeader>
            <CardTitle>Issues by Stage</CardTitle>
            <CardDescription>Current pipeline status</CardDescription>
          </CardHeader>
          <CardContent>
            <IssuesByStageChart data={data.issuesByStage} />
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>Latest updates across your issues</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <ActivityList activities={data.recentActivity.slice(0, 10)} />
        </CardContent>
      </Card>
    </div>
  )
}

// Team Lead Dashboard (QA_VP and PRACTICE_LEAD)
function TeamLeadDashboard({ data, user }: { data: DashboardData; user: { name: string; role: string } }) {
  const totalExposure = Object.values(data.financialSummary).reduce(
    (sum, item) => sum + (item.exposure || 0), 0
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Team Overview</h1>
        <p className="text-gray-600 mt-1">
          Welcome back, {user.name}. Monitor team performance and approve critical items.
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard
          title="Team Open Issues"
          value={data.stats.openIssues}
          icon={<Users className="h-5 w-5" />}
          description="All active issues"
          className="border-l-4 border-l-blue-500"
          href="/issues"
        />
        <StatCard
          title="Pending My Approval"
          value={data.stats.pendingApprovals}
          icon={<CheckCircle2 className="h-5 w-5" />}
          description="Awaiting your decision"
          className="border-l-4 border-l-amber-500"
          href="/approvals"
        />
        <StatCard
          title="Financial Exposure"
          value={`$${(totalExposure / 1000).toFixed(0)}K`}
          icon={<DollarSign className="h-5 w-5" />}
          description="Total at risk"
          className="border-l-4 border-l-green-500"
          href="/issues?sortBy=financialExposure&sortOrder=desc"
        />
        <StatCard
          title="Overdue"
          value={data.stats.overdueItems}
          icon={<AlertTriangle className="h-5 w-5" />}
          description="Past deadline"
          className="border-l-4 border-l-red-500"
          href="/issues?sortBy=targetCloseDate&sortOrder=asc"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Issues by Stage */}
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Status</CardTitle>
            <CardDescription>Issues by workflow stage</CardDescription>
          </CardHeader>
          <CardContent>
            <IssuesByStageChart data={data.issuesByStage} />
          </CardContent>
        </Card>

        {/* Approval Queue Preview */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Approvals</CardTitle>
              <CardDescription>Items requiring your decision</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/approvals">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.stats.pendingApprovals > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 bg-amber-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center">
                      <CheckCircle2 className="h-5 w-5 text-amber-600" />
                    </div>
                    <div>
                      <p className="font-medium">{data.stats.pendingApprovals} approvals pending</p>
                      <p className="text-sm text-gray-500">Stage gates & financial approvals</p>
                    </div>
                  </div>
                  <Button size="sm" asChild>
                    <Link href="/approvals">Review Now</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-green-500" />
                <p>No pending approvals</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Overdue Issues */}
      {data.topOverdueIssues.length > 0 && (
        <Card className="border-red-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="h-5 w-5" />
              Overdue Issues
            </CardTitle>
            <CardDescription>Require immediate attention</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.topOverdueIssues.slice(0, 5).map((issue) => (
                <Link
                  key={issue.id}
                  href={`/issues/${issue.id}`}
                  className="flex items-center justify-between p-3 rounded-lg border hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="font-mono">
                      {issue.issueNumber}
                    </Badge>
                    <div>
                      <p className="font-medium text-sm truncate max-w-[300px]">{issue.title}</p>
                      <p className="text-xs text-gray-500">{issue.clientName || 'No client'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={STAGE_COLORS[issue.stage]}>
                      {STAGE_CONFIG[issue.stage].name}
                    </Badge>
                    <Badge className={PRIORITY_COLORS[issue.priority]}>
                      {issue.priority}
                    </Badge>
                    <ChevronRight className="h-4 w-4 text-gray-400" />
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Activity */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ActivityList activities={data.recentActivity.slice(0, 8)} />
        </CardContent>
      </Card>
    </div>
  )
}

// Executive Dashboard (LEADERSHIP)
function ExecutiveDashboard({ data, user }: { data: DashboardData; user: { name: string; role: string } }) {
  const totalExposure = Object.values(data.financialSummary).reduce(
    (sum, item) => sum + (item.exposure || 0), 0
  )
  const closedThisMonth = data.issuesByStage.COMPLETE
  const slaCompliance = data.stats.totalIssues > 0
    ? Math.round(((data.stats.totalIssues - data.stats.overdueItems) / data.stats.totalIssues) * 100)
    : 100

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Executive Overview</h1>
        <p className="text-gray-600 mt-1">
          Welcome back, {user.name}. High-level KPIs and organizational risk metrics.
        </p>
      </div>

      {/* Large KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link href="/issues">
          <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white hover:shadow-lg transition-shadow cursor-pointer">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-sm font-medium">Total Open Issues</p>
                  <p className="text-4xl font-bold mt-2">{data.stats.openIssues}</p>
                </div>
                <AlertCircle className="h-12 w-12 opacity-20" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/issues?sortBy=financialExposure&sortOrder=desc">
          <Card className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white hover:shadow-lg transition-shadow cursor-pointer">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-emerald-100 text-sm font-medium">Total Exposure</p>
                  <p className="text-4xl font-bold mt-2">${(totalExposure / 1000).toFixed(0)}K</p>
                </div>
                <DollarSign className="h-12 w-12 opacity-20" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/reports">
          <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white hover:shadow-lg transition-shadow cursor-pointer">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-purple-100 text-sm font-medium">SLA Compliance</p>
                  <p className="text-4xl font-bold mt-2">{slaCompliance}%</p>
                </div>
                <Target className="h-12 w-12 opacity-20" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/issues?stage=COMPLETE">
          <Card className="bg-gradient-to-br from-amber-500 to-amber-600 text-white hover:shadow-lg transition-shadow cursor-pointer">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-amber-100 text-sm font-medium">Closed This Period</p>
                  <p className="text-4xl font-bold mt-2">{closedThisMonth}</p>
                </div>
                <CheckCircle2 className="h-12 w-12 opacity-20" />
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Issues by Stage */}
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Distribution</CardTitle>
            <CardDescription>Current workflow status</CardDescription>
          </CardHeader>
          <CardContent>
            <IssuesByStageChart data={data.issuesByStage} />
          </CardContent>
        </Card>

        {/* Service Line Heatmap */}
        <Card>
          <CardHeader>
            <CardTitle>Service Line Exposure</CardTitle>
            <CardDescription>Financial risk by service line</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.issuesByPracticeArea.slice(0, 6).map((item) => (
                <div key={item.practiceArea} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-8 rounded bg-blue-500" />
                    <div>
                      <p className="font-medium text-sm">{item.practiceArea}</p>
                      <p className="text-xs text-gray-500">{item.count} issues</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-sm">${(item.totalExposure / 1000).toFixed(0)}K</p>
                    <p className="text-xs text-gray-500">exposure</p>
                  </div>
                </div>
              ))}
              {data.issuesByPracticeArea.length === 0 && (
                <p className="text-center text-gray-500 py-4">No service line data</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pending Approvals */}
      {data.stats.pendingApprovals > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-amber-600" />
              Approvals Requiring Attention
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-gray-700">
                You have <strong>{data.stats.pendingApprovals}</strong> items awaiting your approval
              </p>
              <Button asChild>
                <Link href="/approvals">Review Approvals</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Organization-wide updates</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/reports">
              <BarChart3 className="h-4 w-4 mr-2" />
              Full Reports
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <ActivityList activities={data.recentActivity.slice(0, 6)} />
        </CardContent>
      </Card>
    </div>
  )
}

// Full Dashboard (ADMIN, ISSUES_MANAGEMENT, LEGAL, AR_FINANCE)
function FullDashboard({ data, user }: { data: DashboardData; user: { name: string; role: string } }) {
  const totalExposure = Object.values(data.financialSummary).reduce(
    (sum, item) => sum + (item.exposure || 0), 0
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome to IssueIQ</h1>
        <p className="text-gray-600 mt-1">
          {user.name} ({getDisplayRole(user.role)}) - AI-powered issues management platform
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Issues"
          value={data.stats.totalIssues}
          icon={<FileText className="h-5 w-5" />}
          description="All time tracked"
          href="/issues"
        />
        <StatCard
          title="Open Issues"
          value={data.stats.openIssues}
          icon={<Clock className="h-5 w-5" />}
          description="Requiring attention"
          className="border-l-4 border-l-blue-500"
          href="/issues"
        />
        <StatCard
          title="Pending Approvals"
          value={data.stats.pendingApprovals}
          icon={<CheckCircle2 className="h-5 w-5" />}
          description="Awaiting decision"
          className="border-l-4 border-l-amber-500"
          href="/approvals"
        />
        <StatCard
          title="Overdue Items"
          value={data.stats.overdueItems}
          icon={<AlertTriangle className="h-5 w-5" />}
          description="Past SLA deadline"
          className="border-l-4 border-l-red-500"
          href="/issues?sortBy=targetCloseDate&sortOrder=asc"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Issues by Stage */}
        <Card>
          <CardHeader>
            <CardTitle>Issues by Stage</CardTitle>
            <CardDescription>Current pipeline distribution</CardDescription>
          </CardHeader>
          <CardContent>
            <IssuesByStageChart data={data.issuesByStage} />
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest updates</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <ActivityList activities={data.recentActivity.slice(0, 8)} />
          </CardContent>
        </Card>
      </div>

      {/* Service Line Overview */}
      <Card>
        <CardHeader>
          <CardTitle>Risk Distribution by Service Line</CardTitle>
          <CardDescription>Financial exposure and issue counts</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {data.issuesByPracticeArea.slice(0, 8).map((item) => (
              <div
                key={item.practiceArea}
                className="p-4 rounded-lg border bg-gray-50 hover:bg-gray-100 transition-colors"
              >
                <h4 className="font-medium text-sm">{item.practiceArea}</h4>
                <div className="flex items-end justify-between mt-2">
                  <div>
                    <p className="text-2xl font-bold">{item.count}</p>
                    <p className="text-xs text-gray-500">issues</p>
                  </div>
                  {item.totalExposure > 0 && (
                    <div className="text-right">
                      <p className="text-lg font-semibold text-emerald-600">
                        ${(item.totalExposure / 1000).toFixed(0)}K
                      </p>
                      <p className="text-xs text-gray-500">exposure</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {data.issuesByPracticeArea.length === 0 && (
            <p className="text-center text-gray-500 py-8">No service line data available</p>
          )}
        </CardContent>
      </Card>

      {/* My Open Issues */}
      {data.myOpenIssues.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Open Issues</CardTitle>
              <CardDescription>Issues assigned to you</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/issues?assigned=me">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <IssuesList issues={data.myOpenIssues} showPriority />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// Reusable Components

function StatCard({
  title,
  value,
  icon,
  description,
  className,
  href,
}: {
  title: string
  value: number | string
  icon: React.ReactNode
  description?: string
  className?: string
  href?: string
}) {
  const cardContent = (
    <Card className={cn(
      'relative overflow-hidden',
      href && 'hover:shadow-md transition-shadow cursor-pointer group',
      className
    )}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-600">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {description && (
              <p className="text-xs text-gray-500 mt-1">{description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="h-10 w-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-600">
              {icon}
            </div>
            {href && (
              <ChevronRight className="h-5 w-5 text-gray-300 group-hover:text-gray-500 transition-colors" />
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )

  if (href) {
    return <Link href={href}>{cardContent}</Link>
  }

  return cardContent
}

function IssuesByStageChart({ data }: { data: Record<Stage, number> }) {
  const stages: Stage[] = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']
  const maxCount = Math.max(...Object.values(data), 1)

  return (
    <div className="space-y-3">
      {stages.map((stage) => {
        const config = STAGE_CONFIG[stage]
        const count = data[stage] || 0
        const percentage = (count / maxCount) * 100

        return (
          <div key={stage} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <div
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: config.color }}
                />
                <span className="font-medium">{config.name}</span>
              </div>
              <span className="text-gray-600 tabular-nums">{count}</span>
            </div>
            <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${percentage}%`,
                  backgroundColor: config.color,
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function IssuesList({
  issues,
  emptyMessage = 'No issues found.',
  showPriority = false,
}: {
  issues: Array<{
    id: string
    issueNumber: string
    title: string
    stage: Stage
    priority: Priority
    createdAt?: string
    targetCloseDate?: string | null
  }>
  emptyMessage?: string
  showPriority?: boolean
}) {
  if (issues.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p>{emptyMessage}</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {issues.map((issue) => (
        <Link
          key={issue.id}
          href={`/issues/${issue.id}`}
          className="flex items-center justify-between p-3 rounded-lg border hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Badge variant="outline" className="font-mono text-xs shrink-0">
              {issue.issueNumber}
            </Badge>
            <span className="text-sm truncate">{issue.title}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge className={STAGE_COLORS[issue.stage]}>
              {STAGE_CONFIG[issue.stage].name}
            </Badge>
            {showPriority && (
              <Badge className={PRIORITY_COLORS[issue.priority]}>
                {issue.priority}
              </Badge>
            )}
            <ChevronRight className="h-4 w-4 text-gray-400" />
          </div>
        </Link>
      ))}
    </div>
  )
}

function ActivityList({
  activities,
}: {
  activities: Array<{
    id: string
    type: string
    description: string
    issueId: string | null
    issueNumber: string
    actorName: string
    createdAt: string
  }>
}) {
  if (activities.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <Activity className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p>No recent activity</p>
      </div>
    )
  }

  return (
    <ScrollArea className="h-[300px]">
      <div className="divide-y">
        {activities.map((activity) => (
          <div
            key={activity.id}
            className="flex items-start gap-3 p-4 hover:bg-gray-50 transition-colors"
          >
            <div className="mt-0.5">
              {activityIcons[activity.type] || <Activity className="h-4 w-4 text-gray-400" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {activity.issueId ? (
                  <Link href={`/issues/${activity.issueId}`}>
                    <Badge variant="outline" className="font-mono text-xs hover:bg-gray-100">
                      {activity.issueNumber}
                    </Badge>
                  </Link>
                ) : (
                  <Badge variant="outline" className="font-mono text-xs">
                    {activity.issueNumber}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-gray-700 mt-1 truncate">
                {activity.description}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {activity.actorName} &middot;{' '}
                {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 mt-2" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16 mt-2" />
              <Skeleton className="h-3 w-32 mt-2" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-32" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[...Array(7)].map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-32" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
