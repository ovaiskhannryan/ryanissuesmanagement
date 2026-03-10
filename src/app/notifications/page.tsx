'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Bell,
  Check,
  CheckCheck,
  RefreshCw,
  AlertTriangle,
  FileText,
  Clock,
  Filter,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Archive,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDistanceToNow, format } from 'date-fns'

interface Notification {
  id: string
  type: string
  title: string
  message: string
  priority: string
  isRead: boolean
  createdAt: string
  issue?: {
    id: string
    issueNumber: string
    title: string
  } | null
}

const notificationTypeLabels: Record<string, string> = {
  ISSUE_ASSIGNED: 'Issue Assigned',
  STAGE_CHANGED: 'Stage Changed',
  COMMENT_ADDED: 'New Comment',
  APPROVAL_NEEDED: 'Approval Needed',
  APPROVAL_GRANTED: 'Approval Granted',
  APPROVAL_REJECTED: 'Approval Rejected',
  SLA_WARNING: 'SLA Warning',
  TASK_COMPLETED: 'Task Completed',
  MENTION: 'Mentioned',
}

const priorityConfig: Record<string, { color: string; icon: typeof Bell }> = {
  LOW: { color: 'bg-gray-100 text-gray-600', icon: Bell },
  NORMAL: { color: 'bg-blue-100 text-blue-600', icon: Bell },
  URGENT: { color: 'bg-red-100 text-red-600', icon: AlertTriangle },
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [readFilter, setReadFilter] = useState<string>('')

  useEffect(() => {
    fetchNotifications()
  }, [page, typeFilter, readFilter])

  const fetchNotifications = async () => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
      })
      if (typeFilter) params.append('type', typeFilter)
      if (readFilter) params.append('isRead', readFilter)

      const res = await fetch(`/api/notifications?${params}`)
      if (res.ok) {
        const data = await res.json()
        setNotifications(data.notifications || [])
        setTotalPages(data.totalPages || 1)
      }
    } catch (error) {
      console.error('Error fetching notifications:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const markAsRead = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead: true }),
      })
      if (res.ok) {
        setNotifications(prev =>
          prev.map(n => (n.id === id ? { ...n, isRead: true } : n))
        )
      }
    } catch (error) {
      console.error('Error marking notification as read:', error)
    }
  }

  const markAllAsRead = async () => {
    try {
      const res = await fetch('/api/notifications/mark-all-read', {
        method: 'PATCH',
      })
      if (res.ok) {
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      }
    } catch (error) {
      console.error('Error marking all notifications as read:', error)
    }
  }

  const getNotificationIcon = (type: string, priority: string) => {
    if (priority === 'URGENT') {
      return <AlertTriangle className="h-5 w-5 text-red-500" />
    }
    switch (type) {
      case 'APPROVAL_NEEDED':
      case 'APPROVAL_GRANTED':
      case 'APPROVAL_REJECTED':
        return <Check className="h-5 w-5 text-blue-500" />
      case 'SLA_WARNING':
        return <Clock className="h-5 w-5 text-orange-500" />
      case 'COMMENT_ADDED':
      case 'MENTION':
        return <FileText className="h-5 w-5 text-purple-500" />
      default:
        return <Bell className="h-5 w-5 text-gray-500" />
    }
  }

  const getNotificationBgColor = (type: string, priority: string, isRead: boolean) => {
    if (!isRead) {
      if (priority === 'URGENT') return 'bg-red-50 border-l-4 border-red-500'
      return 'bg-blue-50 border-l-4 border-blue-500'
    }
    return 'bg-white border-l-4 border-transparent'
  }

  const unreadCount = notifications.filter(n => !n.isRead).length

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bell className="h-6 w-6 text-gray-700" />
              <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
              {unreadCount > 0 && (
                <Badge className="bg-blue-600">{unreadCount} unread</Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchNotifications}
                disabled={isLoading}
              >
                <RefreshCw className={cn('h-4 w-4 mr-2', isLoading && 'animate-spin')} />
                Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
              >
                <CheckCheck className="h-4 w-4 mr-2" />
                Mark all read
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">
        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <Filter className="h-4 w-4 text-gray-400" />
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {Object.entries(notificationTypeLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={readFilter} onValueChange={setReadFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="false">Unread</SelectItem>
                  <SelectItem value="true">Read</SelectItem>
                </SelectContent>
              </Select>
              {(typeFilter || readFilter) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTypeFilter('')
                    setReadFilter('')
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Notifications List */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="text-center py-12">
                <Bell className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-gray-900 mb-1">No notifications</h3>
                <p className="text-gray-500">
                  You&apos;re all caught up! New notifications will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {notifications.map(notification => (
                  <div
                    key={notification.id}
                    className={cn(
                      'p-4 transition-colors hover:bg-gray-50',
                      getNotificationBgColor(
                        notification.type,
                        notification.priority,
                        notification.isRead
                      )
                    )}
                  >
                    <div className="flex items-start gap-4">
                      <div className={cn(
                        'p-2 rounded-lg',
                        notification.priority === 'URGENT'
                          ? 'bg-red-100'
                          : 'bg-gray-100'
                      )}>
                        {getNotificationIcon(notification.type, notification.priority)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-gray-900">
                            {notification.title}
                          </span>
                          {!notification.isRead && (
                            <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-600">
                              New
                            </Badge>
                          )}
                          {notification.priority === 'URGENT' && (
                            <Badge className="text-xs bg-red-100 text-red-600">
                              Urgent
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 mb-2">
                          {notification.message}
                        </p>
                        <div className="flex items-center gap-4 text-xs text-gray-500">
                          <span>
                            {formatDistanceToNow(new Date(notification.createdAt), {
                              addSuffix: true,
                            })}
                          </span>
                          <span>•</span>
                          <span className="text-gray-400">
                            {format(new Date(notification.createdAt), 'MMM d, yyyy h:mm a')}
                          </span>
                          {notification.issue && (
                            <>
                              <span>•</span>
                              <Link
                                href={`/issues/${notification.issue.id}`}
                                className="text-blue-600 hover:underline"
                              >
                                {notification.issue.issueNumber}
                              </Link>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!notification.isRead && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => markAsRead(notification.id)}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                        )}
                        {notification.issue && (
                          <Link href={`/issues/${notification.issue.id}`}>
                            <Button variant="ghost" size="sm">
                              View
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-gray-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
