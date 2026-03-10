import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import {
  advanceStage,
  canAdvanceStage,
  autoAssign,
  createAssignments,
  revertStage,
  getPreviousStage,
  createNextStageApprovals,
} from '@/lib/workflow-engine'
import { STAGE_CONFIG } from '@/lib/constants'
import { z } from 'zod'
import type { Stage } from '@prisma/client'

const approvalDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().optional(),
})

// GET /api/approvals/[id] - Get a single approval
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const approval = await prisma.approval.findUnique({
      where: { id },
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
    })

    if (!approval) {
      return NextResponse.json(
        { error: 'Approval not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(approval)
  } catch (error) {
    console.error('Error fetching approval:', error)
    return NextResponse.json(
      { error: 'Failed to fetch approval' },
      { status: 500 }
    )
  }
}

// PATCH /api/approvals/[id] - Approve or reject
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { status, comments } = approvalDecisionSchema.parse(body)

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get the approval
    const approval = await prisma.approval.findUnique({
      where: { id },
      include: {
        issue: {
          select: {
            id: true,
            issueNumber: true,
            stage: true,
            practiceArea: true,
            office: true,
            priority: true,
          },
        },
      },
    })

    if (!approval) {
      return NextResponse.json(
        { error: 'Approval not found' },
        { status: 404 }
      )
    }

    // Check if approval is still pending
    if (approval.status !== 'PENDING') {
      return NextResponse.json(
        { error: 'Approval has already been processed' },
        { status: 400 }
      )
    }

    // Check if current user is the approver or has admin rights
    if (approval.approverId !== currentUser.id && currentUser.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'You are not authorized to process this approval' },
        { status: 403 }
      )
    }

    // Update approval and create audit log in a transaction
    const updatedApproval = await prisma.$transaction(async (tx) => {
      const updated = await tx.approval.update({
        where: { id },
        data: {
          status,
          comments,
          decidedAt: new Date(),
        },
        include: {
          issue: true,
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
          issueId: approval.issue.id,
          actorId: currentUser.id,
          action: status === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED',
          entityType: 'Approval',
          entityId: id,
          details: JSON.stringify({
            type: approval.type,
            stage: approval.stage,
            comments,
          }),
        },
      })

      // Create notification for issue owner/reporter
      const issue = await tx.issue.findUnique({
        where: { id: approval.issue.id },
        select: { reporterId: true, ownerId: true, issueNumber: true },
      })

      if (issue) {
        const notifyUsers = [issue.reporterId, issue.ownerId].filter(
          (userId) => userId && userId !== currentUser.id
        )

        for (const userId of notifyUsers) {
          if (userId) {
            await tx.notification.create({
              data: {
                userId,
                issueId: approval.issue.id,
                type: status === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED',
                title: status === 'APPROVED' ? 'Approval Granted' : 'Approval Rejected',
                message: `${approval.type} approval for ${issue.issueNumber} has been ${status.toLowerCase()}`,
                priority: status === 'REJECTED' ? 'URGENT' : 'NORMAL',
              },
            })
          }
        }
      }

      return updated
    })

    // If approved, check if all required approvals for stage gate are met
    if (status === 'APPROVED' && approval.type === 'STAGE_GATE') {
      await checkAndAutoAdvanceStage(approval.issue.id, approval.stage)
    }

    // If REJECTED, send the issue back to the previous stage
    if (status === 'REJECTED') {
      await sendBackOnRejection(
        approval.issue.id,
        approval.issue.stage,
        approval.stage,
        currentUser.id,
        currentUser.name,
        comments || 'Approval rejected',
        approval.issue
      )
    }

    return NextResponse.json(updatedApproval)
  } catch (error) {
    console.error('Error processing approval:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to process approval' },
      { status: 500 }
    )
  }
}

/**
 * Check if all required approvals are met and auto-advance the issue
 */
