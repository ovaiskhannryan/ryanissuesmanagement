import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import type { Stage, Priority, FinancialStatus, Prisma } from '@prisma/client'

// Build role-based where clause
function getRoleBasedWhereClause(user: { id: string; role: string; practiceArea?: string | null }): Prisma.IssueWhereInput {
  switch (user.role) {
    case 'REPORTER':
      // Reporters can only see their own reported issues
      return { reporterId: user.id }
    case 'QA_BP':
      // QA_BP sees issues assigned to them OR in their practice area
      return {
        OR: [
          { assignments: { some: { userId: user.id, isActive: true } } },
          ...(user.practiceArea ? [{ practiceArea: user.practiceArea }] : []),
        ],
      }
    case 'PRACTICE_LEAD':
      // Practice Leads see issues in their practice area OR assigned to them
      return {
        OR: [
          { assignments: { some: { userId: user.id, isActive: true } } },
          { ownerId: user.id },
          ...(user.practiceArea ? [{ practiceArea: user.practiceArea }] : []),
        ],
      }
    case 'LEGAL':
      // Legal sees assigned issues or issues in ANALYZE/REMEDIATE stages
      return {
        OR: [
          { assignments: { some: { userId: user.id, isActive: true } } },
          { stage: { in: ['ANALYZE', 'REMEDIATE'] } },
        ],
      }
    case 'AR_FINANCE':
      // AR_FINANCE sees assigned issues or issues in REMEDIATE stage with financial data
      return {
        OR: [
          { assignments: { some: { userId: user.id, isActive: true } } },
          { stage: 'REMEDIATE', financialExposure: { not: null } },
        ],
      }
    // QA_VP, ISSUES_MANAGEMENT, ADMIN, LEADERSHIP can see all issues
    default:
      return {}
  }
}

