import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'

// GET /api/approvals - Fetch approvals for the current user
export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()

    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const status = searchParams.get('status') || 'PENDING'
    const showAll = searchParams.get('all') === 'true' // Admin override to see all

    // Build filter - by default, only show approvals assigned to current user
    const where: Record<string, unknown> = {
      approverId: currentUser.id, // Always filter to current user's approvals
    }

    // Admin/Issues Management can optionally see all approvals
    if (showAll && ['ADMIN', 'ISSUES_MANAGEMENT'].includes(currentUser.role)) {
      delete where.approverId
    }

    // Filter by status
    if (status && status !== 'all') {
      where.status = status
    }

    const approvals = await prisma.approval.findMany({
      where,
      include: {
        issue: {
          select: {
            id: true,
            issueNumber: true,
            title: true,
            stage: true,
            priority: true,
            clientName: true,
            practiceArea: true,
            financialExposure: true,
            createdAt: true,
            reporter: {
              select: { id: true, name: true, role: true },
            },
            owner: {
              select: { id: true, name: true, role: true },
            },
          },
        },
        approver: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: [
        { status: 'asc' }, // PENDING first
        { createdAt: 'desc' },
      ],
    })

    // Transform to include requester info (the reporter of the issue)
    const transformedApprovals = approvals.map(a => ({
      ...a,
      requester: a.issue.reporter || a.issue.owner || { id: '', name: 'Unknown', role: 'UNKNOWN' },
    }))

    // Group by status for counts (for current user)
    const counts = await prisma.approval.groupBy({
      by: ['status'],
      where: { approverId: currentUser.id },
      _count: { id: true },
    })

    const countsByStatus = counts.reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count.id
        return acc
      },
      {} as Record<string, number>
    )

    return NextResponse.json({
      data: transformedApprovals,
      approvals: transformedApprovals, // Legacy field
      counts: countsByStatus,
      currentUserId: currentUser.id,
    })
  } catch (error) {
    console.error('Error fetching approvals:', error)
    return NextResponse.json(
      { error: 'Failed to fetch approvals' },
      { status: 500 }
    )
  }
}
