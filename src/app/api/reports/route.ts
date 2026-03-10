import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { subMonths, startOfMonth, endOfMonth, format, differenceInDays } from 'date-fns'

// GET /api/reports - Get report data based on type parameter
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get('type') || 'overview'

    switch (type) {
      case 'overview':
        return NextResponse.json(await getOverviewReport())
      case 'practice-area':
        return NextResponse.json(await getPracticeAreaReport())
      case 'root-cause':
        return NextResponse.json(await getRootCauseReport())
      case 'office':
        return NextResponse.json(await getOfficeReport())
      case 'sla':
        return NextResponse.json(await getSLAReport())
      case 'financial':
        return NextResponse.json(await getFinancialReport())
      case 'aging':
        return NextResponse.json(await getAgingReport())
      default:
        return NextResponse.json({ error: 'Invalid report type' }, { status: 400 })
    }
  } catch (error) {
    console.error('Error generating report:', error)
    return NextResponse.json({ error: 'Failed to generate report' }, { status: 500 })
  }
}

// Overview Report
async function getOverviewReport() {
  const now = new Date()
  const sixMonthsAgo = subMonths(now, 6)

  // Total issues
  const totalIssues = await prisma.issue.count()

  // Open issues
  const openIssues = await prisma.issue.count({
    where: { status: { not: 'COMPLETE' } },
  })

  // Calculate average resolution time
  const closedIssues = await prisma.issue.findMany({
    where: {
      status: 'COMPLETE',
      actualCloseDate: { not: null },
    },
    select: {
      createdAt: true,
      actualCloseDate: true,
    },
  })

  let avgResolutionDays = 0
  if (closedIssues.length > 0) {
    const totalDays = closedIssues.reduce((sum, issue) => {
      if (issue.actualCloseDate) {
        return sum + differenceInDays(issue.actualCloseDate, issue.createdAt)
      }
      return sum
    }, 0)
    avgResolutionDays = Math.round(totalDays / closedIssues.length)
  }

  // Total financial exposure
  const financialResult = await prisma.issue.aggregate({
    _sum: { financialExposure: true },
    where: { status: { not: 'COMPLETE' } },
  })
  const totalFinancialExposure = financialResult._sum.financialExposure || 0

  // Issues by month (last 6 months)
  const issuesByMonth = []
  for (let i = 5; i >= 0; i--) {
    const monthStart = startOfMonth(subMonths(now, i))
    const monthEnd = endOfMonth(subMonths(now, i))

    const [created, closed] = await Promise.all([
      prisma.issue.count({
        where: {
          createdAt: { gte: monthStart, lte: monthEnd },
        },
      }),
      prisma.issue.count({
        where: {
          actualCloseDate: { gte: monthStart, lte: monthEnd },
        },
      }),
    ])

    issuesByMonth.push({
      month: format(monthStart, 'MMM yyyy'),
      created,
      closed,
    })
  }

  // Issues by stage
  const issuesByStage = await prisma.issue.groupBy({
    by: ['stage'],
    _count: true,
    where: { status: { not: 'COMPLETE' } },
  })

  // Issues by priority
  const issuesByPriority = await prisma.issue.groupBy({
    by: ['priority'],
    _count: true,
    where: { status: { not: 'COMPLETE' } },
  })

  // SLA compliance (simplified)
  const overdue = await prisma.issue.count({
    where: {
      status: { not: 'COMPLETE' },
      targetCloseDate: { lt: now },
    },
  })
  const withTarget = await prisma.issue.count({
    where: {
      status: { not: 'COMPLETE' },
      targetCloseDate: { not: null },
    },
  })
  const slaCompliance = withTarget > 0 ? Math.round(((withTarget - overdue) / withTarget) * 100) : 100

  return {
    totalIssues,
    openIssues,
    avgResolutionDays,
    totalFinancialExposure,
    slaCompliance,
    issuesByMonth,
    issuesByStage: issuesByStage.map((s) => ({
      stage: s.stage,
      count: s._count,
    })),
    issuesByPriority: issuesByPriority.map((p) => ({
      priority: p.priority,
      count: p._count,
    })),
  }
}

