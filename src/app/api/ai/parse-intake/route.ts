import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import openai from '@/lib/ai/openai-client'

const parseIntakeSchema = z.object({
  message: z.string().min(1),
  conversationHistory: z.array(z.object({
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string(),
  })).optional(),
})

export interface ParsedIntakeData {
  title: string | null
  description: string | null
  clientName: string | null
  // Service Line (unified: tax practices + business operations)
  practiceArea: string | null // Stored in practiceArea column, contains all service lines
  office: string | null
  division: string | null
  issueType: string | null
  rootCauseCategory: string | null
  // Financial fields per hackathon requirements
  financialExposure: number | null // Initial Financial Impact
  pendingImpact: number | null
  projectedAmount: number | null
  finalAmount: number | null
  financialRemediationType: string | null
  // Dates
  issueDate: string | null
  discoveryDate: string | null
  suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH' | 'CRITICAL' | null
  suggestedRiskRating: 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH' | null
  confidence: number
  missingFields: string[]
  followUpQuestion: string | null
}

const SYSTEM_PROMPT = `You are an AI assistant for Ryan's Issues Management system. Your job is to help users report service issues by extracting structured information from their natural language descriptions.

Extract the following fields from the user's message. If a field cannot be determined, set it to null. Always respond in valid JSON format.

Fields to extract:
- title: A concise title for the issue (generate one if not explicitly stated)
- description: The full description of what happened
- clientName: The client/company name involved
- practiceArea: The service line or practice area. Must be one of:
  Tax Services: ["Property Tax", "Income Tax", "Sales Tax", "Credits & Incentives", "Transfer Pricing", "Indirect Tax", "Global Tax", "Tax Controversy"]
  Business Operations: ["Service Delivery (US)", "Service Delivery (Canada)", "Service Delivery (Europe)", "Service Delivery (APAC)", "GSS (Global Shared Services)", "Tax.com"]
  If the user mentions GSS, Global Shared Services, Service Delivery, Tax.com, or any region-specific service delivery, extract the appropriate business operations value. Otherwise look for tax practice areas.
- office: The office location involved (e.g., Dallas (HQ), New York, Chicago, Toronto, London, etc.)
- division: One of ["North America", "Europe", "Asia Pacific", "Latin America", "Global Operations"]
- issueType: One of ["Calculation Error", "Process Failure", "System Error", "Communication Gap", "Training Gap", "Policy Violation", "Third Party Error", "Data Entry Error", "Missed Deadline", "Client Complaint", "Quality Defect", "Other"]
- rootCauseCategory: One of ["Calculation Error", "Process Failure", "System Error", "Communication Gap", "Training Gap", "Policy Violation", "Third Party Error", "Data Entry Error"]
- financialExposure: Initial financial impact estimate (number only, no $ sign)
- pendingImpact: Pending financial impact if known (number only, no $ sign)
- projectedAmount: Projected accrual amount if known (number only, no $ sign)
- finalAmount: Final resolved amount if known (number only, no $ sign)
- financialRemediationType: One of ["Refund", "Credit Memo", "Insurance Claim", "Settlement", "N/A"]
- issueDate: When the issue occurred (ISO date format)
- discoveryDate: When the issue was discovered (ISO date format)
- suggestedRiskRating: One of ["LOW", "MODERATE", "HIGH", "VERY_HIGH"]. Use this calibration:
  * LOW (most routine issues ~30% of cases): Minor process deviations, small calculation errors under $25,000, no regulatory exposure, no client relationship risk, easily correctable in next filing period. Examples: minor data entry typo caught before filing, small rounding error, late internal documentation.
  * MODERATE (common issues ~40% of cases): Errors between $25,000-$250,000, requires amended filing or voluntary disclosure, some client impact but manageable, no active regulatory inquiry. Examples: wrong tax rate applied for a few months, missed local jurisdiction rate, incorrect exemption certificate.
  * HIGH (serious issues ~20% of cases): Errors over $250,000, active regulatory inquiry or audit notice received, significant client relationship risk, potential penalties, involves filed returns that need amendment. Examples: missed filing deadline with IRS penalties, significant underpayment discovered during audit, systemic calculation error across multiple periods.
  * VERY_HIGH (critical issues ~10% of cases): Errors over $1,000,000, active enforcement action, potential fraud implications, multi-jurisdiction impact, C-suite client escalation, reputational risk to the firm. Examples: material misstatement on public company filing, multi-year transfer pricing non-compliance under active investigation, data breach exposing client tax information.

- suggestedPriority: One of ["LOW", "MEDIUM", "HIGH", "VERY_HIGH", "CRITICAL"]. Use this calibration:
  * LOW: No deadline pressure, can be addressed in normal workflow within 30+ days
  * MEDIUM (default for most issues ~40%): Standard workflow, should be addressed within 14-30 days
  * HIGH: Time-sensitive, involves upcoming filing deadlines or client meetings within 7-14 days
  * VERY_HIGH: Urgent, regulatory deadline or active audit response needed within 3-7 days
  * CRITICAL: Emergency, same-day or next-day response required (active enforcement, data breach, imminent deadline)

IMPORTANT: Do NOT default to HIGH. Most routine tax service issues are MODERATE risk and MEDIUM priority. Reserve HIGH and above for genuinely serious situations. A $50,000 calculation error that can be corrected in the next filing is MODERATE, not HIGH.

- confidence: A score from 0-100 indicating how confident you are in the overall extraction
- missingFields: An array of field names that could not be determined and should be asked about
- followUpQuestion: If key information is missing, generate a natural follow-up question to ask the user

Respond ONLY with a JSON object, no markdown, no backticks.`

