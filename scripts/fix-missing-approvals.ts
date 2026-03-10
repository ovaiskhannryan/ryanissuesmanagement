/**
 * Fix Missing ANALYZE Stage Approvals
 *
 * This script creates the missing ANALYZE stage approvals for issues
 * that are currently at ANALYZE stage but have no ANALYZE approval records.
 *
 * Run with: npx tsx scripts/fix-missing-approvals.ts
 */

import { PrismaClient } from '@prisma/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Get the directory of the current file
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Create better-sqlite3 adapter with URL config
const dbPath = path.join(__dirname, '..', 'prisma', 'dev.db')

const adapter = new PrismaBetterSqlite3({ url: dbPath })
const prisma = new PrismaClient({ adapter })

async function fixMissingApprovals() {
  console.log('Finding issues at ANALYZE stage without ANALYZE approvals...\n')

  // Find all issues at ANALYZE stage
  const issuesAtAnalyze = await prisma.issue.findMany({
    where: { stage: 'ANALYZE' },
    select: {
      id: true,
      issueNumber: true,
      riskRating: true,
      financialExposure: true,
      approvals: {
        where: {
          stage: 'ANALYZE',
          type: 'STAGE_GATE',
        },
      },
    },
  })

  console.log(`Found ${issuesAtAnalyze.length} issues at ANALYZE stage`)

  // Find QA_VP user (Quality Director) who should be the approver
  const qaVp = await prisma.user.findFirst({
    where: { role: 'QA_VP' },
    select: { id: true, name: true },
  })

  if (!qaVp) {
    console.error('ERROR: No QA_VP user found in database!')
    return
  }

  console.log(`Quality Director: ${qaVp.name} (${qaVp.id})\n`)

  let created = 0
  let skipped = 0

  for (const issue of issuesAtAnalyze) {
    const hasAnalyzeApproval = issue.approvals.length > 0

    if (hasAnalyzeApproval) {
      console.log(`[SKIP] ${issue.issueNumber} - Already has ANALYZE approval`)
      skipped++
      continue
    }

    // Create the missing ANALYZE stage approval
    await prisma.approval.create({
      data: {
        issueId: issue.id,
        approverId: qaVp.id,
        stage: 'ANALYZE',
        type: 'STAGE_GATE',
        status: 'PENDING',
      },
    })

    // Create notification for the approver
    await prisma.notification.create({
      data: {
        userId: qaVp.id,
        issueId: issue.id,
        type: 'APPROVAL_NEEDED',
        title: 'Approval Required',
        message: `Your approval is needed for issue ${issue.issueNumber} to advance from Analysis`,
        priority: 'NORMAL',
      },
    })

    console.log(`[CREATED] ${issue.issueNumber} - Created ANALYZE approval for ${qaVp.name}`)
    created++
  }

  console.log('\n--- Summary ---')
  console.log(`Total issues at ANALYZE: ${issuesAtAnalyze.length}`)
  console.log(`Approvals created: ${created}`)
  console.log(`Skipped (already had approval): ${skipped}`)

  // Verify the fix
  console.log('\n--- Verification ---')
  const analyzeApprovals = await prisma.approval.findMany({
    where: {
      stage: 'ANALYZE',
      type: 'STAGE_GATE',
    },
    include: {
      issue: { select: { issueNumber: true } },
      approver: { select: { name: true } },
    },
  })

  console.log(`ANALYZE stage approvals now in database: ${analyzeApprovals.length}`)
  for (const approval of analyzeApprovals) {
    console.log(`  - ${approval.issue.issueNumber}: ${approval.status} (approver: ${approval.approver.name})`)
  }
}

fixMissingApprovals()
  .catch((e) => {
    console.error('Script failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
