'use client'

import { useState, useEffect, use, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useUser } from '@/components/providers/UserProvider'
import {
  getDisplayRole,
  STAGE_CONFIG,
  RISK_THRESHOLDS,
  ROLE_PERMISSIONS,
  SERVICE_LINES,
  ISSUE_TYPES,
  OFFICES,
  DIVISIONS,
} from '@/lib/constants'
import { WorkflowActionBar } from '@/components/workflow/WorkflowActionBar'
import { RCAForm } from '@/components/workflow/RCAForm'
import { AIPatternDetection } from '@/components/ai/AIPatternDetection'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { EditableField } from '@/components/ui/editable-field'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Calendar,
  DollarSign,
  User,
  Building,
  MapPin,
  FileText,
  MessageSquare,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Edit,
  Pencil,
  Trash2,
  PlusCircle,
  Send,
  Zap,
  Activity,
  ChevronRight,
  ExternalLink,
  ListChecks,
  History,
  Users,
  Briefcase,
  Upload,
  File,
  Paperclip,
  X,
  FileImage,
  FileSpreadsheet,
  FileType,
  Download,
  FlaskConical,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatDistanceToNow, format } from 'date-fns'
import type { Stage, Priority, RiskRating, TaskStatus } from '@prisma/client'
import { cn } from '@/lib/utils'

interface IssueDetail {
  id: string
  issueNumber: string
  title: string
  description: string | null
  stage: Stage
  status: string
  priority: Priority
  riskRating: RiskRating | null
  issueType: string | null
  rootCauseCategory: string | null
  rootCauseSummary: string | null
  primaryIssueCategory: string | null
  clientName: string | null
  engagementId: string | null
  practiceArea: string | null // Service Line (unified field)
  division: string | null
  office: string | null
  financialExposure: number | null
  pendingImpact: number | null
  financialStatus: string
  projectedAmount: number | null
  finalAmount: number | null
  financialRemediationType: string | null
  targetCloseDate: string | null
  issueDate: string | null
  discoveryDate: string | null
  aiRiskScore: number | null
  createdAt: string
  updatedAt: string
  reporter: UserInfo | null
  owner: UserInfo | null
  assignments: Assignment[]
  approvals: Approval[]
  comments: Comment[]
  tasks: Task[]
  stageTransitions: StageTransition[]
  auditLogs: AuditLog[]
}

interface UserInfo {
  id: string
  name: string
  email: string
  role: string
  department?: string | null
  office?: string | null
  practiceArea?: string | null
}

interface Assignment {
  id: string
  role: string
  stage: string
  isActive: boolean
  assignedAt: string
  user: UserInfo
}

interface Approval {
  id: string
  type: string
  stage: string
  status: string
  createdAt: string
  decidedAt: string | null
  comments: string | null
  approver: UserInfo
}

interface Comment {
  id: string
  content: string
  isInternal: boolean
  createdAt: string
  author: UserInfo
}

interface Task {
  id: string
  title: string
  description: string | null
  type: string
  status: TaskStatus
  dueDate: string | null
  completedAt: string | null
  createdAt: string
}

interface StageTransition {
  id: string
  fromStage: Stage | null
  toStage: Stage
  reason: string | null
  createdAt: string
}

interface AuditLog {
  id: string
  action: string
  details: string | null
  createdAt: string
  actor: { id: string; name: string }
}

interface Evidence {
  id: string
  fileName: string
  fileType: string
  filePath: string
  stage: Stage
  description: string | null
  uploadedAt: string
  uploadedBy: {
    id: string
    name: string
    role: string
    displayRole: string
  } | null
}

interface SustainabilityTest {
  id: string
  testPlan: string
  results: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  createdAt: string
  completedAt: string | null
  tester: {
    id: string
    name: string
    role: string
  } | null
  approver: {
    id: string
    name: string
    role: string
  } | null
}

const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: 'bg-green-100 text-green-700 border-green-200',
  MEDIUM: 'bg-blue-100 text-blue-700 border-blue-200',
  HIGH: 'bg-orange-100 text-orange-700 border-orange-200',
  VERY_HIGH: 'bg-red-100 text-red-700 border-red-200',
  CRITICAL: 'bg-purple-100 text-purple-700 border-purple-200',
}

const RISK_COLORS: Record<RiskRating, string> = {
  LOW: 'bg-green-100 text-green-700',
  MODERATE: 'bg-yellow-100 text-yellow-700',
  HIGH: 'bg-orange-100 text-orange-700',
  VERY_HIGH: 'bg-red-100 text-red-700',
}

const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  TODO: 'bg-gray-100 text-gray-700',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  DONE: 'bg-green-100 text-green-700',
  BLOCKED: 'bg-red-100 text-red-700',
}

const ALL_STAGES: Stage[] = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']

