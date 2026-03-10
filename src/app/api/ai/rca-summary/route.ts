import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import openai from '@/lib/ai/openai-client'

const rcaSummarySchema = z.object({
  issueId: z.string(),
})

export interface RCASummaryResult {
  summary: string
  rootCauses: string[]
  contributingFactors: string[]
  recommendedActions: string[]
  preventionMeasures: string[]
}

const SYSTEM_PROMPT = `You are an expert Root Cause Analysis (RCA) specialist for Ryan's Issues Management system. Your job is to analyze issue data, comments, tasks, and stage transitions to produce a comprehensive RCA summary.

Based on all the provided information, generate a thorough analysis that includes:
1. A clear summary of what happened and the impact
2. Identified root causes (the fundamental reasons the issue occurred)
3. Contributing factors (circumstances that allowed the issue to happen or made it worse)
4. Recommended actions to resolve the current issue
5. Prevention measures to avoid similar issues in the future

Return a JSON object with this structure:
{
  "summary": "<2-3 paragraph executive summary of the issue, its impact, and the analysis>",
  "rootCauses": [
    "<root cause 1>",
    "<root cause 2>"
  ],
  "contributingFactors": [
    "<contributing factor 1>",
    "<contributing factor 2>"
  ],
  "recommendedActions": [
    "<specific action 1>",
    "<specific action 2>"
  ],
  "preventionMeasures": [
    "<prevention measure 1>",
    "<prevention measure 2>"
  ]
}

Be specific, actionable, and base your analysis on the evidence provided. Include 2-4 items in each array.`

// POST /api/ai/rca-summary - Generate AI-powered Root Cause Analysis summary
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { issueId } = rcaSummarySchema.parse(body)

    // Fetch the full issue with all related data
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: {
        reporter: { select: { name: true } },
        owner: { select: { name: true } },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { name: true } },
          },
        },
        tasks: {
          orderBy: { createdAt: 'asc' },
        },
        stageTransitions: {
          orderBy: { createdAt: 'asc' },
        },
        evidence: true,
        approvals: {
          include: {
            approver: { select: { name: true } },
          },
        },
      },
    })

    if (!issue) {
      return NextResponse.json(
        { success: false, error: 'Issue not found' },
        { status: 404 }
      )
    }

    // Compile all information for AI analysis
    const issueInfo = {
      issueNumber: issue.issueNumber,
      title: issue.title,
      description: issue.description,
      issueType: issue.issueType,
      rootCauseCategory: issue.rootCauseCategory,
      practiceArea: issue.practiceArea,
      office: issue.office,
      clientName: issue.clientName,
      financialExposure: issue.financialExposure,
      projectedAmount: issue.projectedAmount,
      finalAmount: issue.finalAmount,
      priority: issue.priority,
      stage: issue.stage,
      status: issue.status,
      issueDate: issue.issueDate,
      discoveryDate: issue.discoveryDate,
      reportedBy: issue.reporter?.name,
      owner: issue.owner?.name,
      createdAt: issue.createdAt,
    }

    const commentsText = issue.comments.map(c =>
      `[${c.createdAt.toISOString().split('T')[0]}] ${c.author.name}${c.isAI ? ' (AI)' : ''}: ${c.content}`
    ).join('\n')

    const tasksText = issue.tasks.map(t =>
      `- ${t.title} (${t.status})${t.completedAt ? ' - Completed' : ''}: ${t.description || 'No description'}`
    ).join('\n')

    const transitionsText = issue.stageTransitions.map(t =>
      `[${t.createdAt.toISOString().split('T')[0]}] ${t.fromStage} -> ${t.toStage}${t.reason ? `: ${t.reason}` : ''}`
    ).join('\n')

    const evidenceText = issue.evidence.map(e =>
      `- ${e.fileName} (${e.fileType}): ${e.description || 'No description'}`
    ).join('\n')

    const approvalsText = issue.approvals.map(a =>
      `- ${a.type} at ${a.stage}: ${a.status} by ${a.approver.name}${a.comments ? ` - ${a.comments}` : ''}`
    ).join('\n')

    const userMessage = `Perform a Root Cause Analysis on this issue:

=== ISSUE DETAILS ===
${JSON.stringify(issueInfo, null, 2)}

=== COMMENTS & DISCUSSION (${issue.comments.length} entries) ===
${commentsText || 'No comments yet'}

=== REMEDIATION TASKS (${issue.tasks.length} tasks) ===
${tasksText || 'No tasks created'}

=== STAGE TRANSITIONS ===
${transitionsText || 'No stage transitions recorded'}

=== EVIDENCE & ATTACHMENTS ===
${evidenceText || 'No evidence attached'}

=== APPROVALS ===
${approvalsText || 'No approvals yet'}

Based on all this information, provide a comprehensive Root Cause Analysis.`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.4,
      response_format: { type: 'json_object' },
    })

    const content = response.choices[0]?.message?.content ?? '{}'
    const result = JSON.parse(content) as RCASummaryResult

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('AI RCA Summary error:', error)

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
      { success: false, error: 'Failed to generate RCA summary' },
      { status: 500 }
    )
  }
}
