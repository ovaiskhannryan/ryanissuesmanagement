import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import {
  canAdvanceStage,
  advanceStage,
  autoAssign,
  createAssignments,
  canUserAdvanceFromStage,
  getNextStages,
  getFriendlyBlockerMessage,
  createNextStageApprovals,
} from '@/lib/workflow-engine'
import { STAGE_CONFIG, ROLE_DISPLAY_NAMES } from '@/lib/constants'
import { z } from 'zod'
import type { Stage, Role } from '@prisma/client'

const advanceStageSchema = z.object({
  targetStage: z.enum(['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']),
  reason: z.string().optional(),
})

// POST /api/issues/[id]/advance - Advance issue to next stage
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { success: false, error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { id } = await params
    const body = await request.json()
    const { targetStage, reason } = advanceStageSchema.parse(body)

    // Verify the issue exists
    const issue = await prisma.issue.findUnique({
      where: { id },
      include: {
        assignments: { where: { isActive: true } },
      },
    })

    if (!issue) {
      return NextResponse.json(
        { success: false, error: 'Issue not found' },
        { status: 404 }
      )
    }

    // Check if user has permission to advance from this stage
    const canAdvance = canUserAdvanceFromStage(currentUser.role as Role, issue.stage)
    if (!canAdvance) {
      const friendlyRole = ROLE_DISPLAY_NAMES[currentUser.role] || currentUser.role
      return NextResponse.json(
        {
          success: false,
          error: `${friendlyRole} role cannot advance issues from ${STAGE_CONFIG[issue.stage].name} stage`,
          code: 'PERMISSION_DENIED',
        },
        { status: 403 }
      )
    }

    // Check if the target stage is a valid next step
    const allowedNextStages = getNextStages(issue.stage)
    if (!allowedNextStages.includes(targetStage as Stage)) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot advance from ${STAGE_CONFIG[issue.stage].name} to ${STAGE_CONFIG[targetStage as Stage].name}`,
          allowedStages: allowedNextStages.map(s => ({ stage: s, name: STAGE_CONFIG[s].name })),
        },
        { status: 400 }
      )
    }

    // Check for gate condition blockers
    // FIX 3: Pass currentUser.id for personalized blocker messages
    const validation = await canAdvanceStage(id, targetStage as Stage, currentUser.id)

    if (!validation.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Stage advancement blocked',
          blockers: validation.blockers.map(getFriendlyBlockerMessage),
          code: 'BLOCKERS_EXIST',
        },
        { status: 400 }
      )
    }

    // Advance the stage
    const result = await advanceStage(id, targetStage as Stage, currentUser.id, reason)

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          blockers: result.blockers?.map(getFriendlyBlockerMessage),
        },
        { status: 400 }
      )
    }

    // Auto-assign users for the new stage and update owner
    try {
      const assignments = await autoAssign({
        id: id,
        stage: targetStage as Stage,
        practiceArea: issue.practiceArea,
        office: issue.office,
        priority: issue.priority,
      })

      if (assignments.length > 0) {
        await createAssignments(id, targetStage as Stage, assignments)
        console.log(`[POST /api/issues/${id}/advance] Auto-assigned ${assignments.length} user(s) for ${targetStage} stage:`, assignments.map(a => `${a.userId} (${a.role})`).join(', '))

        // Update the owner based on the new stage's primary assignee
        // Different stages have different primary owners
        const primaryOwnerRole: Record<Stage, Role | null> = {
          INTAKE: 'QA_BP',
          TRIAGE: 'QA_BP',
          ANALYZE: 'QA_BP',         // QA_BP leads RCA
          REMEDIATE: 'PRACTICE_LEAD', // Practice Lead handles remediation
          SUSTAIN: 'QA_BP',          // QA_BP oversees sustainability
          CLOSURE: 'ISSUES_MANAGEMENT',
          COMPLETE: null,            // Keep current owner
        }

        const targetOwnerRole = primaryOwnerRole[targetStage as Stage]
        if (targetOwnerRole) {
          // Find assignment with the primary role for this stage
          const primaryAssignment = assignments.find(a => a.role === targetOwnerRole)
          if (primaryAssignment) {
            await prisma.issue.update({
              where: { id },
              data: { ownerId: primaryAssignment.userId },
            })
            console.log(`[POST /api/issues/${id}/advance] Updated owner to ${primaryAssignment.userId} (${targetOwnerRole}) for ${targetStage} stage`)
          } else {
            // If no assignment matches, use the first assignment as fallback
            const fallbackAssignment = assignments[0]
            if (fallbackAssignment) {
              await prisma.issue.update({
                where: { id },
                data: { ownerId: fallbackAssignment.userId },
              })
              console.log(`[POST /api/issues/${id}/advance] Updated owner to ${fallbackAssignment.userId} (fallback) for ${targetStage} stage`)
            }
          }
        }
      } else {
        console.warn(`[POST /api/issues/${id}/advance] No users found to auto-assign for ${targetStage} stage`)
      }
    } catch (assignError) {
      console.error('Error auto-assigning for new stage:', assignError)
      // Don't fail the request if auto-assignment fails
    }

    // Create approval records for the NEXT stage gate (so approval is ready before they try to advance again)
    try {
      await createNextStageApprovals(id, targetStage as Stage, issue)
    } catch (approvalError) {
      console.error('Error creating approval records:', approvalError)
      // Don't fail - approvals can be created manually if needed
    }

    // Create notification for stage change
    try {
      // Notify all active assignees and the owner
      const notifyUsers = new Set<string>()
      issue.assignments.forEach(a => notifyUsers.add(a.userId))
      if (issue.ownerId) notifyUsers.add(issue.ownerId)
      if (issue.reporterId) notifyUsers.add(issue.reporterId)

      // Remove current user from notifications
      notifyUsers.delete(currentUser.id)

      for (const userId of notifyUsers) {
        await prisma.notification.create({
          data: {
            userId,
            issueId: id,
            type: 'STAGE_CHANGE',
            title: 'Issue Stage Updated',
            message: `Issue ${issue.issueNumber} has been advanced to ${STAGE_CONFIG[targetStage as Stage].name}`,
            priority: 'NORMAL',
          },
        })
      }
    } catch (notifyError) {
      console.error('Error creating stage change notifications:', notifyError)
    }

    // Fetch the updated issue with all relations
    const updatedIssue = await prisma.issue.findUnique({
      where: { id },
      include: {
        reporter: {
          select: { id: true, name: true, email: true, role: true },
        },
        owner: {
          select: { id: true, name: true, email: true, role: true },
        },
        assignments: {
          where: { isActive: true },
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        approvals: {
          include: {
            approver: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        stageTransitions: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    })

    return NextResponse.json({
      success: true,
      issue: updatedIssue,
      message: `Successfully advanced from ${STAGE_CONFIG[issue.stage].name} to ${STAGE_CONFIG[targetStage as Stage].name}`,
      previousStage: issue.stage,
      newStage: targetStage,
    })
  } catch (error) {
    console.error('Error advancing stage:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'Failed to advance stage' },
      { status: 500 }
    )
  }
}

// GET /api/issues/[id]/advance - Check if stage can be advanced and get blockers
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { success: false, error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { id } = await params

    // Verify the issue exists
    const issue = await prisma.issue.findUnique({
      where: { id },
      include: {
        assignments: {
          where: { isActive: true },
          include: { user: { select: { id: true, name: true, role: true } } },
        },
        approvals: {
          include: { approver: { select: { id: true, name: true, role: true } } },
        },
        tasks: { select: { id: true, status: true } },
        stageTransitions: {
          where: { reason: { startsWith: 'Sent back:' } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    if (!issue) {
      return NextResponse.json(
        { success: false, error: 'Issue not found' },
        { status: 404 }
      )
    }

    // Get all possible next stages
    const nextStages = getNextStages(issue.stage)

    // Check user's permission to advance
    const userCanAdvance = canUserAdvanceFromStage(currentUser.role as Role, issue.stage)

    // Check if user is assigned to this issue
    const isAssigned = issue.assignments.some(a => a.userId === currentUser.id)
    const isOwner = issue.ownerId === currentUser.id
    const isReporter = issue.reporterId === currentUser.id

    // Filter to only pending approvals for most operations
    const pendingApprovals = issue.approvals.filter(a => a.status === 'PENDING')

    // Check if user has pending approval for this issue
    const pendingApproval = pendingApprovals.find(a => a.approverId === currentUser.id)

    // Get the most recent rejection (if any) - for showing send-back alerts
    const recentRejection = issue.approvals
      .filter(a => a.status === 'REJECTED')
      .sort((a, b) => new Date(b.decidedAt || 0).getTime() - new Date(a.decidedAt || 0).getTime())[0]

    // Also check stage transitions for send-back info
    const recentSendBack = issue.stageTransitions[0]

    // Get blockers for the primary next stage
    // FIX 3: Pass currentUser.id for personalized blocker messages
    let blockers: string[] = []
    let canAdvanceToNext = false

    if (nextStages.length > 0) {
      const validation = await canAdvanceStage(id, nextStages[0], currentUser.id)
      blockers = validation.blockers.map(getFriendlyBlockerMessage)
      canAdvanceToNext = validation.allowed && userCanAdvance
    }

    // Calculate task completion
    const totalTasks = issue.tasks.length
    const completedTasks = issue.tasks.filter(t => t.status === 'DONE').length

    // Return response with cache control headers to prevent stale data
    const response = NextResponse.json({
      success: true,
      currentStage: {
        stage: issue.stage,
        name: STAGE_CONFIG[issue.stage].name,
        color: STAGE_CONFIG[issue.stage].color,
      },
      nextStages: nextStages.map(s => ({
        stage: s,
        name: STAGE_CONFIG[s].name,
        color: STAGE_CONFIG[s].color,
      })),
      userPermissions: {
        canAdvance: userCanAdvance,
        canAdvanceNow: canAdvanceToNext,
        isAssigned,
        isOwner,
        isReporter,
        hasPendingApproval: !!pendingApproval,
        pendingApprovalId: pendingApproval?.id || null,
        pendingApprovalType: pendingApproval?.type || null,
      },
      blockers,
      taskProgress: {
        total: totalTasks,
        completed: completedTasks,
        remaining: totalTasks - completedTasks,
      },
      pendingApprovals: pendingApprovals.map(a => ({
        id: a.id,
        type: a.type,
        approverName: a.approver.name,
        approverId: a.approverId,
        isCurrentUser: a.approverId === currentUser.id,
      })),
      // Include recent rejection info for send-back alerts
      recentRejection: recentRejection ? {
        comments: recentRejection.comments,
        decidedAt: recentRejection.decidedAt?.toISOString() || null,
        approverName: recentRejection.approver.name,
        fromStage: recentSendBack?.fromStage
          ? STAGE_CONFIG[recentSendBack.fromStage].name
          : STAGE_CONFIG[recentRejection.stage].name,
      } : null,
      // FIX 4: Include assignments for personalized context messages
      assignments: issue.assignments.map(a => ({
        role: a.role,
        user: { id: a.user.id, name: a.user.name, role: a.user.role },
      })),
    })

    // Set cache control headers to prevent stale data
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
    response.headers.set('Pragma', 'no-cache')
    response.headers.set('Expires', '0')

    return response
  } catch (error) {
    console.error('Error checking stage advancement:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to check stage advancement' },
      { status: 500 }
    )
  }
}
