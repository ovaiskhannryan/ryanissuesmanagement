import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

// GET /api/user-settings - Get current user's settings
export async function GET() {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let settings = await prisma.userSettings.findUnique({
      where: { userId: currentUser.id },
    })

    // Return defaults if no settings exist
    if (!settings) {
      settings = {
        id: '',
        userId: currentUser.id,
        emailEnabled: true,
        pushEnabled: true,
        digestFrequency: 'daily',
        newIssueAssigned: true,
        approvalRequired: true,
        stageChanges: true,
        commentAdded: true,
        dueDateReminders: true,
        weeklyReport: true,
        escalations: true,
        teamActivity: false,
        theme: 'light',
        compactMode: false,
        defaultView: 'list',
        itemsPerPage: 25,
        dateFormat: 'MM/DD/YYYY',
        timezone: 'America/Chicago',
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    }

    return NextResponse.json(settings)
  } catch (error) {
    console.error('Error fetching user settings:', error)
    return NextResponse.json(
      { error: 'Failed to fetch settings' },
      { status: 500 }
    )
  }
}

const updateSettingsSchema = z.object({
  // Notification preferences
  emailEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  digestFrequency: z.enum(['realtime', 'daily', 'weekly', 'never']).optional(),
  newIssueAssigned: z.boolean().optional(),
  approvalRequired: z.boolean().optional(),
  stageChanges: z.boolean().optional(),
  commentAdded: z.boolean().optional(),
  dueDateReminders: z.boolean().optional(),
  weeklyReport: z.boolean().optional(),
  escalations: z.boolean().optional(),
  teamActivity: z.boolean().optional(),

  // Display preferences
  theme: z.enum(['light', 'dark', 'system']).optional(),
  compactMode: z.boolean().optional(),
  defaultView: z.enum(['list', 'board', 'calendar']).optional(),
  itemsPerPage: z.number().min(10).max(100).optional(),
  dateFormat: z.enum(['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']).optional(),
  timezone: z.string().optional(),
})

// PATCH /api/user-settings - Update current user's settings
export async function PATCH(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validatedData = updateSettingsSchema.parse(body)

    // Upsert settings
    const settings = await prisma.userSettings.upsert({
      where: { userId: currentUser.id },
      create: {
        userId: currentUser.id,
        ...validatedData,
      },
      update: validatedData,
    })

    return NextResponse.json(settings)
  } catch (error) {
    console.error('Error updating user settings:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update settings' },
      { status: 500 }
    )
  }
}
