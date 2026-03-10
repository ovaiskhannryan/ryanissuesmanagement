import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import openai from '@/lib/ai/openai-client'

const suggestCommentSchema = z.object({
  issueId: z.string(),
})

export interface CommentSuggestion {
  suggestion: string
  context: string
  alternatives: string[]
}

const SYSTEM_PROMPT = `You are an AI assistant for Ryan's Issues Management system. Your job is to help users write helpful comments and updates on issues.

Based on the issue's current stage, recent activity, and pending items, suggest an appropriate comment or update. The comment should be:
1. Professional and concise
2. Action-oriented when appropriate
3. Informative for stakeholders

Return a JSON object with this structure:
{
  "suggestion": "<the suggested comment text, ready to post>",
  "context": "<brief explanation of why this comment is appropriate>",
  "alternatives": [
    "<alternative comment option 1>",
    "<alternative comment option 2>"
  ]
}

Tailor the suggestion based on:
- Current stage (what typically needs to happen at this stage)
- Pending tasks (any updates needed on progress)
- Recent approvals (any acknowledgments needed)
- Time since last update (if significant)

Keep suggestions under 200 words.`

// POST /api/ai/suggest-comment - Generate AI comment suggestion
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { issueId } = suggestCommentSchema.parse(body)

    // Fetch the issue with recent activity
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: {
        owner: { select: { name: true } },
        comments: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: {
            author: { select: { name: true } },
          },
        },
        tasks: {
          where: { status: { not: 'DONE' } },
          take: 5,
        },
        approvals: {
          where: { status: 'PENDING' },
          take: 3,
          include: {
            approver: { select: { name: true } },
          },
        },
        stageTransitions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    if (!issue) {
      return NextResponse.json(
        { success: false, error: 'Issue not found' },
        { status: 404 }
      )
    }

    // Calculate time since last update
    const lastActivity = issue.comments[0]?.createdAt || issue.updatedAt
    const daysSinceLastUpdate = Math.floor(
      (Date.now() - lastActivity.getTime()) / (1000 * 60 * 60 * 24)
    )

    const recentComments = issue.comments.map(c =>
      `[${c.createdAt.toISOString().split('T')[0]}] ${c.author.name}: ${c.content.substring(0, 100)}${c.content.length > 100 ? '...' : ''}`
    ).join('\n')

    const pendingTasks = issue.tasks.map(t =>
      `- ${t.title} (${t.status})`
    ).join('\n')

    const pendingApprovals = issue.approvals.map(a =>
      `- ${a.type} approval pending from ${a.approver.name}`
    ).join('\n')

    const userMessage = `Generate a comment suggestion for this issue:

Issue: ${issue.issueNumber} - ${issue.title}
Current Stage: ${issue.stage}
Owner: ${issue.owner?.name || 'Unassigned'}
Days Since Last Update: ${daysSinceLastUpdate}

Recent Comments:
${recentComments || 'No recent comments'}

Pending Tasks:
${pendingTasks || 'No pending tasks'}

Pending Approvals:
${pendingApprovals || 'No pending approvals'}

${issue.stageTransitions[0] ? `Last Stage Change: ${issue.stageTransitions[0].fromStage} -> ${issue.stageTransitions[0].toStage}` : ''}

Suggest an appropriate comment or update for this issue.`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.6,
      response_format: { type: 'json_object' },
    })

    const content = response.choices[0]?.message?.content ?? '{}'
    const result = JSON.parse(content) as CommentSuggestion

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('AI Suggest Comment error:', error)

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
      { success: false, error: 'Failed to generate comment suggestion' },
      { status: 500 }
    )
  }
}
