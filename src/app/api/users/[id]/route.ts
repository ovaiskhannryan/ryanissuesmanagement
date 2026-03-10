import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

const updateUserSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  role: z
    .enum([
      'REPORTER',
      'QA_BP',
      'QA_VP',
      'PRACTICE_LEAD',
      'LEGAL',
      'AR_FINANCE',
      'ISSUES_MANAGEMENT',
      'LEADERSHIP',
      'ADMIN',
    ])
    .optional(),
  department: z.string().max(100).nullable().optional(),
  practiceArea: z.string().max(100).nullable().optional(),
  office: z.string().max(100).nullable().optional(),
  expertiseTags: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
})

// GET /api/users/[id] - Get a single user by ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        practiceArea: true,
        office: true,
        expertiseTags: true,
        createdAt: true,
      },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Parse expertiseTags from JSON
    return NextResponse.json({
      ...user,
      expertiseTags: user.expertiseTags ? JSON.parse(user.expertiseTags) : [],
    })
  } catch (error) {
    console.error('Error fetching user:', error)
    return NextResponse.json(
      { error: 'Failed to fetch user' },
      { status: 500 }
    )
  }
}

// PATCH /api/users/[id] - Update a user
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // Verify current user is authenticated
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get existing user
    const existingUser = await prisma.user.findUnique({
      where: { id },
    })

    if (!existingUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const body = await request.json()
    const validatedData = updateUserSchema.parse(body)

    // Permission check:
    // - Admins/Issues Management can update any user
    // - QA_BP users can only update their own expertiseTags (and only that field)
    const isAdmin = ['ADMIN', 'ISSUES_MANAGEMENT'].includes(currentUser.role)
    const isSelfUpdate = currentUser.id === id
    const isExpertiseTagsOnlyUpdate =
      validatedData.expertiseTags !== undefined &&
      Object.keys(validatedData).length === 1

    if (!isAdmin) {
      if (!isSelfUpdate) {
        return NextResponse.json(
          { error: 'Only administrators can update other users' },
          { status: 403 }
        )
      }
      if (!isExpertiseTagsOnlyUpdate) {
        return NextResponse.json(
          { error: 'You can only update your own expertise tags' },
          { status: 403 }
        )
      }
      // QA_BP can only update expertise tags for themselves
      if (currentUser.role !== 'QA_BP') {
        return NextResponse.json(
          { error: 'Only Quality Analysts can set expertise tags' },
          { status: 403 }
        )
      }
    }

    // Check if email is being changed and if new email is taken
    if (validatedData.email && validatedData.email !== existingUser.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: validatedData.email },
      })

      if (emailTaken) {
        return NextResponse.json(
          { error: 'A user with this email already exists' },
          { status: 409 }
        )
      }
    }

    // Build update data - only include fields that were provided
    const updateData: {
      name?: string
      email?: string
      role?: typeof validatedData.role
      department?: string | null
      practiceArea?: string | null
      office?: string | null
      expertiseTags?: string | null
    } = {}

    if (validatedData.name !== undefined) updateData.name = validatedData.name
    if (validatedData.email !== undefined) updateData.email = validatedData.email
    if (validatedData.role !== undefined) updateData.role = validatedData.role
    if (validatedData.department !== undefined) updateData.department = validatedData.department
    if (validatedData.practiceArea !== undefined) updateData.practiceArea = validatedData.practiceArea
    if (validatedData.office !== undefined) updateData.office = validatedData.office
    if (validatedData.expertiseTags !== undefined) {
      updateData.expertiseTags = JSON.stringify(validatedData.expertiseTags)
    }

    // Update the user
    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        practiceArea: true,
        office: true,
        expertiseTags: true,
        createdAt: true,
      },
    })

    // Build change log for audit
    const changes: Record<string, { from: unknown; to: unknown }> = {}
    if (validatedData.name !== undefined && validatedData.name !== existingUser.name) {
      changes.name = { from: existingUser.name, to: validatedData.name }
    }
    if (validatedData.email !== undefined && validatedData.email !== existingUser.email) {
      changes.email = { from: existingUser.email, to: validatedData.email }
    }
    if (validatedData.role !== undefined && validatedData.role !== existingUser.role) {
      changes.role = { from: existingUser.role, to: validatedData.role }
    }
    if (validatedData.department !== undefined && validatedData.department !== existingUser.department) {
      changes.department = { from: existingUser.department, to: validatedData.department }
    }
    if (validatedData.practiceArea !== undefined && validatedData.practiceArea !== existingUser.practiceArea) {
      changes.practiceArea = { from: existingUser.practiceArea, to: validatedData.practiceArea }
    }
    if (validatedData.office !== undefined && validatedData.office !== existingUser.office) {
      changes.office = { from: existingUser.office, to: validatedData.office }
    }

    // Handle expertiseTags change logging
    const oldTags = existingUser.expertiseTags ? JSON.parse(existingUser.expertiseTags) : []
    const newTags = validatedData.expertiseTags || []
    if (
      validatedData.expertiseTags !== undefined &&
      JSON.stringify(oldTags) !== JSON.stringify(newTags)
    ) {
      changes.expertiseTags = { from: oldTags, to: newTags }
    }

    // Create audit log entry
    const action = validatedData.expertiseTags !== undefined && Object.keys(validatedData).length === 1
      ? 'EXPERTISE_UPDATED'
      : 'USER_UPDATED'

    await prisma.auditLog.create({
      data: {
        actorId: currentUser.id,
        action,
        entityType: 'User',
        entityId: id,
        details: JSON.stringify({
          userId: id,
          userName: updatedUser.name,
          changes,
        }),
      },
    })

    // Return with parsed expertiseTags
    return NextResponse.json({
      ...updatedUser,
      expertiseTags: updatedUser.expertiseTags ? JSON.parse(updatedUser.expertiseTags) : [],
    })
  } catch (error) {
    console.error('Error updating user:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update user' },
      { status: 500 }
    )
  }
}