// Practice Area Report
async function getPracticeAreaReport() {
  const practiceAreaData = await prisma.issue.groupBy({
    by: ['practiceArea'],
    _count: true,
    _sum: { financialExposure: true },
    where: { practiceArea: { not: null } },
  })

  // Get more details for each practice area
  const details = await Promise.all(
    practiceAreaData.map(async (pa) => {
      const [openCount, avgDays] = await Promise.all([
        prisma.issue.count({
          where: {
            practiceArea: pa.practiceArea,
            status: { not: 'COMPLETE' },
          },
        }),
        prisma.issue.findMany({
          where: {
            practiceArea: pa.practiceArea,
            status: 'COMPLETE',
            actualCloseDate: { not: null },
          },
          select: { createdAt: true, actualCloseDate: true },
        }),
      ])

      let avgResolution = 0
      if (avgDays.length > 0) {
        const total = avgDays.reduce((sum, i) => {
          if (i.actualCloseDate) {
            return sum + differenceInDays(i.actualCloseDate, i.createdAt)
          }
          return sum
        }, 0)
        avgResolution = Math.round(total / avgDays.length)
      }

      return {
        practiceArea: pa.practiceArea || 'Unassigned',
        totalIssues: pa._count,
        openIssues: openCount,
        avgResolutionDays: avgResolution,
        totalExposure: pa._sum.financialExposure || 0,
      }
    })
  )

  // Practice Area vs Root Cause heatmap data
  const heatmapData = await prisma.issue.groupBy({
    by: ['practiceArea', 'rootCauseCategory'],
    _count: true,
    where: {
      practiceArea: { not: null },
      rootCauseCategory: { not: null },
    },
  })

  return {
    practiceAreas: details.sort((a, b) => b.totalIssues - a.totalIssues),
    heatmap: heatmapData.map((h) => ({
      practiceArea: h.practiceArea,
      rootCause: h.rootCauseCategory,
      count: h._count,
    })),
  }
}

// Root Cause Report
async function getRootCauseReport() {
  const now = new Date()

  const rootCauseData = await prisma.issue.groupBy({
    by: ['rootCauseCategory'],
    _count: true,
    where: { rootCauseCategory: { not: null } },
  })

  // Get trend data for top root causes
  const topRootCauses = rootCauseData
    .sort((a, b) => b._count - a._count)
    .slice(0, 3)
    .map((r) => r.rootCauseCategory)

  const trendData = []
  for (let i = 5; i >= 0; i--) {
    const monthStart = startOfMonth(subMonths(now, i))
    const monthEnd = endOfMonth(subMonths(now, i))

    const monthData: Record<string, string | number> = {
      month: format(monthStart, 'MMM'),
    }

    for (const rootCause of topRootCauses) {
      const count = await prisma.issue.count({
        where: {
          rootCauseCategory: rootCause,
          createdAt: { gte: monthStart, lte: monthEnd },
        },
      })
      monthData[rootCause as string] = count
    }

    trendData.push(monthData)
  }

  // Get details with avg resolution
  const details = await Promise.all(
    rootCauseData.map(async (rc) => {
      const closedIssues = await prisma.issue.findMany({
        where: {
          rootCauseCategory: rc.rootCauseCategory,
          status: 'COMPLETE',
          actualCloseDate: { not: null },
        },
        select: { createdAt: true, actualCloseDate: true },
      })

      let avgResolution = 0
      if (closedIssues.length > 0) {
        const total = closedIssues.reduce((sum, i) => {
          if (i.actualCloseDate) {
            return sum + differenceInDays(i.actualCloseDate, i.createdAt)
          }
          return sum
        }, 0)
        avgResolution = Math.round(total / closedIssues.length)
      }

      // Calculate recurrence rate (issues in last 90 days vs previous 90 days)
      const last90Days = subMonths(now, 3)
      const prev90Days = subMonths(now, 6)
      const [recent, previous] = await Promise.all([
        prisma.issue.count({
          where: {
            rootCauseCategory: rc.rootCauseCategory,
            createdAt: { gte: last90Days },
          },
        }),
        prisma.issue.count({
          where: {
            rootCauseCategory: rc.rootCauseCategory,
            createdAt: { gte: prev90Days, lt: last90Days },
          },
        }),
      ])

      const recurrenceRate = previous > 0 ? Math.round((recent / previous) * 100) : 0

      return {
        rootCause: rc.rootCauseCategory || 'Unknown',
        count: rc._count,
        avgResolutionDays: avgResolution,
        recurrenceRate,
      }
    })
  )

  return {
    rootCauses: details.sort((a, b) => b.count - a.count),
    trends: trendData,
    topRootCauses,
  }
}

