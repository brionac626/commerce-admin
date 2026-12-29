import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';

export function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isLoading && user) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      void navigate(from, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '登入失敗，請確認帳號與密碼');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--bg)] p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="m-0 text-2xl font-bold tracking-tight text-[var(--text)]">
            {brandConfig.name} 管理後台
          </h1>
          <p className="mt-1 mb-0 text-sm text-[var(--muted)]">
            請使用管理員帳號登入商品、SKU 與訂單營運系統
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-[var(--err-bd)] bg-[var(--err-bg)] px-3 py-2.5 text-sm text-[var(--err-fg)]"
              >
                <span aria-hidden="true">✕</span>
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="email">管理員 Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                enterKeyHint="next"
                required
                placeholder="admin@commerce.local"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">密碼</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  className="pr-11"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? '隱藏密碼' : '顯示密碼'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-md text-[var(--muted)] hover:text-[var(--text)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? '登入驗證中…' : '登入管理後台'}
            </Button>
          </form>

          <div className="mt-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-alt)] px-3.5 py-3 text-xs text-[var(--muted)]">
            <p className="m-0 mb-1 font-semibold text-[var(--text)]">Demo 預設管理員帳號</p>
            <p className="m-0 font-mono">admin@commerce.local / Admin1234!</p>
          </div>
        </Card>
      </div>
    </main>
  );
}
