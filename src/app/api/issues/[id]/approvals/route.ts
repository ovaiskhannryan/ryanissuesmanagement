import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'
import type { ApprovalType, Stage } from '@prisma/client'

const createApprovalSchema = z.object({
  approverId: z.string(),
  stage: z.enum(['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']),
  type: z.enum(['STAGE_GATE', 'FINANCIAL', 'CLOSURE', 'EVIDENCE_REVIEW', 'SUSTAINABILITY']),
})

// GET /api/issues/[id]/approvals - Get all approvals for an issue
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // Verify the issue exists
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!issue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      )
    }

    const approvals = await prisma.approval.findMany({
      where: { issueId: id },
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
      orderBy: [
        { stage: 'asc' },
        { createdAt: 'desc' },
      ],
    })

    return NextResponse.json(approvals)
  } catch (error) {
    console.error('Error fetching approvals:', error)
    return NextResponse.json(
      { error: 'Failed to fetch approvals' },
      { status: 500 }
    )
  }
}

// POST /api/issues/[id]/approvals - Create an approval request
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { approverId, stage, type } = createApprovalSchema.parse(body)

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Verify the issue exists
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: { id: true, issueNumber: true },
    })

    if (!issue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      )
    }

    // Check if there's already a pending approval of this type for this stage
    const existingApproval = await prisma.approval.findFirst({
      where: {
        issueId: id,
        stage: stage as Stage,
        type: type as ApprovalType,
        status: 'PENDING',
      },
    })

    if (existingApproval) {
      return NextResponse.json(
        { error: 'A pending approval of this type already exists for this stage' },
        { status: 400 }
      )
    }

    // Verify approver exists
    const approver = await prisma.user.findUnique({
      where: { id: approverId },
      select: { id: true, name: true },
    })

    if (!approver) {
      return NextResponse.json(
        { error: 'Approver not found' },
        { status: 404 }
      )
    }

    // Create approval request and notification in a transaction
    const approval = await prisma.$transaction(async (tx) => {
      // Create the approval
      const newApproval = await tx.approval.create({
        data: {
          issueId: id,
          approverId,
          stage: stage as Stage,
          type: type as ApprovalType,
          status: 'PENDING',
        },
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
      })

      // Create audit log
      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: 'APPROVAL_REQUESTED',
          entityType: 'Approval',
          entityId: newApproval.id,
          details: JSON.stringify({
            type,
            stage,
            approverId,
            approverName: approver.name,
          }),
        },
      })

      // Create notification for approver
      await tx.notification.create({
        data: {
          userId: approverId,
          issueId: id,
          type: 'APPROVAL_NEEDED',
          title: 'Approval Required',
          message: `${type.replace('_', ' ')} approval requested for ${issue.issueNumber}`,
          priority: 'URGENT',
        },
      })

      return newApproval
    })

    return NextResponse.json(approval, { status: 201 })
  } catch (error) {
    console.error('Error creating approval:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to create approval request' },
      { status: 500 }
    )
  }
}
