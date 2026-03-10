import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// GET /api/audit-log - Get paginated audit log with filters
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')
    const userId = searchParams.get('userId')
    const action = searchParams.get('action')
    const from = searchParams.get('from')
    const to = searchParams.get('to')

    // Build where clause
    const where: {
      actorId?: string
      action?: string
      createdAt?: { gte?: Date; lte?: Date }
    } = {}

    if (userId) {
      where.actorId = userId
    }

    if (action) {
      where.action = action
    }

    if (from || to) {
      where.createdAt = {}
      if (from) {
        where.createdAt.gte = new Date(from)
      }
      if (to) {
        where.createdAt.lte = new Date(to)
      }
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: {
            select: { id: true, name: true, email: true },
          },
          issue: {
            select: { id: true, issueNumber: true, title: true },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ])

    // Get distinct actions for filter dropdown
    const distinctActions = await prisma.auditLog.findMany({
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    })

    return NextResponse.json({
      logs,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      availableActions: distinctActions.map((a) => a.action),
    })
  } catch (error) {
    console.error('Error fetching audit logs:', error)
    return NextResponse.json({ error: 'Failed to fetch audit logs' }, { status: 500 })
  }
}
