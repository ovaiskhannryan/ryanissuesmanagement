'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Settings,
  User,
  Bell,
  Shield,
  Palette,
  Globe,
  Mail,
  Clock,
  Save,
  CheckCircle2,
  AlertTriangle,
  Briefcase,
  Users,
  Workflow,
  Key,
  Database,
  Plus,
  Pencil,
  Download,
  Search,
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  Eye,
  Loader2,
  Trash2,
  Sparkles,
  Tag,
} from 'lucide-react'
import { useUser } from '@/components/providers/UserProvider'
import { getDisplayRole, ROLE_DISPLAY_NAMES, PRACTICE_AREAS, ROOT_CAUSE_CATEGORIES, PRIORITY_LABELS, SLA_THRESHOLDS, OFFICES, EXPERTISE_TAG_CATEGORIES, EXPERTISE_TAG_COLORS, getExpertiseTagCategory } from '@/lib/constants'
import { cn } from '@/lib/utils'

// Types
interface SystemUser {
  id: string
  name: string
  email: string
  role: string
  department: string | null
  practiceArea: string | null
  office: string | null
  createdAt: string
}

interface AuditLogEntry {
  id: string
  action: string
  entityType: string
  entityId: string | null
  details: string | null
  createdAt: string
  actor: { id: string; name: string; email: string } | null
  issue: { id: string; issueNumber: string; title: string } | null
}

const ROLES = [
  'REPORTER',
  'QA_BP',
  'QA_VP',
  'PRACTICE_LEAD',
  'LEGAL',
  'AR_FINANCE',
  'ISSUES_MANAGEMENT',
  'LEADERSHIP',
  'ADMIN',
] as const

