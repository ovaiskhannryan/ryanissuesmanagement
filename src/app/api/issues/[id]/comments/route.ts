import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

const createCommentSchema = z.object({
  content: z.string().min(1).max(10000),
  isAI: z.boolean().optional().default(false),
})

// GET /api/issues/[id]/comments - Fetch all comments for an issue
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

    const comments = await prisma.comment.findMany({
      where: { issueId: id },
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
    })

    return NextResponse.json(comments)
  } catch (error) {
    console.error('Error fetching comments:', error)
    return NextResponse.json(
      { error: 'Failed to fetch comments' },
      { status: 500 }
    )
  }
}

// POST /api/issues/[id]/comments - Add a comment to an issue
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { content, isAI } = createCommentSchema.parse(body)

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

    // Create comment and audit log in a transaction
    const comment = await prisma.$transaction(async (tx) => {
      // Create the comment
      const newComment = await tx.comment.create({
        data: {
          issueId: id,
          authorId: currentUser.id,
          content,
          isAI: isAI || false,
        },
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
      })

      // Create audit log
      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: 'COMMENT_ADDED',
          entityType: 'Comment',
          entityId: newComment.id,
          details: JSON.stringify({
            contentPreview: content.substring(0, 100),
            isAI,
          }),
        },
      })

      // Create notifications for assigned users
      const assignments = await tx.assignment.findMany({
        where: {
          issueId: id,
          isActive: true,
          userId: { not: currentUser.id },
        },
        select: { userId: true },
      })

      for (const assignment of assignments) {
        await tx.notification.create({
          data: {
            userId: assignment.userId,
            issueId: id,
            type: 'COMMENT_ADDED',
            title: 'New Comment',
            message: `${currentUser.name} commented on ${issue.issueNumber}`,
            priority: 'NORMAL',
          },
        })
      }

      return newComment
    })

    return NextResponse.json(comment, { status: 201 })
  } catch (error) {
    console.error('Error creating comment:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to create comment' },
      { status: 500 }
    )
  }
}