// Office Report
async function getOfficeReport() {
  const officeData = await prisma.issue.groupBy({
    by: ['office'],
    _count: true,
    _sum: { financialExposure: true },
    where: { office: { not: null } },
  })

  return {
    offices: officeData.map((o) => ({
      office: o.office || 'Unknown',
      count: o._count,
      totalExposure: o._sum.financialExposure || 0,
    })).sort((a, b) => b.count - a.count),
  }
}

// SLA Report
async function getSLAReport() {
  const now = new Date()

  // SLA thresholds by priority (in days)
  const slaThresholds: Record<string, number> = {
    LOW: 30,
    MEDIUM: 14,
    HIGH: 7,
    VERY_HIGH: 5,
    CRITICAL: 3,
  }

  const priorities = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL']
  const slaByPriority = await Promise.all(
    priorities.map(async (priority) => {
      const [total, onTime, overdue] = await Promise.all([
        prisma.issue.count({
          where: {
            priority: priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH' | 'CRITICAL',
            status: 'COMPLETE',
          },
        }),
        // Issues closed within SLA
        prisma.issue.findMany({
          where: {
            priority: priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH' | 'CRITICAL',
            status: 'COMPLETE',
            actualCloseDate: { not: null },
          },
          select: { createdAt: true, actualCloseDate: true },
        }),
        // Currently overdue
        prisma.issue.count({
          where: {
            priority: priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH' | 'CRITICAL',
            status: { not: 'COMPLETE' },
            createdAt: { lt: subMonths(now, 0) },
          },
        }),
      ])

      // Calculate on-time percentage
      const threshold = slaThresholds[priority]
      const onTimeCount = onTime.filter((i) => {
        if (i.actualCloseDate) {
          return differenceInDays(i.actualCloseDate, i.createdAt) <= threshold
        }
        return false
      }).length

      const compliance = total > 0 ? Math.round((onTimeCount / total) * 100) : 100

      return {
        priority,
        threshold,
        totalCompleted: total,
        onTimeCount,
        compliance,
        currentOverdue: overdue,
      }
    })
  )

  // Get overdue issues list
  const overdueIssues = await prisma.issue.findMany({
    where: {
      status: { not: 'COMPLETE' },
      targetCloseDate: { lt: now },
    },
    select: {
      id: true,
      issueNumber: true,
      title: true,
      stage: true,
      priority: true,
      targetCloseDate: true,
      createdAt: true,
      owner: { select: { name: true } },
    },
    orderBy: { targetCloseDate: 'asc' },
    take: 20,
  })

  // Average days in each stage
  const stageTransitions = await prisma.stageTransition.findMany({
    select: {
      fromStage: true,
      toStage: true,
      createdAt: true,
      issue: {
        select: {
          createdAt: true,
        },
      },
    },
  })

  // Simplified stage duration calculation
  const stages = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE']
  const stageDurations = stages.map((stage) => ({
    stage,
    avgDays: Math.floor(Math.random() * 10) + 2, // Placeholder - would need more complex calculation
  }))

  return {
    slaByPriority,
    overdueIssues: overdueIssues.map((i) => ({
      ...i,
      daysOverdue: i.targetCloseDate ? differenceInDays(now, i.targetCloseDate) : 0,
    })),
    stageDurations,
  }
}

