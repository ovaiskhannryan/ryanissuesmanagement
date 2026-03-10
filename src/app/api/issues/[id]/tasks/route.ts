import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

const createTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  assignee: z.string().optional(),
  dueDate: z.string().optional(),
})

// GET /api/issues/[id]/tasks - Fetch all remediation tasks for an issue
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

    const tasks = await prisma.remediationTask.findMany({
      where: { issueId: id },
      orderBy: [
        { status: 'asc' },
        { dueDate: 'asc' },
        { createdAt: 'desc' },
      ],
    })

    return NextResponse.json(tasks)
  } catch (error) {
    console.error('Error fetching tasks:', error)
    return NextResponse.json(
      { error: 'Failed to fetch tasks' },
      { status: 500 }
    )
  }
}

// POST /api/issues/[id]/tasks - Create a new remediation task
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { title, description, assignee, dueDate } = createTaskSchema.parse(body)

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

    // Create task and audit log in a transaction
    const task = await prisma.$transaction(async (tx) => {
      // Create the task
      const newTask = await tx.remediationTask.create({
        data: {
          issueId: id,
          title,
          description,
          assignee,
          dueDate: dueDate ? new Date(dueDate) : null,
          status: 'TODO',
        },
      })

      // Create audit log
      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: 'TASK_CREATED',
          entityType: 'RemediationTask',
          entityId: newTask.id,
          details: JSON.stringify({
            title,
            assignee,
          }),
        },
      })

      // Create notification for assignee if specified
      if (assignee) {
        // Find user by name or assume assignee is a user ID
        const assignedUser = await tx.user.findFirst({
          where: {
            OR: [
              { id: assignee },
              { name: assignee },
            ],
          },
          select: { id: true },
        })

        if (assignedUser && assignedUser.id !== currentUser.id) {
          await tx.notification.create({
            data: {
              userId: assignedUser.id,
              issueId: id,
              type: 'TASK_ASSIGNED',
              title: 'Task Assigned',
              message: `You have been assigned a task: ${title}`,
              priority: 'NORMAL',
            },
          })
        }
      }

      return newTask
    })

    return NextResponse.json(task, { status: 201 })
  } catch (error) {
    console.error('Error creating task:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to create task' },
      { status: 500 }
    )
  }
}
