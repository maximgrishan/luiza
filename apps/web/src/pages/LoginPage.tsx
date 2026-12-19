import { zodResolver } from '@hookform/resolvers/zod'
import { authCredentialsSchema, type AuthCredentials } from '@luiza/shared'
import { useForm } from 'react-hook-form'
import { api } from '../lib/api'
import { Button, Card, CardContent, Field, Input, LuizaLogo } from '../components/ui'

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
    try {
      await api.signIn(values)
    } catch (error) {
      setError('root', {
        message: error instanceof Error ? error.message : 'Не удалось войти',
      })
      return
    }

    onSuccess()
  })

  return (
    <div className="flex h-dvh items-center justify-center overflow-hidden bg-background px-4">
      <div className="w-full max-w-sm space-y-4">
        <div className="flex flex-col items-center text-center">
          <LuizaLogo className="size-10" />
          <div className="mt-3 text-xs font-medium tracking-widest text-muted-foreground uppercase">Luiza</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Личная админ-панель</h1>
          <p className="mt-1 text-sm text-muted-foreground">Войдите через email и пароль.</p>
        </div>
        <Card>
          <CardContent>
          <form className="space-y-4" onSubmit={onSubmit} noValidate>
            <Field label="Email" error={errors.email?.message}>
              <Input type="email" placeholder="you@example.com" {...register('email')} />
            </Field>
            <Field label="Пароль" error={errors.password?.message}>
              <Input type="password" placeholder="••••••••" {...register('password')} />
            </Field>
            {errors.root?.message ? <div className="text-sm text-destructive">{errors.root.message}</div> : null}
            <Button type="submit" className="w-full" loading={isSubmitting}>
              Войти
            </Button>
          </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