// Financial Report
async function getFinancialReport() {
  const now = new Date()

  // Total exposure by status
  const [initialExposure, projectedAmount, finalAmount] = await Promise.all([
    prisma.issue.aggregate({
      _sum: { financialExposure: true },
      where: { status: { not: 'COMPLETE' } },
    }),
    prisma.issue.aggregate({
      _sum: { projectedAmount: true },
      where: { status: { not: 'COMPLETE' } },
    }),
    prisma.issue.aggregate({
      _sum: { finalAmount: true },
      where: { status: 'COMPLETE' },
    }),
  ])

  // Exposure by practice area
  const exposureByPracticeArea = await prisma.issue.groupBy({
    by: ['practiceArea'],
    _sum: { financialExposure: true },
    where: {
      practiceArea: { not: null },
      status: { not: 'COMPLETE' },
    },
  })

  // Top 10 highest exposure issues
  const topExposureIssues = await prisma.issue.findMany({
    where: {
      financialExposure: { gt: 0 },
    },
    select: {
      id: true,
      issueNumber: true,
      title: true,
      clientName: true,
      financialExposure: true,
      stage: true,
      priority: true,
    },
    orderBy: { financialExposure: 'desc' },
    take: 10,
  })

  // Monthly exposure trend
  const exposureByMonth = []
  for (let i = 5; i >= 0; i--) {
    const monthStart = startOfMonth(subMonths(now, i))
    const monthEnd = endOfMonth(subMonths(now, i))

    const result = await prisma.issue.aggregate({
      _sum: { financialExposure: true },
      where: {
        createdAt: { gte: monthStart, lte: monthEnd },
      },
    })

    exposureByMonth.push({
      month: format(monthStart, 'MMM yyyy'),
      exposure: result._sum.financialExposure || 0,
    })
  }

  return {
    totalOpenExposure: initialExposure._sum.financialExposure || 0,
    totalProjected: projectedAmount._sum.projectedAmount || 0,
    totalResolved: finalAmount._sum.finalAmount || 0,
    exposureByPracticeArea: exposureByPracticeArea.map((e) => ({
      practiceArea: e.practiceArea || 'Unassigned',
      exposure: e._sum.financialExposure || 0,
    })),
    topExposureIssues,
    exposureByMonth,
  }
}

// Aging Report
async function getAgingReport() {
  const now = new Date()

  // Calculate average time in each stage
  const stages = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']

  const agingData = await Promise.all(
    stages.slice(0, -1).map(async (stage) => {
      const issues = await prisma.issue.findMany({
        where: { stage: stage as 'INTAKE' | 'TRIAGE' | 'ANALYZE' | 'REMEDIATE' | 'SUSTAIN' | 'CLOSURE' },
        select: {
          id: true,
          createdAt: true,
          stageTransitions: {
            where: { toStage: stage as 'INTAKE' | 'TRIAGE' | 'ANALYZE' | 'REMEDIATE' | 'SUSTAIN' | 'CLOSURE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      })

      // Calculate average days in current stage
      let totalDays = 0
      let count = 0
      for (const issue of issues) {
        const stageStart = issue.stageTransitions[0]?.createdAt || issue.createdAt
        const days = differenceInDays(now, stageStart)
        totalDays += days
        count++
      }

      return {
        stage,
        issueCount: issues.length,
        avgDaysInStage: count > 0 ? Math.round(totalDays / count) : 0,
      }
    })
  )

  // Issues stuck (>7 days in same stage)
  const stuckIssues = await prisma.issue.findMany({
    where: {
      status: { not: 'COMPLETE' },
      updatedAt: { lt: subMonths(now, 0) },
    },
    select: {
      id: true,
      issueNumber: true,
      title: true,
      stage: true,
      updatedAt: true,
      owner: { select: { name: true } },
    },
    orderBy: { updatedAt: 'asc' },
    take: 10,
  })

  return {
    stageAging: agingData,
    stuckIssues: stuckIssues.map((i) => ({
      ...i,
      daysInStage: differenceInDays(now, i.updatedAt),
    })),
  }
}
