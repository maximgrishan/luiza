import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import { EditorContent, Node, mergeAttributes, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold,
  Code,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  LoaderCircle,
  Strikethrough,
  Underline as UnderlineIcon,
} from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import { cn } from '../lib/utils'

const ImageNode = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
    }
  },

  parseHTML() {
    return [{ tag: 'img[src]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)]
  },
})

export const RichTextContent = ({ html, className }: { html: string; className?: string }) => (
  <div className={cn('rich-text-editor__content', className)} dangerouslySetInnerHTML={{ __html: html }} />
)

const MenuButton = ({
  active,
  onClick,
  title,
  children,
}: {
  active?: boolean
  onClick: () => void
  title?: string
  children: ReactNode
}) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={cn(
      'flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted',
      active && 'bg-muted text-foreground',
    )}
  >
    {children}
  </button>
)

type SlashItem = {
  id: string
  label: string
  icon: ReactNode
  run: (editor: Editor, openImagePicker: () => void) => void
}

const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'h2',
    label: 'Заголовок',
    icon: <Heading2 className="size-4" />,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'bullet',
    label: 'Маркированный список',
    icon: <List className="size-4" />,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'ordered',
    label: 'Нумерованный список',
    icon: <ListOrdered className="size-4" />,
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'image',
    label: 'Изображение',
    icon: <ImagePlus className="size-4" />,
    run: (_editor, openImagePicker) => openImagePicker(),
  },
  {
    id: 'code',
    label: 'Блок кода',
    icon: <Code className="size-4" />,
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
]

const isEditorReallyEmpty = (editor: Editor) => {
  if (!editor.isEmpty) return false
  let hasImage = false
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'image') {
      hasImage = true
      return false
    }
    return true
  })
  return !hasImage
}

