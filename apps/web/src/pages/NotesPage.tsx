import { plainTextFromHtml, type Note, type NoteItem, type NoteTag } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ChevronDown, Circle, Pencil, Pin, Plus, PlusCircle, Tag, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NotesPageSkeleton } from '../components/page-skeletons'
import { PropertyRow, sheetFooterClass, sheetTitleClass } from '../components/property-row'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  Button,
  ConfirmDeleteDialog,
  EmptyState,
  PageHeader,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '../components/ui'
import { api } from '../lib/api'
import { cn } from '../lib/utils'

const tagPalette = ['#F54900', '#009689', '#104E64', '#FFB900', '#FE9A00', '#AD46FF']
const defaultNoteTitle = 'Новая заметка'

type NotesCache = { items: Note[] }
type TagsCache = { items: NoteTag[] }

const tagChipClass = 'inline-flex h-6 items-center rounded-full px-2.5 text-xs leading-none'
const TagMark = ({ color, name }: { color: string; name: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
    <span className="-translate-y-[1px] text-xs leading-none">{name}</span>
  </span>
)

const byNoteOrder = (left: Note, right: Note) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt)

const AutoResizeTextarea = ({
  value,
  onChange,
  onBlur,
  onKeyDown,
  placeholder,
  className,
}: {
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  onKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
  placeholder?: string
  className?: string
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className={cn('w-full resize-none overflow-hidden bg-transparent leading-5 outline-none', className)}
    />
  )
}

const ItemToggle = ({
  done,
  onToggle,
  className,
}: {
  done: boolean
  onToggle: () => void
  className?: string
}) => (
  <button
    type="button"
    onClick={(event) => {
      event.stopPropagation()
      onToggle()
    }}
    className={cn('flex size-4 shrink-0 items-center justify-center text-muted-foreground', className)}
  >
    {done ? <CheckCircle2 className="size-4 text-primary" /> : <Circle className="size-4" />}
  </button>
)

