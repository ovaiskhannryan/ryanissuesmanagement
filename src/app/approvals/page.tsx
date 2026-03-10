'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useUser } from '@/components/providers/UserProvider'
import { getDisplayRole, STAGE_CONFIG } from '@/lib/constants'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  DollarSign,
  ArrowRight,
  FileText,
  Loader2,
  MessageSquare,
  ClipboardCheck,
  ChevronRight,
  User,
  Building,
  Briefcase,
} from 'lucide-react'
import { formatDistanceToNow, format } from 'date-fns'
import type { Stage, Priority } from '@prisma/client'
import { cn } from '@/lib/utils'

interface Approval {
  id: string
  type: string
  stage: Stage
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  createdAt: string
  decidedAt: string | null
  comments: string | null
  issue: {
    id: string
    issueNumber: string
    title: string
    stage: Stage
    priority: Priority
    clientName: string | null
    practiceArea: string | null
    financialExposure: number | null
    owner: { id: string; name: string } | null
  }
  requester: {
    id: string
    name: string
    role: string
  }
}

const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: 'bg-green-100 text-green-700',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  VERY_HIGH: 'bg-red-100 text-red-700',
  CRITICAL: 'bg-purple-100 text-purple-700',
}

const APPROVAL_TYPE_INFO: Record<string, { label: string; description: string }> = {
  STAGE_GATE: { label: 'Stage Gate', description: 'Approval to advance issue to next stage' },
  FINANCIAL: { label: 'Financial', description: 'Financial exposure or write-off approval' },
  CLOSURE: { label: 'Closure', description: 'Final approval to close the issue' },
  EXCEPTION: { label: 'Exception', description: 'Exception request requiring approval' },
}

