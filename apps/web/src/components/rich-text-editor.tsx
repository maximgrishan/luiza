import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  Underline as UnderlineIcon,
} from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/utils'

export const RichTextContent = ({ html, className }: { html: string; className?: string }) => (
  <div className={cn('rich-text-editor__content', className)} dangerouslySetInnerHTML={{ __html: html }} />
)

const MenuButton = ({
  active,
  onClick,
  children,
}: {
  active?: boolean
  onClick: () => void
  children: ReactNode
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted',
      active && 'bg-muted text-foreground',
    )}
  >
    {children}
  </button>
)

export const RichTextEditor = ({
  value,
  onChange,
  placeholder = 'Добавьте описание…',
  autoFocus = false,
}: {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  autoFocus?: boolean
}) => {
  const [, rerender] = useReducer((count: number) => count + 1, 0)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Underline,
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
    },
    onUpdate: ({ editor: currentEditor }) => {
      onChange(currentEditor.isEmpty ? '' : currentEditor.getHTML())
    },
  })

  useEffect(() => {
    if (!editor) {
      return
    }

    const current = editor.isEmpty ? '' : editor.getHTML()
    if (current !== value) {
      editor.commands.setContent(value || '', { emitUpdate: false })
    }
  }, [editor, value])

  useEffect(() => {
    if (!editor) {
      return
    }

    const update = () => {
      rerender()
    }

    editor.on('transaction', update)
    editor.on('selectionUpdate', update)

    return () => {
      editor.off('transaction', update)
      editor.off('selectionUpdate', update)
    }
  }, [editor])

  useEffect(() => {
    if (autoFocus && editor) {
      editor.commands.focus('end')
    }
  }, [autoFocus, editor])

  if (!editor) {
    return null
  }

  const setLink = () => {
    const previousUrl = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Ссылка', previousUrl ?? 'https://')

    if (url === null) {
      return
    }

    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }

    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  return (
    <div className="rich-text-editor rounded-md border bg-background">
      <div
        className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 p-1"
        onMouseDown={(event) => {
          event.preventDefault()
        }}
      >
        <MenuButton active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <UnderlineIcon className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}>
          <Code className="h-3.5 w-3.5" />
        </MenuButton>
        <div className="mx-1 h-4 w-px bg-border" />
        <MenuButton active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading2 className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered className="h-3.5 w-3.5" />
        </MenuButton>
        <MenuButton active={editor.isActive('link')} onClick={setLink}>
          <Link2 className="h-3.5 w-3.5" />
        </MenuButton>
      </div>
      <div className="px-3 py-2">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

export const InlineRichTextEditor = ({
  value,
  onSave,
  placeholder = 'Нажмите, чтобы добавить описание…',
  className,
}: {
  value: string
  onSave: (html: string) => void
  placeholder?: string
  className?: string
}) => {
  const [, rerender] = useReducer((count: number) => count + 1, 0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const lastSavedRef = useRef(value || '')
  const saveTimerRef = useRef<number | null>(null)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  const [bubblePos, setBubblePos] = useState<{ top: number; left: number } | null>(null)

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

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Underline,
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
        class: 'rich-text-editor__content min-h-[1.75rem] outline-none',
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const html = currentEditor.isEmpty ? '' : currentEditor.getHTML()
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
      }
      saveTimerRef.current = window.setTimeout(() => {
        flushSave(html)
      }, 700)
    },
    onBlur: ({ editor: currentEditor }) => {
      setBubblePos(null)
      const html = currentEditor.isEmpty ? '' : currentEditor.getHTML()
      flushSave(html)
    },
  })

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!editor) return
    const normalized = value || ''
    lastSavedRef.current = normalized
    const current = editor.isEmpty ? '' : editor.getHTML()
    if (current !== normalized) {
      editor.commands.setContent(normalized, { emitUpdate: false })
    }
  }, [editor, value])

  useEffect(() => {
    if (!editor) return

    const updateSelection = () => {
      rerender()

      if (!editor.isFocused || editor.state.selection.empty) {
        setBubblePos(null)
        return
      }

      const domSelection = window.getSelection()
      const container = containerRef.current
      if (!domSelection || domSelection.rangeCount === 0 || !container) {
        setBubblePos(null)
        return
      }

      const rect = domSelection.getRangeAt(0).getBoundingClientRect()
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setBubblePos(null)
        return
      }

      const containerRect = container.getBoundingClientRect()
      const left = Math.max(0, Math.min(rect.left - containerRect.left, Math.max(0, containerRect.width - 310)))
      const top = rect.top - containerRect.top - 42

      setBubblePos({ top, left })
    }

    editor.on('transaction', updateSelection)
    editor.on('selectionUpdate', updateSelection)

    return () => {
      editor.off('transaction', updateSelection)
      editor.off('selectionUpdate', updateSelection)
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

  return (
    <div
      ref={containerRef}
      className={cn(
        'rich-text-editor rich-text-editor--inline relative -mx-2 rounded-md px-2 py-1.5 text-[13px] transition-colors hover:bg-muted/30 focus-within:bg-muted/20',
        className,
      )}
    >
      {bubblePos ? (
        <div
          style={{ top: bubblePos.top, left: bubblePos.left }}
          className="absolute z-30 flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-md"
          onMouseDown={(event) => {
            event.preventDefault()
          }}
        >
          <MenuButton active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
            <Bold className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <UnderlineIcon className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
            <Strikethrough className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}>
            <Code className="h-3.5 w-3.5" />
          </MenuButton>
          <div className="mx-1 h-4 w-px bg-border" />
          <MenuButton active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
            <Heading2 className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered className="h-3.5 w-3.5" />
          </MenuButton>
          <MenuButton active={editor.isActive('link')} onClick={setLink}>
            <Link2 className="h-3.5 w-3.5" />
          </MenuButton>
        </div>
      ) : null}
      <EditorContent editor={editor} />
    </div>
  )
}
