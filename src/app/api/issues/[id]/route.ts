import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { ROLE_PERMISSIONS } from '@/lib/constants'
import { z } from 'zod'

// Schema for updating an issue
const updateIssueSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().min(1).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL']).optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'PENDING_APPROVAL', 'BLOCKED', 'CLOSED', 'COMPLETE']).optional(),
  riskRating: z.enum(['LOW', 'MODERATE', 'HIGH', 'VERY_HIGH']).optional().nullable(),
  issueType: z.string().optional().nullable(),
  rootCauseCategory: z.string().optional().nullable(),
  rootCauseSummary: z.string().optional().nullable(),
  primaryIssueCategory: z.string().optional().nullable(),
  clientName: z.string().optional().nullable(),
  engagementId: z.string().optional().nullable(),
  practiceArea: z.string().optional().nullable(),
  division: z.string().optional().nullable(),
  office: z.string().optional().nullable(),
  financialExposure: z.number().optional().nullable(),
  pendingImpact: z.number().optional().nullable(),
  financialStatus: z.enum(['INITIAL', 'PENDING', 'PROJECTED', 'FINAL']).optional(),
  financialRemediationType: z.string().optional().nullable(),
  projectedAmount: z.number().optional().nullable(),
  finalAmount: z.number().optional().nullable(),
  ownerId: z.string().optional().nullable(),
  targetCloseDate: z.string().optional().nullable(),
  issueDate: z.string().optional().nullable(),
  discoveryDate: z.string().optional().nullable(),
  aiRiskScore: z.number().min(0).max(100).optional().nullable(),
})

// GET /api/issues/[id] - Fetch single issue with ALL relations
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const issue = await prisma.issue.findUnique({
      where: { id },
      include: {
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            department: true,
            office: true,
            practiceArea: true,
          },
        },
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            department: true,
            office: true,
            practiceArea: true,
          },
        },
        assignments: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                department: true,
                office: true,
              },
            },
          },
          orderBy: { assignedAt: 'desc' },
        },
        approvals: {
          include: {
            approver: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        comments: {
          include: {
            author: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        evidence: {
          orderBy: { uploadedAt: 'desc' },
        },
        tasks: {
          orderBy: [
            { status: 'asc' },
            { dueDate: 'asc' },
            { createdAt: 'desc' },
          ],
        },
        sustainabilityTests: {
          orderBy: { createdAt: 'desc' },
        },
        stageTransitions: {
          orderBy: { createdAt: 'desc' },
        },
        auditLogs: {
          include: {
            actor: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    })

    if (!issue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(issue)
  } catch (error) {
    console.error('Error fetching issue:', error)
    return NextResponse.json(
      { error: 'Failed to fetch issue' },
      { status: 500 }
    )
  }
}

// PATCH /api/issues/[id] - Update issue fields
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const validatedData = updateIssueSchema.parse(body)

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Check role permissions
    const permissions = ROLE_PERMISSIONS[currentUser.role]
    if (!permissions.canEditIssue) {
      return NextResponse.json(
        { error: 'You do not have permission to edit issues' },
        { status: 403 }
      )
    }

    // Get the current issue for audit logging
    const currentIssue = await prisma.issue.findUnique({
      where: { id },
    })

    if (!currentIssue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      )
    }

    // Prepare update data
    const updateData: Record<string, unknown> = {}
    const changes: Record<string, { before: unknown; after: unknown }> = {}

    // Process each field that may have changed
    const fields = Object.keys(validatedData) as Array<keyof typeof validatedData>

    for (const field of fields) {
      const newValue = validatedData[field]
      if (newValue !== undefined) {
        const currentValue = currentIssue[field as keyof typeof currentIssue]

        // Handle date fields
        if (field === 'targetCloseDate' || field === 'issueDate' || field === 'discoveryDate') {
          updateData[field] = newValue ? new Date(newValue as string) : null
          if (String(currentValue) !== String(newValue)) {
            changes[field] = {
              before: currentValue,
              after: newValue ? new Date(newValue as string) : null,
            }
          }
        } else {
          updateData[field] = newValue
          if (currentValue !== newValue) {
            changes[field] = { before: currentValue, after: newValue }
          }
        }
      }
    }

    // Only proceed if there are actual changes
    if (Object.keys(changes).length === 0) {
      return NextResponse.json(currentIssue)
    }

    // Update the issue in a transaction
    const updatedIssue = await prisma.$transaction(async (tx) => {
      // Update the issue
      const issue = await tx.issue.update({
        where: { id },
        data: updateData,
        include: {
          reporter: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
          owner: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
          assignments: {
            where: { isActive: true },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  role: true,
                },
              },
            },
          },
        },
      })

      // Determine the audit action based on what changed
      const changedFields = Object.keys(changes)
      const isRcaUpdate = changedFields.includes('rootCauseCategory') || changedFields.includes('rootCauseSummary')
      const auditAction = isRcaUpdate ? 'RCA_DOCUMENTED' : 'ISSUE_UPDATED'

      // Create audit log with before/after values
      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: auditAction,
          entityType: 'Issue',
          entityId: id,
          details: JSON.stringify({
            changes,
            changedFields,
          }),
        },
      })

      return issue
    })

    return NextResponse.json(updatedIssue)
  } catch (error) {
    console.error('Error updating issue:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update issue' },
      { status: 500 }
    )
  }
}
