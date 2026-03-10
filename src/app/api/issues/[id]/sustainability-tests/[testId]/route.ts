import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

const updateTestSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']).optional(),
  results: z.string().max(2000).optional(),
})

// PATCH /api/issues/[id]/sustainability-tests/[testId] - Update a sustainability test
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; testId: string }> }
) {
  try {
    const { id, testId } = await params
    const body = await request.json()
    const { status, results } = updateTestSchema.parse(body)

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Verify the test exists and belongs to this issue
    const existingTest = await prisma.sustainabilityTest.findFirst({
      where: { id: testId, issueId: id },
    })

    if (!existingTest) {
      return NextResponse.json(
        { error: 'Sustainability test not found' },
        { status: 404 }
      )
    }

    // Check permissions for status changes
    if (status) {
      const approvalRoles = ['QA_VP', 'ISSUES_MANAGEMENT', 'ADMIN']
      if (!approvalRoles.includes(currentUser.role)) {
        return NextResponse.json(
          { error: 'You do not have permission to approve/reject sustainability tests' },
          { status: 403 }
        )
      }

      // Can't change status of already decided tests
      if (existingTest.status !== 'PENDING') {
        return NextResponse.json(
          { error: 'This test has already been processed' },
          { status: 400 }
        )
      }
    }

    // Build update data
    const updateData: {
      status?: 'APPROVED' | 'REJECTED'
      results?: string
      approvedBy?: string
      completedAt?: Date
    } = {}

    if (results !== undefined) {
      updateData.results = results
    }

    if (status) {
      updateData.status = status
      updateData.approvedBy = currentUser.id
      updateData.completedAt = new Date()
    }

    // Update the test
    const updatedTest = await prisma.sustainabilityTest.update({
      where: { id: testId },
      data: updateData,
    })

    // Get issue info for audit log
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: { issueNumber: true, ownerId: true, reporterId: true },
    })

    // Create audit log entry
    const action = status
      ? status === 'APPROVED'
        ? 'SUSTAINABILITY_TEST_APPROVED'
        : 'SUSTAINABILITY_TEST_REJECTED'
      : 'SUSTAINABILITY_TEST_UPDATED'

    await prisma.auditLog.create({
      data: {
        issueId: id,
        actorId: currentUser.id,
        action,
        entityType: 'SustainabilityTest',
        entityId: testId,
        details: JSON.stringify({ status, results: results?.substring(0, 100) }),
      },
    })

    // If approved/rejected, notify relevant users
    if (status && issue) {
      const notifyUsers = new Set<string>()
      if (issue.ownerId) notifyUsers.add(issue.ownerId)
      if (issue.reporterId) notifyUsers.add(issue.reporterId)
      notifyUsers.delete(currentUser.id) // Don't notify the approver

      for (const userId of notifyUsers) {
        await prisma.notification.create({
          data: {
            userId,
            issueId: id,
            type: status === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED',
            title: status === 'APPROVED' ? 'Sustainability Test Approved' : 'Sustainability Test Rejected',
            message: `A sustainability test for ${issue.issueNumber} has been ${status.toLowerCase()}.`,
            priority: status === 'REJECTED' ? 'URGENT' : 'NORMAL',
          },
        })
      }
    }

    // Return enriched test with user info
    let tester = null
    let approver = null

    if (updatedTest.testedBy) {
      tester = await prisma.user.findUnique({
        where: { id: updatedTest.testedBy },
        select: { id: true, name: true, role: true },
      })
    }

    if (updatedTest.approvedBy) {
      approver = await prisma.user.findUnique({
        where: { id: updatedTest.approvedBy },
        select: { id: true, name: true, role: true },
      })
    }

    return NextResponse.json({
      ...updatedTest,
      tester,
      approver,
    })
  } catch (error) {
    console.error('Error updating sustainability test:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update sustainability test' },
      { status: 500 }
    )
  }
}
