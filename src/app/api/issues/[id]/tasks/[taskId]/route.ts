import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

const updateTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  assignee: z.string().optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE', 'BLOCKED']).optional(),
  dueDate: z.string().optional().nullable(),
})

// GET /api/issues/[id]/tasks/[taskId] - Get a single task
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await params

    const task = await prisma.remediationTask.findFirst({
      where: {
        id: taskId,
        issueId: id,
      },
    })

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(task)
  } catch (error) {
    console.error('Error fetching task:', error)
    return NextResponse.json(
      { error: 'Failed to fetch task' },
      { status: 500 }
    )
  }
}

// PATCH /api/issues/[id]/tasks/[taskId] - Update a task
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await params
    const body = await request.json()
    const validatedData = updateTaskSchema.parse(body)

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get the current task
    const currentTask = await prisma.remediationTask.findFirst({
      where: {
        id: taskId,
        issueId: id,
      },
    })

    if (!currentTask) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    // Prepare update data
    const updateData: Record<string, unknown> = {}
    const changes: Record<string, { before: unknown; after: unknown }> = {}

    if (validatedData.title !== undefined && validatedData.title !== currentTask.title) {
      updateData.title = validatedData.title
      changes.title = { before: currentTask.title, after: validatedData.title }
    }

    if (validatedData.description !== undefined && validatedData.description !== currentTask.description) {
      updateData.description = validatedData.description
      changes.description = { before: currentTask.description, after: validatedData.description }
    }

    if (validatedData.assignee !== undefined && validatedData.assignee !== currentTask.assignee) {
      updateData.assignee = validatedData.assignee
      changes.assignee = { before: currentTask.assignee, after: validatedData.assignee }
    }

    if (validatedData.status !== undefined && validatedData.status !== currentTask.status) {
      updateData.status = validatedData.status
      changes.status = { before: currentTask.status, after: validatedData.status }

      // Set completedAt when status changes to DONE
      if (validatedData.status === 'DONE') {
        updateData.completedAt = new Date()
      } else if (currentTask.status === 'DONE') {
        // Clear completedAt if moving away from DONE status
        updateData.completedAt = null
      }
    }

    if (validatedData.dueDate !== undefined) {
      const newDueDate = validatedData.dueDate ? new Date(validatedData.dueDate) : null
      if (String(currentTask.dueDate) !== String(newDueDate)) {
        updateData.dueDate = newDueDate
        changes.dueDate = { before: currentTask.dueDate, after: newDueDate }
      }
    }

    // If no changes, return the current task
    if (Object.keys(changes).length === 0) {
      return NextResponse.json(currentTask)
    }

    // Update task and create audit log in a transaction
    const updatedTask = await prisma.$transaction(async (tx) => {
      const task = await tx.remediationTask.update({
        where: { id: taskId },
        data: updateData,
      })

      // Create audit log
      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: validatedData.status === 'DONE' ? 'TASK_COMPLETED' : 'TASK_UPDATED',
          entityType: 'RemediationTask',
          entityId: taskId,
          details: JSON.stringify({
            changes,
            changedFields: Object.keys(changes),
          }),
        },
      })

      // Create notification if task was completed
      if (validatedData.status === 'DONE' && currentTask.status !== 'DONE') {
        // Notify issue owner/reporter
        const issue = await tx.issue.findUnique({
          where: { id },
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
                  issueId: id,
                  type: 'TASK_COMPLETED',
                  title: 'Task Completed',
                  message: `Task "${currentTask.title}" has been completed on ${issue.issueNumber}`,
                  priority: 'NORMAL',
                },
              })
            }
          }
        }
      }

      return task
    })

    return NextResponse.json(updatedTask)
  } catch (error) {
    console.error('Error updating task:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update task' },
      { status: 500 }
    )
  }
}

// DELETE /api/issues/[id]/tasks/[taskId] - Delete a task
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await params

    // Get current user
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get the task to be deleted
    const task = await prisma.remediationTask.findFirst({
      where: {
        id: taskId,
        issueId: id,
      },
    })

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    // Delete task and create audit log in a transaction
    await prisma.$transaction(async (tx) => {
      await tx.remediationTask.delete({
        where: { id: taskId },
      })

      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: 'TASK_DELETED',
          entityType: 'RemediationTask',
          entityId: taskId,
          details: JSON.stringify({
            title: task.title,
            status: task.status,
          }),
        },
      })
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting task:', error)
    return NextResponse.json(
      { error: 'Failed to delete task' },
      { status: 500 }
    )
  }
}
