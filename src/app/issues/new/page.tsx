'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@/components/providers/UserProvider'
import { getDisplayRole, PRACTICE_AREAS, OFFICES, DIVISIONS, ISSUE_TYPES, ROOT_CAUSE_CATEGORIES } from '@/lib/constants'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertCircle,
  Send,
  Zap,
  Mic,
  MicOff,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Edit3,
  Save,
  X,
  Bot,
  User,
  Sparkles,
  FileText,
  DollarSign,
  Building,
  Calendar,
  MapPin,
  Briefcase,
  AlertTriangle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface ParsedIntakeData {
  title: string | null
  description: string | null
  clientName: string | null
  practiceArea: string | null
  office: string | null
  division: string | null
  issueType: string | null
  rootCauseCategory: string | null
  financialExposure: number | null
  issueDate: string | null
  discoveryDate: string | null
  suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH' | 'CRITICAL' | null
  suggestedRiskRating: 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH' | null
  confidence: number
  missingFields: string[]
  followUpQuestion: string | null
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

const INITIAL_MESSAGE = `Hello! I'm here to help you report an issue. Just describe what happened in your own words, and I'll extract the relevant details.

For example, you could say:
"We made a calculation error on the ABC Corp property tax filing that resulted in an overpayment of about $50,000. The issue was discovered last week."

Feel free to provide as much or as little detail as you have - I'll ask follow-up questions if needed.`

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low', color: 'bg-green-100 text-green-700' },
  { value: 'MEDIUM', label: 'Medium', color: 'bg-blue-100 text-blue-700' },
  { value: 'HIGH', label: 'High', color: 'bg-orange-100 text-orange-700' },
  { value: 'VERY_HIGH', label: 'Very High', color: 'bg-red-100 text-red-700' },
  { value: 'CRITICAL', label: 'Critical', color: 'bg-purple-100 text-purple-700' },
]

const RISK_OPTIONS = [
  { value: 'LOW', label: 'Low', color: 'bg-green-100 text-green-700' },
  { value: 'MODERATE', label: 'Moderate', color: 'bg-yellow-100 text-yellow-700' },
  { value: 'HIGH', label: 'High', color: 'bg-orange-100 text-orange-700' },
  { value: 'VERY_HIGH', label: 'Very High', color: 'bg-red-100 text-red-700' },
]

