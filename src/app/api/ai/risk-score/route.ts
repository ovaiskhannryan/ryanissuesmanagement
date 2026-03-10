import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import openai from '@/lib/ai/openai-client'

const riskScoreSchema = z.object({
  title: z.string(),
  description: z.string(),
  issueType: z.string().optional().nullable(),
  rootCauseCategory: z.string().optional().nullable(),
  financialExposure: z.number().optional().nullable(),
  clientName: z.string().optional().nullable(),
  practiceArea: z.string().optional().nullable(),
  office: z.string().optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL']).optional(),
  stage: z.string().optional(),
})

export interface RiskScoreResult {
  score: number
  rating: 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH'
  explanation: string
  factors: Array<{
    name: string
    impact: string
    weight: number
  }>
}

const SYSTEM_PROMPT = `You are an expert risk analyst for Ryan, a leading global tax services and software provider. Analyze the given issue and provide a comprehensive risk assessment.

Consider these factors when scoring:
1. Financial exposure amount and potential for escalation
2. Issue type severity (Policy Violations and System Errors are typically higher risk)
3. Practice area risk profile (some practice areas have higher regulatory scrutiny)
4. Whether this appears to be a repeat issue pattern
5. Client impact and relationship risk
6. Regulatory and compliance implications
7. Reputational risk

Return a JSON object with this exact structure:
{
  "score": <number 0-100>,
  "rating": "<LOW|MODERATE|HIGH|VERY_HIGH>",
  "explanation": "<2-3 sentence explanation of the risk assessment>",
  "factors": [
    {
      "name": "<factor name>",
      "impact": "<brief description of how this factor affects risk>",
      "weight": <number 0-100 indicating this factor's contribution to the score>
    }
  ]
}

Rating thresholds:
- LOW: 0-25
- MODERATE: 26-50
- HIGH: 51-75
- VERY_HIGH: 76-100

CALIBRATION GUIDANCE:
Most routine professional services issues should score between 20-45 (LOW to MODERATE).

- A simple calculation error under $50,000 with no regulatory exposure = score 15-30 (LOW)
- A filing error requiring amendment, $50,000-$250,000 exposure = score 30-50 (MODERATE)
- An issue with active audit notice or >$250,000 exposure = score 50-70 (HIGH)
- Multi-jurisdiction enforcement, >$1M exposure, reputational risk = score 70-90 (VERY_HIGH)

Do NOT cluster all scores in the 60-80 range. Use the full 0-100 scale. Most issues in a well-run firm should score under 50.

Financial exposure alone does not determine risk. A $200,000 error that is easily correctable before any deadline is MODERATE, not HIGH. Consider correctability, time pressure, regulatory visibility, and client relationship impact together.

Include 3-5 key factors in your analysis.`

// POST /api/ai/risk-score - Calculate AI risk score for an issue
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const data = riskScoreSchema.parse(body)

    const userMessage = `Analyze this issue for risk:

Issue Title: ${data.title}
Description: ${data.description}
Issue Type: ${data.issueType || 'Not classified'}
Root Cause Category: ${data.rootCauseCategory || 'Not determined'}
Financial Exposure: ${data.financialExposure ? `$${data.financialExposure.toLocaleString()}` : 'Unknown'}
Client: ${data.clientName || 'Not specified'}
Practice Area: ${data.practiceArea || 'Not specified'}
Office: ${data.office || 'Not specified'}
Current Priority: ${data.priority || 'MEDIUM'}
Current Stage: ${data.stage || 'INTAKE'}`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    })

    const content = response.choices[0]?.message?.content ?? '{}'
    const result = JSON.parse(content) as RiskScoreResult

    // Ensure score is within bounds
    result.score = Math.max(0, Math.min(100, result.score))

    // Validate rating matches score
    if (result.score <= 25) result.rating = 'LOW'
    else if (result.score <= 50) result.rating = 'MODERATE'
    else if (result.score <= 75) result.rating = 'HIGH'
    else result.rating = 'VERY_HIGH'

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('AI Risk Score error:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    if (error instanceof Error && (error.message.includes('OpenAI') || error.message.includes('API'))) {
      return NextResponse.json(
        { success: false, error: 'AI service temporarily unavailable. Please try again.' },
        { status: 503 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'Failed to calculate risk score' },
      { status: 500 }
    )
  }
}