async function checkAndAutoAdvanceStage(issueId: string, currentStage: Stage) {
  try {
    // Get the issue with all fields needed for auto-advance and approval creation
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      select: {
        stage: true,
        practiceArea: true,
        office: true,
        priority: true,
        issueNumber: true,
        riskRating: true,
        financialExposure: true,
      },
    })

    if (!issue || issue.stage !== currentStage) {
      return // Stage already changed or issue not found
    }

    // Determine next stage
    const stageOrder: Stage[] = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']
    const currentIndex = stageOrder.indexOf(currentStage)
    const nextStage = currentIndex < stageOrder.length - 1 ? stageOrder[currentIndex + 1] : null

    if (!nextStage) return

    // Check if can advance
    const validation = await canAdvanceStage(issueId, nextStage)

    if (validation.allowed) {
      // Get system user for auto-advance
      const systemUser = await prisma.user.findFirst({
        where: { role: 'ADMIN' },
        select: { id: true },
      })

      if (systemUser) {
        // Advance the stage
        await advanceStage(issueId, nextStage, systemUser.id, 'Auto-advanced after all approvals granted')

        // Create approval records for the NEXT stage gate (so approval is ready)
        try {
          await createNextStageApprovals(issueId, nextStage, {
            issueNumber: issue.issueNumber,
            riskRating: issue.riskRating,
            financialExposure: issue.financialExposure,
          })
        } catch (approvalError) {
          console.error('[checkAndAutoAdvanceStage] Error creating approval records:', approvalError)
          // Don't fail - approvals can be created manually if needed
        }

        // Auto-assign for new stage
        const assignments = await autoAssign({
          id: issueId,
          stage: nextStage,
          practiceArea: issue.practiceArea,
          office: issue.office,
          priority: issue.priority,
        })

        if (assignments.length > 0) {
          await createAssignments(issueId, nextStage, assignments)
        }
      }
    }
  } catch (error) {
    console.error('Error in auto-advance:', error)
    // Don't throw - this is a background operation
  }
}

/**
 * Send the issue back to the previous stage when an approval is rejected
 */
async function sendBackOnRejection(
  issueId: string,
  currentIssueStage: Stage,
  approvalStage: Stage,
  rejecterId: string,
  rejecterName: string,
  reason: string,
  issueData: { practiceArea: string | null; office: string | null; priority: string; issueNumber: string }
) {
  try {
    // Determine the previous stage based on where the approval was for
    // If the approval stage matches the current issue stage, go back one stage
    // Otherwise, the issue might already be at the right stage
    const previousStage = getPreviousStage(approvalStage)

    if (!previousStage) {
      console.log(`[sendBackOnRejection] No previous stage for ${approvalStage}, issue stays at current stage`)
      return
    }

    // Only revert if the issue is currently at or after the approval stage
    const stageOrder: Stage[] = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']
    const currentIndex = stageOrder.indexOf(currentIssueStage)
    const approvalIndex = stageOrder.indexOf(approvalStage)

    if (currentIndex < approvalIndex) {
      console.log(`[sendBackOnRejection] Issue is at ${currentIssueStage}, already before ${approvalStage}`)
      return
    }

    // Revert the issue to the previous stage
    const result = await revertStage(
      issueId,
      previousStage,
      rejecterId,
      reason
    )

    if (!result.success) {
      console.error(`[sendBackOnRejection] Failed to revert stage: ${result.error}`)
      return
    }

    const fromStageName = STAGE_CONFIG[currentIssueStage].name
    const toStageName = STAGE_CONFIG[previousStage].name

    console.log(`[sendBackOnRejection] Reverted issue ${issueData.issueNumber} from ${fromStageName} to ${toStageName}`)

    // Re-assign for the previous stage
    const assignments = await autoAssign({
      id: issueId,
      stage: previousStage,
      practiceArea: issueData.practiceArea,
      office: issueData.office,
      priority: issueData.priority,
    })

    if (assignments.length > 0) {
      await createAssignments(issueId, previousStage, assignments)
      console.log(`[sendBackOnRejection] Assigned ${assignments.length} user(s) to ${toStageName}`)
    }

    // Get the issue's reporter and owner to notify
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      select: {
        reporterId: true,
        ownerId: true,
        assignments: {
          where: { isActive: true },
          select: { userId: true },
        },
      },
    })

    if (issue) {
      // Notify all relevant users
      const notifyUsers = new Set<string>()
      if (issue.reporterId) notifyUsers.add(issue.reporterId)
      if (issue.ownerId) notifyUsers.add(issue.ownerId)
      issue.assignments?.forEach(a => notifyUsers.add(a.userId))
      notifyUsers.delete(rejecterId) // Don't notify the rejecter

      for (const userId of notifyUsers) {
        await prisma.notification.create({
          data: {
            userId,
            issueId,
            type: 'STAGE_REVERTED',
            title: 'Issue Sent Back',
            message: `Issue ${issueData.issueNumber} has been sent back to ${toStageName}. Reason: ${reason}`,
            priority: 'URGENT',
          },
        })
      }
    }
  } catch (error) {
    console.error('[sendBackOnRejection] Error:', error)
    // Don't throw - this is a background operation
  }
}
