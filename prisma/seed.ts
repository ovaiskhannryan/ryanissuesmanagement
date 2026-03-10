/**
 * IssueIQ Database Seed Script
 *
 * Creates demo users and sample issues for AI Triage demonstration.
 */

import { PrismaClient, Role, Stage, Status, Priority, RiskRating, FinancialStatus } from '@prisma/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Get the directory of the current file
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Create better-sqlite3 adapter with URL config
const dbPath = path.join(__dirname, 'dev.db')

const adapter = new PrismaBetterSqlite3({ url: dbPath })
const prisma = new PrismaClient({ adapter })

// Demo users - one for each role
const users = [
  // Admin
  { email: 'admin@ryan.com', name: 'System Admin', role: Role.ADMIN, department: 'IT', office: 'Dallas (HQ)', practiceArea: null, expertiseTags: null },

  // Issues Management
  { email: 'lisa.martinez@ryan.com', name: 'Lisa Martinez', role: Role.ISSUES_MANAGEMENT, department: 'Issues Management', office: 'Dallas (HQ)', practiceArea: null, expertiseTags: null },

  // Quality Assurance
  { email: 'david.kim@ryan.com', name: 'David Kim', role: Role.QA_VP, department: 'Quality Assurance', office: 'Dallas (HQ)', practiceArea: null, expertiseTags: null },

  // Quality Analysts (QA_BP) with distinct expertise tags for AI Triage matching
  {
    email: 'emily.rodriguez@ryan.com',
    name: 'Emily Rodriguez',
    role: Role.QA_BP,
    department: 'Quality Assurance',
    office: 'Dallas (HQ)',
    practiceArea: null,
    expertiseTags: JSON.stringify([
      'Property Tax',
      'Income Tax',
      'Credits & Incentives',
      'NOL Carryforwards',
      'Manufacturing',
      'Energy',
    ]),
  },
  {
    email: 'rachel.park@ryan.com',
    name: 'Rachel Park',
    role: Role.QA_BP,
    department: 'Quality Assurance',
    office: 'Chicago',
    practiceArea: null,
    expertiseTags: JSON.stringify([
      'Sales & Use Tax',
      'Indirect Tax',
      'Exemption Certificates',
      'Nexus Analysis',
      'Retail',
      'E-commerce',
    ]),
  },
  {
    email: 'carlos.mendez@ryan.com',
    name: 'Carlos Mendez',
    role: Role.QA_BP,
    department: 'Quality Assurance',
    office: 'New York',
    practiceArea: null,
    expertiseTags: JSON.stringify([
      'Income Tax',
      'Transfer Pricing',
      'GILTI/Subpart F',
      'FBAR/FATCA',
      'State Apportionment',
      'Financial Services',
    ]),
  },
  {
    email: 'aisha.patel@ryan.com',
    name: 'Aisha Patel',
    role: Role.QA_BP,
    department: 'Quality Assurance',
    office: 'Los Angeles',
    practiceArea: null,
    expertiseTags: JSON.stringify([
      'Credits & Incentives',
      'R&D Tax Credits',
      'WOTC',
      'Cost Segregation',
      'Technology',
      'Healthcare',
    ]),
  },

  // Practice Lead
  { email: 'jennifer.smith@ryan.com', name: 'Jennifer Smith', role: Role.PRACTICE_LEAD, department: 'Property Tax', office: 'Dallas (HQ)', practiceArea: 'Property Tax', expertiseTags: null },

  // Legal
  { email: 'amanda.taylor@ryan.com', name: 'Amanda Taylor', role: Role.LEGAL, department: 'Legal', office: 'Dallas (HQ)', practiceArea: null, expertiseTags: null },

  // AR/Finance
  { email: 'james.brown@ryan.com', name: 'James Brown', role: Role.AR_FINANCE, department: 'Finance', office: 'Dallas (HQ)', practiceArea: null, expertiseTags: null },

  // Leadership
  { email: 'thomas.anderson@ryan.com', name: 'Thomas Anderson', role: Role.LEADERSHIP, department: 'Executive', office: 'Dallas (HQ)', practiceArea: null, expertiseTags: null },

  // Reporters
  { email: 'mike.johnson@ryan.com', name: 'Mike Johnson', role: Role.REPORTER, department: 'Sales Tax', office: 'Chicago', practiceArea: 'Sales Tax', expertiseTags: null },
  { email: 'sarah.chen@ryan.com', name: 'Sarah Chen', role: Role.REPORTER, department: 'Property Tax', office: 'Dallas (HQ)', practiceArea: 'Property Tax', expertiseTags: null },
]