// Format currency values
function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default function IssueDetailPage({ params }: PageProps) {
  const resolvedParams = use(params)
  const router = useRouter()
  const { currentUser, isLoading: userLoading } = useUser()
  const [issue, setIssue] = useState<IssueDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newComment, setNewComment] = useState('')
  const [isSubmittingComment, setIsSubmittingComment] = useState(false)
  const [activeTab, setActiveTab] = useState('overview')
  const [workflowRefreshKey, setWorkflowRefreshKey] = useState(0)
  const [blockerFields, setBlockerFields] = useState<Set<string>>(new Set())

  // Evidence state
  const [evidence, setEvidence] = useState<Evidence[]>([])
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false)
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadForm, setUploadForm] = useState({
    fileName: '',
    description: '',
    fileType: 'Document' as 'Document' | 'Spreadsheet' | 'Screenshot' | 'Report' | 'Other',
  })
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Sustainability tests state
  const [sustainabilityTests, setSustainabilityTests] = useState<SustainabilityTest[]>([])
  const [isCreatingTest, setIsCreatingTest] = useState(false)
  const [newTestPlan, setNewTestPlan] = useState('')
  const [approvingTestId, setApprovingTestId] = useState<string | null>(null)

  // Check if current user can view financial data
  const canViewFinancials = currentUser?.role
    ? ROLE_PERMISSIONS[currentUser.role as keyof typeof ROLE_PERMISSIONS]?.canViewFinancials ?? false
    : false

  // Check if current user can edit financial data
  const canEditFinancials = currentUser?.role
    ? ROLE_PERMISSIONS[currentUser.role as keyof typeof ROLE_PERMISSIONS]?.canEditFinancials ?? false
    : false

  // Check if current user can edit issues
  const canEditIssue = currentUser?.role
    ? ROLE_PERMISSIONS[currentUser.role as keyof typeof ROLE_PERMISSIONS]?.canEditIssue ?? false
    : false

  // Check if current user can upload evidence
  const canUploadEvidence = currentUser?.role
    ? ROLE_PERMISSIONS[currentUser.role as keyof typeof ROLE_PERMISSIONS]?.canUploadEvidence ?? false
    : false

  // Handle inline field updates
  const handleFieldUpdate = async (field: string, value: string | number | null): Promise<boolean> => {
    if (!issue) return false

    try {
      const response = await fetch(`/api/issues/${issue.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to update field:', errorData.error)
        return false
      }

      const updatedIssue = await response.json()
      // Update local state with new values
      setIssue((prev) => prev ? { ...prev, [field]: value } : prev)
      return true
    } catch (err) {
      console.error('Error updating field:', err)
      return false
    }
  }

  // Refresh workflow status (called after inline edits)
  const refreshWorkflowStatus = useCallback(() => {
    setWorkflowRefreshKey((prev) => prev + 1)
  }, [])

  // Fetch blocker fields based on current stage
  useEffect(() => {
    if (!issue) return

    // Detect which fields are blockers based on stage and missing values
    const blockers = new Set<string>()

    // At TRIAGE, riskRating and financialExposure are blockers for advancing to ANALYZE
    if (issue.stage === 'TRIAGE') {
      if (!issue.riskRating) blockers.add('riskRating')
      if (issue.financialExposure === null) blockers.add('financialExposure')
    }

    // At REMEDIATE, financial fields can block advancing to SUSTAIN
    if (issue.stage === 'REMEDIATE' && issue.financialExposure && issue.financialExposure > 0) {
      if (issue.financialStatus !== 'FINAL') blockers.add('financialStatus')
    }

    setBlockerFields(blockers)
  }, [issue])

  // Fetch issue data
  const fetchIssue = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/issues/${resolvedParams.id}`)
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Issue not found')
        }
        throw new Error('Failed to fetch issue')
      }
      const data = await response.json()
      setIssue(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setIsLoading(false)
    }
  }, [resolvedParams.id])

  useEffect(() => {
    fetchIssue()
  }, [fetchIssue])

  // Fetch evidence data
  const fetchEvidence = useCallback(async () => {
    if (!resolvedParams.id) return

    try {
      const response = await fetch(`/api/issues/${resolvedParams.id}/evidence`)
      if (response.ok) {
        const data = await response.json()
        setEvidence(data.data || [])
      }
    } catch (err) {
      console.error('Failed to fetch evidence:', err)
    }
  }, [resolvedParams.id])

  useEffect(() => {
    fetchEvidence()
  }, [fetchEvidence])

  // Fetch sustainability tests
  const fetchSustainabilityTests = useCallback(async () => {
    if (!resolvedParams.id) return

    try {
      const response = await fetch(`/api/issues/${resolvedParams.id}/sustainability-tests`)
      if (response.ok) {
        const data = await response.json()
        setSustainabilityTests(data || [])
      }
    } catch (err) {
      console.error('Failed to fetch sustainability tests:', err)
    }
  }, [resolvedParams.id])

  useEffect(() => {
    fetchSustainabilityTests()
  }, [fetchSustainabilityTests])

  // Create sustainability test
  const handleCreateSustainabilityTest = async () => {
    if (!newTestPlan.trim() || !issue) return

    setIsCreatingTest(true)
    try {
      const response = await fetch(`/api/issues/${issue.id}/sustainability-tests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testPlan: newTestPlan }),
      })

      if (response.ok) {
        setNewTestPlan('')
        await fetchSustainabilityTests()
        refreshWorkflowStatus()
      }
    } catch (err) {
      console.error('Failed to create sustainability test:', err)
    } finally {
      setIsCreatingTest(false)
    }
  }

  // Approve/reject sustainability test
  const handleUpdateSustainabilityTest = async (testId: string, status: 'APPROVED' | 'REJECTED', results?: string) => {
    if (!issue) return

    setApprovingTestId(testId)
    try {
      const response = await fetch(`/api/issues/${issue.id}/sustainability-tests/${testId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, results }),
      })

      if (response.ok) {
        await fetchSustainabilityTests()
        refreshWorkflowStatus()
      }
    } catch (err) {
      console.error('Failed to update sustainability test:', err)
    } finally {
      setApprovingTestId(null)
    }
  }

  // Helper to detect file type from extension
  const detectFileType = (fileName: string): typeof uploadForm.fileType => {
    const ext = fileName.toLowerCase().split('.').pop() || ''
    if (['pdf', 'doc', 'docx', 'txt'].includes(ext)) return 'Document'
    if (['xls', 'xlsx', 'csv'].includes(ext)) return 'Spreadsheet'
    if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].includes(ext)) return 'Screenshot'
    if (['ppt', 'pptx'].includes(ext)) return 'Report'
    return 'Other'
  }

  // Handle file selection
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setUploadForm({
        ...uploadForm,
        fileName: file.name,
        fileType: detectFileType(file.name),
      })
    }
  }

  // Handle drag and drop
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) {
      setSelectedFile(file)
      setUploadForm({
        ...uploadForm,
        fileName: file.name,
        fileType: detectFileType(file.name),
      })
    }
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
  }

  // Format file size for display
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // Handle evidence upload
  const handleUploadEvidence = async () => {
    if (!uploadForm.fileName.trim() || !issue) return

    setIsUploadingEvidence(true)
    try {
      // Use FormData if there's a file, otherwise JSON
      if (selectedFile) {
        const formData = new FormData()
        formData.append('file', selectedFile)
        formData.append('fileName', uploadForm.fileName)
        formData.append('description', uploadForm.description || '')
        formData.append('fileType', uploadForm.fileType)
        formData.append('stage', issue.stage)

        const response = await fetch(`/api/issues/${issue.id}/evidence`, {
          method: 'POST',
          body: formData,
        })

        if (response.ok) {
          await fetchEvidence()
          setUploadForm({ fileName: '', description: '', fileType: 'Document' })
          setSelectedFile(null)
          setIsUploadDialogOpen(false)
          refreshWorkflowStatus()
        }
      } else {
        // Metadata-only upload (backwards compatibility)
        const response = await fetch(`/api/issues/${issue.id}/evidence`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: uploadForm.fileName,
            description: uploadForm.description || null,
            fileType: uploadForm.fileType,
            stage: issue.stage,
          }),
        })

        if (response.ok) {
          await fetchEvidence()
          setUploadForm({ fileName: '', description: '', fileType: 'Document' })
          setIsUploadDialogOpen(false)
          refreshWorkflowStatus()
        }
      }
    } catch (err) {
      console.error('Failed to upload evidence:', err)
    } finally {
      setIsUploadingEvidence(false)
    }
  }

  // Handler for when stage is advanced - refresh the issue data
  const handleStageAdvanced = useCallback(() => {
    fetchIssue()
  }, [fetchIssue])

  const handleAddComment = async () => {
    if (!newComment.trim() || !issue) return

    setIsSubmittingComment(true)
    try {
      const response = await fetch(`/api/issues/${issue.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newComment, isInternal: false }),
      })

      if (response.ok) {
        const comment = await response.json()
        setIssue({
          ...issue,
          comments: [comment, ...issue.comments],
        })
        setNewComment('')
      }
    } catch (err) {
      console.error('Failed to add comment:', err)
    } finally {
      setIsSubmittingComment(false)
    }
  }

  if (userLoading || isLoading) {
    return <IssueDetailSkeleton />
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <AlertCircle className="h-16 w-16 text-red-500 mb-4" />
        <h2 className="text-xl font-semibold text-gray-900">{error}</h2>
        <p className="text-gray-600 mt-1">Unable to load issue details</p>
        <div className="flex gap-3 mt-4">
          <Button variant="outline" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Go Back
          </Button>
          <Button onClick={() => window.location.reload()}>
            Try Again
          </Button>
        </div>
      </div>
    )
  }

  if (!issue) return null

  const currentStageIndex = ALL_STAGES.indexOf(issue.stage)
  const pendingApprovals = issue.approvals.filter(a => a.status === 'PENDING')
  const incompleteTasks = issue.tasks.filter(t => t.status !== 'DONE')

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="font-mono text-base px-3 py-1">
                {issue.issueNumber}
              </Badge>
              <Badge className={PRIORITY_COLORS[issue.priority]}>
                {issue.priority.replace('_', ' ')}
              </Badge>
              {issue.riskRating && (
                <Badge className={RISK_COLORS[issue.riskRating]}>
                  {issue.riskRating} Risk
                </Badge>
              )}
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mt-2">{issue.title}</h1>
            <p className="text-gray-600 mt-1">
              Reported by {issue.reporter?.name || 'Unknown'} &middot;{' '}
              {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canEditIssue && (
            <Badge variant="outline" className="text-xs text-gray-500">
              <Pencil className="h-3 w-3 mr-1" />
              Click fields to edit
            </Badge>
          )}
        </div>
      </div>

      {/* Workflow Stage Tracker */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            {ALL_STAGES.map((stage, index) => {
              const config = STAGE_CONFIG[stage]
              // FIX 6: When at COMPLETE stage (terminal), ALL steps should show as complete
              const isTerminalStage = issue.stage === 'COMPLETE'
              const isComplete = index < currentStageIndex || (isTerminalStage && index === currentStageIndex)
              const isCurrent = index === currentStageIndex && !isTerminalStage
              const isFuture = index > currentStageIndex

              return (
                <div key={stage} className="flex items-center">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div
                        className={cn(
                          'flex flex-col items-center cursor-pointer transition-opacity',
                          isFuture && 'opacity-40'
                        )}
                      >
                        <div
                          className={cn(
                            'h-10 w-10 rounded-full flex items-center justify-center text-white font-semibold',
                            isComplete && 'bg-green-500',
                            isCurrent && 'ring-4 ring-offset-2 ring-blue-300',
                            isFuture && 'bg-gray-300'
                          )}
                          style={{
                            backgroundColor: isCurrent || isComplete ? config.color : undefined,
                          }}
                        >
                          {isComplete ? (
                            <CheckCircle2 className="h-5 w-5" />
                          ) : (
                            index + 1
                          )}
                        </div>
                        <span
                          className={cn(
                            'text-xs font-medium mt-2',
                            isCurrent && 'font-bold',
                            isFuture && 'text-gray-400'
                          )}
                        >
                          {config.name}
                        </span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="font-medium">{config.name}</p>
                      <p className="text-xs text-gray-400">{config.description}</p>
                    </TooltipContent>
                  </Tooltip>
                  {index < ALL_STAGES.length - 1 && (
                    <div
                      className={cn(
                        'h-1 w-12 mx-2',
                        index < currentStageIndex ? 'bg-green-500' : 'bg-gray-200'
                      )}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Workflow Action Bar - Shows advance button, approval actions, or assignment status */}
      {currentUser && (
        <WorkflowActionBar
          issueId={issue.id}
          currentStage={issue.stage}
          currentUserId={currentUser.id}
          currentUserRole={currentUser.role}
          onStageAdvanced={handleStageAdvanced}
          refreshKey={workflowRefreshKey}
        />
      )}

      {/* Main Content */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column - Details */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="comments">
                Comments
                {issue.comments.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-xs">
                    {issue.comments.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="tasks">
                Tasks
                {incompleteTasks.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-xs">
                    {incompleteTasks.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="approvals">
                Approvals
                {pendingApprovals.length > 0 && (
                  <Badge className="ml-2 text-xs bg-amber-500">
                    {pendingApprovals.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6 mt-6">
              {/* Description */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Description</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-gray-700 whitespace-pre-wrap">
                    {issue.description || 'No description provided.'}
                  </p>
                </CardContent>
              </Card>

              {/* Root Cause Analysis - Shows form for QA roles at ANALYZE stage, read-only otherwise */}
              {currentUser && (
                <RCAForm
                  issueId={issue.id}
                  currentStage={issue.stage}
                  currentUserRole={currentUser.role}
                  existingCategory={issue.rootCauseCategory}
                  existingSummary={issue.rootCauseSummary}
                  onSave={() => {
                    fetchIssue()
                    refreshWorkflowStatus()
                  }}
                />
              )}

              {/* Financial Details - Visible to roles with view or edit financial permissions */}
              {(canViewFinancials || canEditFinancials) && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-emerald-500" />
                      Financial Impact
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-500 mb-1">Initial Impact</p>
                        <EditableField
                          value={issue.financialExposure}
                          field="financialExposure"
                          type="currency"
                          onSave={handleFieldUpdate}
                          onSaveComplete={refreshWorkflowStatus}
                          canEdit={canEditFinancials}
                          isBlocker={blockerFields.has('financialExposure')}
                          blockerTooltip="Required before advancing to Analyze"
                          className="text-xl font-bold"
                        />
                      </div>
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-500 mb-1">Pending Impact</p>
                        <EditableField
                          value={issue.pendingImpact}
                          field="pendingImpact"
                          type="currency"
                          onSave={handleFieldUpdate}
                          canEdit={canEditFinancials}
                          className="text-xl font-bold text-amber-600"
                        />
                      </div>
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-500 mb-1">Projected Accrual</p>
                        <EditableField
                          value={issue.projectedAmount}
                          field="projectedAmount"
                          type="currency"
                          onSave={handleFieldUpdate}
                          canEdit={canEditFinancials}
                          className="text-xl font-bold text-blue-600"
                        />
                      </div>
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-500 mb-1">Final Amount</p>
                        <EditableField
                          value={issue.finalAmount}
                          field="finalAmount"
                          type="currency"
                          onSave={handleFieldUpdate}
                          canEdit={canEditFinancials}
                          className="text-xl font-bold text-emerald-600"
                        />
                      </div>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                      <Badge variant="outline">{issue.financialStatus || 'INITIAL'}</Badge>
                      {issue.financialRemediationType && (
                        <Badge variant="secondary">{issue.financialRemediationType}</Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Evidence & Documentation */}
              {(() => {
                // Check if evidence exists for the current stage (ANALYZE or REMEDIATE require evidence)
                const hasCurrentStageEvidence = evidence.some(e => e.stage === issue.stage)
                const isEvidenceRequiredStage = issue.stage === 'ANALYZE' || issue.stage === 'REMEDIATE'

                // FIX 2: Role-aware visibility for evidence requirement
                // Determine who is responsible for evidence at this stage
                const evidenceResponsibleRoles: Record<string, string[]> = {
                  'ANALYZE': ['QA_BP'],
                  'REMEDIATE': ['PRACTICE_LEAD', 'LEGAL'],
                }
                const responsibleRoles = evidenceResponsibleRoles[issue.stage] || []
                const isResponsibleForEvidence = currentUser?.role && responsibleRoles.includes(currentUser.role)

                // Find the responsible person's name for display to others
                const responsibleAssignment = issue.assignments.find(
                  a => a.isActive && responsibleRoles.includes(a.user.role)
                )
                const responsiblePersonName = responsibleAssignment?.user.name

                // Show "Required" badge only to responsible role
                // Show "Pending - Awaiting [name]" to others
                const showEvidenceRequired = isEvidenceRequiredStage && !hasCurrentStageEvidence && canUploadEvidence && isResponsibleForEvidence
                const showEvidencePending = isEvidenceRequiredStage && !hasCurrentStageEvidence && !isResponsibleForEvidence
                const showEvidenceCompleted = isEvidenceRequiredStage && hasCurrentStageEvidence

                return (
                  <Card className={`${showEvidenceRequired ? 'ring-2 ring-amber-300 ring-opacity-50 border-amber-400 bg-amber-50/50' : ''} ${showEvidencePending ? 'border-gray-200' : ''} ${showEvidenceCompleted ? 'border-green-200 bg-green-50/30' : ''}`}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Paperclip className="h-4 w-4 text-blue-500" />
                          Evidence & Documentation
                          {showEvidenceRequired && (
                            <Badge className="bg-amber-100 text-amber-700 border border-amber-300 text-xs ml-2">
                              Required
                            </Badge>
                          )}
                          {/* FIX 2: Show "Pending" with responsible person's name for non-responsible roles */}
                          {showEvidencePending && (
                            <Badge className="bg-gray-100 text-gray-600 border border-gray-300 text-xs ml-2">
                              <Clock className="h-3 w-3 mr-1" />
                              {responsiblePersonName
                                ? `Awaiting ${responsiblePersonName}`
                                : `Awaiting ${issue.stage === 'ANALYZE' ? 'Quality Analyst' : 'Practice Lead'}`}
                            </Badge>
                          )}
                          {showEvidenceCompleted && (
                            <Badge className="bg-green-100 text-green-700 border border-green-300 text-xs ml-2">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Completed
                            </Badge>
                          )}
                        </CardTitle>
                    {canUploadEvidence && (
                      <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline">
                            <Upload className="h-4 w-4 mr-2" />
                            Upload Evidence
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Upload Evidence</DialogTitle>
                            <DialogDescription>
                              Add supporting documentation for this issue at the {STAGE_CONFIG[issue.stage].name} stage.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            {/* File Dropzone */}
                            <div className="space-y-2">
                              <Label>Select File</Label>
                              <div
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                                onClick={() => fileInputRef.current?.click()}
                                className={cn(
                                  'border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors',
                                  selectedFile
                                    ? 'border-blue-300 bg-blue-50'
                                    : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
                                )}
                              >
                                <input
                                  ref={fileInputRef}
                                  type="file"
                                  onChange={handleFileSelect}
                                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.csv,.txt,.ppt,.pptx"
                                  className="hidden"
                                />
                                {selectedFile ? (
                                  <div className="flex items-center justify-center gap-3">
                                    <File className="h-8 w-8 text-blue-500" />
                                    <div className="text-left">
                                      <p className="font-medium text-sm text-gray-900">{selectedFile.name}</p>
                                      <p className="text-xs text-gray-500">{formatFileSize(selectedFile.size)}</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setSelectedFile(null)
                                        setUploadForm({ ...uploadForm, fileName: '' })
                                      }}
                                      className="ml-2 p-1 hover:bg-gray-200 rounded"
                                    >
                                      <X className="h-4 w-4 text-gray-500" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <Upload className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                                    <p className="text-sm text-gray-600">Click to browse or drag and drop</p>
                                    <p className="text-xs text-gray-400 mt-1">PDF, DOC, XLS, PNG, JPG, CSV (max 10MB)</p>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="fileName">File Name *</Label>
                              <Input
                                id="fileName"
                                placeholder="e.g., Client_Complaint_Email.pdf"
                                value={uploadForm.fileName}
                                onChange={(e) => setUploadForm({ ...uploadForm, fileName: e.target.value })}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="fileType">File Type</Label>
                              <Select
                                value={uploadForm.fileType}
                                onValueChange={(val) => setUploadForm({ ...uploadForm, fileType: val as typeof uploadForm.fileType })}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Document">Document</SelectItem>
                                  <SelectItem value="Spreadsheet">Spreadsheet</SelectItem>
                                  <SelectItem value="Screenshot">Screenshot</SelectItem>
                                  <SelectItem value="Report">Report</SelectItem>
                                  <SelectItem value="Other">Other</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="description">Description (optional)</Label>
                              <Textarea
                                id="description"
                                placeholder="Brief description of this evidence..."
                                value={uploadForm.description}
                                onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
                                className="min-h-[80px]"
                              />
                            </div>
                            <div className="flex items-center gap-2 text-sm text-gray-500">
                              <Badge variant="secondary">{STAGE_CONFIG[issue.stage].name}</Badge>
                              <span>Evidence will be tagged to current stage</span>
                            </div>
                          </div>
                          <DialogFooter>
                            <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)}>
                              Cancel
                            </Button>
                            <Button
                              onClick={handleUploadEvidence}
                              disabled={!uploadForm.fileName.trim() || isUploadingEvidence}
                            >
                              {isUploadingEvidence ? 'Uploading...' : 'Upload'}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {evidence.length === 0 ? (
                    <div className="text-center py-8">
                      <File className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                      <p className="text-gray-500">No evidence uploaded yet</p>
                      {canUploadEvidence && (
                        <p className="text-sm text-gray-400 mt-1">
                          Click "Upload Evidence" to add supporting documentation
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {evidence.map((ev) => {
                        // Determine icon based on file type
                        const FileIcon = ev.fileType === 'Screenshot' ? FileImage
                          : ev.fileType === 'Spreadsheet' ? FileSpreadsheet
                          : ev.fileType === 'Report' ? FileType
                          : File
                        const iconColor = ev.fileType === 'Screenshot' ? 'text-purple-600'
                          : ev.fileType === 'Spreadsheet' ? 'text-green-600'
                          : ev.fileType === 'Report' ? 'text-orange-600'
                          : 'text-blue-600'
                        const bgColor = ev.fileType === 'Screenshot' ? 'bg-purple-100'
                          : ev.fileType === 'Spreadsheet' ? 'bg-green-100'
                          : ev.fileType === 'Report' ? 'bg-orange-100'
                          : 'bg-blue-100'
                        // Check if file has a real path (starts with /uploads/)
                        const hasRealFile = ev.filePath.startsWith('/uploads/')

                        return (
                          <div
                            key={ev.id}
                            className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg"
                          >
                            <div className={`h-10 w-10 rounded ${bgColor} flex items-center justify-center flex-shrink-0`}>
                              <FileIcon className={`h-5 w-5 ${iconColor}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-medium text-sm truncate">{ev.fileName}</p>
                                {hasRealFile && (
                                  <a
                                    href={ev.filePath}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 hover:underline"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <Download className="h-3 w-3" />
                                    View
                                  </a>
                                )}
                              </div>
                              {ev.description && (
                                <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{ev.description}</p>
                              )}
                              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                                <Badge variant="outline" className="text-xs">{ev.fileType}</Badge>
                                <Badge variant="secondary" className="text-xs">{STAGE_CONFIG[ev.stage].name}</Badge>
                                <span className="text-xs text-gray-400">
                                  {ev.uploadedBy ? `by ${ev.uploadedBy.name}` : ''} &middot;{' '}
                                  {formatDistanceToNow(new Date(ev.uploadedAt), { addSuffix: true })}
                                </span>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
                  </Card>
                )
              })()}

              {/* Sustainability Testing - Only shown at SUSTAIN stage */}
              {issue.stage === 'SUSTAIN' && (() => {
                const hasApprovedTest = sustainabilityTests.some(t => t.status === 'APPROVED')
                const showTestRequired = !hasApprovedTest
                // FIX 5: Separate creator from approver - QA_VP should only APPROVE, not create
                const canCreateTest = ['QA_BP', 'ISSUES_MANAGEMENT', 'ADMIN'].includes(currentUser?.role || '')
                const canApproveTest = ['QA_VP', 'ISSUES_MANAGEMENT', 'ADMIN'].includes(currentUser?.role || '')

                return (
                  <Card className={`${showTestRequired ? 'ring-2 ring-amber-300 ring-opacity-50 border-amber-400 bg-amber-50/50' : 'border-green-200 bg-green-50/30'}`}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <FlaskConical className="h-4 w-4 text-violet-500" />
                          Sustainability Testing
                          {showTestRequired ? (
                            <Badge className="bg-amber-100 text-amber-700 border border-amber-300 text-xs ml-2">
                              Required
                            </Badge>
                          ) : (
                            <Badge className="bg-green-100 text-green-700 border border-green-300 text-xs ml-2">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Completed
                            </Badge>
                          )}
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="text-xs text-gray-600">
                        Sustainability tests verify that the remediation is holding and the issue won&apos;t recur.
                      </p>

                      {/* Create Test Form */}
                      {canCreateTest && (
                        <div className="space-y-3 p-3 bg-white rounded-lg border">
                          <Textarea
                            placeholder="Describe the sustainability test to verify the remediation is holding (e.g., re-run the process, monitor for 30 days, verify controls are in place)..."
                            value={newTestPlan}
                            onChange={(e) => setNewTestPlan(e.target.value)}
                            className="min-h-[80px] text-sm"
                          />
                          <Button
                            size="sm"
                            onClick={handleCreateSustainabilityTest}
                            disabled={!newTestPlan.trim() || isCreatingTest}
                          >
                            <PlusCircle className="h-4 w-4 mr-2" />
                            {isCreatingTest ? 'Creating...' : 'Create Test'}
                          </Button>
                        </div>
                      )}

                      {/* Test List */}
                      {sustainabilityTests.length === 0 ? (
                        <div className="text-center py-6 text-gray-500">
                          <FlaskConical className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                          <p className="text-sm">No sustainability tests yet</p>
                          {canCreateTest && (
                            <p className="text-xs text-gray-400 mt-1">Create a test plan above to get started</p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {sustainabilityTests.map((test) => (
                            <div
                              key={test.id}
                              className={`p-3 rounded-lg border ${
                                test.status === 'APPROVED'
                                  ? 'bg-green-50 border-green-200'
                                  : test.status === 'REJECTED'
                                  ? 'bg-red-50 border-red-200'
                                  : 'bg-white border-gray-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-2">
                                    <Badge
                                      className={`text-xs ${
                                        test.status === 'APPROVED'
                                          ? 'bg-green-100 text-green-700'
                                          : test.status === 'REJECTED'
                                          ? 'bg-red-100 text-red-700'
                                          : 'bg-amber-100 text-amber-700'
                                      }`}
                                    >
                                      {test.status}
                                    </Badge>
                                    <span className="text-xs text-gray-500">
                                      Created {formatDistanceToNow(new Date(test.createdAt), { addSuffix: true })}
                                      {test.tester && ` by ${test.tester.name}`}
                                    </span>
                                  </div>
                                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{test.testPlan}</p>
                                  {test.results && (
                                    <div className="mt-2 p-2 bg-gray-50 rounded text-sm">
                                      <span className="font-medium text-gray-600">Results: </span>
                                      <span className="text-gray-700">{test.results}</span>
                                    </div>
                                  )}
                                  {test.status !== 'PENDING' && test.approver && (
                                    <p className="text-xs text-gray-500 mt-2">
                                      {test.status === 'APPROVED' ? 'Approved' : 'Rejected'} by {test.approver.name}
                                      {test.completedAt && ` on ${new Date(test.completedAt).toLocaleDateString()}`}
                                    </p>
                                  )}
                                </div>
                                {test.status === 'PENDING' && canApproveTest && (
                                  <div className="flex gap-2">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-green-600 border-green-300 hover:bg-green-50"
                                      onClick={() => handleUpdateSustainabilityTest(test.id, 'APPROVED')}
                                      disabled={approvingTestId === test.id}
                                    >
                                      <CheckCircle2 className="h-4 w-4 mr-1" />
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-red-600 border-red-300 hover:bg-red-50"
                                      onClick={() => handleUpdateSustainabilityTest(test.id, 'REJECTED')}
                                      disabled={approvingTestId === test.id}
                                    >
                                      <XCircle className="h-4 w-4 mr-1" />
                                      Reject
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })()}
            </TabsContent>

            <TabsContent value="comments" className="space-y-4 mt-6">
              {/* Add Comment */}
              <Card>
                <CardContent className="pt-4">
                  <div className="flex gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                        {currentUser?.name?.split(' ').map(n => n[0]).join('').slice(0, 2) || 'U'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <Textarea
                        placeholder="Add a comment..."
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        className="min-h-[80px]"
                      />
                      <div className="flex justify-end mt-2">
                        <Button
                          size="sm"
                          onClick={handleAddComment}
                          disabled={!newComment.trim() || isSubmittingComment}
                        >
                          <Send className="h-4 w-4 mr-2" />
                          {isSubmittingComment ? 'Sending...' : 'Send'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Comments List */}
              {issue.comments.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <MessageSquare className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">No comments yet</p>
                    <p className="text-sm text-gray-400 mt-1">Be the first to add a comment</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {issue.comments.map((comment) => (
                    <Card key={comment.id}>
                      <CardContent className="pt-4">
                        <div className="flex gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="bg-gray-100 text-gray-600 text-xs">
                              {comment.author.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm">{comment.author.name}</span>
                              <span className="text-xs text-gray-400">
                                {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                              </span>
                              {comment.isInternal && (
                                <Badge variant="outline" className="text-xs">Internal</Badge>
                              )}
                            </div>
                            <p className="text-gray-700 mt-1 whitespace-pre-wrap">{comment.content}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="tasks" className="space-y-4 mt-6">
              {issue.tasks.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <ListChecks className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">No tasks assigned</p>
                    <p className="text-sm text-gray-400 mt-1">Tasks will appear when the issue reaches Remediate stage</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {issue.tasks.map((task) => (
                    <Card key={task.id}>
                      <CardContent className="py-4">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            <div
                              className={cn(
                                'h-5 w-5 rounded border-2 flex items-center justify-center mt-0.5',
                                task.status === 'DONE' && 'bg-green-500 border-green-500'
                              )}
                            >
                              {task.status === 'DONE' && (
                                <CheckCircle2 className="h-3 w-3 text-white" />
                              )}
                            </div>
                            <div>
                              <p className={cn(
                                'font-medium',
                                task.status === 'DONE' && 'line-through text-gray-400'
                              )}>
                                {task.title}
                              </p>
                              {task.description && (
                                <p className="text-sm text-gray-500 mt-1">{task.description}</p>
                              )}
                              <div className="flex items-center gap-2 mt-2">
                                <Badge className={TASK_STATUS_COLORS[task.status]}>
                                  {task.status.replace('_', ' ')}
                                </Badge>
                                {task.dueDate && (
                                  <span className="text-xs text-gray-500 flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    Due {format(new Date(task.dueDate), 'MMM d')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="approvals" className="space-y-4 mt-6">
              {issue.approvals.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <CheckCircle2 className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">No approvals required yet</p>
                    <p className="text-sm text-gray-400 mt-1">Approvals will be created at stage gates</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {issue.approvals.map((approval) => (
                    <Card
                      key={approval.id}
                      className={cn(
                        approval.status === 'PENDING' && 'border-amber-200 bg-amber-50'
                      )}
                    >
                      <CardContent className="py-4">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            <div
                              className={cn(
                                'h-10 w-10 rounded-full flex items-center justify-center',
                                approval.status === 'PENDING' && 'bg-amber-100',
                                approval.status === 'APPROVED' && 'bg-green-100',
                                approval.status === 'REJECTED' && 'bg-red-100'
                              )}
                            >
                              {approval.status === 'PENDING' && (
                                <Clock className="h-5 w-5 text-amber-600" />
                              )}
                              {approval.status === 'APPROVED' && (
                                <CheckCircle2 className="h-5 w-5 text-green-600" />
                              )}
                              {approval.status === 'REJECTED' && (
                                <XCircle className="h-5 w-5 text-red-600" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium">{approval.type.replace('_', ' ')}</p>
                              <p className="text-sm text-gray-500">
                                Assigned to {approval.approver.name}
                              </p>
                              <p className="text-xs text-gray-400 mt-1">
                                Requested {formatDistanceToNow(new Date(approval.createdAt), { addSuffix: true })}
                              </p>
                              {approval.comments && (
                                <p className="text-sm text-gray-600 mt-2 italic">
                                  "{approval.comments}"
                                </p>
                              )}
                            </div>
                          </div>
                          <Badge
                            className={cn(
                              approval.status === 'PENDING' && 'bg-amber-100 text-amber-700',
                              approval.status === 'APPROVED' && 'bg-green-100 text-green-700',
                              approval.status === 'REJECTED' && 'bg-red-100 text-red-700'
                            )}
                          >
                            {approval.status}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="activity" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Activity Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <ScrollArea className="h-[400px]">
                    <div className="p-4 space-y-4">
                      {issue.auditLogs.map((log, index) => (
                        <div key={log.id} className="flex gap-3">
                          <div className="relative">
                            <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                              <Activity className="h-4 w-4 text-gray-500" />
                            </div>
                            {index < issue.auditLogs.length - 1 && (
                              <div className="absolute top-8 left-1/2 w-px h-full bg-gray-200 -translate-x-1/2" />
                            )}
                          </div>
                          <div className="flex-1 pb-4">
                            <p className="text-sm font-medium text-gray-900">
                              {log.action.replace(/_/g, ' ')}
                            </p>
                            <p className="text-xs text-gray-500">
                              {log.actor.name} &middot;{' '}
                              {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                            </p>
                            {log.details && (
                              <div className="mt-1 text-xs text-gray-400">
                                {(() => {
                                  try {
                                    const details = JSON.parse(log.details)
                                    if (details.changedFields) {
                                      return `Changed: ${details.changedFields.join(', ')}`
                                    }
                                    if (details.fromStage && details.toStage) {
                                      return `${details.fromStage} → ${details.toStage}`
                                    }
                                    return null
                                  } catch {
                                    return null
                                  }
                                })()}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column - Sidebar */}
        <div className="space-y-6">
          {/* Issue Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Issue Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Editable: Risk Rating */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Risk Rating</span>
                </div>
                <EditableField
                  value={issue.riskRating}
                  field="riskRating"
                  type="select"
                  options={[
                    { value: 'LOW', label: 'Low' },
                    { value: 'MODERATE', label: 'Moderate' },
                    { value: 'HIGH', label: 'High' },
                    { value: 'VERY_HIGH', label: 'Very High' },
                  ]}
                  onSave={handleFieldUpdate}
                  onSaveComplete={refreshWorkflowStatus}
                  canEdit={canEditIssue}
                  isBlocker={blockerFields.has('riskRating')}
                  blockerTooltip="Required before advancing to Analyze"
                />
              </div>

              {/* Editable: Priority */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <AlertCircle className="h-4 w-4" />
                  <span>Priority</span>
                </div>
                <EditableField
                  value={issue.priority}
                  field="priority"
                  type="select"
                  options={[
                    { value: 'LOW', label: 'Low' },
                    { value: 'MEDIUM', label: 'Medium' },
                    { value: 'HIGH', label: 'High' },
                    { value: 'VERY_HIGH', label: 'Very High' },
                    { value: 'CRITICAL', label: 'Critical' },
                  ]}
                  onSave={handleFieldUpdate}
                  canEdit={canEditIssue}
                />
              </div>

              {/* Editable: Financial Exposure (only for users with financial permissions) */}
              {canViewFinancials && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <DollarSign className="h-4 w-4" />
                    <span>Financial Exposure</span>
                  </div>
                  <EditableField
                    value={issue.financialExposure}
                    field="financialExposure"
                    type="currency"
                    onSave={handleFieldUpdate}
                    onSaveComplete={refreshWorkflowStatus}
                    canEdit={canEditIssue && canViewFinancials}
                    isBlocker={blockerFields.has('financialExposure')}
                    blockerTooltip="Required before advancing to Analyze"
                  />
                </div>
              )}

              <Separator />

              {/* Editable: Service Line */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Briefcase className="h-4 w-4" />
                  <span>Service Line</span>
                </div>
                <EditableField
                  value={issue.practiceArea}
                  field="practiceArea"
                  type="select"
                  options={SERVICE_LINES.map((s) => ({ value: s, label: s }))}
                  onSave={handleFieldUpdate}
                  canEdit={canEditIssue}
                />
              </div>

              {/* Editable: Issue Type */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <FileText className="h-4 w-4" />
                  <span>Issue Type</span>
                </div>
                <EditableField
                  value={issue.issueType}
                  field="issueType"
                  type="select"
                  options={ISSUE_TYPES.map((t) => ({ value: t, label: t }))}
                  onSave={handleFieldUpdate}
                  canEdit={canEditIssue}
                />
              </div>

              {/* Editable: Office */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <MapPin className="h-4 w-4" />
                  <span>Office</span>
                </div>
                <EditableField
                  value={issue.office}
                  field="office"
                  type="select"
                  options={OFFICES.map((o) => ({ value: o, label: o }))}
                  onSave={handleFieldUpdate}
                  canEdit={canEditIssue}
                />
              </div>

              {/* Editable: Division */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Building className="h-4 w-4" />
                  <span>Division</span>
                </div>
                <EditableField
                  value={issue.division}
                  field="division"
                  type="select"
                  options={DIVISIONS.map((d) => ({ value: d, label: d }))}
                  onSave={handleFieldUpdate}
                  canEdit={canEditIssue}
                />
              </div>

              <DetailRow icon={<User className="h-4 w-4" />} label="Client" value={issue.clientName} />

              <Separator />
              <DetailRow
                icon={<Calendar className="h-4 w-4" />}
                label="Target Close"
                value={issue.targetCloseDate ? format(new Date(issue.targetCloseDate), 'MMM d, yyyy') : null}
              />
              <DetailRow
                icon={<Clock className="h-4 w-4" />}
                label="Created"
                value={format(new Date(issue.createdAt), 'MMM d, yyyy')}
              />
              <DetailRow
                icon={<Clock className="h-4 w-4" />}
                label="Last Updated"
                value={formatDistanceToNow(new Date(issue.updatedAt), { addSuffix: true })}
              />
              {issue.aiRiskScore !== null && (
                <>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Zap className="h-4 w-4 text-amber-500" />
                      <span>AI Risk Score</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${issue.aiRiskScore}%`,
                            backgroundColor:
                              issue.aiRiskScore >= 75 ? '#EF4444' :
                              issue.aiRiskScore >= 50 ? '#F59E0B' :
                              issue.aiRiskScore >= 25 ? '#3B82F6' : '#10B981',
                          }}
                        />
                      </div>
                      <span className="text-sm font-medium">{issue.aiRiskScore}</span>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* AI Related Issues */}
          <AIPatternDetection
            issueId={issue.id}
            title={issue.title}
            description={issue.description || ''}
            issueType={issue.issueType}
            rootCauseCategory={issue.rootCauseCategory}
            practiceArea={issue.practiceArea}
            office={issue.office}
            financialExposure={issue.financialExposure}
          />

          {/* Financial Review Card - Visible to AR_FINANCE, ISSUES_MANAGEMENT, ADMIN at REMEDIATE stage */}
          {issue.stage === 'REMEDIATE' &&
           (currentUser?.role === 'AR_FINANCE' || currentUser?.role === 'ISSUES_MANAGEMENT' || currentUser?.role === 'ADMIN') && (
            <Card className={`${issue.financialStatus === 'FINAL' ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50 ring-2 ring-amber-300'}`}>
              <CardHeader className="pb-2">
                <CardTitle className={`text-base flex items-center justify-between ${issue.financialStatus === 'FINAL' ? 'text-green-800' : 'text-amber-800'}`}>
                  <span className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Financial Review
                  </span>
                  {issue.financialStatus === 'FINAL' ? (
                    <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Completed
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">
                      Required
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className={`text-xs ${issue.financialStatus === 'FINAL' ? 'text-green-700' : 'text-amber-700'}`}>
                  Review and finalize the financial impact assessment. Set status to &quot;Final&quot; when all financial impacts have been reviewed and reconciled.
                </p>

                {/* Financial Status */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Financial Status</label>
                  <EditableField
                    value={issue.financialStatus}
                    field="financialStatus"
                    type="select"
                    options={[
                      { value: 'INITIAL', label: 'Initial' },
                      { value: 'PENDING', label: 'Under Review' },
                      { value: 'PROJECTED', label: 'Accrued (Not Final)' },
                      { value: 'FINAL', label: 'Final ✓' },
                    ]}
                    onSave={handleFieldUpdate}
                    onSaveComplete={refreshWorkflowStatus}
                    canEdit={canEditFinancials}
                    isBlocker={issue.financialStatus !== 'FINAL'}
                    blockerTooltip="Must be set to Final before advancing to Sustain"
                  />
                  {issue.financialStatus !== 'FINAL' && (
                    <p className="text-xs text-amber-700 mt-1">
                      ⚠️ Set to &quot;Final&quot; to complete financial review for stage advancement
                    </p>
                  )}
                </div>

                {/* Financial Remediation Type */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Remediation Type</label>
                  <EditableField
                    value={issue.financialRemediationType}
                    field="financialRemediationType"
                    type="select"
                    options={[
                      { value: 'Refund', label: 'Refund' },
                      { value: 'Credit Memo', label: 'Credit Memo' },
                      { value: 'Insurance Claim', label: 'Insurance Claim' },
                      { value: 'Settlement', label: 'Settlement' },
                      { value: 'N/A', label: 'N/A' },
                    ]}
                    onSave={handleFieldUpdate}
                    canEdit={canEditFinancials}
                  />
                </div>

                {/* Final Amount */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Final Amount</label>
                  <EditableField
                    value={issue.finalAmount}
                    field="finalAmount"
                    type="currency"
                    onSave={handleFieldUpdate}
                    canEdit={canEditFinancials}
                  />
                </div>

                {issue.financialStatus === 'FINAL' && (
                  <div className="flex items-center gap-2 text-sm text-green-700 bg-green-100 p-2 rounded">
                    <CheckCircle2 className="h-4 w-4" />
                    Financial review complete
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Team */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4" />
                Team
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Owner */}
              {issue.owner && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                        {issue.owner.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{issue.owner.name}</p>
                      <p className="text-xs text-gray-500">{getDisplayRole(issue.owner.role)}</p>
                    </div>
                  </div>
                  <Badge variant="outline">Owner</Badge>
                </div>
              )}

              {/* Active Assignments - filter out owner to prevent duplication */}
              {issue.assignments
                .filter(a => a.isActive && a.user.id !== issue.owner?.id)
                .map((assignment) => (
                <div key={assignment.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-gray-100 text-gray-600 text-xs">
                        {assignment.user.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{assignment.user.name}</p>
                      <p className="text-xs text-gray-500">{getDisplayRole(assignment.user.role)}</p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {getDisplayRole(assignment.role)}
                  </Badge>
                </div>
              ))}

              {/* Reporter */}
              {issue.reporter && (
                <div className="flex items-center justify-between pt-2 border-t">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-gray-100 text-gray-600 text-xs">
                        {issue.reporter.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{issue.reporter.name}</p>
                      <p className="text-xs text-gray-500">{getDisplayRole(issue.reporter.role)}</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs">Reporter</Badge>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string | null | undefined
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-sm text-gray-600">
        {icon}
        <span>{label}</span>
      </div>
      <span className="text-sm font-medium text-gray-900">{value || '-'}</span>
    </div>
  )
}

function IssueDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <Skeleton className="h-10 w-10" />
        <div>
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-8 w-96 mt-2" />
          <Skeleton className="h-4 w-64 mt-2" />
        </div>
      </div>
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            {[...Array(7)].map((_, i) => (
              <div key={i} className="flex flex-col items-center">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 w-16 mt-2" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent className="space-y-4">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
