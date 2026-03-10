import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

const createTestSchema = z.object({
  testPlan: z.string().min(1, 'Test plan is required').max(2000),
})

// GET /api/issues/[id]/sustainability-tests - Fetch all sustainability tests for an issue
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

    const tests = await prisma.sustainabilityTest.findMany({
      where: { issueId: id },
      orderBy: { createdAt: 'desc' },
    })

    // Enrich with user info if testedBy or approvedBy are set
    const enrichedTests = await Promise.all(
      tests.map(async (test) => {
        let tester = null
        let approver = null

        if (test.testedBy) {
          tester = await prisma.user.findUnique({
            where: { id: test.testedBy },
            select: { id: true, name: true, role: true },
          })
        }

        if (test.approvedBy) {
          approver = await prisma.user.findUnique({
            where: { id: test.approvedBy },
            select: { id: true, name: true, role: true },
          })
        }

        return {
          ...test,
          tester,
          approver,
        }
      })
    )

    return NextResponse.json(enrichedTests)
  } catch (error) {
    console.error('Error fetching sustainability tests:', error)
    return NextResponse.json(
      { error: 'Failed to fetch sustainability tests' },
      { status: 500 }
    )
  }
}

// POST /api/issues/[id]/sustainability-tests - Create a new sustainability test
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { testPlan } = createTestSchema.parse(body)

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // FIX 5: Separate creator from approver - QA_VP should only APPROVE, not create
    // Only QA_BP, ISSUES_MANAGEMENT, ADMIN can create sustainability tests
    const allowedCreatorRoles = ['QA_BP', 'ISSUES_MANAGEMENT', 'ADMIN']
    if (!allowedCreatorRoles.includes(currentUser.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to create sustainability tests. Only Quality Analysts and Issues Management can create tests.' },
        { status: 403 }
      )
    }

    // Verify the issue exists and is at SUSTAIN stage
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: { id: true, issueNumber: true, stage: true },
    })

    if (!issue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      )
    }

    if (issue.stage !== 'SUSTAIN') {
      return NextResponse.json(
        { error: 'Sustainability tests can only be created for issues in the Sustain stage' },
        { status: 400 }
      )
    }

    // Create the sustainability test
    const test = await prisma.sustainabilityTest.create({
      data: {
        issueId: id,
        testPlan,
        testedBy: currentUser.id,
        status: 'PENDING',
      },
    })

    // Create audit log entry
    await prisma.auditLog.create({
      data: {
        issueId: id,
        actorId: currentUser.id,
        action: 'SUSTAINABILITY_TEST_CREATED',
        entityType: 'SustainabilityTest',
        entityId: test.id,
        details: JSON.stringify({ testPlan: testPlan.substring(0, 100) }),
      },
    })

    // Create notification for QA_VP if the creator is not QA_VP
    if (currentUser.role !== 'QA_VP') {
      const qaVp = await prisma.user.findFirst({
        where: { role: 'QA_VP' },
        select: { id: true },
      })

      if (qaVp) {
        await prisma.notification.create({
          data: {
            userId: qaVp.id,
            issueId: id,
            type: 'APPROVAL_NEEDED',
            title: 'Sustainability Test Needs Approval',
            message: `A sustainability test for ${issue.issueNumber} needs your approval.`,
            priority: 'NORMAL',
          },
        })
      }
    }

    // Return enriched test with tester info
    const tester = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { id: true, name: true, role: true },
    })

    return NextResponse.json({
      ...test,
      tester,
      approver: null,
    })
  } catch (error) {
    console.error('Error creating sustainability test:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to create sustainability test' },
      { status: 500 }
    )
  }
}