async function seed() {
  console.log('Seeding database with minimal user data...')

  // Clear all existing data
  console.log('Clearing existing data...')
  await prisma.notification.deleteMany()
  await prisma.auditLog.deleteMany()
  await prisma.stageTransition.deleteMany()
  await prisma.sustainabilityTest.deleteMany()
  await prisma.remediationTask.deleteMany()
  await prisma.evidence.deleteMany()
  await prisma.comment.deleteMany()
  await prisma.approval.deleteMany()
  await prisma.assignment.deleteMany()
  await prisma.issue.deleteMany()
  await prisma.userSettings.deleteMany()
  await prisma.user.deleteMany()
  await prisma.systemConfig.deleteMany()

  console.log('Creating users...')

  // Create users
  for (const user of users) {
    await prisma.user.create({ data: user })
    console.log(`  Created: ${user.name} (${user.role})`)
  }

  // Create system configurations
  console.log('\nCreating system configurations...')

  const systemConfigs = [
    {
      key: 'practice_areas',
      value: JSON.stringify([
        'Property Tax',
        'Sales Tax',
        'Income Tax',
        'Credits & Incentives',
        'GSS',
        'Global Services',
        'General',
      ]),
      category: 'general',
      description: 'List of practice areas for issue classification',
    },
    {
      key: 'root_cause_categories',
      value: JSON.stringify([
        'Calculation Error',
        'Process Failure',
        'System/Technology',
        'Communication Gap',
        'Training/Knowledge Gap',
        'Client Data Issue',
        'External Factor',
        'Human Error',
        'Other',
      ]),
      category: 'workflow',
      description: 'Categories for root cause analysis',
    },
    {
      key: 'sla_thresholds',
      value: JSON.stringify({
        LOW: 30,
        MEDIUM: 14,
        HIGH: 7,
        VERY_HIGH: 3,
        CRITICAL: 1,
      }),
      category: 'workflow',
      description: 'SLA thresholds in days by priority level',
    },
    {
      key: 'offices',
      value: JSON.stringify([
        'Dallas (HQ)',
        'Chicago',
        'New York',
        'Los Angeles',
        'Houston',
        'Atlanta',
        'Toronto',
        'London',
        'Remote',
      ]),
      category: 'general',
      description: 'List of office locations',
    },
    {
      key: 'ai_enabled',
      value: JSON.stringify({
        triage: true,
        riskScoring: true,
        commentSuggestions: true,
        patternDetection: true,
      }),
      category: 'ai',
      description: 'AI feature toggles',
    },
  ]

  for (const config of systemConfigs) {
    await prisma.systemConfig.create({ data: config })
    console.log(`  Created config: ${config.key}`)
  }

  // Get reporter user IDs
  const mikeJohnson = await prisma.user.findUnique({ where: { email: 'mike.johnson@ryan.com' } })
  const sarahChen = await prisma.user.findUnique({ where: { email: 'sarah.chen@ryan.com' } })

  if (!mikeJohnson || !sarahChen) {
    throw new Error('Reporter users not found')
  }

  // Helper to generate dates spread across last 7 days
  const daysAgo = (days: number): Date => {
    const date = new Date()
    date.setDate(date.getDate() - days)
    date.setHours(Math.floor(Math.random() * 12) + 8) // Random hour between 8am-8pm
    date.setMinutes(Math.floor(Math.random() * 60))
    return date
  }

  console.log('\nCreating demo issues for AI Triage...')

  // 30 Issues for AI Triage Demo - All at INTAKE stage, OPEN status, no owner
  const issues: Array<{
    issueNumber: string
    title: string
    description: string
    stage: Stage
    status: Status
    priority: Priority
    riskRating: RiskRating
    financialExposure: number
    financialStatus: FinancialStatus
    practiceArea: string
    issueType: string
    office: string
    division: string
    clientName: string
    reporterId: string
    ownerId: null
    createdAt: Date
    issueDate: Date
    discoveryDate: Date
  }> = [
    // Issue 1: Property Tax | Process Failure | HIGH | $180,000
    {
      issueNumber: 'ISS-2026-0016',
      title: 'Missed Assessment Appeal Deadline for Pinnacle Financial HQ',
      description: `Our team failed to file the property tax assessment appeal within the 30-day statutory window for Pinnacle Financial Group's corporate headquarters building in Dallas, valued at $45M. The deadline was March 1, 2026, and the oversight was discovered during our weekly deadline tracking review on March 5. The current assessed value appears inflated by approximately $8M compared to recent comparable sales. Without the appeal, the client faces approximately $180,000 in excess property tax for the 2026 tax year. This is a Property Tax engagement managed from our Dallas office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 180000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Property Tax',
      issueType: 'Process Failure',
      office: 'Dallas (HQ)',
      division: 'North America',
      clientName: 'Pinnacle Financial Group',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(0),
      issueDate: new Date('2026-03-01'),
      discoveryDate: new Date('2026-03-05'),
    },
    // Issue 2: Property Tax | System Error | MODERATE | $45,000
    {
      issueNumber: 'ISS-2026-0017',
      title: 'Incorrect Valuation Method in Cascade Energy Industrial Complex Assessment',
      description: `The automated valuation system applied the cost approach instead of the income capitalization approach for Cascade Energy Corp's manufacturing facility in Houston. The error was identified during QA review of draft assessment challenges. The incorrect methodology resulted in an overvaluation of approximately $2.3M, translating to roughly $45,000 in excess tax. This affects the 2026 property tax cycle and needs correction before the appeal deadline.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 45000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Property Tax',
      issueType: 'System Error',
      office: 'Houston',
      division: 'North America',
      clientName: 'Cascade Energy Corp',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(1),
      issueDate: new Date('2026-03-03'),
      discoveryDate: new Date('2026-03-06'),
    },
    // Issue 3: Property Tax | Process Failure | LOW | $12,000
    {
      issueNumber: 'ISS-2026-0018',
      title: 'Duplicate Tax Payments Issued for Westfield Retail Portfolio',
      description: `Accounts payable integration generated duplicate property tax payments for 4 of Westfield Retail Holdings' locations in the Chicago metropolitan area. The duplicates were caught during monthly reconciliation. Total duplicate payments amount to approximately $12,000 which need to be recovered through refund requests to the respective county treasurers. This is a Global Operations issue originating from our Chicago office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.LOW,
      riskRating: RiskRating.LOW,
      financialExposure: 12000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Property Tax',
      issueType: 'Process Failure',
      office: 'Chicago',
      division: 'Global Operations',
      clientName: 'Westfield Retail Holdings',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(2),
      issueDate: new Date('2026-02-28'),
      discoveryDate: new Date('2026-03-04'),
    },
    // Issue 4: Property Tax | Compliance Violation | HIGH | $95,000
    {
      issueNumber: 'ISS-2026-0019',
      title: 'Exemption Filing Omitted for Atlas Mining Pollution Control Equipment',
      description: `The annual personal property tax exemption filing for Atlas Mining Group's pollution control equipment at their Denver processing facility was not submitted by the March 1 deadline. This equipment qualifies for a full exemption under state environmental regulations. The omission exposes the client to approximately $95,000 in unnecessary tax liability. This was discovered when the client inquired about their exemption status.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 95000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Property Tax',
      issueType: 'Policy Violation',
      office: 'Denver',
      division: 'North America',
      clientName: 'Atlas Mining Group',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(1),
      issueDate: new Date('2026-03-01'),
      discoveryDate: new Date('2026-03-07'),
    },
    // Issue 5: Property Tax | Process Failure | MODERATE | $35,000
    {
      issueNumber: 'ISS-2026-0020',
      title: 'Late Rendition Filing Penalties in Harris County for Crescent Oil & Gas',
      description: `Personal property renditions for two Crescent Oil & Gas entities in Harris County, Texas were filed 15 days past the April 15 deadline. The late filing triggers an automatic 10% penalty on assessed values. Combined penalty exposure is approximately $35,000. The delay was caused by missing asset inventory data from the client that wasn't followed up on in time.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 35000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Property Tax',
      issueType: 'Process Failure',
      office: 'Houston',
      division: 'North America',
      clientName: 'Crescent Oil & Gas',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(3),
      issueDate: new Date('2026-04-15'),
      discoveryDate: new Date('2026-04-30'),
    },
    // Issue 6: Property Tax | Data Quality | MODERATE | $28,000
    {
      issueNumber: 'ISS-2026-0021',
      title: 'Incorrect Jurisdiction Mapping for Heritage Real Estate Portfolio',
      description: `Six properties in the Heritage Real Estate Trust portfolio were mapped to incorrect taxing jurisdictions in our property tax tracking system. The mapping errors were discovered during a portfolio reconciliation. This caused incorrect tax projections and may have resulted in payments to wrong jurisdictions totaling approximately $28,000. Properties are spread across Atlanta and surrounding counties.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 28000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Property Tax',
      issueType: 'Data Entry Error',
      office: 'Atlanta',
      division: 'North America',
      clientName: 'Heritage Real Estate Trust',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(4),
      issueDate: new Date('2026-02-15'),
      discoveryDate: new Date('2026-03-02'),
    },
    // Issue 7: Income Tax | Process Failure | VERY_HIGH | $1,200,000
    {
      issueNumber: 'ISS-2026-0022',
      title: 'Federal NOL Carryforward Miscalculation for TechVault Inc.',
      description: `A spreadsheet formula error in the prior year's NOL computation understated TechVault Inc.'s net operating loss carryforward by $1.2M. The error was discovered during preparation of the 2025 federal return. This affects federal taxable income calculations and could result in significant overpayment of federal income tax. The issue originated in our San Francisco office and affects multiple tax years.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.CRITICAL,
      riskRating: RiskRating.VERY_HIGH,
      financialExposure: 1200000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Income Tax',
      issueType: 'Calculation Error',
      office: 'Los Angeles',
      division: 'North America',
      clientName: 'TechVault Inc.',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(0),
      issueDate: new Date('2026-02-20'),
      discoveryDate: new Date('2026-03-08'),
    },
    // Issue 8: Income Tax | Compliance Violation | HIGH | $340,000
    {
      issueNumber: 'ISS-2026-0023',
      title: 'State Apportionment Error in Multi-State Filing for Continental Foods',
      description: `Sales factor apportionment for Continental Foods Inc. used shipped-to sourcing instead of market-based sourcing for 4 states that adopted market-based rules effective 2025. This affects the income allocation across multiple states with approximately $340,000 in potential state tax liability adjustments. Returns for the affected states have already been filed. Our New York office managed this engagement.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 340000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Income Tax',
      issueType: 'Policy Violation',
      office: 'New York',
      division: 'North America',
      clientName: 'Continental Foods Inc.',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(2),
      issueDate: new Date('2026-01-15'),
      discoveryDate: new Date('2026-03-05'),
    },
    // Issue 9: Income Tax | Compliance Violation | HIGH | $890,000
    {
      issueNumber: 'ISS-2026-0024',
      title: 'Missed R&D Credit Documentation for Quantum Data Systems',
      description: `Supporting contemporaneous documentation for $890,000 in R&D tax credits claimed on Quantum Data Systems' 2024 federal return was not properly maintained per IRC Section 41 requirements. The gap was identified during preparation for a potential IRS examination. Without proper documentation, the entire credit amount is at risk of disallowance. This engagement is managed from our San Francisco office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 890000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Income Tax',
      issueType: 'Policy Violation',
      office: 'Los Angeles',
      division: 'North America',
      clientName: 'Quantum Data Systems',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(1),
      issueDate: new Date('2026-02-01'),
      discoveryDate: new Date('2026-03-06'),
    },
    // Issue 10: Income Tax | System Error | MODERATE | $75,000
    {
      issueNumber: 'ISS-2026-0025',
      title: 'Incorrect Depreciation Schedule for Summit Aerospace Manufacturing Assets',
      description: `MACRS depreciation for Summit Aerospace's qualified manufacturing equipment was calculated using 7-year recovery period instead of the correct 5-year period. The error affects approximately $3M in asset basis, resulting in understated deductions of roughly $75,000 for the current year. The issue was found during fixed asset review at our Dallas office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 75000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Income Tax',
      issueType: 'System Error',
      office: 'Dallas (HQ)',
      division: 'North America',
      clientName: 'Summit Aerospace',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(3),
      issueDate: new Date('2026-02-10'),
      discoveryDate: new Date('2026-03-03'),
    },
    // Issue 11: Sales & Use Tax | Compliance Violation | HIGH | $215,000
    {
      issueNumber: 'ISS-2026-0026',
      title: 'Taxability Matrix Not Updated After BlueStar Nexus Expansion',
      description: `After BlueStar Communications established economic nexus in 6 new states through remote employees hired in Q4 2025, the taxability matrix and compliance calendar were not updated. This resulted in uncollected sales tax on transactions estimated at $215,000 for the period October 2025 through February 2026. The gap was discovered during a nexus review at our Atlanta office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 215000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'Policy Violation',
      office: 'Atlanta',
      division: 'North America',
      clientName: 'BlueStar Communications',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(2),
      issueDate: new Date('2025-10-01'),
      discoveryDate: new Date('2026-03-04'),
    },
    // Issue 12: Sales & Use Tax | Process Failure | MODERATE | $55,000
    {
      issueNumber: 'ISS-2026-0027',
      title: 'Exempt Certificate Expiration for NexGen Automotive Customers',
      description: `A routine audit of exemption certificates found 47 certificates for NexGen Automotive's wholesale customers expired without renewal notices being sent. Estimated uncollected tax exposure on transactions with expired certificates is $55,000 covering the last 6 months. This affects multiple state jurisdictions. The engagement is managed from our Chicago office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 55000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'Process Failure',
      office: 'Chicago',
      division: 'North America',
      clientName: 'NexGen Automotive',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(4),
      issueDate: new Date('2025-09-01'),
      discoveryDate: new Date('2026-03-01'),
    },
    // Issue 13: Sales & Use Tax | Compliance Violation | VERY_HIGH | $480,000
    {
      issueNumber: 'ISS-2026-0028',
      title: 'Use Tax Accrual Failure on Capital Equipment for Pacific Coast Logistics',
      description: `Pacific Coast Logistics purchased $3.2M in warehouse automation equipment from out-of-state vendors without accruing California use tax. The purchases span Q3-Q4 2025 and the use tax liability with potential penalties and interest totals approximately $480,000. This was uncovered during an internal audit preparation engagement from our San Francisco office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.CRITICAL,
      riskRating: RiskRating.VERY_HIGH,
      financialExposure: 480000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'Policy Violation',
      office: 'Los Angeles',
      division: 'North America',
      clientName: 'Pacific Coast Logistics',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(1),
      issueDate: new Date('2025-07-01'),
      discoveryDate: new Date('2026-03-07'),
    },
    // Issue 14: Sales & Use Tax | System Error | LOW | $8,500
    {
      issueNumber: 'ISS-2026-0029',
      title: 'Incorrect Tax Rate Applied to SaaS Transactions in Chicago',
      description: `Our tax engine applied the general merchandise rate of 10.25% instead of the applicable nonpossessory computer lease rate for cloud computing services billed to 12 Chicago-area customers. The overcharge totals approximately $8,500 over the last quarter. Customer refunds and corrected invoices will be needed. This is handled by our Chicago office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.LOW,
      riskRating: RiskRating.LOW,
      financialExposure: 8500,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'System Error',
      office: 'Chicago',
      division: 'North America',
      clientName: 'Various Chicago Clients',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(5),
      issueDate: new Date('2026-01-01'),
      discoveryDate: new Date('2026-02-28'),
    },
    // Issue 15: Transfer Pricing | Control Gap | HIGH | $350,000
    {
      issueNumber: 'ISS-2026-0030',
      title: 'Intercompany Pricing Not Updated Post-Restructuring at Globalex',
      description: `Transfer pricing policies for intercompany management services between Globalex Manufacturing's US parent and German subsidiary were not adjusted following the EMEA restructuring completed in Q3 2025. The outdated pricing creates arm's length compliance risk estimated at $350,000 in potential adjustments. Managed from our London office with the international tax team.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 350000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Transfer Pricing',
      issueType: 'Process Failure',
      office: 'London',
      division: 'Europe',
      clientName: 'Globalex Manufacturing',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(2),
      issueDate: new Date('2025-09-30'),
      discoveryDate: new Date('2026-03-05'),
    },
    // Issue 16: Transfer Pricing | Compliance Violation | MODERATE | $90,000
    {
      issueNumber: 'ISS-2026-0031',
      title: 'Missing Benchmarking Study for Ironbridge Capital APAC Operations',
      description: `The triennial transfer pricing benchmarking study for Ironbridge Capital's Asia-Pacific intercompany lending arrangement expired in December 2025 and was not renewed. This creates a documentation gap under local transfer pricing regulations in Singapore and Australia. Potential penalty exposure is approximately $90,000. Our Toronto office coordinates this engagement.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 90000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Transfer Pricing',
      issueType: 'Policy Violation',
      office: 'Toronto',
      division: 'Asia Pacific',
      clientName: 'Ironbridge Capital',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(3),
      issueDate: new Date('2025-12-31'),
      discoveryDate: new Date('2026-03-02'),
    },
    // Issue 17: Transfer Pricing | Process Failure | MODERATE | $65,000
    {
      issueNumber: 'ISS-2026-0032',
      title: 'Inconsistent Markup on Management Fees for Vanguard Defense Subsidiaries',
      description: `Management fee charges from Vanguard Defense Systems' parent to three subsidiaries use inconsistent markup percentages (5%, 7%, and 12%) without documented business justification. This inconsistency was flagged during annual transfer pricing review. Potential tax authority challenge could result in adjustments of approximately $65,000. This is managed from our Dallas office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 65000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Transfer Pricing',
      issueType: 'Process Failure',
      office: 'Dallas (HQ)',
      division: 'North America',
      clientName: 'Vanguard Defense Systems',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(4),
      issueDate: new Date('2026-01-15'),
      discoveryDate: new Date('2026-03-01'),
    },
    // Issue 18: GSS | System Error | MODERATE | $22,000
    {
      issueNumber: 'ISS-2026-0033',
      title: 'Batch Processing Error in 1099 Filing for Meridian Healthcare',
      description: `The automated 1099-NEC generation process duplicated 230 information returns due to a data merge error in the batch processing system. The duplicates were submitted to the IRS before the error was caught. Amended filings are required to avoid $22,000 in potential IRS penalties. This is a GSS engagement from our Atlanta office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 22000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'GSS (Global Shared Services)',
      issueType: 'System Error',
      office: 'Atlanta',
      division: 'Global Operations',
      clientName: 'Meridian Healthcare',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(5),
      issueDate: new Date('2026-02-01'),
      discoveryDate: new Date('2026-02-25'),
    },
    // Issue 19: GSS | Data Quality | LOW | $5,000
    {
      issueNumber: 'ISS-2026-0034',
      title: 'Client Data Migration Errors During Platform Upgrade',
      description: `During migration from legacy tax preparation system to the new cloud platform, historical return data for 8 clients had field mapping errors causing incorrect carryforward amounts. The errors were found during post-migration validation. Estimated cost of manual correction and verification is approximately $5,000 in staff time. Global Operations team from our Dallas office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.LOW,
      riskRating: RiskRating.LOW,
      financialExposure: 5000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'GSS (Global Shared Services)',
      issueType: 'Data Entry Error',
      office: 'Dallas (HQ)',
      division: 'Global Operations',
      clientName: 'Multiple Clients',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(6),
      issueDate: new Date('2026-02-15'),
      discoveryDate: new Date('2026-02-20'),
    },
    // Issue 20: GSS | Process Failure | HIGH | $125,000
    {
      issueNumber: 'ISS-2026-0035',
      title: 'Incorrect EIN Used in Quarterly Payroll Filings for Crescent Oil & Gas',
      description: `Form 941 quarterly payroll tax filings for Crescent Oil & Gas's newly acquired subsidiary used the parent company's EIN instead of the subsidiary's separate EIN for Q1-Q3 2025. This affects matching with W-2s and creates potential penalty exposure of $125,000. Amendment filings are required. Managed from our Houston office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 125000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'GSS (Global Shared Services)',
      issueType: 'Process Failure',
      office: 'Houston',
      division: 'North America',
      clientName: 'Crescent Oil & Gas',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(1),
      issueDate: new Date('2025-04-15'),
      discoveryDate: new Date('2026-03-06'),
    },
    // Issue 21: Credits & Incentives | Process Failure | VERY_HIGH | $425,000
    {
      issueNumber: 'ISS-2026-0036',
      title: 'WOTC Certification Deadline Missed for MetroLink Transit Authority',
      description: `Work Opportunity Tax Credit certification forms (Form 8850) for 85 new hires at MetroLink Transit Authority were not submitted to the state workforce agency within the mandatory 28-day window. The estimated forfeited credits total approximately $425,000. The delay was caused by incomplete onboarding documentation from the client's HR department. Our New York office manages this engagement.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.CRITICAL,
      riskRating: RiskRating.VERY_HIGH,
      financialExposure: 425000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Credits & Incentives',
      issueType: 'Process Failure',
      office: 'New York',
      division: 'North America',
      clientName: 'MetroLink Transit Authority',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(0),
      issueDate: new Date('2026-02-01'),
      discoveryDate: new Date('2026-03-08'),
    },
    // Issue 22: Credits & Incentives | Control Gap | HIGH | $280,000
    {
      issueNumber: 'ISS-2026-0037',
      title: 'Historic Tax Credit Recapture Risk for Redwood Hospitality Renovation',
      description: `Redwood Hospitality's boutique hotel renovation project that claimed $280,000 in federal historic tax credits is at risk of recapture due to proposed exterior modifications that may not comply with the Secretary of the Interior's Standards. The modifications were planned without consulting our credits team. Managed from our Atlanta office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 280000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Credits & Incentives',
      issueType: 'Process Failure',
      office: 'Atlanta',
      division: 'North America',
      clientName: 'Redwood Hospitality',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(2),
      issueDate: new Date('2026-02-20'),
      discoveryDate: new Date('2026-03-04'),
    },
    // Issue 23: Credits & Incentives | Compliance Violation | MODERATE | $60,000
    {
      issueNumber: 'ISS-2026-0038',
      title: 'Energy Efficiency Credit Documentation Gap for Evergreen Manufacturing',
      description: `Evergreen Manufacturing claimed $60,000 in Section 179D energy efficiency deductions for their new warehouse facility but the required energy modeling certification from a licensed engineer was not obtained before filing. The deduction is at risk of disallowance without proper certification. Our Chicago office filed the return.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 60000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Credits & Incentives',
      issueType: 'Policy Violation',
      office: 'Chicago',
      division: 'North America',
      clientName: 'Evergreen Manufacturing',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(3),
      issueDate: new Date('2026-01-15'),
      discoveryDate: new Date('2026-03-02'),
    },
    // Issue 24: State & Local Tax | Process Failure | LOW | $15,000
    {
      issueNumber: 'ISS-2026-0039',
      title: 'Voluntary Disclosure Agreement Deadline Missed in Virginia',
      description: `The 60-day response deadline for Sterling Pharmaceuticals' voluntary disclosure agreement application in Virginia was missed. The state may revoke the VDA acceptance, exposing the client to look-back penalties of approximately $15,000. An extension request has been submitted. Managed from our Atlanta office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.LOW,
      riskRating: RiskRating.LOW,
      financialExposure: 15000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'Process Failure',
      office: 'Atlanta',
      division: 'North America',
      clientName: 'Sterling Pharmaceuticals',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(4),
      issueDate: new Date('2026-02-01'),
      discoveryDate: new Date('2026-02-28'),
    },
    // Issue 25: State & Local Tax | Compliance Violation | MODERATE | $85,000
    {
      issueNumber: 'ISS-2026-0040',
      title: 'Incorrect Entity Classification for Meridian Healthcare LLC',
      description: `Meridian Healthcare's Texas LLC was incorrectly classified as a corporation for Texas franchise tax purposes instead of as a pass-through entity. This resulted in approximately $85,000 in overpaid franchise tax over 2 years. Amended reports need to be filed with refund claims. Our Houston office manages this client.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 85000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'Policy Violation',
      office: 'Houston',
      division: 'North America',
      clientName: 'Meridian Healthcare',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(5),
      issueDate: new Date('2024-01-01'),
      discoveryDate: new Date('2026-02-25'),
    },
    // Issue 26: State & Local Tax | System Error | LOW | $3,500
    {
      issueNumber: 'ISS-2026-0041',
      title: 'Annual Report Filing System Error for Quantum Data Systems',
      description: `Our automated state annual report filing system failed to submit filings for Quantum Data Systems in 3 states (Delaware, Nevada, and Wyoming) due to an API integration error. Late filing penalties total approximately $3,500. Manual filings were completed once the error was discovered. This is a Global Operations issue from our San Francisco office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.LOW,
      riskRating: RiskRating.LOW,
      financialExposure: 3500,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Sales Tax',
      issueType: 'System Error',
      office: 'Los Angeles',
      division: 'Global Operations',
      clientName: 'Quantum Data Systems',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(6),
      issueDate: new Date('2026-02-01'),
      discoveryDate: new Date('2026-02-15'),
    },
    // Issue 27: International Tax | Compliance Violation | VERY_HIGH | $2,000,000
    {
      issueNumber: 'ISS-2026-0042',
      title: 'GILTI Computation Error for Globalex Manufacturing',
      description: `The Global Intangible Low-Taxed Income computation for Globalex Manufacturing's 2025 tax year excluded tested income from the newly acquired Brazilian subsidiary. The omission understates the GILTI inclusion by approximately $8M, with a federal tax impact of approximately $2M. The error was discovered during partner review of the draft federal return. Our New York office manages this engagement.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.CRITICAL,
      riskRating: RiskRating.VERY_HIGH,
      financialExposure: 2000000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Global Tax',
      issueType: 'Policy Violation',
      office: 'New York',
      division: 'North America',
      clientName: 'Globalex Manufacturing',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(0),
      issueDate: new Date('2026-03-01'),
      discoveryDate: new Date('2026-03-09'),
    },
    // Issue 28: International Tax | Process Failure | HIGH | $175,000
    {
      issueNumber: 'ISS-2026-0043',
      title: 'FBAR Filing Omission for Ironbridge Capital Fund Accounts',
      description: `FinCEN Form 114 (FBAR) was not filed for 12 foreign bank accounts held by Ironbridge Capital's offshore fund entities for the 2025 calendar year. The June 15 filing deadline has passed. Potential penalties range from $10,000-$175,000 depending on whether the IRS deems the failure willful. Our Toronto office coordinates this compliance.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.HIGH,
      riskRating: RiskRating.HIGH,
      financialExposure: 175000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Global Tax',
      issueType: 'Process Failure',
      office: 'Toronto',
      division: 'North America',
      clientName: 'Ironbridge Capital',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(1),
      issueDate: new Date('2026-06-15'),
      discoveryDate: new Date('2026-03-07'),
    },
    // Issue 29: Indirect Tax | Process Failure | MODERATE | $42,000
    {
      issueNumber: 'ISS-2026-0044',
      title: 'VAT Registration Delay in Germany for Summit Aerospace',
      description: `Summit Aerospace's new European distribution center triggered a VAT registration requirement in Germany effective January 2026. The registration application was not filed until March 2026, creating an unregistered trading period. Estimated VAT liability during the gap period is approximately $42,000 plus potential penalties. Managed from our London office.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.MEDIUM,
      riskRating: RiskRating.MODERATE,
      financialExposure: 42000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Indirect Tax',
      issueType: 'Process Failure',
      office: 'London',
      division: 'Europe',
      clientName: 'Summit Aerospace',
      reporterId: mikeJohnson.id,
      ownerId: null,
      createdAt: daysAgo(2),
      issueDate: new Date('2026-01-01'),
      discoveryDate: new Date('2026-03-05'),
    },
    // Issue 30: Indirect Tax | Client Impact | LOW | $18,000
    {
      issueNumber: 'ISS-2026-0045',
      title: 'Customs Duty Misclassification on Imported Components for Evergreen Manufacturing',
      description: `Imported electronic components for Evergreen Manufacturing's production line were classified under an incorrect HTS code, resulting in overpaid customs duties of approximately $18,000 over the last 6 months. A post-entry amendment and duty drawback claim needs to be filed. Our Chicago office identified this during a trade compliance review.`,
      stage: Stage.INTAKE,
      status: Status.OPEN,
      priority: Priority.LOW,
      riskRating: RiskRating.LOW,
      financialExposure: 18000,
      financialStatus: FinancialStatus.INITIAL,
      practiceArea: 'Indirect Tax',
      issueType: 'Client Complaint',
      office: 'Chicago',
      division: 'North America',
      clientName: 'Evergreen Manufacturing',
      reporterId: sarahChen.id,
      ownerId: null,
      createdAt: daysAgo(3),
      issueDate: new Date('2025-09-01'),
      discoveryDate: new Date('2026-03-03'),
    },
  ]

  // Create all issues
  for (const issue of issues) {
    await prisma.issue.create({ data: issue })
    console.log(`  Created: ${issue.issueNumber} - ${issue.title.substring(0, 50)}...`)
  }

  console.log(`\nSeed completed! Created ${users.length} users, ${systemConfigs.length} configurations, and ${issues.length} demo issues.`)
}

seed()
  .catch((e) => {
    console.error('Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