export default function ApprovalsPage() {
  const { currentUser, isLoading: userLoading } = useUser()
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<string>('pending')

  // Approval action state
  const [selectedApproval, setSelectedApproval] = useState<Approval | null>(null)
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null)
  const [actionComments, setActionComments] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function fetchApprovals() {
      if (!currentUser) return

      setIsLoading(true)
      setError(null)

      try {
        const response = await fetch('/api/approvals', {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        })
        if (!response.ok) throw new Error('Failed to fetch approvals')

        const result = await response.json()
        setApprovals(result.data || result.approvals || [])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        setIsLoading(false)
      }
    }

    fetchApprovals()
  }, [currentUser])

  const handleApprovalAction = async () => {
    if (!selectedApproval || !actionType) return

    setIsSubmitting(true)

    try {
      const response = await fetch(`/api/approvals/${selectedApproval.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: actionType === 'approve' ? 'APPROVED' : 'REJECTED',
          comments: actionComments,
        }),
      })

      if (response.ok) {
        // Update local state
        setApprovals((prev) =>
          prev.map((a) =>
            a.id === selectedApproval.id
              ? {
                  ...a,
                  status: actionType === 'approve' ? 'APPROVED' : 'REJECTED',
                  comments: actionComments,
                  respondedAt: new Date().toISOString(),
                }
              : a
          )
        )
        // Close dialog
        setSelectedApproval(null)
        setActionType(null)
        setActionComments('')
      }
    } catch (err) {
      console.error('Failed to submit approval:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const pendingApprovals = approvals.filter((a) => a.status === 'PENDING')
  const completedApprovals = approvals.filter((a) => a.status !== 'PENDING')

  if (userLoading || isLoading) {
    return <ApprovalsSkeleton />
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <AlertCircle className="h-16 w-16 text-red-500 mb-4" />
        <h2 className="text-xl font-semibold text-gray-900">Failed to load approvals</h2>
        <p className="text-gray-600 mt-1">{error}</p>
        <Button onClick={() => window.location.reload()} className="mt-4">
          Try Again
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <ClipboardCheck className="h-6 w-6 text-blue-500" />
          Approvals
        </h1>
        <p className="text-gray-600 mt-1">
          Review and manage pending approval requests.
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Pending</p>
                <p className="text-2xl font-bold">{pendingApprovals.length}</p>
              </div>
              <Clock className="h-8 w-8 text-amber-500" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-green-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approved</p>
                <p className="text-2xl font-bold">
                  {completedApprovals.filter((a) => a.status === 'APPROVED').length}
                </p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-red-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Rejected</p>
                <p className="text-2xl font-bold">
                  {completedApprovals.filter((a) => a.status === 'REJECTED').length}
                </p>
              </div>
              <XCircle className="h-8 w-8 text-red-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending" className="gap-2">
            Pending
            {pendingApprovals.length > 0 && (
              <Badge className="bg-amber-500">{pendingApprovals.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-6">
          {pendingApprovals.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900">All caught up!</h3>
                <p className="text-gray-600 mt-1">No pending approvals at this time.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {pendingApprovals.map((approval) => (
                <ApprovalCard
                  key={approval.id}
                  approval={approval}
                  onApprove={() => {
                    setSelectedApproval(approval)
                    setActionType('approve')
                  }}
                  onReject={() => {
                    setSelectedApproval(approval)
                    setActionType('reject')
                  }}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="completed" className="mt-6">
          {completedApprovals.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900">No completed approvals</h3>
                <p className="text-gray-600 mt-1">
                  Completed approvals will appear here.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {completedApprovals.map((approval) => (
                <ApprovalCard
                  key={approval.id}
                  approval={approval}
                  readOnly
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Approval Action Dialog */}
      <Dialog
        open={!!selectedApproval && !!actionType}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedApproval(null)
            setActionType(null)
            setActionComments('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {actionType === 'approve' ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              {actionType === 'approve' ? 'Approve Request' : 'Reject Request'}
            </DialogTitle>
            <DialogDescription>
              {selectedApproval && (
                <>
                  {APPROVAL_TYPE_INFO[selectedApproval.type]?.label || selectedApproval.type} for{' '}
                  <Link href={`/issues/${selectedApproval.issue.id}`} className="text-blue-600 hover:underline">
                    {selectedApproval.issue.issueNumber}
                  </Link>
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {selectedApproval && (
              <div className="p-4 bg-gray-50 rounded-lg space-y-2">
                <p className="font-medium">{selectedApproval.issue.title}</p>
                <div className="flex items-center gap-4 text-sm text-gray-500">
                  {selectedApproval.issue.clientName && (
                    <span className="flex items-center gap-1">
                      <Building className="h-3 w-3" />
                      {selectedApproval.issue.clientName}
                    </span>
                  )}
                  {selectedApproval.issue.financialExposure && (
                    <span className="flex items-center gap-1">
                      <DollarSign className="h-3 w-3" />
                      ${selectedApproval.issue.financialExposure.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-gray-700">
                Comments {actionType === 'reject' && <span className="text-red-500">*</span>}
              </label>
              <Textarea
                placeholder={
                  actionType === 'approve'
                    ? 'Optional comments...'
                    : 'Please provide a reason for rejection...'
                }
                value={actionComments}
                onChange={(e) => setActionComments(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setSelectedApproval(null)
                setActionType(null)
                setActionComments('')
              }}
            >
              Cancel
            </Button>
            <Button
              variant={actionType === 'approve' ? 'default' : 'destructive'}
              onClick={handleApprovalAction}
              disabled={isSubmitting || (actionType === 'reject' && !actionComments.trim())}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : actionType === 'approve' ? (
                'Approve'
              ) : (
                'Reject'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ApprovalCard({
  approval,
  onApprove,
  onReject,
  readOnly = false,
}: {
  approval: Approval
  onApprove?: () => void
  onReject?: () => void
  readOnly?: boolean
}) {
  const typeInfo = APPROVAL_TYPE_INFO[approval.type] || { label: approval.type, description: '' }
  const stageConfig = STAGE_CONFIG[approval.stage]

  return (
    <Card className={cn(
      'hover:shadow-md transition-shadow',
      approval.status === 'PENDING' && 'border-amber-200 bg-amber-50/50'
    )}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-4">
            {/* Status Icon */}
            <div
              className={cn(
                'h-12 w-12 rounded-full flex items-center justify-center shrink-0',
                approval.status === 'PENDING' && 'bg-amber-100',
                approval.status === 'APPROVED' && 'bg-green-100',
                approval.status === 'REJECTED' && 'bg-red-100'
              )}
            >
              {approval.status === 'PENDING' && <Clock className="h-6 w-6 text-amber-600" />}
              {approval.status === 'APPROVED' && <CheckCircle2 className="h-6 w-6 text-green-600" />}
              {approval.status === 'REJECTED' && <XCircle className="h-6 w-6 text-red-600" />}
            </div>

            {/* Content */}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline">{typeInfo.label}</Badge>
                <Link href={`/issues/${approval.issue.id}`}>
                  <Badge variant="outline" className="font-mono hover:bg-gray-100">
                    {approval.issue.issueNumber}
                  </Badge>
                </Link>
                <Badge className={PRIORITY_COLORS[approval.issue.priority]}>
                  {approval.issue.priority}
                </Badge>
              </div>

              <Link
                href={`/issues/${approval.issue.id}`}
                className="block mt-2 font-medium text-gray-900 hover:text-blue-600 truncate max-w-md"
              >
                {approval.issue.title}
              </Link>

              <div className="flex items-center gap-4 mt-2 text-sm text-gray-500 flex-wrap">
                <span className="flex items-center gap-1">
                  <User className="h-3 w-3" />
                  Requested by {approval.requester.name}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatDistanceToNow(new Date(approval.createdAt), { addSuffix: true })}
                </span>
                {approval.issue.clientName && (
                  <span className="flex items-center gap-1">
                    <Building className="h-3 w-3" />
                    {approval.issue.clientName}
                  </span>
                )}
                {approval.issue.financialExposure && (
                  <span className="flex items-center gap-1 text-emerald-600">
                    <DollarSign className="h-3 w-3" />
                    ${approval.issue.financialExposure.toLocaleString()}
                  </span>
                )}
              </div>

              {/* Comments for completed approvals */}
              {approval.comments && approval.status !== 'PENDING' && (
                <div className="mt-3 p-3 bg-gray-100 rounded-lg">
                  <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                    <MessageSquare className="h-3 w-3" />
                    Response
                  </div>
                  <p className="text-sm text-gray-700">{approval.comments}</p>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {approval.status === 'PENDING' && !readOnly && (
              <>
                <Button variant="outline" size="sm" onClick={onReject}>
                  <XCircle className="h-4 w-4 mr-1 text-red-500" />
                  Reject
                </Button>
                <Button size="sm" onClick={onApprove}>
                  <CheckCircle2 className="h-4 w-4 mr-1" />
                  Approve
                </Button>
              </>
            )}
            {approval.status !== 'PENDING' && (
              <Badge
                className={cn(
                  approval.status === 'APPROVED' && 'bg-green-100 text-green-700',
                  approval.status === 'REJECTED' && 'bg-red-100 text-red-700'
                )}
              >
                {approval.status}
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ApprovalsSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-96 mt-2" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[...Array(3)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <Skeleton className="h-16 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="space-y-4">
        {[...Array(5)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
