import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { z } from 'zod'

// GET /api/config - Get all system configuration
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const category = searchParams.get('category')
    const key = searchParams.get('key')

    const where: { category?: string; key?: string } = {}
    if (category) where.category = category
    if (key) where.key = key

    const configs = await prisma.systemConfig.findMany({
      where,
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    })

    // Parse JSON values
    const parsedConfigs = configs.map((config) => ({
      ...config,
      value: JSON.parse(config.value),
    }))

    return NextResponse.json(parsedConfigs)
  } catch (error) {
    console.error('Error fetching config:', error)
    return NextResponse.json(
      { error: 'Failed to fetch configuration' },
      { status: 500 }
    )
  }
}

const updateConfigSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
  category: z.string().optional(),
  description: z.string().optional(),
})

// PATCH /api/config - Update a system configuration value
export async function PATCH(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!['ADMIN', 'ISSUES_MANAGEMENT'].includes(currentUser.role)) {
      return NextResponse.json(
        { error: 'Only administrators can update configuration' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { key, value, category, description } = updateConfigSchema.parse(body)

    // Check if config exists
    const existing = await prisma.systemConfig.findUnique({
      where: { key },
    })

    const stringValue = JSON.stringify(value)

    let config
    if (existing) {
      config = await prisma.systemConfig.update({
        where: { key },
        data: {
          value: stringValue,
          updatedBy: currentUser.id,
        },
      })
    } else {
      config = await prisma.systemConfig.create({
        data: {
          key,
          value: stringValue,
          category: category || 'general',
          description: description || null,
          updatedBy: currentUser.id,
        },
      })
    }

    // Create audit log
    await prisma.auditLog.create({
      data: {
        actorId: currentUser.id,
        action: existing ? 'CONFIG_UPDATED' : 'CONFIG_CREATED',
        entityType: 'SystemConfig',
        entityId: config.id,
        details: JSON.stringify({ key, previousValue: existing?.value, newValue: stringValue }),
      },
    })

    return NextResponse.json({
      ...config,
      value: JSON.parse(config.value),
    })
  } catch (error) {
    console.error('Error updating config:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to update configuration' },
      { status: 500 }
    )
  }
}