// POST /api/ai/parse-intake - Parse natural language issue description
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { message, conversationHistory } = parseIntakeSchema.parse(body)

    // Build messages array
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: SYSTEM_PROMPT },
    ]

    // Add conversation history if provided
    if (conversationHistory && conversationHistory.length > 0) {
      for (const msg of conversationHistory) {
        if (msg.role === 'user' || msg.role === 'assistant') {
          messages.push({ role: msg.role, content: msg.content })
        }
      }
    }

    // Add the current message
    messages.push({ role: 'user', content: message })

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages,
      temperature: 0.3,
      response_format: { type: 'json_object' },
    })

    const content = response.choices[0]?.message?.content ?? '{}'
    const parsedData = JSON.parse(content) as ParsedIntakeData

    // Generate a friendly response message
    let aiMessage = ''
    if (parsedData.confidence >= 70) {
      aiMessage = `I've captured the key details from your description. `
      if (parsedData.title) {
        aiMessage += `This appears to be regarding: "${parsedData.title}". `
      }
      if (parsedData.clientName) {
        aiMessage += `Client: ${parsedData.clientName}. `
      }
      if (parsedData.financialExposure) {
        aiMessage += `Financial exposure: $${parsedData.financialExposure.toLocaleString()}. `
      }
      aiMessage += `\n\nPlease review the extracted information in the panel on the right and make any corrections needed.`
    } else if (parsedData.followUpQuestion) {
      // Use the AI-generated follow-up question (only once, not duplicated)
      aiMessage = parsedData.followUpQuestion
    } else {
      aiMessage = `I've captured some details, but I'm not fully confident in my extraction. Could you provide more information about the issue?`
    }

    // Note: We removed the duplicate follow-up question append that was causing duplicates

    return NextResponse.json({
      success: true,
      data: parsedData,
      aiMessage,
    })
  } catch (error) {
    console.error('AI Parse Intake error:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Validation error', details: error.issues },
        { status: 400 }
      )
    }

    // Check if it's an OpenAI API error
    if (error instanceof Error && (error.message.includes('OpenAI') || error.message.includes('API'))) {
      return NextResponse.json(
        { success: false, error: 'AI service temporarily unavailable. Please try again.' },
        { status: 503 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'Failed to parse intake description' },
      { status: 500 }
    )
  }
}