const NotionCanvasEditor = ({
  value,
  onChange,
  onBlurSave,
  placeholder = 'Напишите что-нибудь или нажмите «/» для доп. функций…',
  autoFocus = false,
  compact = false,
  className,
}: {
  value: string
  onChange?: (html: string) => void
  onBlurSave?: (html: string) => void
  placeholder?: string
  autoFocus?: boolean
  compact?: boolean
  className?: string
}) => {
  const [, rerender] = useReducer((count: number) => count + 1, 0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const editorRef = useRef<Editor | null>(null)

  const [bubblePos, setBubblePos] = useState<{ top: number; left: number } | null>(null)
  const [slashMenu, setSlashMenu] = useState<{ top: number; left: number; query: string; from: number; index: number } | null>(null)
  const slashMenuRef = useRef(slashMenu)
  slashMenuRef.current = slashMenu

  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const uploadAndInsertFiles = useCallback(async (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'))
    if (imageFiles.length === 0) return

    setIsUploading(true)
    setUploadError(null)
    try {
      for (const file of imageFiles) {
        const { url } = await api.uploadImage(file)
        const currentEditor = editorRef.current
        if (currentEditor) {
          currentEditor
            .chain()
            .focus()
            .insertContent([{ type: 'image', attrs: { src: url } }, { type: 'paragraph' }])
            .run()
        }
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Ошибка загрузки изображения')
    } finally {
      setIsUploading(false)
    }
  }, [])

  const openImagePicker = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const executeSlashItem = useCallback(
    (item: SlashItem) => {
      const currentEditor = editorRef.current
      const currentSlash = slashMenuRef.current
      if (!currentEditor || !currentSlash) return

      const { to } = currentEditor.state.selection
      currentEditor.chain().focus().deleteRange({ from: currentSlash.from, to }).run()
      setSlashMenu(null)
      item.run(currentEditor, openImagePicker)
    },
    [openImagePicker],
  )

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Underline,
      ImageNode,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'text-primary underline underline-offset-2',
        },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || '',
    editorProps: {
      attributes: {
        class: 'rich-text-editor__content outline-none',
      },
      handlePaste: (_view, event) => {
        const items = Array.from(event.clipboardData?.items ?? [])
        const imageFiles = items
          .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
          .map((item) => item.getAsFile())
          .filter((file): file is File => file !== null)

        if (imageFiles.length > 0) {
          event.preventDefault()
          void uploadAndInsertFiles(imageFiles)
          return true
        }
        return false
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'))
        if (files.length > 0) {
          event.preventDefault()
          void uploadAndInsertFiles(files)
          return true
        }
        return false
      },
      handleKeyDown: (_view, event) => {
        const currentSlash = slashMenuRef.current
        if (!currentSlash) return false

        const filtered = SLASH_ITEMS.filter((item) =>
          item.label.toLowerCase().includes(currentSlash.query.toLowerCase()),
        )

        if (event.key === 'Escape') {
          setSlashMenu(null)
          return true
        }
        if (filtered.length === 0) return false

        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setSlashMenu((prev) => (prev ? { ...prev, index: (prev.index + 1) % filtered.length } : null))
          return true
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setSlashMenu((prev) => (prev ? { ...prev, index: (prev.index - 1 + filtered.length) % filtered.length } : null))
          return true
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          const chosen = filtered[currentSlash.index] ?? filtered[0]
          if (chosen) executeSlashItem(chosen)
          return true
        }
        return false
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const html = isEditorReallyEmpty(currentEditor) ? '' : currentEditor.getHTML()
      onChange?.(html)
    },
    onBlur: ({ editor: currentEditor }) => {
      setBubblePos(null)
      setSlashMenu(null)
      const html = isEditorReallyEmpty(currentEditor) ? '' : currentEditor.getHTML()
      onBlurSave?.(html)
    },
  })

  editorRef.current = editor

  useEffect(() => {
    if (!editor) return
    const current = isEditorReallyEmpty(editor) ? '' : editor.getHTML()
    const normalized = value || ''
    if (current !== normalized) {
      editor.commands.setContent(normalized, { emitUpdate: false })
    }
  }, [editor, value])

  useEffect(() => {
    if (autoFocus && editor) {
      editor.commands.focus('end')
    }
  }, [autoFocus, editor])

  useEffect(() => {
    if (!editor) return

    const updateOverlays = () => {
      rerender()

      const container = containerRef.current
      if (!editor.isFocused || !container) {
        setBubblePos(null)
        setSlashMenu(null)
        return
      }

      const { selection } = editor.state
      const containerRect = container.getBoundingClientRect()

      // 1. Floating selection toolbar when text is selected
      if (!selection.empty) {
        setSlashMenu(null)
        const domSelection = window.getSelection()
        if (!domSelection || domSelection.rangeCount === 0) {
          setBubblePos(null)
          return
        }
        const rect = domSelection.getRangeAt(0).getBoundingClientRect()
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          setBubblePos(null)
          return
        }
        const left = Math.max(0, Math.min(rect.left - containerRect.left, Math.max(0, containerRect.width - 340)))
        const top = rect.top - containerRect.top - 42
        setBubblePos({ top, left })
        return
      }

      setBubblePos(null)

      // 2. Slash "/" command menu when typing "/" at start of paragraph
      const { $from } = selection
      if ($from.parent.type.name === 'paragraph') {
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\n', '\0')
        const match = /^\/([^\s/]*)$/.exec(textBefore)
        if (match) {
          const coords = editor.view.coordsAtPos(selection.from)
          const left = Math.max(0, Math.min(coords.left - containerRect.left, Math.max(0, containerRect.width - 220)))
          const top = coords.bottom - containerRect.top + 6
          const slashFrom = selection.from - textBefore.length
          setSlashMenu((prev) => ({
            top,
            left,
            query: match[1] ?? '',
            from: slashFrom,
            index: prev && prev.query === (match[1] ?? '') ? prev.index : 0,
          }))
          return
        }
      }

      setSlashMenu(null)
    }

    editor.on('transaction', updateOverlays)
    editor.on('selectionUpdate', updateOverlays)

    return () => {
      editor.off('transaction', updateOverlays)
      editor.off('selectionUpdate', updateOverlays)
    }
  }, [editor])

  if (!editor) {
    return null
  }

  const setLink = () => {
    const previousUrl = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Ссылка', previousUrl ?? 'https://')

    if (url === null) return

    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }

    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const filteredSlashItems = slashMenu
    ? SLASH_ITEMS.filter((item) => item.label.toLowerCase().includes(slashMenu.query.toLowerCase()))
    : []

  return (
    <div
      ref={containerRef}
      className={cn(
        'rich-text-editor relative text-sm',
        compact && 'rich-text-editor--inline -mx-2 rounded-md px-2 py-1.5 text-[13px] transition-colors hover:bg-muted/25 focus-within:bg-muted/15',
        className,
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length > 0) {
            void uploadAndInsertFiles(files)
          }
        }}
      />

      {bubblePos ? (
        <div
          style={{ top: bubblePos.top, left: bubblePos.left }}
          className="absolute z-30 flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-md"
          onMouseDown={(event) => {
            event.preventDefault()
          }}
        >
          <MenuButton title="Жирный" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
            <Bold className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Курсив" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Подчёркнутый" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <UnderlineIcon className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Зачёркнутый" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
            <Strikethrough className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Код" active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}>
            <Code className="h-3.5 w-3.5" />
          </MenuButton>
          <div className="mx-1 h-4 w-px bg-border" />
          <MenuButton title="Заголовок" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
            <Heading2 className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Список" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Нумерованный список" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Ссылка" active={editor.isActive('link')} onClick={setLink}>
            <Link2 className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton title="Вставить изображение" onClick={openImagePicker}>
            <ImagePlus className="h-3.5 w-3.5" />
          </MenuButton>
        </div>
      ) : null}

      {slashMenu && filteredSlashItems.length > 0 ? (
        <div
          style={{ top: slashMenu.top, left: slashMenu.left }}
          className="absolute z-30 min-w-[210px] rounded-lg border border-border bg-popover p-1 shadow-md"
          onMouseDown={(event) => {
            event.preventDefault()
          }}
        >
          {filteredSlashItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => executeSlashItem(item)}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent',
                idx === slashMenu.index && 'bg-accent text-accent-foreground',
              )}
            >
              <span className="text-muted-foreground">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      <EditorContent editor={editor} />

      {isUploading ? (
        <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" />
          <span>Загрузка изображения…</span>
        </div>
      ) : null}
      {uploadError ? <div className="mt-1 text-xs text-destructive">{uploadError}</div> : null}
    </div>
  )
}