// GET /api/dashboard - Return aggregated dashboard data
export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()

    // Build role-based filter
    const roleFilter = currentUser ? getRoleBasedWhereClause(currentUser) : {}

    // Run all queries in parallel for performance
    const [
      totalIssues,
      openIssues,
      pendingApprovals,
      overdueIssues,
      issuesByStageRaw,
      issuesByPriorityRaw,
      issuesByPracticeAreaRaw,
      recentActivity,
      financialSummaryRaw,
      topOverdue,
      trendData,
      myOpenIssues,
    ] = await Promise.all([
      // Total issues count (role-filtered)
      prisma.issue.count({ where: roleFilter }),

      // Open issues count (not COMPLETE, role-filtered)
      prisma.issue.count({
        where: { ...roleFilter, stage: { not: 'COMPLETE' } },
      }),

      // Pending approvals count (for current user if authenticated)
      prisma.approval.count({
        where: {
          status: 'PENDING',
          ...(currentUser ? { approverId: currentUser.id } : {}),
        },
      }),

      // Overdue issues count (past targetCloseDate and not complete, role-filtered)
      prisma.issue.count({
        where: {
          ...roleFilter,
          targetCloseDate: { lt: new Date() },
          stage: { not: 'COMPLETE' },
        },
      }),

      // Issues grouped by stage (role-filtered)
      prisma.issue.groupBy({
        by: ['stage'],
        where: roleFilter,
        _count: { id: true },
      }),

      // Issues grouped by priority (role-filtered)
      prisma.issue.groupBy({
        by: ['priority'],
        where: roleFilter,
        _count: { id: true },
      }),

      // Issues grouped by practice area (role-filtered)
      prisma.issue.groupBy({
        by: ['practiceArea'],
        where: { ...roleFilter, practiceArea: { not: null } },
        _count: { id: true },
        _sum: { financialExposure: true },
      }),

      // Recent activity (last 20 audit log entries)
      prisma.auditLog.findMany({
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, name: true } },
          issue: { select: { id: true, issueNumber: true, title: true } },
        },
      }),

      // Financial exposure summary by status (role-filtered)
      prisma.issue.groupBy({
        by: ['financialStatus'],
        where: roleFilter,
        _sum: { financialExposure: true, projectedAmount: true, finalAmount: true },
        _count: { id: true },
      }),

      // Top 5 overdue issues (role-filtered)
      prisma.issue.findMany({
        where: {
          ...roleFilter,
          targetCloseDate: { lt: new Date() },
          stage: { not: 'COMPLETE' },
        },
        select: {
          id: true,
          issueNumber: true,
          title: true,
          stage: true,
          priority: true,
          targetCloseDate: true,
          financialExposure: true,
          clientName: true,
          owner: {
            select: { id: true, name: true },
          },
        },
        orderBy: { targetCloseDate: 'asc' },
        take: 5,
      }),

      // Issues created in last 30 days (trend data by day)
      prisma.$queryRaw`
        SELECT
          DATE(createdAt) as date,
          COUNT(*) as count
        FROM Issue
        WHERE createdAt >= datetime('now', '-30 days')
        GROUP BY DATE(createdAt)
        ORDER BY date ASC
      ` as Promise<{ date: string; count: bigint }[]>,

      // My open issues (top 5 for current user)
      currentUser
        ? prisma.issue.findMany({
            where: {
              stage: { not: 'COMPLETE' },
              OR: [
                { ownerId: currentUser.id },
                { reporterId: currentUser.id },
                {
                  assignments: {
                    some: {
                      userId: currentUser.id,
                      isActive: true,
                    },
                  },
                },
              ],
            },
            select: {
              id: true,
              issueNumber: true,
              title: true,
              stage: true,
              priority: true,
              createdAt: true,
              targetCloseDate: true,
            },
            orderBy: { updatedAt: 'desc' },
            take: 5,
          })
        : Promise.resolve([]),
    ])

    // Process issues by stage
    const issuesByStage: Record<Stage, number> = {
      INTAKE: 0,
      TRIAGE: 0,
      ANALYZE: 0,
      REMEDIATE: 0,
      SUSTAIN: 0,
      CLOSURE: 0,
      COMPLETE: 0,
    }
    issuesByStageRaw.forEach((item) => {
      issuesByStage[item.stage] = item._count.id
    })

    // Process issues by priority
    const issuesByPriority: Record<Priority, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      VERY_HIGH: 0,
      CRITICAL: 0,
    }
    issuesByPriorityRaw.forEach((item) => {
      issuesByPriority[item.priority] = item._count.id
    })

    // Process issues by practice area
    const issuesByPracticeArea = issuesByPracticeAreaRaw
      .filter((item) => item.practiceArea)
      .map((item) => ({
        practiceArea: item.practiceArea!,
        count: item._count.id,
        totalExposure: item._sum.financialExposure || 0,
      }))
      .sort((a, b) => b.count - a.count)

    // Process recent activity
    const activities = recentActivity.map((log) => ({
      id: log.id,
      type: log.action,
      description: getActivityDescription(log.action, log.details),
      issueId: log.issue?.id || null,
      issueNumber: log.issue?.issueNumber || 'N/A',
      actorName: log.actor.name,
      createdAt: log.createdAt,
    }))

    // Process financial summary
    const financialSummary: Record<FinancialStatus, { count: number; exposure: number; projected: number; final: number }> = {
      INITIAL: { count: 0, exposure: 0, projected: 0, final: 0 },
      PENDING: { count: 0, exposure: 0, projected: 0, final: 0 },
      PROJECTED: { count: 0, exposure: 0, projected: 0, final: 0 },
      FINAL: { count: 0, exposure: 0, projected: 0, final: 0 },
    }
    financialSummaryRaw.forEach((item) => {
      financialSummary[item.financialStatus] = {
        count: item._count.id,
        exposure: item._sum.financialExposure || 0,
        projected: item._sum.projectedAmount || 0,
        final: item._sum.finalAmount || 0,
      }
    })

    // Process trend data
    const issueTrend = trendData.map((item) => ({
      date: item.date,
      count: Number(item.count),
    }))

    return NextResponse.json({
      stats: {
        totalIssues,
        openIssues,
        pendingApprovals,
        overdueItems: overdueIssues,
      },
      issuesByStage,
      issuesByPriority,
      issuesByPracticeArea,
      recentActivity: activities,
      financialSummary,
      topOverdueIssues: topOverdue,
      issueTrend,
      myOpenIssues,
      userRole: currentUser?.role || null,
    })
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    return NextResponse.json(
      { error: 'Failed to fetch dashboard data' },
      { status: 500 }
    )
  }
}

function getActivityDescription(action: string, details: string | null): string {
  const detailsObj = details ? JSON.parse(details) : {}

  switch (action) {
    case 'ISSUE_CREATED':
      return 'Created a new issue'
    case 'ISSUE_UPDATED':
      const fields = detailsObj.changedFields?.join(', ') || 'fields'
      return `Updated ${fields}`
    case 'STAGE_ADVANCED':
      return `Stage advanced from ${detailsObj.fromStage} to ${detailsObj.toStage}`
    case 'COMMENT_ADDED':
      return 'Added a comment'
    case 'APPROVAL_REQUESTED':
      return `Requested ${detailsObj.type || ''} approval`
    case 'APPROVAL_GRANTED':
      return `Approved ${detailsObj.type || ''} request`
    case 'APPROVAL_REJECTED':
      return `Rejected ${detailsObj.type || ''} request`
    case 'TASK_CREATED':
      return 'Created a remediation task'
    case 'TASK_UPDATED':
      return 'Updated a task'
    case 'TASK_COMPLETED':
      return 'Completed a task'
    case 'TASK_DELETED':
      return 'Deleted a task'
    default:
      return action.toLowerCase().replace(/_/g, ' ')
  }
}
