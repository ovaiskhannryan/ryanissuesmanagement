'use client'

import { useState, useRef, useEffect } from 'react'
import { Check, X, Pencil, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './select'
import { Input } from './input'

interface EditableFieldProps {
  value: string | number | null | undefined
  field: string
  displayValue?: string
  options?: { value: string; label: string }[]
  type?: 'select' | 'text' | 'number' | 'currency'
  onSave: (field: string, value: string | number | null) => Promise<boolean>
  onSaveComplete?: () => void
  canEdit?: boolean
  placeholder?: string
  className?: string
  isBlocker?: boolean
  blockerTooltip?: string
}

export function EditableField({
  value,
  field,
  displayValue,
  options,
  type = 'text',
  onSave,
  onSaveComplete,
  canEdit = true,
  placeholder = '-',
  className,
  isBlocker = false,
  blockerTooltip,
}: EditableFieldProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState<string>(String(value ?? ''))
  const [isSaving, setIsSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  // Reset edit value when value prop changes
  useEffect(() => {
    if (!isEditing) {
      setEditValue(String(value ?? ''))
    }
  }, [value, isEditing])

  const handleStartEdit = () => {
    if (!canEdit) return
    setEditValue(String(value ?? ''))
    setIsEditing(true)
  }

  const handleCancel = () => {
    setEditValue(String(value ?? ''))
    setIsEditing(false)
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      let saveValue: string | number | null = editValue

      // Parse the value based on type
      if (type === 'number' || type === 'currency') {
        if (editValue === '' || editValue === '-') {
          saveValue = null
        } else {
          // Remove currency formatting if present
          const cleanValue = editValue.replace(/[$,]/g, '')
          saveValue = parseFloat(cleanValue)
          if (isNaN(saveValue)) {
            saveValue = null
          }
        }
      } else if (type === 'select' && (editValue === '' || editValue === '__NONE__')) {
        saveValue = null
      }

      const success = await onSave(field, saveValue)
      if (success) {
        setIsEditing(false)
        onSaveComplete?.()
      }
    } finally {
      setIsSaving(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave()
    } else if (e.key === 'Escape') {
      handleCancel()
    }
  }

  // Check if value is empty
  const isEmpty = value === null || value === undefined || value === ''

  // Display value formatting
  const getDisplayValue = () => {
    if (displayValue) return displayValue
    if (isEmpty) {
      // Show "Click to set" for empty editable fields
      if (canEdit) {
        return null // Will be handled in render
      }
      return placeholder
    }
    if (type === 'currency' && typeof value === 'number') {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(value)
    }
    if (type === 'select' && options) {
      const option = options.find((o) => o.value === String(value))
      return option?.label ?? String(value)
    }
    return String(value)
  }

  if (!canEdit) {
    return (
      <span className={cn('text-sm font-medium text-gray-900', className)}>
        {getDisplayValue()}
      </span>
    )
  }

  if (isEditing) {
    return (
      <div className="flex items-center gap-1">
        {type === 'select' && options ? (
          <Select
            value={editValue || undefined}
            onValueChange={(val) => setEditValue(val)}
            disabled={isSaving}
          >
            <SelectTrigger className="h-7 text-xs w-[140px]">
              <SelectValue placeholder="Select..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__NONE__">None</SelectItem>
              {options
                .filter((opt) => opt.value && opt.value !== '')
                .map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        ) : (
          <Input
            ref={inputRef}
            type={type === 'currency' || type === 'number' ? 'text' : 'text'}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSaving}
            className="h-7 text-xs w-[140px]"
            placeholder={type === 'currency' ? '$0' : placeholder}
          />
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Check className="h-3 w-3 text-green-600" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={handleCancel}
          disabled={isSaving}
        >
          <X className="h-3 w-3 text-gray-500" />
        </Button>
      </div>
    )
  }

  const displayVal = getDisplayValue()

  // Show "Click to set" for empty editable fields
  if (isEmpty && canEdit) {
    return (
      <button
        onClick={handleStartEdit}
        className={cn(
          'group flex items-center gap-1.5 text-sm transition-all cursor-pointer rounded px-1.5 py-0.5 -mx-1.5',
          isBlocker
            ? 'text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200'
            : 'text-blue-500 hover:text-blue-600 hover:bg-blue-50',
          className
        )}
        title={blockerTooltip || (isBlocker ? 'Required before advancing' : 'Click to set value')}
      >
        {isBlocker && (
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
        )}
        <span className="italic">Click to set</span>
        <Pencil className="h-3 w-3" />
      </button>
    )
  }

  return (
    <button
      onClick={handleStartEdit}
      className={cn(
        'group flex items-center gap-1 text-sm font-medium transition-all cursor-pointer rounded px-1.5 py-0.5 -mx-1.5',
        isBlocker
          ? 'text-gray-900 bg-amber-50 hover:bg-amber-100 border border-amber-200'
          : 'text-gray-900 hover:text-blue-600 hover:bg-blue-50',
        className
      )}
      title={blockerTooltip || (isBlocker ? 'Required before advancing' : 'Click to edit')}
    >
      {isBlocker && (
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      )}
      <span>{displayVal}</span>
      <Pencil className="h-3 w-3 opacity-0 group-hover:opacity-100 text-gray-400" />
    </button>
  )
}
