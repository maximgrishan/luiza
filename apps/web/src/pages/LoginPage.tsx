import { zodResolver } from '@hookform/resolvers/zod'
import { authCredentialsSchema, type AuthCredentials } from '@laiza/shared'
import { useForm } from 'react-hook-form'
import { LoaderCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Button, Field, InputClassName, Panel } from '../components/ui'

export const LoginPage = ({ onSuccess }: { onSuccess: () => void }) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<AuthCredentials>({
    resolver: zodResolver(authCredentialsSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    const { error } = await supabase.auth.signInWithPassword(values)

    if (error) {
      setError('root', {
        message: error.message,
      })
      return
    }

    onSuccess()
  })

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--surface)] px-4">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="text-center">
          <div className="text-[12px] font-medium uppercase tracking-[0.16em] text-[var(--text-muted)]">Laiza</div>
          <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.04em] text-[var(--text-primary)]">Личная админ-панель</h1>
          <p className="mt-2 text-[14px] text-[var(--text-secondary)]">Войдите через email и пароль нового Supabase-проекта.</p>
        </div>
        <Panel className="p-6">
          <form className="space-y-4" onSubmit={onSubmit}>
            <Field label="Email" error={errors.email?.message}>
              <input type="email" className={InputClassName} placeholder="you@example.com" {...register('email')} />
            </Field>
            <Field label="Пароль" error={errors.password?.message}>
              <input type="password" className={InputClassName} placeholder="••••••••" {...register('password')} />
            </Field>
            {errors.root?.message ? <div className="text-[12px] text-[#ef4444]">{errors.root.message}</div> : null}
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Войти'}
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  )
}
