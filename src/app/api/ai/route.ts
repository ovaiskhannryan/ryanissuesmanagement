import { NextRequest, NextResponse } from 'next/server'
import { parseIntakeDescription } from '@/lib/ai/intake-parser'
import { calculateRiskScore } from '@/lib/ai/risk-scoring'
import { z } from 'zod'

// Schema for AI intake parsing
const intakeSchema = z.object({
  description: z.string().min(1),
})

// Schema for risk scoring
const riskScoreSchema = z.object({
  title: z.string(),
  description: z.string(),
  issueType: z.string().optional(),
  financialExposure: z.number().optional(),
  clientName: z.string().optional(),
  practiceArea: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL']).optional(),
})

// POST /api/ai - AI endpoints
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const action = body.action

    switch (action) {
      case 'parse-intake': {
        const { description } = intakeSchema.parse(body)
        const parsed = await parseIntakeDescription(description)
        return NextResponse.json({ success: true, data: parsed })
      }

      case 'calculate-risk': {
        const factors = riskScoreSchema.parse(body)
        const riskAssessment = await calculateRiskScore(factors)
        return NextResponse.json({ success: true, data: riskAssessment })
      }

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('AI API error:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    // Check if it's an OpenAI API error
    if (error instanceof Error && error.message.includes('OpenAI')) {
      return NextResponse.json(
        { success: false, error: 'AI service temporarily unavailable' },
        { status: 503 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'AI processing failed' },
      { status: 500 }
    )
  }
}