export default function NewIssuePage() {
  const router = useRouter()
  const { currentUser, isLoading: userLoading } = useUser()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      role: 'assistant',
      content: INITIAL_MESSAGE,
      timestamp: new Date(),
    },
  ])
  const [inputMessage, setInputMessage] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)

  // Extracted data state
  const [extractedData, setExtractedData] = useState<ParsedIntakeData>({
    title: null,
    description: null,
    clientName: null,
    practiceArea: null,
    office: null,
    division: null,
    issueType: null,
    rootCauseCategory: null,
    financialExposure: null,
    issueDate: null,
    discoveryDate: null,
    suggestedPriority: null,
    suggestedRiskRating: null,
    confidence: 0,
    missingFields: [],
    followUpQuestion: null,
  })

  // Form editing state
  const [isEditing, setIsEditing] = useState(false)
  const [editedData, setEditedData] = useState<ParsedIntakeData>(extractedData)

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Voice input state
  const [isListening, setIsListening] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(false)

  useEffect(() => {
    // Check for speech recognition support
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      setSpeechSupported(true)
    }
  }, [])

  useEffect(() => {
    // Scroll to bottom of messages
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    setEditedData(extractedData)
  }, [extractedData])

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isProcessing) return

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: inputMessage.trim(),
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInputMessage('')
    setIsProcessing(true)

    try {
      // Build conversation history for context
      const conversationHistory = messages.map((msg) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      }))

      const response = await fetch('/api/ai/parse-intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage.content,
          conversationHistory,
        }),
      })

      const result = await response.json()

      if (result.success && result.data) {
        // Merge new data with existing (keep previous values if new ones are null)
        setExtractedData((prev) => ({
          title: result.data.title || prev.title,
          description: result.data.description || prev.description,
          clientName: result.data.clientName || prev.clientName,
          practiceArea: result.data.practiceArea || prev.practiceArea,
          office: result.data.office || prev.office,
          division: result.data.division || prev.division,
          issueType: result.data.issueType || prev.issueType,
          rootCauseCategory: result.data.rootCauseCategory || prev.rootCauseCategory,
          financialExposure: result.data.financialExposure ?? prev.financialExposure,
          issueDate: result.data.issueDate || prev.issueDate,
          discoveryDate: result.data.discoveryDate || prev.discoveryDate,
          suggestedPriority: result.data.suggestedPriority || prev.suggestedPriority,
          suggestedRiskRating: result.data.suggestedRiskRating || prev.suggestedRiskRating,
          confidence: Math.max(result.data.confidence, prev.confidence),
          missingFields: result.data.missingFields,
          followUpQuestion: result.data.followUpQuestion,
        }))

        // Add AI response
        const aiResponse: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: result.aiMessage || 'I\'ve processed your input. Please check the extracted data.',
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, aiResponse])
      } else {
        // Add error message
        const errorResponse: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: result.error || 'Sorry, I had trouble processing that. Could you try rephrasing?',
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, errorResponse])
      }
    } catch (error) {
      const errorResponse: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorResponse])
    } finally {
      setIsProcessing(false)
      inputRef.current?.focus()
    }
  }

  const handleVoiceInput = () => {
    if (!speechSupported) return

    const SpeechRecognition = (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition
    if (!SpeechRecognition) return

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = false
    recognition.lang = 'en-US'

    recognition.onstart = () => setIsListening(true)
    recognition.onend = () => setIsListening(false)
    recognition.onerror = () => setIsListening(false)

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript
      setInputMessage((prev) => prev + (prev ? ' ' : '') + transcript)
    }

    if (isListening) {
      recognition.stop()
    } else {
      recognition.start()
    }
  }

  const handleSubmit = async () => {
    if (!editedData.title) {
      setSubmitError('Please provide a title for the issue.')
      return
    }

    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const response = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editedData.title,
          description: editedData.description,
          clientName: editedData.clientName,
          practiceArea: editedData.practiceArea,
          office: editedData.office,
          division: editedData.division,
          issueType: editedData.issueType,
          rootCauseCategory: editedData.rootCauseCategory,
          financialExposure: editedData.financialExposure,
          issueDate: editedData.issueDate,
          discoveryDate: editedData.discoveryDate,
          priority: editedData.suggestedPriority || 'MEDIUM',
          riskRating: editedData.suggestedRiskRating,
        }),
      })

      const result = await response.json()

      if (response.ok && result.id) {
        // Trigger AI triage if issue was created successfully
        await fetch('/api/ai/triage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            issueId: result.id,
            title: editedData.title,
            description: editedData.description,
            clientName: editedData.clientName,
            practiceArea: editedData.practiceArea,
            office: editedData.office,
            issueType: editedData.issueType,
            financialExposure: editedData.financialExposure,
            riskRating: editedData.suggestedRiskRating,
          }),
        })

        // Navigate to the new issue
        router.push(`/issues/${result.id}`)
      } else {
        setSubmitError(result.error || 'Failed to create issue. Please try again.')
      }
    } catch (error) {
      setSubmitError('Failed to create issue. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const completionPercentage = () => {
    const requiredFields = ['title', 'description', 'clientName', 'practiceArea', 'issueType']
    const filledFields = requiredFields.filter(
      (field) => editedData[field as keyof ParsedIntakeData] !== null && editedData[field as keyof ParsedIntakeData] !== ''
    )
    return Math.round((filledFields.length / requiredFields.length) * 100)
  }

  if (userLoading) {
    return <NewIssueSkeleton />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-amber-500" />
          AI-Assisted Issue Intake
        </h1>
        <p className="text-gray-600 mt-1">
          Describe the issue in your own words and I'll help capture the details.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chat Panel */}
        <Card className="flex flex-col h-[calc(100vh-220px)] min-h-[500px]">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base flex items-center gap-2">
              <Bot className="h-4 w-4 text-blue-500" />
              Conversational Intake
            </CardTitle>
            <CardDescription>
              Chat with AI to describe your issue naturally
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 p-0 flex flex-col">
            {/* Messages */}
            <ScrollArea className="flex-1 p-4">
              <div className="space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      'flex gap-3',
                      message.role === 'user' && 'flex-row-reverse'
                    )}
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarFallback
                        className={cn(
                          'text-xs',
                          message.role === 'assistant'
                            ? 'bg-blue-100 text-blue-600'
                            : 'bg-gray-100 text-gray-600'
                        )}
                      >
                        {message.role === 'assistant' ? (
                          <Bot className="h-4 w-4" />
                        ) : (
                          currentUser?.name?.slice(0, 2).toUpperCase() || 'U'
                        )}
                      </AvatarFallback>
                    </Avatar>
                    <div
                      className={cn(
                        'rounded-lg px-4 py-3 max-w-[85%]',
                        message.role === 'assistant'
                          ? 'bg-gray-100 text-gray-900'
                          : 'bg-blue-500 text-white'
                      )}
                    >
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    </div>
                  </div>
                ))}
                {isProcessing && (
                  <div className="flex gap-3">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarFallback className="bg-blue-100 text-blue-600">
                        <Bot className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="bg-gray-100 rounded-lg px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                        <span className="text-sm text-gray-500">Processing...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* Input */}
            <div className="p-4 border-t">
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Textarea
                    ref={inputRef}
                    placeholder="Describe the issue here..."
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="min-h-[60px] max-h-[120px] pr-10 resize-none"
                    disabled={isProcessing}
                  />
                  {speechSupported && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className={cn(
                        'absolute right-2 bottom-2 h-8 w-8',
                        isListening && 'text-red-500 animate-pulse'
                      )}
                      onClick={handleVoiceInput}
                    >
                      {isListening ? (
                        <MicOff className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </div>
                <Button
                  onClick={handleSendMessage}
                  disabled={!inputMessage.trim() || isProcessing}
                  className="self-end"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Press Enter to send, Shift+Enter for new line
                {speechSupported && ' • Click mic for voice input'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Extracted Data Panel */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Extracted Details
                  </CardTitle>
                  <CardDescription>
                    AI-extracted information from your description
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {completionPercentage()}% complete
                  </Badge>
                  {!isEditing ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditing(true)}
                    >
                      <Edit3 className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                  ) : (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditedData(extractedData)
                          setIsEditing(false)
                        }}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setExtractedData(editedData)
                          setIsEditing(false)
                        }}
                      >
                        <Save className="h-3 w-3 mr-1" />
                        Save
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Completion bar */}
              <div className="mt-3">
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-500"
                    style={{ width: `${completionPercentage()}%` }}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <ScrollArea className="h-[calc(100vh-420px)] min-h-[300px]">
                <div className="space-y-4 pr-4">
                  {/* Title */}
                  <FormField
                    icon={<FileText className="h-4 w-4" />}
                    label="Title"
                    required
                    value={isEditing ? editedData.title : extractedData.title}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, title: v })}
                    placeholder="Issue title"
                  />

                  {/* Description */}
                  <FormFieldTextarea
                    icon={<FileText className="h-4 w-4" />}
                    label="Description"
                    value={isEditing ? editedData.description : extractedData.description}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, description: v })}
                    placeholder="Full description of the issue"
                  />

                  {/* Client */}
                  <FormField
                    icon={<Building className="h-4 w-4" />}
                    label="Client"
                    required
                    value={isEditing ? editedData.clientName : extractedData.clientName}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, clientName: v })}
                    placeholder="Client name"
                  />

                  {/* Practice Area */}
                  <FormFieldSelect
                    icon={<Briefcase className="h-4 w-4" />}
                    label="Practice Area"
                    required
                    value={isEditing ? editedData.practiceArea : extractedData.practiceArea}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, practiceArea: v })}
                    options={PRACTICE_AREAS as unknown as string[]}
                    placeholder="Select practice area"
                  />

                  {/* Office */}
                  <FormFieldSelect
                    icon={<MapPin className="h-4 w-4" />}
                    label="Office"
                    value={isEditing ? editedData.office : extractedData.office}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, office: v })}
                    options={OFFICES as unknown as string[]}
                    placeholder="Select office"
                  />

                  {/* Issue Type */}
                  <FormFieldSelect
                    icon={<AlertTriangle className="h-4 w-4" />}
                    label="Issue Type"
                    required
                    value={isEditing ? editedData.issueType : extractedData.issueType}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, issueType: v })}
                    options={ISSUE_TYPES as unknown as string[]}
                    placeholder="Select issue type"
                  />

                  {/* Financial Exposure */}
                  <FormFieldCurrency
                    icon={<DollarSign className="h-4 w-4" />}
                    label="Financial Exposure"
                    value={isEditing ? editedData.financialExposure : extractedData.financialExposure}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, financialExposure: v })}
                    placeholder="0"
                  />

                  {/* Issue Date */}
                  <FormFieldDate
                    icon={<Calendar className="h-4 w-4" />}
                    label="Issue Date"
                    value={isEditing ? editedData.issueDate : extractedData.issueDate}
                    isEditing={isEditing}
                    onChange={(v) => setEditedData({ ...editedData, issueDate: v })}
                  />

                  {/* Priority */}
                  <div className="space-y-2">
                    <Label className="text-sm flex items-center gap-2 text-gray-600">
                      <AlertCircle className="h-4 w-4" />
                      Suggested Priority
                    </Label>
                    {isEditing ? (
                      <Select
                        value={editedData.suggestedPriority || ''}
                        onValueChange={(v) => setEditedData({ ...editedData, suggestedPriority: v as ParsedIntakeData['suggestedPriority'] })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select priority" />
                        </SelectTrigger>
                        <SelectContent>
                          {PRIORITY_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              <div className="flex items-center gap-2">
                                <Badge className={opt.color}>{opt.label}</Badge>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div>
                        {extractedData.suggestedPriority ? (
                          <Badge className={PRIORITY_OPTIONS.find(o => o.value === extractedData.suggestedPriority)?.color}>
                            {extractedData.suggestedPriority}
                          </Badge>
                        ) : (
                          <span className="text-sm text-gray-400">Not determined</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Risk Rating */}
                  <div className="space-y-2">
                    <Label className="text-sm flex items-center gap-2 text-gray-600">
                      <Zap className="h-4 w-4" />
                      Suggested Risk
                    </Label>
                    {isEditing ? (
                      <Select
                        value={editedData.suggestedRiskRating || ''}
                        onValueChange={(v) => setEditedData({ ...editedData, suggestedRiskRating: v as ParsedIntakeData['suggestedRiskRating'] })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select risk level" />
                        </SelectTrigger>
                        <SelectContent>
                          {RISK_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              <div className="flex items-center gap-2">
                                <Badge className={opt.color}>{opt.label}</Badge>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div>
                        {extractedData.suggestedRiskRating ? (
                          <Badge className={RISK_OPTIONS.find(o => o.value === extractedData.suggestedRiskRating)?.color}>
                            {extractedData.suggestedRiskRating}
                          </Badge>
                        ) : (
                          <span className="text-sm text-gray-400">Not determined</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Submit Section */}
          <Card>
            <CardContent className="p-4">
              {submitError && (
                <div className="flex items-center gap-2 text-red-600 mb-4 p-3 bg-red-50 rounded-lg">
                  <AlertCircle className="h-4 w-4" />
                  <span className="text-sm">{submitError}</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Zap className="h-4 w-4 text-amber-500" />
                  AI triage will auto-assign this issue
                </div>
                <Button
                  onClick={handleSubmit}
                  disabled={isSubmitting || !editedData.title || completionPercentage() < 60}
                  className="gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      Create Issue
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>

              {completionPercentage() < 60 && (
                <p className="text-xs text-amber-600 mt-2">
                  Please provide at least 60% of required details before submitting.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// Form Field Components

function FormField({
  icon,
  label,
  value,
  isEditing,
  onChange,
  placeholder,
  required,
}: {
  icon: React.ReactNode
  label: string
  value: string | null
  isEditing: boolean
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm flex items-center gap-2 text-gray-600">
        {icon}
        {label}
        {required && <span className="text-red-500">*</span>}
      </Label>
      {isEditing ? (
        <Input
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      ) : (
        <p className="text-sm font-medium text-gray-900">
          {value || <span className="text-gray-400">Not provided</span>}
        </p>
      )}
    </div>
  )
}

function FormFieldTextarea({
  icon,
  label,
  value,
  isEditing,
  onChange,
  placeholder,
}: {
  icon: React.ReactNode
  label: string
  value: string | null
  isEditing: boolean
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm flex items-center gap-2 text-gray-600">
        {icon}
        {label}
      </Label>
      {isEditing ? (
        <Textarea
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[80px]"
        />
      ) : (
        <p className="text-sm font-medium text-gray-900 whitespace-pre-wrap">
          {value || <span className="text-gray-400">Not provided</span>}
        </p>
      )}
    </div>
  )
}

function FormFieldSelect({
  icon,
  label,
  value,
  isEditing,
  onChange,
  options,
  placeholder,
  required,
}: {
  icon: React.ReactNode
  label: string
  value: string | null
  isEditing: boolean
  onChange: (value: string) => void
  options: string[]
  placeholder?: string
  required?: boolean
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm flex items-center gap-2 text-gray-600">
        {icon}
        {label}
        {required && <span className="text-red-500">*</span>}
      </Label>
      {isEditing ? (
        <Select value={value || ''} onValueChange={onChange}>
          <SelectTrigger>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="text-sm font-medium text-gray-900">
          {value || <span className="text-gray-400">Not provided</span>}
        </p>
      )}
    </div>
  )
}

function FormFieldCurrency({
  icon,
  label,
  value,
  isEditing,
  onChange,
  placeholder,
}: {
  icon: React.ReactNode
  label: string
  value: number | null
  isEditing: boolean
  onChange: (value: number | null) => void
  placeholder?: string
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm flex items-center gap-2 text-gray-600">
        {icon}
        {label}
      </Label>
      {isEditing ? (
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
          <Input
            type="number"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value ? parseFloat(e.target.value) : null)}
            placeholder={placeholder}
            className="pl-7"
          />
        </div>
      ) : (
        <p className="text-sm font-medium text-gray-900">
          {value !== null ? (
            `$${value.toLocaleString()}`
          ) : (
            <span className="text-gray-400">Not provided</span>
          )}
        </p>
      )}
    </div>
  )
}

function FormFieldDate({
  icon,
  label,
  value,
  isEditing,
  onChange,
}: {
  icon: React.ReactNode
  label: string
  value: string | null
  isEditing: boolean
  onChange: (value: string | null) => void
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm flex items-center gap-2 text-gray-600">
        {icon}
        {label}
      </Label>
      {isEditing ? (
        <Input
          type="date"
          value={value?.split('T')[0] || ''}
          onChange={(e) => onChange(e.target.value || null)}
        />
      ) : (
        <p className="text-sm font-medium text-gray-900">
          {value ? (
            new Date(value).toLocaleDateString()
          ) : (
            <span className="text-gray-400">Not provided</span>
          )}
        </p>
      )}
    </div>
  )
}

function NewIssueSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 mt-2" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-[600px]">
          <CardHeader>
            <Skeleton className="h-5 w-48" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
        <Card className="h-[600px]">
          <CardHeader>
            <Skeleton className="h-5 w-48" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
