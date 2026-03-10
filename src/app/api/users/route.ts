import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'
import type { Prisma, Role } from '@prisma/client'

const createUserSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address'),
  role: z.enum([
    'REPORTER',
    'QA_BP',
    'QA_VP',
    'PRACTICE_LEAD',
    'LEGAL',
    'AR_FINANCE',
    'ISSUES_MANAGEMENT',
    'LEADERSHIP',
    'ADMIN',
  ]),
  department: z.string().max(100).optional(),
  practiceArea: z.string().max(100).optional(),
  office: z.string().max(100).optional(),
})

// Role hierarchy for ordering
const ROLE_ORDER: Role[] = [
  'ADMIN',
  'ISSUES_MANAGEMENT',
  'QA_VP',
  'QA_BP',
  'PRACTICE_LEAD',
  'LEGAL',
  'AR_FINANCE',
  'LEADERSHIP',
  'REPORTER',
]

// GET /api/users - List all users for role switcher
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const limit = parseInt(searchParams.get('limit') || '50')
    const role = searchParams.get('role')

    // Build where clause
    const where: Prisma.UserWhereInput = {}
    if (role && ROLE_ORDER.includes(role as Role)) {
      where.role = role as Role
    }

    const users = await prisma.user.findMany({
      where,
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
      take: limit,
      orderBy: { name: 'asc' },
    })

    // Sort users by role hierarchy and parse expertiseTags from JSON
    const sortedUsers = users
      .sort((a, b) => {
        const aIndex = ROLE_ORDER.indexOf(a.role)
        const bIndex = ROLE_ORDER.indexOf(b.role)
        if (aIndex !== bIndex) {
          return aIndex - bIndex
        }
        return a.name.localeCompare(b.name)
      })
      .map((user) => ({
        ...user,
        expertiseTags: user.expertiseTags ? JSON.parse(user.expertiseTags) : [],
      }))

    return NextResponse.json({
      users: sortedUsers,
      total: sortedUsers.length,
    })
  } catch (error) {
    console.error('Error fetching users:', error)
    return NextResponse.json(
      { error: 'Failed to fetch users' },
      { status: 500 }
    )
  }
}

// POST /api/users - Create a new user
export async function POST(request: NextRequest) {
  try {
    // Verify current user is admin
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!['ADMIN', 'ISSUES_MANAGEMENT'].includes(currentUser.role)) {
      return NextResponse.json(
        { error: 'Only administrators can create users' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const validatedData = createUserSchema.parse(body)

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: validatedData.email },
    })

    if (existingUser) {
      return NextResponse.json(
        { error: 'A user with this email already exists' },
        { status: 409 }
      )
    }

    // Create the user
    const newUser = await prisma.user.create({
      data: {
        name: validatedData.name,
        email: validatedData.email,
        role: validatedData.role,
        department: validatedData.department || null,
        practiceArea: validatedData.practiceArea || null,
        office: validatedData.office || null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        practiceArea: true,
        office: true,
        createdAt: true,
      },
    })

    // Create audit log entry
    await prisma.auditLog.create({
      data: {
        actorId: currentUser.id,
        action: 'USER_CREATED',
        entityType: 'User',
        entityId: newUser.id,
        details: JSON.stringify({
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
        }),
      },
    })

    return NextResponse.json(newUser, { status: 201 })
  } catch (error) {
    console.error('Error creating user:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to create user' },
      { status: 500 }
    )
  }
}
