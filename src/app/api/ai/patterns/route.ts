import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import openai from '@/lib/ai/openai-client'

const patternDetectionSchema = z.object({
  issueId: z.string().optional(),
  title: z.string(),
  description: z.string(),
  issueType: z.string().optional().nullable(),
  rootCauseCategory: z.string().optional().nullable(),
  practiceArea: z.string().optional().nullable(),
  office: z.string().optional().nullable(),
  financialExposure: z.number().optional().nullable(),
})

export interface PatternResult {
  patternsFound: boolean
  similarIssues: Array<{
    id: string
    issueNumber: string
    title: string
    similarity: string
    riskRating?: string | null
    stage?: string | null
    practiceArea?: string | null
    issueType?: string | null
    clientName?: string | null
  }>
  insights: string
  recommendation: string
  clusterAlert?: string
}

const SYSTEM_PROMPT = `You are an expert pattern analyst for Ryan's Issues Management system. Your job is to identify patterns and similarities between issues to help prevent recurring problems.

Analyze the current issue against the provided similar issues and identify:
1. Whether there are meaningful patterns or similarities
2. What connects these issues (root cause, process gap, client, etc.)
3. Recommendations to address systemic issues

For each similar issue, provide a brief 1-sentence explanation of WHY it is similar to the target issue. Focus on shared patterns like: same type of error, same client, same service line, similar root cause, or similar financial exposure range.

Return a JSON object with this structure:
{
  "patternsFound": <boolean>,
  "similarIssues": [
    {
      "id": "<issue id>",
      "issueNumber": "<issue number>",
      "title": "<issue title>",
      "similarity": "<1-sentence explanation of WHY this issue is similar, e.g., 'Same Property Tax service line with similar calculation error pattern'>"
    }
  ],
  "insights": "<2-3 sentence analysis of the pattern, or 'No significant patterns detected.' if none>",
  "recommendation": "<actionable recommendation based on the analysis>",
  "clusterAlert": "<optional alert if 3+ similar issues in 30 days, e.g., 'ALERT: Cluster of 4 similar issues detected in Property Tax practice area'>"
}

Be specific about similarities and actionable in recommendations. If no patterns are found, set patternsFound to false and provide appropriate null/empty values.`

// POST /api/ai/patterns - Detect patterns in similar issues
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const data = patternDetectionSchema.parse(body)

    // Query for similar issues from the last 90 days
    const ninetyDaysAgo = new Date()
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90)

    const whereClause: Record<string, unknown> = {
      createdAt: { gte: ninetyDaysAgo },
    }

    // Exclude the current issue if provided
    if (data.issueId) {
      whereClause.id = { not: data.issueId }
    }

    // Build OR conditions for similarity matching
    const orConditions: Record<string, unknown>[] = []

    if (data.practiceArea) {
      orConditions.push({ practiceArea: data.practiceArea })
    }
    if (data.office) {
      orConditions.push({ office: data.office })
    }
    if (data.issueType) {
      orConditions.push({ issueType: data.issueType })
    }
    if (data.rootCauseCategory) {
      orConditions.push({ rootCauseCategory: data.rootCauseCategory })
    }

    if (orConditions.length > 0) {
      whereClause.OR = orConditions
    }

    const similarIssues = await prisma.issue.findMany({
      where: whereClause,
      select: {
        id: true,
        issueNumber: true,
        title: true,
        description: true,
        issueType: true,
        rootCauseCategory: true,
        practiceArea: true,
        office: true,
        financialExposure: true,
        createdAt: true,
        stage: true,
        riskRating: true,
        clientName: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    })

    // If no similar issues found, return early
    if (similarIssues.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          patternsFound: false,
          similarIssues: [],
          insights: 'No similar issues found in the last 90 days.',
          recommendation: 'Continue monitoring for potential patterns as more issues are logged.',
        } as PatternResult,
      })
    }

    // Prepare data for AI analysis
    const currentIssue = {
      title: data.title,
      description: data.description,
      issueType: data.issueType,
      rootCauseCategory: data.rootCauseCategory,
      practiceArea: data.practiceArea,
      office: data.office,
      financialExposure: data.financialExposure,
    }

    const similarIssuesSummary = similarIssues.map(issue => ({
      id: issue.id,
      issueNumber: issue.issueNumber,
      title: issue.title,
      description: issue.description?.substring(0, 200) + (issue.description && issue.description.length > 200 ? '...' : ''),
      issueType: issue.issueType,
      rootCauseCategory: issue.rootCauseCategory,
      practiceArea: issue.practiceArea,
      office: issue.office,
      financialExposure: issue.financialExposure,
      daysAgo: Math.floor((Date.now() - issue.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
    }))

    const userMessage = `Current Issue:
${JSON.stringify(currentIssue, null, 2)}

Similar Issues from Last 90 Days (${similarIssues.length} found):
${JSON.stringify(similarIssuesSummary, null, 2)}

Analyze for patterns and provide insights.`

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
    const result = JSON.parse(content) as PatternResult

    // Create a map of database issues for quick lookup
    const issueMap = new Map(
      similarIssues.map(issue => [issue.id, issue])
    )

    // Enrich AI response with additional database fields
    const enrichedSimilarIssues = result.similarIssues.map(aiIssue => {
      const dbIssue = issueMap.get(aiIssue.id)
      if (dbIssue) {
        return {
          ...aiIssue,
          riskRating: dbIssue.riskRating,
          stage: dbIssue.stage,
          practiceArea: dbIssue.practiceArea,
          issueType: dbIssue.issueType,
          clientName: dbIssue.clientName,
        }
      }
      return aiIssue
    })

    return NextResponse.json({
      success: true,
      data: {
        ...result,
        similarIssues: enrichedSimilarIssues,
      },
    })
  } catch (error) {
    console.error('AI Pattern Detection error:', error)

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
      { success: false, error: 'Failed to detect patterns' },
      { status: 500 }
    )
  }
}
