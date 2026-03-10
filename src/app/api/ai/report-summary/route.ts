/**
 * AI Report Summary API
 *
 * Generates executive-level AI insights based on report data.
 * Accepts tab type and data, returns a narrative summary.
 */

import { NextRequest, NextResponse } from 'next/server'
import { jsonCompletion } from '@/lib/ai/openai-client'

export interface ReportSummaryResult {
  headline: string
  summary: string
  keyInsights: string[]
  riskAlerts: string[]
  recommendations: string[]
}

const SYSTEM_PROMPT = `You are an executive briefing analyst for Ryan's Issues Management platform. Generate concise, actionable insights from report data for leadership review.

Your tone should be professional, direct, and focused on business impact. Avoid technical jargon. Focus on what matters to executives: risk exposure, trends, and recommended actions.

Based on the report type and data provided, generate:

1. **headline**: A single impactful sentence summarizing the current state (max 15 words)
2. **summary**: A 2-3 sentence executive summary of the key findings
3. **keyInsights**: 2-4 bullet points highlighting the most important observations (each max 20 words)
4. **riskAlerts**: 0-3 alerts about concerning trends or issues requiring attention (each max 20 words). Only include if genuinely concerning.
5. **recommendations**: 1-3 actionable recommendations based on the data (each max 25 words)

Guidelines by report type:
- **overview**: Focus on overall health, closure rates, SLA compliance, and financial exposure trends
- **practice-area**: Highlight which service lines need attention, compare performance across areas
- **root-cause**: Identify recurring patterns, emphasize systemic issues needing process fixes
- **sla**: Focus on compliance gaps, highlight at-risk priorities, call out overdue issues
- **financial**: Emphasize exposure concentration, recovery rates, highest-risk clients
- **aging**: Flag stuck issues, identify bottleneck stages, recommend process improvements

IMPORTANT:
- Be specific with numbers and percentages when available
- Avoid generic statements - every insight should be tied to the actual data
- If data shows good performance, acknowledge it but still identify improvement opportunities
- Keep riskAlerts empty array if nothing is genuinely concerning

Return ONLY valid JSON matching this structure:
{
  "headline": "string",
  "summary": "string",
  "keyInsights": ["string", "string"],
  "riskAlerts": ["string"] or [],
  "recommendations": ["string", "string"]
}`

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { tabType, data } = body

    if (!tabType || !data) {
      return NextResponse.json(
        { success: false, error: 'tabType and data are required' },
        { status: 400 }
      )
    }

    // Build context message based on tab type
    const tabDescriptions: Record<string, string> = {
      overview: 'Overview Report - High-level metrics and trends',
      'practice-area': 'Service Line Report - Performance by practice area',
      'root-cause': 'Root Cause Report - Issue patterns and categories',
      sla: 'SLA Report - Compliance and overdue tracking',
      financial: 'Financial Report - Exposure and recovery metrics',
      aging: 'Aging Report - Issue lifecycle and bottlenecks',
    }

    const userMessage = `
Report Type: ${tabDescriptions[tabType] || tabType}

Report Data:
${JSON.stringify(data, null, 2)}

Generate an executive briefing based on this data.`

    const result = await jsonCompletion<ReportSummaryResult>(
      SYSTEM_PROMPT,
      userMessage
    )

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('AI Report Summary error:', error)

    if (error instanceof Error && (error.message.includes('OpenAI') || error.message.includes('API'))) {
      return NextResponse.json(
        { success: false, error: 'AI service temporarily unavailable. Please try again.' },
        { status: 503 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'Failed to generate report summary' },
      { status: 500 }
    )
  }
}
