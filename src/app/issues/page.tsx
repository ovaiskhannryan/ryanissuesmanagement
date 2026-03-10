'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { useUser } from '@/components/providers/UserProvider'
import { getDisplayRole, STAGE_CONFIG, PRACTICE_AREAS, OFFICES, ISSUE_TYPES } from '@/lib/constants'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertCircle,
  Search,
  Filter,
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Eye,
  Edit,
  Clock,
  Calendar,
  DollarSign,
  User,
  Building,
  ArrowUpDown,
  X,
  SlidersHorizontal,
  Download,
} from 'lucide-react'
import { formatDistanceToNow, format } from 'date-fns'
import type { Stage, Priority, RiskRating } from '@prisma/client'
import { cn } from '@/lib/utils'

interface Issue {
  id: string
  issueNumber: string
  title: string
  description: string | null
  stage: Stage
  priority: Priority
  riskRating: RiskRating | null
  issueType: string | null
  clientName: string | null
  practiceArea: string | null // Service Line (unified field)
  office: string | null
  financialExposure: number | null
  targetCloseDate: string | null
  createdAt: string
  updatedAt: string
  reporter: { id: string; name: string } | null
  owner: { id: string; name: string } | null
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

const STAGE_COLORS: Record<Stage, string> = {
  INTAKE: 'bg-indigo-100 text-indigo-700',
  TRIAGE: 'bg-amber-100 text-amber-700',
  ANALYZE: 'bg-blue-100 text-blue-700',
  REMEDIATE: 'bg-emerald-100 text-emerald-700',
  SUSTAIN: 'bg-violet-100 text-violet-700',
  CLOSURE: 'bg-pink-100 text-pink-700',
  COMPLETE: 'bg-gray-100 text-gray-700',
}

const ALL_STAGES: Stage[] = ['INTAKE', 'TRIAGE', 'ANALYZE', 'REMEDIATE', 'SUSTAIN', 'CLOSURE', 'COMPLETE']
const ALL_PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'CRITICAL']

// Stage number mapping for progress indicator
const STAGE_NUMBER: Record<Stage, number> = {
  INTAKE: 1,
  TRIAGE: 2,
  ANALYZE: 3,
  REMEDIATE: 4,
  SUSTAIN: 5,
  CLOSURE: 6,
  COMPLETE: 7,
}

function IssuesPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { currentUser, isLoading: userLoading } = useUser()

  // State
  const [issues, setIssues] = useState<Issue[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState(0)

  // Filters
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '')
  const [stageFilter, setStageFilter] = useState<string>(searchParams.get('stage') || 'all')
  const [priorityFilter, setPriorityFilter] = useState<string>(searchParams.get('priority') || 'all')
  const [practiceAreaFilter, setPracticeAreaFilter] = useState<string>(searchParams.get('practiceArea') || 'all')
  const [assignedFilter, setAssignedFilter] = useState<string>(searchParams.get('assigned') || 'all')

  // Pagination
  const [page, setPage] = useState(1)
  const pageSize = 15

  // Sorting
  const [sortBy, setSortBy] = useState<string>('updatedAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  // Show filters panel
  const [showFilters, setShowFilters] = useState(false)

  // Fetch issues
  useEffect(() => {
    async function fetchIssues() {
      if (!currentUser) return

      setIsLoading(true)
      setError(null)

      try {
        const params = new URLSearchParams()
        params.set('limit', String(pageSize))
        params.set('page', String(page))
        params.set('sortBy', sortBy)
        params.set('sortOrder', sortOrder)

        if (searchQuery) params.set('search', searchQuery)
        if (stageFilter && stageFilter !== 'all') params.set('stage', stageFilter)
        if (priorityFilter && priorityFilter !== 'all') params.set('priority', priorityFilter)
        if (practiceAreaFilter && practiceAreaFilter !== 'all') params.set('practiceArea', practiceAreaFilter)
        if (assignedFilter === 'me') params.set('assigned', 'me')

        const response = await fetch(`/api/issues?${params.toString()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        })
        if (!response.ok) throw new Error('Failed to fetch issues')

        const result = await response.json()
        setIssues(result.data || [])
        setTotalCount(result.pagination?.total || 0)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        setIsLoading(false)
      }
    }

    fetchIssues()
  }, [currentUser, page, searchQuery, stageFilter, priorityFilter, practiceAreaFilter, assignedFilter, sortBy, sortOrder])

  // Update URL params when filters change
  useEffect(() => {
    const params = new URLSearchParams()
    if (searchQuery) params.set('search', searchQuery)
    if (stageFilter !== 'all') params.set('stage', stageFilter)
    if (priorityFilter !== 'all') params.set('priority', priorityFilter)
    if (practiceAreaFilter !== 'all') params.set('practiceArea', practiceAreaFilter)
    if (assignedFilter !== 'all') params.set('assigned', assignedFilter)

    const newUrl = params.toString() ? `?${params.toString()}` : '/issues'
    window.history.replaceState({}, '', newUrl)
  }, [searchQuery, stageFilter, priorityFilter, practiceAreaFilter, assignedFilter])

  const clearFilters = () => {
    setSearchQuery('')
    setStageFilter('all')
    setPriorityFilter('all')
    setPracticeAreaFilter('all')
    setAssignedFilter('all')
    setPage(1)
  }

  const hasActiveFilters = searchQuery || stageFilter !== 'all' || priorityFilter !== 'all' || practiceAreaFilter !== 'all' || assignedFilter !== 'all'

  const totalPages = Math.ceil(totalCount / pageSize)

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  if (userLoading) {
    return <IssuesPageSkeleton />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Issues</h1>
          <p className="text-gray-600 mt-1">
            {currentUser?.role === 'REPORTER'
              ? 'Your reported issues'
              : 'Manage and track all issues'}
          </p>
        </div>
        <Button asChild>
          <Link href="/issues/new">
            <PlusCircle className="h-4 w-4 mr-2" />
            New Issue
          </Link>
        </Button>
      </div>

      {/* Filters Bar */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-4">
            {/* Search and Quick Filters */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Search */}
              <div className="relative flex-1 min-w-[250px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  type="search"
                  placeholder="Search by issue number, title, or client..."
                  className="pl-10"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                />
              </div>

              {/* Stage Filter */}
              <Select value={stageFilter} onValueChange={(v) => { setStageFilter(v); setPage(1) }}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Stages</SelectItem>
                  {ALL_STAGES.map((stage) => (
                    <SelectItem key={stage} value={stage}>
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: STAGE_CONFIG[stage].color }}
                        />
                        {STAGE_CONFIG[stage].name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Priority Filter */}
              <Select value={priorityFilter} onValueChange={(v) => { setPriorityFilter(v); setPage(1) }}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="All Priorities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Priorities</SelectItem>
                  {ALL_PRIORITIES.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {priority.replace('_', ' ')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Assigned to me toggle */}
              <Button
                variant={assignedFilter === 'me' ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setAssignedFilter(assignedFilter === 'me' ? 'all' : 'me')
                  setPage(1)
                }}
              >
                <User className="h-4 w-4 mr-2" />
                My Issues
              </Button>

              {/* More Filters Toggle */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal className="h-4 w-4 mr-2" />
                Filters
                {hasActiveFilters && (
                  <Badge className="ml-2 bg-blue-500">
                    {[searchQuery, stageFilter !== 'all', priorityFilter !== 'all', practiceAreaFilter !== 'all', assignedFilter !== 'all'].filter(Boolean).length}
                  </Badge>
                )}
              </Button>

              {/* Clear Filters */}
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="h-4 w-4 mr-2" />
                  Clear
                </Button>
              )}
            </div>

            {/* Extended Filters Panel */}
            {showFilters && (
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t">
                {/* Practice Area Filter */}
                <Select value={practiceAreaFilter} onValueChange={(v) => { setPracticeAreaFilter(v); setPage(1) }}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="All Practice Areas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Practice Areas</SelectItem>
                    {PRACTICE_AREAS.map((area) => (
                      <SelectItem key={area} value={area}>
                        {area}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Issues Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <IssuesTableSkeleton />
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-12">
              <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
              <p className="text-lg font-medium text-gray-900">Failed to load issues</p>
              <p className="text-gray-600 mt-1">{error}</p>
              <Button onClick={() => window.location.reload()} className="mt-4">
                Try Again
              </Button>
            </div>
          ) : issues.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <AlertCircle className="h-12 w-12 text-gray-400 mb-4" />
              <p className="text-lg font-medium text-gray-900">No issues found</p>
              <p className="text-gray-600 mt-1">
                {hasActiveFilters
                  ? 'Try adjusting your filters'
                  : 'Get started by creating your first issue'}
              </p>
              {hasActiveFilters ? (
                <Button variant="outline" onClick={clearFilters} className="mt-4">
                  Clear Filters
                </Button>
              ) : (
                <Button asChild className="mt-4">
                  <Link href="/issues/new">
                    <PlusCircle className="h-4 w-4 mr-2" />
                    New Issue
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[120px]">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => handleSort('issueNumber')}
                      >
                        Issue #
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="min-w-[300px]">Title</TableHead>
                    <TableHead className="w-[120px]">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => handleSort('stage')}
                      >
                        Stage
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="w-[100px]">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => handleSort('priority')}
                      >
                        Priority
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="w-[160px]">Service Line</TableHead>
                    <TableHead className="w-[130px]">Client</TableHead>
                    <TableHead className="w-[120px]">Owner</TableHead>
                    <TableHead className="w-[100px]">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => handleSort('updatedAt')}
                      >
                        Updated
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {issues.map((issue) => (
                    <TableRow key={issue.id} className="cursor-pointer hover:bg-gray-50">
                      <TableCell>
                        <Link href={`/issues/${issue.id}`} className="hover:underline">
                          <Badge variant="outline" className="font-mono">
                            {issue.issueNumber}
                          </Badge>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link href={`/issues/${issue.id}`} className="block">
                          <p className="font-medium text-gray-900 truncate max-w-[300px]">
                            {issue.title}
                          </p>
                          {issue.practiceArea && (
                            <p className="text-xs text-gray-500 mt-0.5">
                              {issue.practiceArea}
                              {issue.financialExposure && issue.financialExposure > 0 && (
                                <span className="ml-2 text-emerald-600">
                                  ${(issue.financialExposure / 1000).toFixed(0)}K
                                </span>
                              )}
                            </p>
                          )}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Badge className={STAGE_COLORS[issue.stage]}>
                          <span className="text-[10px] opacity-70 mr-1">{STAGE_NUMBER[issue.stage]}/7</span>
                          {STAGE_CONFIG[issue.stage].name}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={PRIORITY_COLORS[issue.priority]}>
                          {issue.priority.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-700 truncate block max-w-[160px]">
                          {issue.practiceArea || '—'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-700 truncate block max-w-[130px]">
                          {issue.clientName || '—'}
                        </span>
                      </TableCell>
                      <TableCell>
                        {issue.owner ? (
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-full bg-blue-100 flex items-center justify-center text-xs font-medium text-blue-600">
                              {issue.owner.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                            </div>
                            <span className="text-sm text-gray-700 truncate max-w-[80px]">
                              {issue.owner.name.split(' ')[0]}
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-500">
                          {formatDistanceToNow(new Date(issue.updatedAt), { addSuffix: true })}
                        </span>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                              <Link href={`/issues/${issue.id}`}>
                                <Eye className="h-4 w-4 mr-2" />
                                View Details
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link href={`/issues/${issue.id}/edit`}>
                                <Edit className="h-4 w-4 mr-2" />
                                Edit Issue
                              </Link>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {!isLoading && !error && issues.length > 0 && (
            <div className="flex items-center justify-between px-4 py-4 border-t">
              <p className="text-sm text-gray-600">
                Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, totalCount)} of {totalCount} issues
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum: number
                    if (totalPages <= 5) {
                      pageNum = i + 1
                    } else if (page <= 3) {
                      pageNum = i + 1
                    } else if (page >= totalPages - 2) {
                      pageNum = totalPages - 4 + i
                    } else {
                      pageNum = page - 2 + i
                    }
                    return (
                      <Button
                        key={pageNum}
                        variant={page === pageNum ? 'default' : 'outline'}
                        size="sm"
                        className="w-8"
                        onClick={() => setPage(pageNum)}
                      >
                        {pageNum}
                      </Button>
                    )
                  })}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function IssuesPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-64 mt-2" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 flex-1" />
            <Skeleton className="h-10 w-[150px]" />
            <Skeleton className="h-10 w-[150px]" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0">
          <IssuesTableSkeleton />
        </CardContent>
      </Card>
    </div>
  )
}

function IssuesTableSkeleton() {
  return (
    <div className="p-4 space-y-4">
      {[...Array(10)].map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-6 flex-1" />
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-6 w-16" />
        </div>
      ))}
    </div>
  )
}

export default function IssuesPage() {
  return (
    <Suspense fallback={<IssuesTableSkeleton />}>
      <IssuesPageContent />
    </Suspense>
  )
}
