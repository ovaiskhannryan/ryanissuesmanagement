/**
 * Fix Missing PRACTICE_LEAD Assignments for REMEDIATE Stage
 *
 * This script creates missing PRACTICE_LEAD assignments for issues
 * that are currently at REMEDIATE stage but don't have one.
 *
 * Run with: npx tsx scripts/fix-remediate-assignments.ts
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

async function fixRemediateAssignments() {
  console.log('Finding issues at REMEDIATE stage without PRACTICE_LEAD assignments...\n')

  // Find all issues at REMEDIATE stage
  const issuesAtRemediate = await prisma.issue.findMany({
    where: { stage: 'REMEDIATE' },
    select: {
      id: true,
      issueNumber: true,
      practiceArea: true,
      office: true,
      assignments: {
        where: {
          stage: 'REMEDIATE',
          isActive: true,
        },
      },
    },
  })

  console.log(`Found ${issuesAtRemediate.length} issues at REMEDIATE stage\n`)

  // Find PRACTICE_LEAD user
  const practiceLead = await prisma.user.findFirst({
    where: { role: 'PRACTICE_LEAD' },
    select: { id: true, name: true },
  })

  if (!practiceLead) {
    console.error('ERROR: No PRACTICE_LEAD user found in database!')
    return
  }

  console.log(`Practice Lead: ${practiceLead.name} (${practiceLead.id})\n`)

  let created = 0
  let skipped = 0

  for (const issue of issuesAtRemediate) {
    const hasPracticeLeadAssignment = issue.assignments.some(a => a.role === 'PRACTICE_LEAD')

    if (hasPracticeLeadAssignment) {
      console.log(`[SKIP] ${issue.issueNumber} - Already has PRACTICE_LEAD assignment`)
      skipped++
      continue
    }

    // Create the missing PRACTICE_LEAD assignment
    await prisma.assignment.create({
      data: {
        issueId: issue.id,
        userId: practiceLead.id,
        role: 'PRACTICE_LEAD',
        stage: 'REMEDIATE',
        isActive: true,
      },
    })

    // Create notification for the assignee
    await prisma.notification.create({
      data: {
        userId: practiceLead.id,
        issueId: issue.id,
        type: 'ASSIGNMENT',
        title: 'New Issue Assignment',
        message: `You have been assigned to issue ${issue.issueNumber} in the Remediate stage.`,
        priority: 'NORMAL',
      },
    })

    console.log(`[CREATED] ${issue.issueNumber} - Created REMEDIATE assignment for ${practiceLead.name}`)
    created++
  }

  console.log('\n--- Summary ---')
  console.log(`Total issues at REMEDIATE: ${issuesAtRemediate.length}`)
  console.log(`Assignments created: ${created}`)
  console.log(`Skipped (already had assignment): ${skipped}`)

  // Verify the fix
  console.log('\n--- Verification ---')
  const remediateAssignments = await prisma.assignment.findMany({
    where: {
      stage: 'REMEDIATE',
      isActive: true,
    },
    include: {
      issue: { select: { issueNumber: true } },
      user: { select: { name: true, role: true } },
    },
  })

  console.log(`Active REMEDIATE stage assignments: ${remediateAssignments.length}`)
  for (const assignment of remediateAssignments) {
    console.log(`  - ${assignment.issue.issueNumber}: ${assignment.user.name} (${assignment.user.role})`)
  }
}

fixRemediateAssignments()
  .catch((e) => {
    console.error('Script failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
