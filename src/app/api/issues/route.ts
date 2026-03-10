import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { generateIssueNumber, STAGE_CONFIG, ROLE_DISPLAY_NAMES } from '@/lib/constants'
import { getCurrentUser } from '@/lib/auth'
import { autoAssign, createAssignments, advanceStage } from '@/lib/workflow-engine'
import { z } from 'zod'
import type { Prisma, Stage, Role, ApprovalType } from '@prisma/client'

// Helper to transform empty strings to null
const emptyToNull = (val: unknown) => (val === '' || val === undefined ? null : val)
const stringToNumber = (val: unknown) => {
  if (val === '' || val === null || val === undefined) return null
  const num = typeof val === 'string' ? parseFloat(val) : val
  return isNaN(num as number) ? null : num
}

// Schema for creating a new issue - lenient validation
const createIssueSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  description: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? 'No description provided' : val),
    z.string().min(1)
  ),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL']).optional().default('MEDIUM'),
  riskRating: z.preprocess(emptyToNull, z.enum(['LOW', 'MODERATE', 'HIGH', 'VERY_HIGH']).nullable().optional()),
  issueType: z.preprocess(emptyToNull, z.string().nullable().optional()),
  rootCauseCategory: z.preprocess(emptyToNull, z.string().nullable().optional()),
  clientName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  engagementId: z.preprocess(emptyToNull, z.string().nullable().optional()),
  practiceArea: z.preprocess(emptyToNull, z.string().nullable().optional()), // Service Line (unified field)
  division: z.preprocess(emptyToNull, z.string().nullable().optional()),
  office: z.preprocess(emptyToNull, z.string().nullable().optional()),
  // Financial fields - coerce strings to numbers
  financialExposure: z.preprocess(stringToNumber, z.number().nullable().optional()),
  pendingImpact: z.preprocess(stringToNumber, z.number().nullable().optional()),
  projectedAmount: z.preprocess(stringToNumber, z.number().nullable().optional()),
  finalAmount: z.preprocess(stringToNumber, z.number().nullable().optional()),
  financialRemediationType: z.preprocess(emptyToNull, z.string().nullable().optional()),
  // Dates
  issueDate: z.preprocess(emptyToNull, z.string().nullable().optional()),
  discoveryDate: z.preprocess(emptyToNull, z.string().nullable().optional()),
})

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
          { ownerId: user.id },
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

// GET /api/issues - List issues with role-based filtering
export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()

    // If no user found, return empty results (shouldn't happen with fallback, but be safe)
    if (!currentUser) {
      console.warn('[GET /api/issues] No current user found')
      return NextResponse.json({
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        userRole: null,
      })
    }

    const searchParams = request.nextUrl.searchParams
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')
    const stage = searchParams.get('stage')
    const status = searchParams.get('status')
    const priority = searchParams.get('priority')
    const practiceArea = searchParams.get('practiceArea')
    const office = searchParams.get('office')
    const search = searchParams.get('search')
    const sortBy = searchParams.get('sortBy') || 'createdAt'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // Build role-based filter - this is REQUIRED and must always be applied
    const roleFilter = getRoleBasedWhereClause(currentUser)

    // Log for debugging role-based filtering
    console.log(`[GET /api/issues] User: ${currentUser.name} (${currentUser.role}), Role filter:`, JSON.stringify(roleFilter))

    // Build the complete filter - always start with role filter in AND clause
    const additionalFilters: Prisma.IssueWhereInput[] = []

    // Support comma-separated stage values for multi-stage filtering (e.g., ?stage=INTAKE,TRIAGE)
    if (stage) {
      const stages = stage.split(',').filter(s => s.trim()) as Stage[]
      if (stages.length === 1) {
        additionalFilters.push({ stage: stages[0] as Prisma.EnumStageFilter })
      } else if (stages.length > 1) {
        additionalFilters.push({ stage: { in: stages } })
      }
    }
    if (status) additionalFilters.push({ status: status as Prisma.EnumStatusFilter })
    if (priority) additionalFilters.push({ priority: priority as Prisma.EnumPriorityFilter })
    if (practiceArea) additionalFilters.push({ practiceArea })
    if (office) additionalFilters.push({ office })

    if (search) {
      additionalFilters.push({
        OR: [
          { title: { contains: search } },
          { issueNumber: { contains: search } },
          { clientName: { contains: search } },
          { description: { contains: search } },
        ],
      })
    }

    // Combine role filter with additional filters using AND
    // Role filter is ALWAYS applied - this ensures REPORTER only sees their issues
    const filters: Prisma.IssueWhereInput = additionalFilters.length > 0
      ? { AND: [roleFilter, ...additionalFilters] }
      : roleFilter

    // Build orderBy
    const orderBy: Prisma.IssueOrderByWithRelationInput = {}
    if (sortBy === 'priority') {
      orderBy.priority = sortOrder as 'asc' | 'desc'
    } else if (sortBy === 'stage') {
      orderBy.stage = sortOrder as 'asc' | 'desc'
    } else if (sortBy === 'financialExposure') {
      orderBy.financialExposure = sortOrder as 'asc' | 'desc'
    } else {
      orderBy.createdAt = sortOrder as 'asc' | 'desc'
    }

    const [issues, total] = await Promise.all([
      prisma.issue.findMany({
        where: filters,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: {
          reporter: { select: { id: true, name: true, email: true, role: true } },
          owner: { select: { id: true, name: true, email: true, role: true } },
          assignments: {
            where: { isActive: true },
            include: {
              user: { select: { id: true, name: true, role: true } },
            },
          },
        },
      }),
      prisma.issue.count({ where: filters }),
    ])

    return NextResponse.json({
      success: true,
      data: issues,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      userRole: currentUser?.role || null,
    })
  } catch (error) {
    console.error('Error fetching issues:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to fetch issues' },
      { status: 500 }
    )
  }
}

