import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import {
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { NativeDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: '營運概覽', icon: LayoutDashboard, exact: true },
  { to: '/products', label: '商品管理', icon: Package, exact: false },
  { to: '/categories', label: '分類管理', icon: FolderTree, exact: false },
  { to: '/orders', label: '訂單管理', icon: ShoppingBag, exact: false },
  { to: '/settings', label: '品牌設定', icon: Settings, exact: false },
];

function getInitialTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const current = document.documentElement.getAttribute('data-theme');
  return current === 'dark' ? 'dark' : 'light';
}

export function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem('commerce_admin_theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  const isActive = (to: string, exact: boolean) =>
    exact ? location.pathname === to : location.pathname === to || location.pathname.startsWith(`${to}/`);

  const activeLabel =
    NAV_ITEMS.find((item) => isActive(item.to, item.exact))?.label || '管理後台';

  const renderNavLinks = () => (
    <nav aria-label="後台主選單" className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.to, item.exact);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium no-underline transition-colors',
              active
                ? 'bg-[var(--accent)] font-semibold text-[var(--accent-fg)]'
                : 'text-[var(--text)] hover:bg-[var(--surface-alt)]',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface)] lg:flex">
        <div className="border-b border-[var(--border-subtle)] px-5 py-4">
          <p className="m-0 text-base font-bold text-[var(--accent)]">{brandConfig.name}</p>
          <p className="m-0 text-xs text-[var(--muted)]">Commerce Admin MVP</p>
        </div>
        <div className="flex-1 p-3">{renderNavLinks()}</div>
        <div className="border-t border-[var(--border-subtle)] p-4 text-xs text-[var(--muted)]">
          <p className="m-0 font-semibold text-[var(--text)]">{user?.displayName}</p>
          <p className="m-0 truncate">{user?.email}</p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      <NativeDialog
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title={brandConfig.name}
        description="Commerce Admin 導覽"
        variant="drawer-left"
      >
        <div className="space-y-6">
          {renderNavLinks()}
          <div className="border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--muted)]">
            <p className="m-0 font-semibold text-[var(--text)]">{user?.displayName}</p>
            <p className="m-0 truncate">{user?.email}</p>
          </div>
        </div>
      </NativeDialog>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface)] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="開啟側邊選單"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
            <span className="text-sm font-semibold text-[var(--text)]">{activeLabel}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label={theme === 'dark' ? '切換為淺色主題' : '切換為深色主題'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">淺色</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">深色</span>
                </>
              )}
            </Button>
            <Button variant="ghost" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">登出</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