export const RichTextEditor = (props: {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  autoFocus?: boolean
  className?: string
}) => {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setReady(true))
    return () => window.cancelAnimationFrame(id)
  }, [])

  const placeholderText = props.placeholder ?? 'Напишите что-нибудь или нажмите «/» для доп. функций…'

  if (!ready) {
    return (
      <div className={cn('rich-text-editor text-sm', props.className)}>
        {props.value ? (
          <div className="rich-text-editor__content" dangerouslySetInnerHTML={{ __html: props.value }} />
        ) : (
          <div className="rich-text-editor__content text-muted-foreground">{placeholderText}</div>
        )}
      </div>
    )
  }

  return <NotionCanvasEditor {...props} placeholder={placeholderText} />
}

export const InlineRichTextEditor = ({
  value,
  onSave,
  placeholder = 'Нажмите, чтобы добавить описание, или введите «/»…',
  className,
}: {
  value: string
  onSave: (html: string) => void
  placeholder?: string
  className?: string
}) => {
  const lastSavedRef = useRef(value || '')
  const saveTimerRef = useRef<number | null>(null)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  useEffect(() => {
    lastSavedRef.current = value || ''
  }, [value])

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
      }
    }
  }, [])

  const flushSave = useCallback((nextHtml: string) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    if (nextHtml !== lastSavedRef.current) {
      lastSavedRef.current = nextHtml
      onSaveRef.current(nextHtml)
    }
  }, [])

  return (
    <NotionCanvasEditor
      value={value}
      placeholder={placeholder}
      compact
      className={className}
      onChange={(html) => {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current)
        }
        saveTimerRef.current = window.setTimeout(() => {
          flushSave(html)
        }, 700)
      }}
      onBlurSave={(html) => {
        flushSave(html)
      }}
    />
  )
}
