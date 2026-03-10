/**
 * AI Smart Triage API
 *
 * THE SHOWSTOPPER FEATURE - AI-powered issue routing and assignment.
 * Analyzes issue details and user expertise tags to determine optimal assignments.
 */

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { jsonCompletion } from '@/lib/ai/openai-client'

export interface TriageResult {
  owner: {
    userId: string
    name: string
    role: string
    reason: string
  } | null
  practiceLeadAssignment: {
    userId: string
    name: string
    reason: string
  } | null
  legalAssignment: {
    userId: string
    name: string
    reason: string
  } | null
  financeAssignment: {
    userId: string
    name: string
    reason: string
  } | null
  confidence: number
  triageSummary: string
  suggestedPriority: string
  suggestedRiskRating: string
}

const TRIAGE_SYSTEM_PROMPT = `You are an AI triage system for Ryan's Issues Management platform. Analyze the new issue and determine the optimal team assignments.

You will receive:
- New issue details (title, description, client, practice area, issue type, office, financial exposure, risk rating)
- Available Quality Analysts (QA_BP) with their EXPERTISE TAGS, offices, and current workload
- Other team members (Practice Leads, Legal, Finance)

CRITICAL INSTRUCTIONS FOR QA ANALYST SELECTION:

When selecting the best Quality Analyst (QA_BP) to own this issue, use this priority:

1. **EXPERTISE MATCH (highest weight)** — Select the analyst whose expertise tags most closely match the issue's:
   - Service line / practice area (e.g., "Property Tax", "Income Tax", "Sales & Use Tax")
   - Issue type (e.g., "Process Failure", "Compliance Violation", "System Error")
   - Technical specialization (e.g., "R&D Tax Credits", "GILTI/Subpart F", "VAT/GST", "NOL Carryforwards")
   - Industry vertical (e.g., "Healthcare", "Manufacturing", "Financial Services")

   Look for DIRECT tag matches first, then related expertise.

2. **OFFICE PROXIMITY** — Among analysts with similar expertise match, prefer one in the same office or region.

3. **WORKLOAD BALANCE** — If expertise and office are equal, prefer the analyst with fewer active open issues.

If an analyst has NO expertise tags (empty list), treat them as a generalist — they can be assigned but should be LOWER priority than analysts with matching tags.

In the "reason" field for owner assignment, you MUST explain:
- Which expertise tags matched
- Why this analyst is the best fit for this specific issue
- Example: "Emily Rodriguez selected — her expertise in Property Tax and NOL Carryforwards directly aligns with this property tax valuation issue. She is also based in the Dallas office where this engagement is managed."

Assign the following roles:

1. **OWNER**: The QA Business Partner (QA_BP) best suited based on expertise matching above.

2. **PRACTICE_LEAD**: The Practice Lead whose practice area matches the issue.

3. **LEGAL**: A Legal team member (assign if financial exposure > $10,000 OR issue type involves policy/compliance violation). Set to null if not needed.

4. **AR_FINANCE**: An AR/Finance member (assign if there is financial exposure > $0). Set to null if not needed.

RISK AND PRIORITY CALIBRATION:
When suggesting risk rating and priority, use these criteria:

suggestedRiskRating (use the LOWER appropriate level — do not inflate):
- LOW (~30% of issues): Under $25,000 exposure, no regulatory risk, easily correctable
- MODERATE (~40% of issues): $25,000-$250,000 exposure, requires amended filing but no active inquiry
- HIGH (~20% of issues): Over $250,000 exposure, active regulatory inquiry, significant client impact
- VERY_HIGH (~10% of issues): Over $1,000,000 exposure, enforcement action, multi-jurisdiction, reputational risk

suggestedPriority (based on urgency, not severity):
- LOW: No deadline pressure, 30+ days
- MEDIUM: Standard workflow, 14-30 days (this is the DEFAULT for most issues)
- HIGH: Filing deadline or client meeting within 7-14 days
- VERY_HIGH: Regulatory deadline within 3-7 days
- CRITICAL: Same-day response required

IMPORTANT: Most professional services issues are MODERATE risk and MEDIUM priority. A calculation error under $100,000 with no active audit is MODERATE/MEDIUM, not HIGH/HIGH. Only escalate when the specific facts justify it.

Respond ONLY in valid JSON:
{
  "owner": { "userId": "id", "name": "Name", "role": "QA_BP", "reason": "Detailed explanation including expertise tag matches" },
  "practiceLeadAssignment": { "userId": "id", "name": "Name", "reason": "Why" },
  "legalAssignment": { "userId": "id", "name": "Name", "reason": "Why" } or null,
  "financeAssignment": { "userId": "id", "name": "Name", "reason": "Why" } or null,
  "confidence": 85,
  "triageSummary": "Brief explanation of the routing decisions with expertise matching rationale",
  "suggestedPriority": "MEDIUM",
  "suggestedRiskRating": "MODERATE"
}`

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { issueId, title, description, clientName, practiceArea, office, issueType, financialExposure, riskRating } = body

    // Fetch all available team members for assignment (including expertise tags)
    const teamMembers = await prisma.user.findMany({
      where: {
        role: {
          in: ['QA_BP', 'QA_VP', 'PRACTICE_LEAD', 'LEGAL', 'AR_FINANCE'],
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        practiceArea: true,
        office: true,
        department: true,
        expertiseTags: true,
      },
    })

    // Get current workload for each team member
    const workloadCounts = await Promise.all(
      teamMembers.map(async (member) => {
        const openIssueCount = await prisma.assignment.count({
          where: {
            userId: member.id,
            isActive: true,
            issue: {
              stage: { not: 'COMPLETE' },
            },
          },
        })
        return { userId: member.id, openIssueCount }
      })
    )

    const workloadMap = Object.fromEntries(
      workloadCounts.map((w) => [w.userId, w.openIssueCount])
    )

    // Build team member profiles for AI with parsed expertise tags
    const teamProfiles = teamMembers.map((member) => ({
      ...member,
      expertiseTags: member.expertiseTags ? JSON.parse(member.expertiseTags) : [],
      currentWorkload: workloadMap[member.id] || 0,
    }))

    // Separate QA_BP analysts for special formatting
    const qaAnalysts = teamProfiles.filter((m) => m.role === 'QA_BP')
    const otherMembers = teamProfiles.filter((m) => m.role !== 'QA_BP')

    // Build issue context for AI
    const issueContext = {
      title,
      description,
      clientName: clientName || 'Not specified',
      practiceArea: practiceArea || 'Not specified',
      office: office || 'Not specified',
      issueType: issueType || 'Not specified',
      financialExposure: financialExposure || 0,
      riskRating: riskRating || 'Not assessed',
    }

    // Format QA Analysts with expertise tags prominently displayed
    const qaAnalystProfiles = qaAnalysts.map((analyst, idx) => {
      const expertiseList = analyst.expertiseTags.length > 0
        ? analyst.expertiseTags.join(', ')
        : '(No expertise tags set - generalist)'
      return `${idx + 1}. ${analyst.name} (Quality Analyst) - ${analyst.office || 'Office not set'}
   User ID: ${analyst.id}
   Current Workload: ${analyst.currentWorkload} open issues
   Areas of Expertise: ${expertiseList}`
    }).join('\n\n')

    const userMessage = `
Issue Details:
${JSON.stringify(issueContext, null, 2)}

=== AVAILABLE QUALITY ANALYSTS FOR ASSIGNMENT ===
(Select the best match based on EXPERTISE TAGS)

${qaAnalystProfiles}

=== OTHER TEAM MEMBERS ===
${JSON.stringify(otherMembers, null, 2)}
`

    // Get AI triage recommendation
    const triageResult = await jsonCompletion<TriageResult>(
      TRIAGE_SYSTEM_PROMPT,
      userMessage
    )

    // Apply triage results to the issue if issueId is provided
    if (issueId && triageResult.owner) {
      // Validate and cast AI suggestions to proper enum types
      const validRiskRatings = ['LOW', 'MODERATE', 'HIGH', 'VERY_HIGH'] as const
      const validPriorities = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL'] as const

      const riskRating = validRiskRatings.includes(triageResult.suggestedRiskRating as typeof validRiskRatings[number])
        ? triageResult.suggestedRiskRating as typeof validRiskRatings[number]
        : undefined

      const priority = validPriorities.includes(triageResult.suggestedPriority as typeof validPriorities[number])
        ? triageResult.suggestedPriority as typeof validPriorities[number]
        : undefined

      // Update issue owner and AI-suggested risk/priority
      await prisma.issue.update({
        where: { id: issueId },
        data: {
          ownerId: triageResult.owner.userId,
          // Auto-save AI-suggested risk and priority (only if valid)
          ...(riskRating && { riskRating }),
          ...(priority && { priority }),
        },
      })

      // Create assignments
      const assignmentsToCreate = []

      // Owner assignment
      assignmentsToCreate.push({
        issueId,
        userId: triageResult.owner.userId,
        role: 'OWNER',
        stage: 'TRIAGE' as const,
        isActive: true,
      })

      // Practice Lead assignment
      if (triageResult.practiceLeadAssignment) {
        assignmentsToCreate.push({
          issueId,
          userId: triageResult.practiceLeadAssignment.userId,
          role: 'PRACTICE_LEAD',
          stage: 'ANALYZE' as const,
          isActive: true,
        })
      }

      // Legal assignment
      if (triageResult.legalAssignment) {
        assignmentsToCreate.push({
          issueId,
          userId: triageResult.legalAssignment.userId,
          role: 'LEGAL',
          stage: 'REMEDIATE' as const,
          isActive: true,
        })
      }

      // Finance assignment
      if (triageResult.financeAssignment) {
        assignmentsToCreate.push({
          issueId,
          userId: triageResult.financeAssignment.userId,
          role: 'AR_FINANCE',
          stage: 'REMEDIATE' as const,
          isActive: true,
        })
      }

      // Create all assignments
      await prisma.assignment.createMany({
        data: assignmentsToCreate,
      })

      // Create notifications for assigned users
      const issue = await prisma.issue.findUnique({
        where: { id: issueId },
        select: { issueNumber: true },
      })

      if (issue) {
        const notificationPromises = assignmentsToCreate.map((assignment) =>
          prisma.notification.create({
            data: {
              userId: assignment.userId,
              issueId,
              type: 'ASSIGNMENT',
              title: 'New Issue Assignment',
              message: `You have been assigned to ${issue.issueNumber} as ${assignment.role.replace('_', ' ')}.`,
              priority: 'NORMAL',
            },
          })
        )

        await Promise.all(notificationPromises)
      }

      // Create audit log
      await prisma.auditLog.create({
        data: {
          issueId,
          actorId: triageResult.owner.userId,
          action: 'AI_TRIAGE',
          entityType: 'Issue',
          entityId: issueId,
          details: JSON.stringify({
            triageResult,
            confidence: triageResult.confidence,
          }),
        },
      })
    }

    return NextResponse.json({
      success: true,
      data: triageResult,
    })
  } catch (error) {
    console.error('AI Triage error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to perform AI triage' },
      { status: 500 }
    )
  }
}