const useNotesColumnCount = () => {
  const getCount = () => {
    if (typeof window === 'undefined') return 3
    if (window.matchMedia('(min-width: 1024px)').matches) return 3
    if (window.matchMedia('(min-width: 640px)').matches) return 2
    return 1
  }

  const [count, setCount] = useState(getCount)

  useEffect(() => {
    const mqLg = window.matchMedia('(min-width: 1024px)')
    const mqSm = window.matchMedia('(min-width: 640px)')
    const update = () => setCount(getCount())
    mqLg.addEventListener('change', update)
    mqSm.addEventListener('change', update)
    window.addEventListener('resize', update)
    update()
    return () => {
      mqLg.removeEventListener('change', update)
      mqSm.removeEventListener('change', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return count
}

const estimateNoteHeight = (note: Note, doneOpen: boolean) => {
  let height = 72
  const openItems = note.items.filter((item) => !item.done)
  const doneItems = note.items.filter((item) => item.done)
  for (const item of openItems) {
    height += Math.max(1, Math.ceil(item.title.length / 42)) * 22 + 6
  }
  if (doneItems.length > 0) {
    height += 32
    if (doneOpen) {
      for (const item of doneItems) {
        height += Math.max(1, Math.ceil(item.title.length / 42)) * 22 + 6
      }
    }
  }
  if (note.body) {
    const snippetLen = plainTextFromHtml(note.body).length
    if (snippetLen > 0) height += Math.min(4, Math.ceil(snippetLen / 46)) * 20 + 12
  }
  if (note.tags.length > 0) height += 32
  return height
}

const NoteCard = ({
  note,
  doneOpen,
  isDragOver,
  onToggleDoneOpen,
  onOpen,
  onToggleItem,
  onTogglePin,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: {
  note: Note
  doneOpen: boolean
  isDragOver: boolean
  onToggleDoneOpen: () => void
  onOpen: () => void
  onToggleItem: (item: NoteItem) => void
  onTogglePin: () => void
  onDragStart: (event: React.DragEvent<HTMLDivElement>) => void
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void
  onDragLeave: () => void
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void
  onDragEnd: () => void
}) => {
  const openItems = note.items.filter((item) => !item.done)
  const doneItems = note.items.filter((item) => item.done)
  const snippet = note.body ? plainTextFromHtml(note.body) : ''

  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      data-note-card
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen()
        }
      }}
      onDragStart={(event) => {
        if ((event.target as HTMLElement).closest('button, input')) {
          event.preventDefault()
          return
        }
        onDragStart(event)
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'flex w-full cursor-grab flex-col rounded-xl border bg-card p-4 text-left text-card-foreground transition-colors hover:bg-muted/20 active:cursor-grabbing',
        isDragOver && 'ring-2 ring-foreground/20',
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 text-base font-medium leading-snug">{note.title}</div>
        <button
          type="button"
          title={note.pinned ? 'Открепить' : 'Закрепить'}
          onClick={(event) => {
            event.stopPropagation()
            onTogglePin()
          }}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Pin className={cn('size-4', note.pinned && 'fill-current text-foreground')} />
        </button>
      </div>
      <div className="flex flex-col gap-2">
        {snippet ? <p className="line-clamp-3 text-sm leading-5 text-muted-foreground">{snippet}</p> : null}
        {openItems.length > 0 ? (
          <div className="space-y-2">
            {openItems.map((item) => (
              <div key={item.id} className="flex items-start gap-2 text-sm leading-5">
                <ItemToggle done={false} onToggle={() => onToggleItem(item)} className="mt-0.5" />
                <span className="min-w-0 flex-1 break-words leading-5">{item.title}</span>
              </div>
            ))}
          </div>
        ) : null}
        {doneItems.length > 0 ? (
          <div className="border-t border-border pt-2">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onToggleDoneOpen()
              }}
              className="flex h-5 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ChevronDown className={cn('size-3.5 transition-transform', !doneOpen && '-rotate-90')} />
              {doneItems.length} выполнено
            </button>
            {doneOpen ? (
              <div className="mt-2 space-y-2">
                {doneItems.map((item) => (
                  <div key={item.id} className="flex items-start gap-2 text-sm leading-5 text-muted-foreground">
                    <ItemToggle done onToggle={() => onToggleItem(item)} className="mt-0.5" />
                    <span className="min-w-0 flex-1 break-words leading-5 line-through">{item.title}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {note.tags.length > 0 ? (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          {note.tags.map((tag) => (
            <span key={tag.id} className={cn(tagChipClass, 'bg-muted text-muted-foreground')}>
              <TagMark color={tag.color} name={tag.name} />
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export const NotesPage = () => {
  const queryClient = useQueryClient()
  const [sheetNote, setSheetNote] = useState<Note | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [doneOpenIds, setDoneOpenIds] = useState<Record<string, boolean>>({})
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'note' | 'tag'; id: string } | null>(null)
  const [titleDraft, setTitleDraft] = useState('')
  const [bodyDraft, setBodyDraft] = useState('')
  const [pinnedDraft, setPinnedDraft] = useState(false)
  const [itemsDraft, setItemsDraft] = useState<{ id: string; title: string; done: boolean; isNew?: boolean }[]>([])
  const [tagIdsDraft, setTagIdsDraft] = useState<string[]>([])
  const [isSavingSheet, setIsSavingSheet] = useState(false)
  const [newItemTitle, setNewItemTitle] = useState('')
  const [newTagName, setNewTagName] = useState('')
  const [editingTagId, setEditingTagId] = useState<string | null>(null)
  const [editingTagName, setEditingTagName] = useState('')
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const dragNoteId = useRef<string | null>(null)
  const dragGroup = useRef<'pinned' | 'rest' | null>(null)
  const skipCardClick = useRef(false)
  const emptyDragImage = useRef<HTMLCanvasElement | null>(null)

  const notesQuery = useQuery({
    queryKey: ['notes', false],
    queryFn: () => api.listNotes(false),
  })
  const tagsQuery = useQuery({
    queryKey: ['note-tags'],
    queryFn: api.listNoteTags,
  })

  const notes = notesQuery.data?.items ?? []
  const tags = tagsQuery.data?.items ?? []

  const filtered = useMemo(() => {
    const list = tagFilter ? notes.filter((note) => note.tags.some((tag) => tag.id === tagFilter)) : notes
    return [...list].sort(byNoteOrder)
  }, [notes, tagFilter])

  const pinned = filtered.filter((note) => note.pinned)
  const rest = filtered.filter((note) => !note.pinned)

  const patchActiveNotes = (updater: (items: Note[]) => Note[]) => {
    queryClient.setQueryData<NotesCache>(['notes', false], (old) => (old ? { items: updater(old.items) } : old))
  }

  const patchTags = (updater: (items: NoteTag[]) => NoteTag[]) => {
    queryClient.setQueryData<TagsCache>(['note-tags'], (old) => (old ? { items: updater(old.items) } : old))
  }

  const patchNoteById = (noteId: string, updater: (note: Note) => Note) => {
    patchActiveNotes((items) => items.map((note) => (note.id === noteId ? updater(note) : note)))
    setSheetNote((current) => (current?.id === noteId ? updater(current) : current))
  }

  const createNote = useMutation({
    mutationFn: () => api.createNote({ title: defaultNoteTitle }),
    onSuccess: (data) => {
      patchActiveNotes((items) => [...items.filter((note) => note.id !== data.item.id), data.item].sort(byNoteOrder))
      openSheet(data.item)
    },
  })

  const updateNote = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof api.updateNote>[1] }) => api.updateNote(id, body),
    onMutate: async ({ id, body }) => {
      await queryClient.cancelQueries({ queryKey: ['notes', false] })
      const snapshot = queryClient.getQueryData<NotesCache>(['notes', false])
      patchNoteById(id, (note) => ({
        ...note,
        title: body.title ?? note.title,
        pinned: body.pinned ?? note.pinned,
        body: body.body !== undefined ? body.body : note.body,
      }))
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot) queryClient.setQueryData(['notes', false], context.snapshot)
    },
  })

  const deleteNote = useMutation({
    mutationFn: (id: string) => api.deleteNote(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notes', false] })
      const snapshot = queryClient.getQueryData<NotesCache>(['notes', false])
      patchActiveNotes((items) => items.filter((note) => note.id !== id))
      setIsSheetOpen(false)
      setSheetNote(null)
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot) queryClient.setQueryData(['notes', false], context.snapshot)
    },
  })

  const toggleItem = useMutation({
    mutationFn: ({ noteId, item }: { noteId: string; item: NoteItem }) =>
      api.updateNoteItem(noteId, item.id, { done: !item.done }),
    onMutate: async ({ noteId, item }) => {
      await queryClient.cancelQueries({ queryKey: ['notes', false] })
      const snapshot = queryClient.getQueryData<NotesCache>(['notes', false])
      const nextDone = !item.done
      patchNoteById(noteId, (note) => ({
        ...note,
        items: note.items.map((row) => (row.id === item.id ? { ...row, done: nextDone } : row)),
      }))
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot) queryClient.setQueryData(['notes', false], context.snapshot)
    },
  })

  const createTag = useMutation({
    mutationFn: ({ name }: { name: string; tempId: string }) =>
      api.createNoteTag({ name, color: tagPalette[tags.length % tagPalette.length] }),
    onMutate: async ({ name, tempId }) => {
      await queryClient.cancelQueries({ queryKey: ['note-tags'] })
      const snapshot = queryClient.getQueryData<TagsCache>(['note-tags'])
      const now = new Date().toISOString()
      const tempTag: NoteTag = {
        id: tempId,
        userId: 'temp',
        name,
        color: tagPalette[tags.length % tagPalette.length],
        createdAt: now,
        updatedAt: now,
      }
      patchTags((items) => [...items, tempTag])
      setNewTagName('')
      return { snapshot, tempId }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot) queryClient.setQueryData(['note-tags'], context.snapshot)
    },
    onSuccess: (data, _variables, context) => {
      patchTags((items) => items.map((tag) => (tag.id === context?.tempId ? data.item : tag)))
    },
  })

  const renameTag = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => api.updateNoteTag(id, { name }),
    onMutate: async ({ id, name }) => {
      await queryClient.cancelQueries({ queryKey: ['note-tags'] })
      const tagsSnapshot = queryClient.getQueryData<TagsCache>(['note-tags'])
      const notesSnapshot = queryClient.getQueryData<NotesCache>(['notes', false])
      patchTags((items) => items.map((tag) => (tag.id === id ? { ...tag, name } : tag)))
      patchActiveNotes((items) =>
        items.map((note) => ({
          ...note,
          tags: note.tags.map((tag) => (tag.id === id ? { ...tag, name } : tag)),
        })),
      )
      setSheetNote((current) =>
        current ? { ...current, tags: current.tags.map((tag) => (tag.id === id ? { ...tag, name } : tag)) } : current,
      )
      setEditingTagId(null)
      return { tagsSnapshot, notesSnapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.tagsSnapshot) queryClient.setQueryData(['note-tags'], context.tagsSnapshot)
      if (context?.notesSnapshot) queryClient.setQueryData(['notes', false], context.notesSnapshot)
    },
  })

  const deleteTag = useMutation({
    mutationFn: (id: string) => api.deleteNoteTag(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['note-tags'] })
      const tagsSnapshot = queryClient.getQueryData<TagsCache>(['note-tags'])
      const notesSnapshot = queryClient.getQueryData<NotesCache>(['notes', false])
      patchTags((items) => items.filter((tag) => tag.id !== id))
      patchActiveNotes((items) =>
        items.map((note) => ({ ...note, tags: note.tags.filter((tag) => tag.id !== id) })),
      )
      setSheetNote((current) => (current ? { ...current, tags: current.tags.filter((tag) => tag.id !== id) } : current))
      if (tagFilter === id) setTagFilter(null)
      return { tagsSnapshot, notesSnapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.tagsSnapshot) queryClient.setQueryData(['note-tags'], context.tagsSnapshot)
      if (context?.notesSnapshot) queryClient.setQueryData(['notes', false], context.notesSnapshot)
    },
  })

  const openSheet = (note: Note) => {
    setSheetNote(note)
    setTitleDraft(note.title === defaultNoteTitle ? '' : note.title)
    setBodyDraft(note.body ?? '')
    setPinnedDraft(note.pinned)
    setItemsDraft(note.items.map((item) => ({ id: item.id, title: item.title, done: item.done })))
    setTagIdsDraft(note.tags.map((tag) => tag.id))
    setNewItemTitle('')
    setIsSheetOpen(true)
  }

  const saveSheetAndClose = async () => {
    if (!sheetNote) {
      setIsSheetOpen(false)
      return
    }
    setIsSavingSheet(true)
    try {
      const noteId = sheetNote.id
      const tasksToRun: Promise<unknown>[] = []

      const nextTitle = titleDraft.trim() || defaultNoteTitle
      const nextBody = bodyDraft && plainTextFromHtml(bodyDraft) ? bodyDraft : null
      const notePatch: Parameters<typeof api.updateNote>[1] = {}
      if (nextTitle !== sheetNote.title) notePatch.title = nextTitle
      if ((sheetNote.body ?? null) !== nextBody) notePatch.body = nextBody
      if (pinnedDraft !== sheetNote.pinned) notePatch.pinned = pinnedDraft
      if (Object.keys(notePatch).length > 0) {
        tasksToRun.push(api.updateNote(noteId, notePatch))
      }

      const prevTagIds = sheetNote.tags.map((tag) => tag.id).sort()
      const nextTagIdsSorted = [...tagIdsDraft].sort()
      const tagsChanged =
        prevTagIds.length !== nextTagIdsSorted.length ||
        prevTagIds.some((id, index) => id !== nextTagIdsSorted[index])
      if (tagsChanged) {
        tasksToRun.push(api.setNoteTags(noteId, tagIdsDraft))
      }

      const finalItems = [...itemsDraft]
      const trimmedNew = newItemTitle.trim()
      if (trimmedNew) {
        finalItems.push({ id: crypto.randomUUID(), title: trimmedNew, done: false, isNew: true })
      }

      const originalMap = new Map(sheetNote.items.map((item) => [item.id, item]))
      const keptExistingIds = new Set(finalItems.filter((item) => !item.isNew).map((item) => item.id))

      for (const orig of sheetNote.items) {
        if (!keptExistingIds.has(orig.id)) {
          tasksToRun.push(api.deleteNoteItem(noteId, orig.id))
        }
      }

      for (const draft of finalItems) {
        const cleanTitle = draft.title.trim()
        if (draft.isNew) {
          if (cleanTitle) {
            tasksToRun.push(api.createNoteItem(noteId, { title: cleanTitle, done: draft.done }))
          }
        } else {
          const orig = originalMap.get(draft.id)
          if (!orig) continue
          if (!cleanTitle) {
            tasksToRun.push(api.deleteNoteItem(noteId, orig.id))
          } else if (cleanTitle !== orig.title || draft.done !== orig.done) {
            tasksToRun.push(api.updateNoteItem(noteId, orig.id, { title: cleanTitle, done: draft.done }))
          }
        }
      }

      const nowIso = new Date().toISOString()
      const optimisticItems: NoteItem[] = finalItems
        .filter((item) => item.title.trim().length > 0)
        .map((item, index) => {
          const orig = originalMap.get(item.id)
          return {
            id: item.id,
            noteId,
            title: item.title.trim(),
            done: item.done,
            sortOrder: orig?.sortOrder ?? index,
            createdAt: orig?.createdAt ?? nowIso,
            updatedAt: nowIso,
          }
        })
      const optimisticTags = tags.filter((tag) => tagIdsDraft.includes(tag.id))

      patchActiveNotes((items) =>
        items.map((note) =>
          note.id === noteId
            ? {
                ...note,
                title: nextTitle,
                body: nextBody,
                pinned: pinnedDraft,
                items: optimisticItems,
                tags: optimisticTags,
              }
            : note,
        ),
      )

      if (tasksToRun.length > 0) {
        await Promise.all(tasksToRun)
        void queryClient.invalidateQueries({ queryKey: ['notes', false] })
      }

      setIsSheetOpen(false)
      setSheetNote(null)
    } finally {
      setIsSavingSheet(false)
    }
  }

  const reorderNotes = async (fromId: string, toId: string, group: 'pinned' | 'rest') => {
    if (fromId === toId) return
    const list = notes.filter((note) => (group === 'pinned' ? note.pinned : !note.pinned)).sort(byNoteOrder)
    const fromIndex = list.findIndex((note) => note.id === fromId)
    const toIndex = list.findIndex((note) => note.id === toId)
    if (fromIndex < 0 || toIndex < 0) return

    const next = [...list]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    const order = new Map(next.map((note, index) => [note.id, index]))
    const snapshot = queryClient.getQueryData<NotesCache>(['notes', false])

    patchActiveNotes((items) =>
      items
        .map((item) => (order.has(item.id) ? { ...item, sortOrder: order.get(item.id) ?? item.sortOrder } : item))
        .sort(byNoteOrder),
    )

    try {
      await Promise.all(
        next
          .map((note, index) => (note.sortOrder === index ? null : api.updateNote(note.id, { sortOrder: index })))
          .filter((request) => request !== null),
      )
    } catch {
      if (snapshot !== undefined) queryClient.setQueryData(['notes', false], snapshot)
    }
  }

  const columnCount = useNotesColumnCount()

  const renderGrid = (items: Note[], group: 'pinned' | 'rest') => {
    const columns: Note[][] = Array.from({ length: columnCount }, () => [])
    const colHeights = Array.from({ length: columnCount }, () => 0)

    items.forEach((note, index) => {
      let targetCol = index
      if (index >= columnCount) {
        targetCol = 0
        for (let c = 1; c < columnCount; c += 1) {
          if (colHeights[c] < colHeights[targetCol]) {
            targetCol = c
          }
        }
      }
      columns[targetCol].push(note)
      colHeights[targetCol] += estimateNoteHeight(note, Boolean(doneOpenIds[note.id]))
    })

    return (
      <div
        className="grid items-start gap-3"
        style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
      >
        {columns.map((colItems, colIndex) => (
          <div key={colIndex} className="flex min-w-0 flex-col gap-3">
            {colItems.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                doneOpen={Boolean(doneOpenIds[note.id])}
                isDragOver={dragOverId === note.id}
                onToggleDoneOpen={() => setDoneOpenIds((current) => ({ ...current, [note.id]: !current[note.id] }))}
                onOpen={() => {
                  if (skipCardClick.current) {
                    skipCardClick.current = false
                    return
                  }
                  openSheet(note)
                }}
                onToggleItem={(item) => toggleItem.mutate({ noteId: note.id, item })}
                onTogglePin={() => updateNote.mutate({ id: note.id, body: { pinned: !note.pinned } })}
                onDragStart={(event) => {
                  dragNoteId.current = note.id
                  dragGroup.current = group
                  skipCardClick.current = true
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', note.id)
                  if (!emptyDragImage.current) {
                    const canvas = document.createElement('canvas')
                    canvas.width = 1
                    canvas.height = 1
                    emptyDragImage.current = canvas
                  }
                  event.dataTransfer.setDragImage(emptyDragImage.current, 0, 0)
                }}
                onDragOver={(event) => {
                  if (!dragNoteId.current || dragGroup.current !== group) return
                  event.preventDefault()
                  if (dragNoteId.current !== note.id) setDragOverId(note.id)
                }}
                onDragLeave={() => setDragOverId((current) => (current === note.id ? null : current))}
                onDrop={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  const fromId = dragNoteId.current
                  const fromGroup = dragGroup.current
                  setDragOverId(null)
                  dragNoteId.current = null
                  dragGroup.current = null
                  if (fromId && fromGroup === group) void reorderNotes(fromId, note.id, group)
                }}
                onDragEnd={() => {
                  dragNoteId.current = null
                  dragGroup.current = null
                  setDragOverId(null)
                  window.setTimeout(() => {
                    skipCardClick.current = false
                  }, 0)
                }}
              />
            ))}
          </div>
        ))}
      </div>
    )
  }

  const doneCount = itemsDraft.filter((item) => item.done).length
  const totalCount = itemsDraft.length

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Заметки"
        actions={
          <Button loading={createNote.isPending} onClick={() => createNote.mutate()}>
            <Plus className="mr-2 h-4 w-4" />
            Новая заметка
          </Button>
        }
      />
      <div className="space-y-4 p-3 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTagFilter(null)}
            className={cn(
              tagChipClass,
              tagFilter === null ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            Все
          </button>
          {tags.map((tag) =>
            editingTagId === tag.id ? (
              <input
                key={tag.id}
                autoFocus
                value={editingTagName}
                className="h-6 w-28 rounded-full border border-input bg-background px-2.5 text-xs leading-none outline-none"
                onChange={(event) => setEditingTagName(event.target.value)}
                onBlur={() => {
                  const next = editingTagName.trim()
                  if (next && next !== tag.name) renameTag.mutate({ id: tag.id, name: next })
                  else setEditingTagId(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    const next = editingTagName.trim()
                    if (next && next !== tag.name) renameTag.mutate({ id: tag.id, name: next })
                    else setEditingTagId(null)
                  }
                  if (event.key === 'Escape') setEditingTagId(null)
                }}
              />
            ) : (
              <span
                key={tag.id}
                className={cn(
                  tagChipClass,
                  tagFilter === tag.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                <button
                  type="button"
                  onClick={() => setTagFilter((current) => (current === tag.id ? null : tag.id))}
                  className="inline-flex items-center"
                >
                  <TagMark color={tag.color} name={tag.name} />
                </button>
                <span className="ml-2 flex items-center gap-0.5">
                  <button
                    type="button"
                    title="Переименовать"
                    className={cn(
                      'flex size-3.5 items-center justify-center rounded',
                      tagFilter === tag.id ? 'hover:bg-background/20' : 'hover:bg-background/60 hover:text-foreground',
                    )}
                    onClick={() => {
                      setEditingTagId(tag.id)
                      setEditingTagName(tag.name)
                    }}
                  >
                    <Pencil className="size-3" />
                  </button>
                  <button
                    type="button"
                    title="Удалить тег"
                    className={cn(
                      'flex size-3.5 items-center justify-center rounded',
                      tagFilter === tag.id ? 'hover:bg-background/20' : 'hover:bg-background/60 hover:text-foreground',
                    )}
                    onClick={() => setPendingDelete({ kind: 'tag', id: tag.id })}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              </span>
            ),
          )}
          <input
            value={newTagName}
            placeholder="Новый тег…"
            className="h-6 min-w-28 bg-transparent px-1 text-xs leading-none outline-none placeholder:text-muted-foreground/70"
            onChange={(event) => setNewTagName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && newTagName.trim()) {
                event.preventDefault()
                createTag.mutate({ name: newTagName.trim(), tempId: crypto.randomUUID() })
              }
            }}
          />
        </div>
        {notesQuery.isLoading ? (
          <NotesPageSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState title="Заметок пока нет" description="Создайте первую заметку со списком дел или текстом." />
        ) : (
          <>
            {pinned.length > 0 ? (
              <section className="space-y-2">
                <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Закреплённые</div>
                {renderGrid(pinned, 'pinned')}
              </section>
            ) : null}
            {rest.length > 0 ? (
              <section className="space-y-2">
                {pinned.length > 0 ? (
                  <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Остальные</div>
                ) : null}
                {renderGrid(rest, 'rest')}
              </section>
            ) : null}
          </>
        )}
      </div>
      <Sheet
        open={isSheetOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsSheetOpen(false)
            setSheetNote(null)
          }
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Редактировать заметку</SheetTitle>
          </SheetHeader>
          {sheetNote ? (
            <div className="space-y-4 px-4 pb-6">
              <button
                type="button"
                onClick={() => setPinnedDraft((value) => !value)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors',
                  pinnedDraft
                    ? 'bg-chart-2/15 text-[color-mix(in_oklch,var(--chart-2)_70%,black)] hover:bg-chart-2/25 dark:text-chart-2'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                )}
              >
                <Pin className={cn('size-3.5', pinnedDraft && 'fill-current')} />
                <span>{pinnedDraft ? 'Закреплено' : 'Закрепить'}</span>
              </button>
              <input
                className={sheetTitleClass}
                placeholder={defaultNoteTitle}
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
              />
              <div className="border-t border-border pt-3">
                <div className="flex items-center gap-2 py-1 text-sm font-medium">
                  <span>Список</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {doneCount}/{totalCount}
                  </span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {itemsDraft.map((item) => (
                    <div key={item.id} className="group flex items-start gap-2.5 rounded-md py-1 pr-1.5 text-sm hover:bg-muted/40">
                      <ItemToggle
                        done={item.done}
                        onToggle={() =>
                          setItemsDraft((current) =>
                            current.map((row) => (row.id === item.id ? { ...row, done: !row.done } : row)),
                          )
                        }
                        className="mt-0.5"
                      />
                      <AutoResizeTextarea
                        value={item.title}
                        className={cn(
                          'min-w-0 flex-1 text-sm',
                          item.done && 'text-muted-foreground line-through',
                        )}
                        onChange={(nextValue) =>
                          setItemsDraft((current) =>
                            current.map((row) => (row.id === item.id ? { ...row, title: nextValue } : row)),
                          )
                        }
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault()
                            event.currentTarget.blur()
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="mt-0.5 rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
                        onClick={() => setItemsDraft((current) => current.filter((row) => row.id !== item.id))}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex items-start gap-2.5 py-1 text-sm">
                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-muted-foreground/70">
                      <PlusCircle className="size-4" />
                    </span>
                    <AutoResizeTextarea
                      value={newItemTitle}
                      placeholder="Новый пункт…"
                      className="min-w-0 flex-1 text-sm placeholder:text-muted-foreground/70"
                      onChange={setNewItemTitle}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey && newItemTitle.trim()) {
                          event.preventDefault()
                          setItemsDraft((current) => [
                            ...current,
                            { id: crypto.randomUUID(), title: newItemTitle.trim(), done: false, isNew: true },
                          ])
                          setNewItemTitle('')
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="border-t border-border pt-3">
                <div className="mb-1.5 text-sm font-medium">Текст</div>
                <RichTextEditor value={bodyDraft} onChange={setBodyDraft} placeholder="Заметка…" />
              </div>
              <PropertyRow icon={Tag} label="Теги" plain>
                {tags.length === 0 ? (
                  <div className="text-xs text-muted-foreground">Создайте теги на странице заметок</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => {
                      const active = tagIdsDraft.includes(tag.id)
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => {
                            setTagIdsDraft((current) =>
                              current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id],
                            )
                          }}
                          className={cn(
                            tagChipClass,
                            active
                              ? 'bg-foreground text-background'
                              : 'bg-muted text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <TagMark color={tag.color} name={tag.name} />
                        </button>
                      )
                    })}
                  </div>
                )}
              </PropertyRow>
              <div className={sheetFooterClass}>
                <Button type="button" variant="secondary" onClick={() => setPendingDelete({ kind: 'note', id: sheetNote.id })}>
                  Удалить
                </Button>
                <Button type="button" loading={isSavingSheet} onClick={() => void saveSheetAndClose()}>
                  Сохранить
                </Button>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={pendingDelete?.kind === 'tag' ? 'Удалить тег?' : 'Удалить заметку?'}
        description={
          pendingDelete?.kind === 'tag'
            ? 'Тег будет удалён у всех заметок.'
            : 'Заметка попадёт в архив. Это действие можно отменить.'
        }
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (!pendingDelete) return
          if (pendingDelete.kind === 'tag') void deleteTag.mutateAsync(pendingDelete.id)
          else void deleteNote.mutateAsync(pendingDelete.id)
        }}
      />
    </div>
  )
}
