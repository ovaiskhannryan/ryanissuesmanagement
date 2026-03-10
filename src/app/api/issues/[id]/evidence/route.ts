import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { ROLE_DISPLAY_NAMES } from '@/lib/constants'
import { z } from 'zod'
import type { Stage } from '@prisma/client'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'

// Schema for uploading evidence (JSON body)
const uploadEvidenceSchema = z.object({
  fileName: z.string().min(1, 'File name is required').max(255),
  description: z.string().max(1000).optional(),
  fileType: z.enum(['Document', 'Spreadsheet', 'Screenshot', 'Report', 'Other']),
  stage: z.enum(['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']).optional(),
})

// GET /api/issues/[id]/evidence - Get all evidence for an issue
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { id } = await params

    // Verify issue exists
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

    // Get all evidence for this issue
    const evidence = await prisma.evidence.findMany({
      where: { issueId: id },
      orderBy: { uploadedAt: 'desc' },
    })

    // For each evidence item, try to find who uploaded it from audit logs
    const evidenceWithUploader = await Promise.all(
      evidence.map(async (ev) => {
        // Find the audit log entry for this evidence upload
        const uploadLog = await prisma.auditLog.findFirst({
          where: {
            issueId: id,
            action: 'EVIDENCE_UPLOADED',
            entityId: ev.id,
          },
          include: {
            actor: {
              select: { id: true, name: true, role: true },
            },
          },
        })

        return {
          ...ev,
          uploadedBy: uploadLog?.actor
            ? {
                id: uploadLog.actor.id,
                name: uploadLog.actor.name,
                role: uploadLog.actor.role,
                displayRole: ROLE_DISPLAY_NAMES[uploadLog.actor.role] || uploadLog.actor.role,
              }
            : null,
        }
      })
    )

    return NextResponse.json({ data: evidenceWithUploader })
  } catch (error) {
    console.error('Error fetching evidence:', error)
    return NextResponse.json(
      { error: 'Failed to fetch evidence' },
      { status: 500 }
    )
  }
}

// POST /api/issues/[id]/evidence - Upload new evidence
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { id } = await params

    // Verify issue exists and get current stage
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

    // Check content type to determine how to parse the request
    const contentType = request.headers.get('content-type') || ''

    let fileName: string
    let description: string | null = null
    let fileType: string
    let stage: Stage
    let filePath: string

    if (contentType.includes('multipart/form-data')) {
      // Handle file upload with FormData
      const formData = await request.formData()
      const file = formData.get('file') as File | null
      fileName = (formData.get('fileName') as string) || ''
      description = (formData.get('description') as string) || null
      fileType = (formData.get('fileType') as string) || 'Document'
      const stageValue = formData.get('stage') as string
      stage = (stageValue as Stage) || issue.stage

      if (!fileName) {
        return NextResponse.json(
          { error: 'File name is required' },
          { status: 400 }
        )
      }

      if (file && file.size > 0) {
        // Create uploads directory for this issue
        const uploadsDir = path.join(process.cwd(), 'public', 'uploads', id)
        await mkdir(uploadsDir, { recursive: true })

        // Generate unique filename with timestamp
        const timestamp = Date.now()
        const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
        const uniqueFileName = `${timestamp}-${sanitizedFileName}`
        const fullPath = path.join(uploadsDir, uniqueFileName)

        // Read file buffer and write to disk
        const bytes = await file.arrayBuffer()
        const buffer = Buffer.from(bytes)
        await writeFile(fullPath, buffer)

        // Store relative path for serving via /uploads/
        filePath = `/uploads/${id}/${uniqueFileName}`
      } else {
        // No actual file, create mock path
        const timestamp = Date.now()
        const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
        filePath = `/evidence/${issue.issueNumber}/${stage}/${timestamp}_${sanitizedFileName}`
      }
    } else {
      // Handle JSON body (metadata-only upload for backwards compatibility)
      const body = await request.json()
      const validationResult = uploadEvidenceSchema.safeParse(body)

      if (!validationResult.success) {
        return NextResponse.json(
          { error: 'Validation error', details: validationResult.error.issues },
          { status: 400 }
        )
      }

      fileName = validationResult.data.fileName
      description = validationResult.data.description || null
      fileType = validationResult.data.fileType
      stage = (validationResult.data.stage as Stage) || issue.stage

      // Generate mock file path for metadata-only uploads
      const timestamp = Date.now()
      const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
      filePath = `/evidence/${issue.issueNumber}/${stage}/${timestamp}_${sanitizedFileName}`
    }

    // Create the evidence record and audit log in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create evidence record
      const newEvidence = await tx.evidence.create({
        data: {
          issueId: id,
          fileName,
          fileType,
          filePath,
          stage,
          description,
        },
      })

      // Create audit log
      await tx.auditLog.create({
        data: {
          issueId: id,
          actorId: currentUser.id,
          action: 'EVIDENCE_UPLOADED',
          entityType: 'Evidence',
          entityId: newEvidence.id,
          details: JSON.stringify({
            fileName,
            fileType,
            stage,
            description,
            filePath,
          }),
        },
      })

      return newEvidence
    })

    // Return the evidence with uploader info
    return NextResponse.json({
      ...result,
      uploadedBy: {
        id: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        displayRole: ROLE_DISPLAY_NAMES[currentUser.role] || currentUser.role,
      },
    })
  } catch (error) {
    console.error('Error uploading evidence:', error)
    return NextResponse.json(
      { error: 'Failed to upload evidence' },
      { status: 500 }
    )
  }
}