export default function SettingsPage() {
  const { currentUser } = useUser()
  const [saved, setSaved] = useState(false)
  const [activeTab, setActiveTab] = useState('profile')

  // User Directory state
  const [users, setUsers] = useState<SystemUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [showUserDirectory, setShowUserDirectory] = useState(false)
  const [showCreateUser, setShowCreateUser] = useState(false)
  const [showEditUser, setShowEditUser] = useState(false)
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null)
  const [userFormData, setUserFormData] = useState({
    name: '',
    email: '',
    role: 'REPORTER' as string,
    department: '',
    practiceArea: '',
    office: '',
  })
  const [userFormError, setUserFormError] = useState('')
  const [userFormLoading, setUserFormLoading] = useState(false)

  // Audit Log state
  const [showAuditLog, setShowAuditLog] = useState(false)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditPage, setAuditPage] = useState(1)
  const [auditTotalPages, setAuditTotalPages] = useState(1)
  const [auditFilter, setAuditFilter] = useState({ action: '', userId: '' })
  const [availableActions, setAvailableActions] = useState<string[]>([])

  // Config viewers state
  const [showStageTransitions, setShowStageTransitions] = useState(false)
  const [showApprovalRequirements, setShowApprovalRequirements] = useState(false)
  const [showSlaThresholds, setShowSlaThresholds] = useState(false)
  const [showRolePermissions, setShowRolePermissions] = useState(false)
  const [showPracticeAreas, setShowPracticeAreas] = useState(false)
  const [showRootCauses, setShowRootCauses] = useState(false)
  const [showAiConfig, setShowAiConfig] = useState(false)
  const [showEmailTemplates, setShowEmailTemplates] = useState(false)

  // Editable config state
  const [editablePracticeAreas, setEditablePracticeAreas] = useState<string[]>([...PRACTICE_AREAS])
  const [editableRootCauses, setEditableRootCauses] = useState<string[]>([...ROOT_CAUSE_CATEGORIES])
  const [editableSlaThresholds, setEditableSlaThresholds] = useState<Record<string, number>>({ ...SLA_THRESHOLDS })
  const [editableAiConfig, setEditableAiConfig] = useState({
    triage: true,
    riskScoring: true,
    commentSuggestions: true,
    patternDetection: true,
  })
  const [newPracticeArea, setNewPracticeArea] = useState('')
  const [newRootCause, setNewRootCause] = useState('')
  const [configSaving, setConfigSaving] = useState(false)
  const [configError, setConfigError] = useState('')

  // Expertise Tags state (QA_BP only)
  const [expertiseTags, setExpertiseTags] = useState<string[]>([])
  const [expertiseLoading, setExpertiseLoading] = useState(false)
  const [newCustomTag, setNewCustomTag] = useState('')
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    'Service Lines': true,
    'Issue Specializations': false,
    'Technical Skills': false,
    Industries: false,
  })
  const [expertiseSaving, setExpertiseSaving] = useState(false)

  // Save practice areas to config
  const savePracticeAreas = async () => {
    setConfigSaving(true)
    setConfigError('')
    try {
      const res = await fetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'practice_areas',
          value: editablePracticeAreas,
          category: 'general',
        }),
      })
      if (!res.ok) throw new Error('Failed to save')
      setShowPracticeAreas(false)
    } catch {
      setConfigError('Failed to save practice areas')
    } finally {
      setConfigSaving(false)
    }
  }

  // Save root causes to config
  const saveRootCauses = async () => {
    setConfigSaving(true)
    setConfigError('')
    try {
      const res = await fetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'root_cause_categories',
          value: editableRootCauses,
          category: 'workflow',
        }),
      })
      if (!res.ok) throw new Error('Failed to save')
      setShowRootCauses(false)
    } catch {
      setConfigError('Failed to save root cause categories')
    } finally {
      setConfigSaving(false)
    }
  }

  // Save SLA thresholds to config
  const saveSlaThresholds = async () => {
    setConfigSaving(true)
    setConfigError('')
    try {
      const res = await fetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'sla_thresholds',
          value: editableSlaThresholds,
          category: 'workflow',
        }),
      })
      if (!res.ok) throw new Error('Failed to save')
      setShowSlaThresholds(false)
    } catch {
      setConfigError('Failed to save SLA thresholds')
    } finally {
      setConfigSaving(false)
    }
  }

  // Save AI config
  const saveAiConfig = async () => {
    setConfigSaving(true)
    setConfigError('')
    try {
      const res = await fetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'ai_enabled',
          value: editableAiConfig,
          category: 'ai',
        }),
      })
      if (!res.ok) throw new Error('Failed to save')
      setShowAiConfig(false)
    } catch {
      setConfigError('Failed to save AI configuration')
    } finally {
      setConfigSaving(false)
    }
  }

  // Fetch users
  const fetchUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      const res = await fetch('/api/users?limit=100')
      if (res.ok) {
        const data = await res.json()
        setUsers(data.users)
      }
    } catch (error) {
      console.error('Failed to fetch users:', error)
    } finally {
      setUsersLoading(false)
    }
  }, [])

  // Fetch audit logs
  const fetchAuditLogs = useCallback(async () => {
    setAuditLoading(true)
    try {
      const params = new URLSearchParams({
        page: auditPage.toString(),
        limit: '20',
      })
      if (auditFilter.action) params.set('action', auditFilter.action)
      if (auditFilter.userId) params.set('userId', auditFilter.userId)

      const res = await fetch(`/api/audit-log?${params}`)
      if (res.ok) {
        const data = await res.json()
        setAuditLogs(data.logs)
        setAuditTotalPages(data.totalPages)
        setAvailableActions(data.availableActions)
      }
    } catch (error) {
      console.error('Failed to fetch audit logs:', error)
    } finally {
      setAuditLoading(false)
    }
  }, [auditPage, auditFilter])

  // Effects
  useEffect(() => {
    if (showUserDirectory) {
      fetchUsers()
    }
  }, [showUserDirectory, fetchUsers])

  useEffect(() => {
    if (showAuditLog) {
      fetchAuditLogs()
    }
  }, [showAuditLog, fetchAuditLogs])

  // Create user handler
  const handleCreateUser = async () => {
    setUserFormError('')
    setUserFormLoading(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: userFormData.name,
          email: userFormData.email,
          role: userFormData.role,
          department: userFormData.department || undefined,
          practiceArea: userFormData.practiceArea || undefined,
          office: userFormData.office || undefined,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create user')
      }

      setShowCreateUser(false)
      setUserFormData({ name: '', email: '', role: 'REPORTER', department: '', practiceArea: '', office: '' })
      fetchUsers()
    } catch (error) {
      setUserFormError(error instanceof Error ? error.message : 'Failed to create user')
    } finally {
      setUserFormLoading(false)
    }
  }

  // Update user handler
  const handleUpdateUser = async () => {
    if (!editingUser) return
    setUserFormError('')
    setUserFormLoading(true)
    try {
      const res = await fetch(`/api/users/${editingUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: userFormData.name,
          email: userFormData.email,
          role: userFormData.role,
          department: userFormData.department || null,
          practiceArea: userFormData.practiceArea || null,
          office: userFormData.office || null,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to update user')
      }

      setShowEditUser(false)
      setEditingUser(null)
      setUserFormData({ name: '', email: '', role: 'REPORTER', department: '', practiceArea: '', office: '' })
      fetchUsers()
    } catch (error) {
      setUserFormError(error instanceof Error ? error.message : 'Failed to update user')
    } finally {
      setUserFormLoading(false)
    }
  }

  // Open edit user modal
  const openEditUser = (user: SystemUser) => {
    setEditingUser(user)
    setUserFormData({
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department || '',
      practiceArea: user.practiceArea || '',
      office: user.office || '',
    })
    setUserFormError('')
    setShowEditUser(true)
  }

  // Export issues to CSV
  const handleExportIssues = async () => {
    try {
      const res = await fetch('/api/issues?limit=1000')
      if (!res.ok) throw new Error('Failed to fetch issues')
      const data = await res.json()

      const headers = ['Issue Number', 'Title', 'Stage', 'Priority', 'Status', 'Practice Area', 'Created At', 'Reporter']
      const rows = data.issues.map((issue: {
        issueNumber: string
        title: string
        stage: string
        priority: string
        status: string
        practiceArea: string | null
        createdAt: string
        reporter: { name: string } | null
      }) => [
        issue.issueNumber,
        `"${issue.title.replace(/"/g, '""')}"`,
        issue.stage,
        issue.priority,
        issue.status,
        issue.practiceArea || '',
        new Date(issue.createdAt).toLocaleDateString(),
        issue.reporter?.name || '',
      ])

      const csv = [headers.join(','), ...rows.map((row: string[]) => row.join(','))].join('\n')
      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `issues-export-${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Export failed:', error)
      alert('Failed to export issues')
    }
  }

  // Profile settings state
  const [profile, setProfile] = useState({
    name: currentUser?.name || '',
    email: currentUser?.email || '',
    phone: '(555) 123-4567',
    department: 'Quality Assurance',
    office: 'Chicago',
  })

  // Notification settings state
  const [notifications, setNotifications] = useState({
    emailEnabled: true,
    pushEnabled: true,
    digestFrequency: 'daily',
    newIssueAssigned: true,
    approvalRequired: true,
    stageChanges: true,
    commentAdded: true,
    dueDateReminders: true,
    weeklyReport: true,
    escalations: true,
    teamActivity: false,
  })

  // Display settings state
  const [display, setDisplay] = useState({
    theme: 'light',
    compactMode: false,
    defaultView: 'list',
    itemsPerPage: '25',
    dateFormat: 'MM/DD/YYYY',
    timezone: 'America/Chicago',
  })

  // Settings loading state
  const [settingsLoading, setSettingsLoading] = useState(true)
  const [saveError, setSaveError] = useState('')

  // Load user settings on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const res = await fetch('/api/user-settings')
        if (res.ok) {
          const data = await res.json()
          setNotifications({
            emailEnabled: data.emailEnabled,
            pushEnabled: data.pushEnabled,
            digestFrequency: data.digestFrequency,
            newIssueAssigned: data.newIssueAssigned,
            approvalRequired: data.approvalRequired,
            stageChanges: data.stageChanges,
            commentAdded: data.commentAdded,
            dueDateReminders: data.dueDateReminders,
            weeklyReport: data.weeklyReport,
            escalations: data.escalations,
            teamActivity: data.teamActivity,
          })
          setDisplay({
            theme: data.theme,
            compactMode: data.compactMode,
            defaultView: data.defaultView,
            itemsPerPage: String(data.itemsPerPage),
            dateFormat: data.dateFormat,
            timezone: data.timezone,
          })
        }
      } catch (error) {
        console.error('Failed to load settings:', error)
      } finally {
        setSettingsLoading(false)
      }
    }
    loadSettings()
  }, [])

  // Load expertise tags for QA_BP users
  useEffect(() => {
    const loadExpertiseTags = async () => {
      if (!currentUser?.id || currentUser?.role !== 'QA_BP') return
      setExpertiseLoading(true)
      try {
        const res = await fetch(`/api/users/${currentUser.id}`)
        if (res.ok) {
          const data = await res.json()
          setExpertiseTags(data.expertiseTags || [])
        }
      } catch (error) {
        console.error('Failed to load expertise tags:', error)
      } finally {
        setExpertiseLoading(false)
      }
    }
    loadExpertiseTags()
  }, [currentUser?.id, currentUser?.role])

  // Check if user is admin
  const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'ISSUES_MANAGEMENT'
  const isQaBp = currentUser?.role === 'QA_BP'

  // Toggle expertise tag selection
  const toggleExpertiseTag = (tag: string) => {
    setExpertiseTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    )
  }

  // Add custom expertise tag
  const addCustomTag = () => {
    const trimmed = newCustomTag.trim()
    if (trimmed && !expertiseTags.includes(trimmed)) {
      setExpertiseTags((prev) => [...prev, trimmed])
      setNewCustomTag('')
    }
  }

  // Save expertise tags
  const saveExpertiseTags = async () => {
    if (!currentUser?.id) return
    setExpertiseSaving(true)
    try {
      const res = await fetch(`/api/users/${currentUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expertiseTags }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to save')
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (error) {
      console.error('Failed to save expertise tags:', error)
      setSaveError(error instanceof Error ? error.message : 'Failed to save expertise tags')
    } finally {
      setExpertiseSaving(false)
    }
  }

  const handleSave = async () => {
    setSaveError('')
    try {
      const res = await fetch('/api/user-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...notifications,
          ...display,
          itemsPerPage: parseInt(display.itemsPerPage, 10),
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to save settings')
      }

      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Failed to save settings')
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-gray-600 mt-1">
            Configure your preferences and system settings
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saveError && (
            <span className="text-sm text-red-600">{saveError}</span>
          )}
          <Button onClick={handleSave} className="gap-2" disabled={settingsLoading}>
            {saved ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Changes
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Current User Info */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-[#2563EB] flex items-center justify-center text-white text-xl font-bold">
              {currentUser?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'U'}
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold">{currentUser?.name || 'Loading...'}</h2>
              <p className="text-gray-600">{currentUser?.email}</p>
              <Badge className="mt-1 bg-blue-100 text-blue-700">
                {getDisplayRole(currentUser?.role)}
              </Badge>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500">Last Login</p>
              <p className="font-medium">Today at 9:30 AM</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Settings Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="profile" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">Profile</span>
          </TabsTrigger>
          <TabsTrigger value="notifications" className="flex items-center gap-2">
            <Bell className="h-4 w-4" />
            <span className="hidden sm:inline">Notifications</span>
          </TabsTrigger>
          <TabsTrigger value="display" className="flex items-center gap-2">
            <Palette className="h-4 w-4" />
            <span className="hidden sm:inline">Display</span>
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="admin" className="flex items-center gap-2">
              <Shield className="h-4 w-4" />
              <span className="hidden sm:inline">Admin</span>
            </TabsTrigger>
          )}
        </TabsList>

        {/* Profile Tab */}
        <TabsContent value="profile" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Personal Information
              </CardTitle>
              <CardDescription>Update your profile details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    value={profile.phone}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="department">Department</Label>
                  <Input
                    id="department"
                    value={profile.department}
                    onChange={(e) => setProfile({ ...profile, department: e.target.value })}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5" />
                Work Information
              </CardTitle>
              <CardDescription>Your organizational details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="office">Office Location</Label>
                  <Select value={profile.office} onValueChange={(value) => setProfile({ ...profile, office: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select office" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Chicago">Chicago</SelectItem>
                      <SelectItem value="New York">New York</SelectItem>
                      <SelectItem value="Los Angeles">Los Angeles</SelectItem>
                      <SelectItem value="Houston">Houston</SelectItem>
                      <SelectItem value="Remote">Remote</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <div className="flex items-center h-10 px-3 bg-gray-50 border rounded-md">
                    <span className="text-gray-600">{getDisplayRole(currentUser?.role)}</span>
                  </div>
                  <p className="text-xs text-gray-500">Contact admin to change your role</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Expertise Tags - QA_BP only */}
          {isQaBp && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-amber-500" />
                      Areas of Expertise
                    </CardTitle>
                    <CardDescription>
                      Select your areas of expertise for AI-powered issue assignment
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-sm">
                      {expertiseTags.length} tags selected
                    </Badge>
                    <Button
                      size="sm"
                      onClick={saveExpertiseTags}
                      disabled={expertiseSaving}
                    >
                      {expertiseSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Save className="h-4 w-4 mr-1" />
                          Save Tags
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {expertiseLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                  </div>
                ) : (
                  <>
                    {/* Selected Tags Display */}
                    {expertiseTags.length > 0 && (
                      <div className="space-y-2">
                        <Label className="text-sm text-gray-600">Your Current Tags</Label>
                        <div className="flex flex-wrap gap-2">
                          {expertiseTags.map((tag) => {
                            const category = getExpertiseTagCategory(tag)
                            const colors = EXPERTISE_TAG_COLORS[category]
                            return (
                              <Badge
                                key={tag}
                                className={cn(
                                  'cursor-pointer hover:opacity-80 transition-opacity',
                                  colors.bg,
                                  colors.text,
                                  `border ${colors.border}`
                                )}
                                onClick={() => toggleExpertiseTag(tag)}
                              >
                                {tag}
                                <X className="h-3 w-3 ml-1" />
                              </Badge>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    <Separator />

                    {/* Tag Categories */}
                    <div className="space-y-3">
                      {(Object.entries(EXPERTISE_TAG_CATEGORIES) as [keyof typeof EXPERTISE_TAG_CATEGORIES, readonly string[]][]).map(
                        ([category, tags]) => {
                          const colors = EXPERTISE_TAG_COLORS[category]
                          const isExpanded = expandedCategories[category]
                          const selectedCount = tags.filter((t) => expertiseTags.includes(t)).length

                          return (
                            <div key={category} className="border rounded-lg">
                              <button
                                type="button"
                                className="w-full flex items-center justify-between p-3 text-left hover:bg-gray-50"
                                onClick={() =>
                                  setExpandedCategories((prev) => ({
                                    ...prev,
                                    [category]: !prev[category],
                                  }))
                                }
                              >
                                <div className="flex items-center gap-2">
                                  <Tag className={cn('h-4 w-4', colors.text)} />
                                  <span className="font-medium">{category}</span>
                                  {selectedCount > 0 && (
                                    <Badge variant="secondary" className="text-xs">
                                      {selectedCount} selected
                                    </Badge>
                                  )}
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 text-gray-400" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-gray-400" />
                                )}
                              </button>
                              {isExpanded && (
                                <div className="px-3 pb-3">
                                  <div className="flex flex-wrap gap-2">
                                    {tags.map((tag) => {
                                      const isSelected = expertiseTags.includes(tag)
                                      return (
                                        <Badge
                                          key={tag}
                                          variant={isSelected ? 'default' : 'outline'}
                                          className={cn(
                                            'cursor-pointer transition-all',
                                            isSelected
                                              ? cn(colors.bg, colors.text, `border ${colors.border}`)
                                              : 'hover:bg-gray-100'
                                          )}
                                          onClick={() => toggleExpertiseTag(tag)}
                                        >
                                          {isSelected && <CheckCircle2 className="h-3 w-3 mr-1" />}
                                          {tag}
                                        </Badge>
                                      )
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        }
                      )}
                    </div>

                    <Separator />

                    {/* Custom Tag Input */}
                    <div className="space-y-2">
                      <Label className="text-sm text-gray-600">Add Custom Tag</Label>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Enter custom expertise..."
                          value={newCustomTag}
                          onChange={(e) => setNewCustomTag(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              addCustomTag()
                            }
                          }}
                        />
                        <Button variant="outline" onClick={addCustomTag} disabled={!newCustomTag.trim()}>
                          <Plus className="h-4 w-4 mr-1" />
                          Add
                        </Button>
                      </div>
                      <p className="text-xs text-gray-500">
                        Press Enter or click Add to create a custom expertise tag
                      </p>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Security
              </CardTitle>
              <CardDescription>Manage your account security</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium">Password</p>
                  <p className="text-sm text-gray-600">Last changed 30 days ago</p>
                </div>
                <Button variant="outline">Change Password</Button>
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium">Two-Factor Authentication</p>
                  <p className="text-sm text-gray-600">Add an extra layer of security</p>
                </div>
                <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">
                  Not Enabled
                </Badge>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications Tab */}
        <TabsContent value="notifications" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                Notification Channels
              </CardTitle>
              <CardDescription>Choose how you want to receive notifications</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Mail className="h-5 w-5 text-gray-500" />
                  <div>
                    <p className="font-medium">Email Notifications</p>
                    <p className="text-sm text-gray-600">Receive notifications via email</p>
                  </div>
                </div>
                <Switch
                  checked={notifications.emailEnabled}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, emailEnabled: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Bell className="h-5 w-5 text-gray-500" />
                  <div>
                    <p className="font-medium">Push Notifications</p>
                    <p className="text-sm text-gray-600">Receive browser push notifications</p>
                  </div>
                </div>
                <Switch
                  checked={notifications.pushEnabled}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, pushEnabled: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Clock className="h-5 w-5 text-gray-500" />
                  <div>
                    <p className="font-medium">Email Digest Frequency</p>
                    <p className="text-sm text-gray-600">How often to receive summary emails</p>
                  </div>
                </div>
                <Select
                  value={notifications.digestFrequency}
                  onValueChange={(value) => setNotifications({ ...notifications, digestFrequency: value })}
                >
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="realtime">Real-time</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="never">Never</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Issue Notifications
              </CardTitle>
              <CardDescription>Configure which issue-related events trigger notifications</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">New Issue Assigned</p>
                  <p className="text-sm text-gray-600">When an issue is assigned to you</p>
                </div>
                <Switch
                  checked={notifications.newIssueAssigned}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, newIssueAssigned: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Approval Required</p>
                  <p className="text-sm text-gray-600">When your approval is needed</p>
                </div>
                <Switch
                  checked={notifications.approvalRequired}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, approvalRequired: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Stage Changes</p>
                  <p className="text-sm text-gray-600">When issues move to a new stage</p>
                </div>
                <Switch
                  checked={notifications.stageChanges}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, stageChanges: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Comment Added</p>
                  <p className="text-sm text-gray-600">When someone comments on your issues</p>
                </div>
                <Switch
                  checked={notifications.commentAdded}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, commentAdded: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Due Date Reminders</p>
                  <p className="text-sm text-gray-600">Reminders before issues are due</p>
                </div>
                <Switch
                  checked={notifications.dueDateReminders}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, dueDateReminders: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Escalations</p>
                  <p className="text-sm text-gray-600">Critical escalation alerts</p>
                </div>
                <Switch
                  checked={notifications.escalations}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, escalations: checked })}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Team & Reports
              </CardTitle>
              <CardDescription>Team activity and report notifications</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Weekly Report</p>
                  <p className="text-sm text-gray-600">Weekly summary of issue activity</p>
                </div>
                <Switch
                  checked={notifications.weeklyReport}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, weeklyReport: checked })}
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Team Activity</p>
                  <p className="text-sm text-gray-600">Updates from your team members</p>
                </div>
                <Switch
                  checked={notifications.teamActivity}
                  onCheckedChange={(checked) => setNotifications({ ...notifications, teamActivity: checked })}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Display Tab */}
        <TabsContent value="display" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-5 w-5" />
                Appearance
              </CardTitle>
              <CardDescription>Customize the look and feel</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Theme</p>
                  <p className="text-sm text-gray-600">Choose your preferred color scheme</p>
                </div>
                <Select value={display.theme} onValueChange={(value) => setDisplay({ ...display, theme: value })}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Compact Mode</p>
                  <p className="text-sm text-gray-600">Reduce spacing for more content</p>
                </div>
                <Switch
                  checked={display.compactMode}
                  onCheckedChange={(checked) => setDisplay({ ...display, compactMode: checked })}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Default Views
              </CardTitle>
              <CardDescription>Set your preferred default options</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Default Issue View</p>
                  <p className="text-sm text-gray-600">How issues are displayed by default</p>
                </div>
                <Select value={display.defaultView} onValueChange={(value) => setDisplay({ ...display, defaultView: value })}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="list">List</SelectItem>
                    <SelectItem value="board">Board</SelectItem>
                    <SelectItem value="calendar">Calendar</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Items Per Page</p>
                  <p className="text-sm text-gray-600">Number of items in lists</p>
                </div>
                <Select value={display.itemsPerPage} onValueChange={(value) => setDisplay({ ...display, itemsPerPage: value })}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-5 w-5" />
                Regional Settings
              </CardTitle>
              <CardDescription>Date, time, and regional preferences</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Date Format</p>
                  <p className="text-sm text-gray-600">How dates are displayed</p>
                </div>
                <Select value={display.dateFormat} onValueChange={(value) => setDisplay({ ...display, dateFormat: value })}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                    <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                    <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Timezone</p>
                  <p className="text-sm text-gray-600">Your local timezone</p>
                </div>
                <Select value={display.timezone} onValueChange={(value) => setDisplay({ ...display, timezone: value })}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
                    <SelectItem value="America/Chicago">Central Time (CT)</SelectItem>
                    <SelectItem value="America/Denver">Mountain Time (MT)</SelectItem>
                    <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Admin Tab */}
        {isAdmin && (
          <TabsContent value="admin" className="space-y-6">
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="pt-6">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />
                  <div>
                    <p className="font-medium text-amber-800">Admin Settings</p>
                    <p className="text-sm text-amber-700">
                      These settings affect all users in the system. Changes are logged for audit purposes.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Workflow className="h-5 w-5" />
                  Workflow Configuration
                </CardTitle>
                <CardDescription>Configure workflow stages and approvals</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Stage Transitions</p>
                    <p className="text-sm text-gray-600">View which stages can transition to others</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowStageTransitions(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Approval Requirements</p>
                    <p className="text-sm text-gray-600">View which stages require approvals</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowApprovalRequirements(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">SLA Thresholds</p>
                    <p className="text-sm text-gray-600">View SLA targets by priority</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowSlaThresholds(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  User Management
                </CardTitle>
                <CardDescription>Manage users and roles</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">User Directory</p>
                    <p className="text-sm text-gray-600">View and manage all users</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowUserDirectory(true)}>
                    <Users className="h-4 w-4 mr-2" />
                    View Users
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Role Permissions</p>
                    <p className="text-sm text-gray-600">View role-based access</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowRolePermissions(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  System Configuration
                </CardTitle>
                <CardDescription>System-wide settings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Practice Areas</p>
                    <p className="text-sm text-gray-600">View practice area list</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowPracticeAreas(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Root Cause Categories</p>
                    <p className="text-sm text-gray-600">View root cause categories</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowRootCauses(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">AI Configuration</p>
                    <p className="text-sm text-gray-600">View AI triage settings</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowAiConfig(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Email Templates</p>
                    <p className="text-sm text-gray-600">View notification templates</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowEmailTemplates(true)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Audit & Compliance
                </CardTitle>
                <CardDescription>View system activity and audit logs</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Activity Log</p>
                    <p className="text-sm text-gray-600">View all system activity</p>
                  </div>
                  <Button variant="outline" onClick={() => setShowAuditLog(true)}>
                    <FileText className="h-4 w-4 mr-2" />
                    View Log
                  </Button>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium">Export Data</p>
                    <p className="text-sm text-gray-600">Export issues to CSV</p>
                  </div>
                  <Button variant="outline" onClick={handleExportIssues}>
                    <Download className="h-4 w-4 mr-2" />
                    Export
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* User Directory Dialog */}
      <Dialog open={showUserDirectory} onOpenChange={setShowUserDirectory}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              User Directory
            </DialogTitle>
            <DialogDescription>View and manage system users</DialogDescription>
          </DialogHeader>

          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-gray-500">{users.length} users</p>
            <Button onClick={() => { setUserFormData({ name: '', email: '', role: 'REPORTER', department: '', practiceArea: '', office: '' }); setUserFormError(''); setShowCreateUser(true); }}>
              <Plus className="h-4 w-4 mr-2" />
              Add User
            </Button>
          </div>

          {usersLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Practice Area</TableHead>
                  <TableHead>Office</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {getDisplayRole(user.role)}
                      </Badge>
                    </TableCell>
                    <TableCell>{user.practiceArea || '-'}</TableCell>
                    <TableCell>{user.office || '-'}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => openEditUser(user)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>

      {/* Create User Dialog */}
      <Dialog open={showCreateUser} onOpenChange={setShowCreateUser}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New User</DialogTitle>
            <DialogDescription>Add a new user to the system</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {userFormError && (
              <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{userFormError}</div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-name">Name *</Label>
                <Input
                  id="new-name"
                  value={userFormData.name}
                  onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-email">Email *</Label>
                <Input
                  id="new-email"
                  type="email"
                  value={userFormData.email}
                  onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                  placeholder="email@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-role">Role *</Label>
              <Select value={userFormData.role} onValueChange={(value) => setUserFormData({ ...userFormData, role: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((role) => (
                    <SelectItem key={role} value={role}>{getDisplayRole(role)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-practiceArea">Practice Area</Label>
                <Select value={userFormData.practiceArea || '__none__'} onValueChange={(value) => setUserFormData({ ...userFormData, practiceArea: value === '__none__' ? '' : value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select practice area" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {PRACTICE_AREAS.map((area) => (
                      <SelectItem key={area} value={area}>{area}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-office">Office</Label>
                <Select value={userFormData.office || '__none__'} onValueChange={(value) => setUserFormData({ ...userFormData, office: value === '__none__' ? '' : value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select office" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {OFFICES.map((office) => (
                      <SelectItem key={office} value={office}>{office}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-department">Department</Label>
              <Input
                id="new-department"
                value={userFormData.department}
                onChange={(e) => setUserFormData({ ...userFormData, department: e.target.value })}
                placeholder="e.g., Quality Assurance"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateUser(false)}>Cancel</Button>
            <Button onClick={handleCreateUser} disabled={userFormLoading || !userFormData.name || !userFormData.email}>
              {userFormLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Create User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={showEditUser} onOpenChange={setShowEditUser}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>Update user information</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {userFormError && (
              <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{userFormError}</div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name *</Label>
                <Input
                  id="edit-name"
                  value={userFormData.name}
                  onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email *</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={userFormData.email}
                  onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-role">Role *</Label>
              <Select value={userFormData.role} onValueChange={(value) => setUserFormData({ ...userFormData, role: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((role) => (
                    <SelectItem key={role} value={role}>{getDisplayRole(role)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-practiceArea">Practice Area</Label>
                <Select value={userFormData.practiceArea || '__none__'} onValueChange={(value) => setUserFormData({ ...userFormData, practiceArea: value === '__none__' ? '' : value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select practice area" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {PRACTICE_AREAS.map((area) => (
                      <SelectItem key={area} value={area}>{area}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-office">Office</Label>
                <Select value={userFormData.office || '__none__'} onValueChange={(value) => setUserFormData({ ...userFormData, office: value === '__none__' ? '' : value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select office" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {OFFICES.map((office) => (
                      <SelectItem key={office} value={office}>{office}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-department">Department</Label>
              <Input
                id="edit-department"
                value={userFormData.department}
                onChange={(e) => setUserFormData({ ...userFormData, department: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditUser(false)}>Cancel</Button>
            <Button onClick={handleUpdateUser} disabled={userFormLoading || !userFormData.name || !userFormData.email}>
              {userFormLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Audit Log Dialog */}
      <Dialog open={showAuditLog} onOpenChange={setShowAuditLog}>
        <DialogContent className="max-w-5xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Activity Log
            </DialogTitle>
            <DialogDescription>System-wide activity and audit trail</DialogDescription>
          </DialogHeader>

          <div className="flex gap-4 mb-4">
            <Select value={auditFilter.action || '__all__'} onValueChange={(value) => { setAuditFilter({ ...auditFilter, action: value === '__all__' ? '' : value }); setAuditPage(1); }}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Filter by action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Actions</SelectItem>
                {availableActions.map((action) => (
                  <SelectItem key={action} value={action}>{action.replace(/_/g, ' ')}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {auditLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                    <TableHead>Issue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-sm">
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>{log.actor?.name || 'System'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {log.action.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {log.entityType}{log.entityId ? ` #${log.entityId.substring(0, 8)}` : ''}
                      </TableCell>
                      <TableCell>
                        {log.issue ? (
                          <a href={`/issues/${log.issue.id}`} className="text-blue-600 hover:underline">
                            {log.issue.issueNumber}
                          </a>
                        ) : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-gray-500">Page {auditPage} of {auditTotalPages}</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={auditPage <= 1} onClick={() => setAuditPage(auditPage - 1)}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" disabled={auditPage >= auditTotalPages} onClick={() => setAuditPage(auditPage + 1)}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Stage Transitions Dialog (Read-only) */}
      <Dialog open={showStageTransitions} onOpenChange={setShowStageTransitions}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Stage Transitions</DialogTitle>
            <DialogDescription>Workflow stage transition rules</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {[
              { from: 'INTAKE', to: 'TRIAGE', desc: 'Initial submission to triage' },
              { from: 'TRIAGE', to: 'ANALYZE', desc: 'After triage approval by QA VP' },
              { from: 'ANALYZE', to: 'REMEDIATE', desc: 'After RCA and evidence complete' },
              { from: 'REMEDIATE', to: 'SUSTAIN', desc: 'After remediation plan approved' },
              { from: 'SUSTAIN', to: 'CLOSURE', desc: 'After sustainability tests pass' },
              { from: 'CLOSURE', to: 'COMPLETE', desc: 'After final Leadership approval' },
            ].map((t) => (
              <div key={t.from} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                <Badge>{t.from}</Badge>
                <span className="text-gray-400">→</span>
                <Badge variant="outline">{t.to}</Badge>
                <span className="text-sm text-gray-600 ml-auto">{t.desc}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-4 italic">
            Stage transitions are managed by system configuration. Contact your administrator to request changes.
          </p>
        </DialogContent>
      </Dialog>

      {/* Approval Requirements Dialog */}
      <Dialog open={showApprovalRequirements} onOpenChange={setShowApprovalRequirements}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Approval Requirements</DialogTitle>
            <DialogDescription>Stage gate approvals required</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {[
              { stage: 'TRIAGE', approvers: ['QA_VP'], desc: 'QA VP approves triage decisions' },
              { stage: 'ANALYZE', approvers: ['QA_VP', 'PRACTICE_LEAD'], desc: 'Multi-role RCA approval' },
              { stage: 'REMEDIATE', approvers: ['LEGAL', 'AR_FINANCE', 'PRACTICE_LEAD'], desc: 'Remediation plan sign-off' },
              { stage: 'SUSTAIN', approvers: ['QA_VP'], desc: 'Sustainability test approval' },
              { stage: 'CLOSURE', approvers: ['LEADERSHIP', 'QA_VP'], desc: 'Final closure approval' },
            ].map((a) => (
              <div key={a.stage} className="p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <Badge>{a.stage}</Badge>
                  <span className="text-sm text-gray-600">{a.desc}</span>
                </div>
                <div className="flex gap-2">
                  {a.approvers.map((role) => (
                    <Badge key={role} variant="outline" className="text-xs">{getDisplayRole(role)}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-4 italic">
            Approval requirements are managed by system configuration. Contact your administrator to request changes.
          </p>
        </DialogContent>
      </Dialog>

      {/* SLA Thresholds Dialog - Editable */}
      <Dialog open={showSlaThresholds} onOpenChange={setShowSlaThresholds}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>SLA Thresholds</DialogTitle>
            <DialogDescription>Configure resolution target days by priority</DialogDescription>
          </DialogHeader>
          {configError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{configError}</div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Priority</TableHead>
                <TableHead>Target (Days)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.entries(editableSlaThresholds).map(([priority, days]) => (
                <TableRow key={priority}>
                  <TableCell>
                    <Badge className={priority === 'CRITICAL' ? 'bg-red-100 text-red-700' : priority === 'HIGH' ? 'bg-orange-100 text-orange-700' : priority === 'MEDIUM' ? 'bg-yellow-100 text-yellow-700' : priority === 'VERY_HIGH' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'}>
                      {PRIORITY_LABELS[priority as keyof typeof PRIORITY_LABELS] || priority}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      max={90}
                      className="w-20"
                      value={days}
                      onChange={(e) => setEditableSlaThresholds({
                        ...editableSlaThresholds,
                        [priority]: parseInt(e.target.value, 10) || 1,
                      })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSlaThresholds(false)}>Cancel</Button>
            <Button onClick={saveSlaThresholds} disabled={configSaving}>
              {configSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Role Permissions Dialog */}
      <Dialog open={showRolePermissions} onOpenChange={setShowRolePermissions}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Role Permissions</DialogTitle>
            <DialogDescription>Access permissions by role</DialogDescription>
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Role</TableHead>
                <TableHead>Dashboard</TableHead>
                <TableHead>Issues</TableHead>
                <TableHead>Approvals</TableHead>
                <TableHead>Reports</TableHead>
                <TableHead>Settings</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ROLES.map((role) => {
                const isAdmin = role === 'ADMIN' || role === 'ISSUES_MANAGEMENT'
                const hasApprovals = ['QA_VP', 'PRACTICE_LEAD', 'LEGAL', 'AR_FINANCE', 'LEADERSHIP', 'ADMIN', 'ISSUES_MANAGEMENT'].includes(role)
                const hasReports = ['QA_VP', 'LEADERSHIP', 'ADMIN', 'ISSUES_MANAGEMENT'].includes(role)
                return (
                  <TableRow key={role}>
                    <TableCell><Badge variant="outline">{getDisplayRole(role)}</Badge></TableCell>
                    <TableCell><CheckCircle2 className="h-4 w-4 text-green-600" /></TableCell>
                    <TableCell><CheckCircle2 className="h-4 w-4 text-green-600" /></TableCell>
                    <TableCell>{hasApprovals ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <X className="h-4 w-4 text-gray-300" />}</TableCell>
                    <TableCell>{hasReports ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <X className="h-4 w-4 text-gray-300" />}</TableCell>
                    <TableCell>{isAdmin ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <X className="h-4 w-4 text-gray-300" />}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <p className="text-xs text-gray-500 mt-4 italic">
            Role permissions are managed by system configuration.
          </p>
        </DialogContent>
      </Dialog>

      {/* Practice Areas Dialog - Editable */}
      <Dialog open={showPracticeAreas} onOpenChange={setShowPracticeAreas}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Practice Areas</DialogTitle>
            <DialogDescription>Manage practice areas for issue classification</DialogDescription>
          </DialogHeader>
          {configError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{configError}</div>
          )}
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {editablePracticeAreas.map((area, idx) => (
              <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                <span>{area}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditablePracticeAreas(editablePracticeAreas.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-4">
            <Input
              placeholder="New practice area..."
              value={newPracticeArea}
              onChange={(e) => setNewPracticeArea(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newPracticeArea.trim()) {
                  setEditablePracticeAreas([...editablePracticeAreas, newPracticeArea.trim()])
                  setNewPracticeArea('')
                }
              }}
            />
            <Button
              variant="outline"
              onClick={() => {
                if (newPracticeArea.trim()) {
                  setEditablePracticeAreas([...editablePracticeAreas, newPracticeArea.trim()])
                  setNewPracticeArea('')
                }
              }}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPracticeAreas(false)}>Cancel</Button>
            <Button onClick={savePracticeAreas} disabled={configSaving}>
              {configSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Root Cause Categories Dialog - Editable */}
      <Dialog open={showRootCauses} onOpenChange={setShowRootCauses}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Root Cause Categories</DialogTitle>
            <DialogDescription>Manage root cause categories for RCA analysis</DialogDescription>
          </DialogHeader>
          {configError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{configError}</div>
          )}
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {editableRootCauses.map((cat, idx) => (
              <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                <span>{cat}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditableRootCauses(editableRootCauses.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-4">
            <Input
              placeholder="New root cause category..."
              value={newRootCause}
              onChange={(e) => setNewRootCause(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newRootCause.trim()) {
                  setEditableRootCauses([...editableRootCauses, newRootCause.trim()])
                  setNewRootCause('')
                }
              }}
            />
            <Button
              variant="outline"
              onClick={() => {
                if (newRootCause.trim()) {
                  setEditableRootCauses([...editableRootCauses, newRootCause.trim()])
                  setNewRootCause('')
                }
              }}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRootCauses(false)}>Cancel</Button>
            <Button onClick={saveRootCauses} disabled={configSaving}>
              {configSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI Configuration Dialog - Editable */}
      <Dialog open={showAiConfig} onOpenChange={setShowAiConfig}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>AI Configuration</DialogTitle>
            <DialogDescription>Configure AI-powered features</DialogDescription>
          </DialogHeader>
          {configError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{configError}</div>
          )}
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium">Triage AI</p>
                <p className="text-sm text-gray-600">Automatically suggests priority and category</p>
              </div>
              <Switch
                checked={editableAiConfig.triage}
                onCheckedChange={(checked) => setEditableAiConfig({ ...editableAiConfig, triage: checked })}
              />
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium">Risk Scoring</p>
                <p className="text-sm text-gray-600">AI-powered risk assessment for issues</p>
              </div>
              <Switch
                checked={editableAiConfig.riskScoring}
                onCheckedChange={(checked) => setEditableAiConfig({ ...editableAiConfig, riskScoring: checked })}
              />
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium">Comment Suggestions</p>
                <p className="text-sm text-gray-600">AI suggests responses and next steps</p>
              </div>
              <Switch
                checked={editableAiConfig.commentSuggestions}
                onCheckedChange={(checked) => setEditableAiConfig({ ...editableAiConfig, commentSuggestions: checked })}
              />
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium">Pattern Detection</p>
                <p className="text-sm text-gray-600">Identifies recurring issue patterns</p>
              </div>
              <Switch
                checked={editableAiConfig.patternDetection}
                onCheckedChange={(checked) => setEditableAiConfig({ ...editableAiConfig, patternDetection: checked })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAiConfig(false)}>Cancel</Button>
            <Button onClick={saveAiConfig} disabled={configSaving}>
              {configSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Email Templates Dialog */}
      <Dialog open={showEmailTemplates} onOpenChange={setShowEmailTemplates}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Email Templates</DialogTitle>
            <DialogDescription>Notification email templates</DialogDescription>
          </DialogHeader>
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg mb-4">
            <p className="text-sm text-blue-800">
              <strong>Coming Soon:</strong> Email notifications are currently delivered in-app.
              Email template configuration will be available in a future release.
            </p>
          </div>
          <p className="text-sm font-medium text-gray-700 mb-2">Available notification types:</p>
          <div className="space-y-3">
            {[
              { name: 'Issue Assigned', desc: 'Sent when user is assigned to an issue' },
              { name: 'Approval Required', desc: 'Sent when approval is needed' },
              { name: 'Stage Changed', desc: 'Sent when issue moves to new stage' },
              { name: 'Comment Added', desc: 'Sent when new comment is added' },
              { name: 'Due Date Reminder', desc: 'Sent before SLA breach' },
              { name: 'Escalation Alert', desc: 'Sent when issue is escalated' },
            ].map((t) => (
              <div key={t.name} className="p-3 bg-gray-50 rounded-lg flex items-center justify-between">
                <div>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-sm text-gray-600">{t.desc}</p>
                </div>
                <Badge variant="outline" className="text-xs">In-App Only</Badge>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