// POST /api/issues - Create a new issue
export async function POST(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { success: false, error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const validatedData = createIssueSchema.parse(body)

    // Get the next issue number
    const currentYear = new Date().getFullYear()
    const lastIssue = await prisma.issue.findFirst({
      where: {
        issueNumber: { startsWith: `ISS-${currentYear}-` },
      },
      orderBy: { issueNumber: 'desc' },
    })

    let sequence = 1
    if (lastIssue) {
      const lastSequence = parseInt(lastIssue.issueNumber.split('-')[2])
      sequence = lastSequence + 1
    }

    const issueNumber = generateIssueNumber(currentYear, sequence)

    // Create the issue
    const issue = await prisma.issue.create({
      data: {
        issueNumber,
        title: validatedData.title,
        description: validatedData.description,
        reporterId: currentUser.id,
        priority: validatedData.priority || 'MEDIUM',
        riskRating: validatedData.riskRating,
        issueType: validatedData.issueType,
        rootCauseCategory: validatedData.rootCauseCategory,
        clientName: validatedData.clientName,
        engagementId: validatedData.engagementId,
        practiceArea: validatedData.practiceArea, // Service Line (unified field)
        division: validatedData.division,
        office: validatedData.office,
        // Financial fields
        financialExposure: validatedData.financialExposure,
        pendingImpact: validatedData.pendingImpact,
        projectedAmount: validatedData.projectedAmount,
        finalAmount: validatedData.finalAmount,
        financialRemediationType: validatedData.financialRemediationType,
        // Dates
        issueDate: validatedData.issueDate ? new Date(validatedData.issueDate) : null,
        discoveryDate: validatedData.discoveryDate ? new Date(validatedData.discoveryDate) : new Date(),
        stage: 'INTAKE',
        status: 'OPEN',
      },
      include: {
        reporter: { select: { id: true, name: true, email: true } },
      },
    })

    // Create initial stage transition
    await prisma.stageTransition.create({
      data: {
        issueId: issue.id,
        fromStage: 'INTAKE',
        toStage: 'INTAKE',
        triggeredBy: currentUser.id,
        reason: 'Issue created',
      },
    })

    // Create audit log
    await prisma.auditLog.create({
      data: {
        issueId: issue.id,
        actorId: currentUser.id,
        action: 'ISSUE_CREATED',
        entityType: 'Issue',
        entityId: issue.id,
        details: JSON.stringify({ stage: 'INTAKE', issueNumber }),
      },
    })

    // AUTO-ADVANCE: Move issue from INTAKE to TRIAGE immediately
    // This way reporters never see their issue stuck at INTAKE
    let finalStage: Stage = 'INTAKE'

    try {
      // Step 1: Advance the issue from INTAKE to TRIAGE
      const advanceResult = await advanceStage(issue.id, 'TRIAGE', currentUser.id, 'Auto-advanced on issue creation')

      if (advanceResult.success) {
        finalStage = 'TRIAGE'
        console.log(`[POST /api/issues] Auto-advanced issue ${issueNumber} to TRIAGE`)

        // Step 2: Auto-assign team members for TRIAGE stage
        const assignments = await autoAssign({
          id: issue.id,
          stage: 'TRIAGE' as Stage,
          practiceArea: issue.practiceArea,
          office: issue.office,
          priority: issue.priority,
        })

        if (assignments.length > 0) {
          await createAssignments(issue.id, 'TRIAGE' as Stage, assignments)

          // Set the first QA_BP as the owner
          const qaBpAssignment = assignments.find(a => a.role === 'QA_BP')
          if (qaBpAssignment) {
            await prisma.issue.update({
              where: { id: issue.id },
              data: { ownerId: qaBpAssignment.userId },
            })
          }

          console.log(`[POST /api/issues] Auto-assigned ${assignments.length} team member(s) to issue ${issueNumber}`)
        }

        // Step 3: Create pending approval for QA_VP (Quality Director) for TRIAGE → ANALYZE gate
        try {
          const qaVp = await prisma.user.findFirst({
            where: { role: 'QA_VP' },
            orderBy: { createdAt: 'asc' },
          })

          if (qaVp) {
            // Check if approval already exists
            const existingApproval = await prisma.approval.findFirst({
              where: {
                issueId: issue.id,
                stage: 'TRIAGE',
                type: 'STAGE_GATE',
                approverId: qaVp.id,
                status: 'PENDING',
              },
            })

            if (!existingApproval) {
              await prisma.approval.create({
                data: {
                  issueId: issue.id,
                  approverId: qaVp.id,
                  stage: 'TRIAGE',
                  type: 'STAGE_GATE' as ApprovalType,
                  status: 'PENDING',
                },
              })

              // Notify the QA_VP
              await prisma.notification.create({
                data: {
                  userId: qaVp.id,
                  issueId: issue.id,
                  type: 'APPROVAL_NEEDED',
                  title: 'Approval Required',
                  message: `Your approval is needed for issue ${issueNumber} to advance from Triage`,
                  priority: 'NORMAL',
                },
              })

              console.log(`[POST /api/issues] Created TRIAGE stage gate approval for ${qaVp.name}`)
            }
          }
        } catch (approvalError) {
          console.error('[POST /api/issues] Failed to create approval:', approvalError)
          // Don't fail - approvals can be created manually
        }
      } else {
        console.warn(`[POST /api/issues] Auto-advance failed: ${advanceResult.error}`)
      }
    } catch (advanceError) {
      // Don't fail issue creation if auto-advance fails
      console.error('[POST /api/issues] Auto-advance failed:', advanceError)
    }

    // Fetch the final issue state
    const finalIssue = await prisma.issue.findUnique({
      where: { id: issue.id },
      include: {
        reporter: { select: { id: true, name: true, email: true } },
        owner: { select: { id: true, name: true, email: true } },
      },
    })

    return NextResponse.json({
      success: true,
      id: issue.id,
      issueNumber: issue.issueNumber,
      stage: finalStage,
      data: finalIssue || issue,
    }, { status: 201 })
  } catch (error) {
    console.error('Error creating issue:', error)

    if (error instanceof z.ZodError) {
      // Format validation errors for better debugging
      const errorMessages = error.issues.map(issue =>
        `${issue.path.join('.')}: ${issue.message}`
      ).join(', ')
      console.error('Validation errors:', errorMessages)
      return NextResponse.json(
        { success: false, error: `Validation error: ${errorMessages}`, details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'Failed to create issue' },
      { status: 500 }
    )
  }
}
