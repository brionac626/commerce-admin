import { ExternalLink } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function SettingsPage() {
  const entries = [
    { label: '品牌名稱', value: brandConfig.name },
    { label: '品牌 Slug', value: brandConfig.slug, mono: true },
    { label: '預設幣別', value: brandConfig.defaultCurrency, mono: true },
    { label: '低庫存警戒門檻', value: `${brandConfig.lowStockThreshold} 件` },
    {
      label: 'API 連線模式',
      value: brandConfig.apiBaseUrl ? brandConfig.apiBaseUrl : '同源反向代理 (/api → commerce-core)',
      mono: Boolean(brandConfig.apiBaseUrl),
    },
    { label: '購物前台網址', value: brandConfig.storefrontUrl, href: brandConfig.storefrontUrl },
    { label: 'Mock 金流模擬器網址', value: brandConfig.paymentMockUrl, href: brandConfig.paymentMockUrl },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="m-0 text-2xl font-bold text-[var(--text)]">單品牌設定預覽</h1>
        <p className="mt-1 mb-0 text-sm text-[var(--muted)]">
          檢視目前部署實例的品牌參數與設計 Token（Single-Tenant Template）
        </p>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>品牌與服務端點組態</CardTitle>
            <CardDescription>
              複製本範本建立新品牌商城時，透過{' '}
              <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">VITE_BRAND_*</code>{' '}
              與後端{' '}
              <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">brand.yaml</code>{' '}
              同步調整
            </CardDescription>
          </div>
          <Badge tone="info" icon="●">Single-Tenant</Badge>
        </CardHeader>

        <dl className="m-0 divide-y divide-[var(--border-subtle)] text-sm">
          {entries.map((entry) => (
            <div key={entry.label} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:items-center">
              <dt className="font-medium text-[var(--muted)]">{entry.label}</dt>
              <dd className={`m-0 text-[var(--text)] ${entry.mono ? 'font-mono text-xs' : ''}`}>
                {entry.href ? (
                  <a
                    href={entry.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--accent)] no-underline hover:underline"
                  >
                    {entry.value}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  entry.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>主題設計 Token 預覽</CardTitle>
            <CardDescription>
              由{' '}
              <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">src/index.css</code>{' '}
              CSS Custom Properties 控制，無須修改元件即可換皮
            </CardDescription>
          </div>
        </CardHeader>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { name: '主品牌色', varName: '--accent' },
            { name: '頁面底色', varName: '--bg' },
            { name: '卡片表面', varName: '--surface' },
            { name: '次要表面', varName: '--surface-alt' },
          ].map((sw) => (
            <div
              key={sw.varName}
              className="overflow-hidden rounded-lg border border-[var(--border-subtle)]"
            >
              <div className="h-12" style={{ background: `var(${sw.varName})` }} />
              <div className="p-2.5 text-xs">
                <p className="m-0 font-semibold text-[var(--text)]">{sw.name}</p>
                <p className="m-0 font-mono text-[var(--muted)]">{sw.varName}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>新品牌開站檢核清單</CardTitle>
            <CardDescription>將本 Demo 範本複用至獨立個人或品牌電商時的快速設定項目</CardDescription>
          </div>
        </CardHeader>
        <ul className="m-0 list-disc space-y-2 pl-5 text-sm text-[var(--text)]">
          <li>
            更新{' '}
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">commerce-backend/brand.yaml</code>{' '}
            中的品牌名稱、預設幣別與低庫存門檻。
          </li>
          <li>
            將{' '}
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">PAYMENT_PROVIDER</code>{' '}
            由{' '}
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">mock</code>{' '}
            替換為真實金流 Adapter（綠界／藍新／LINE Pay／Stripe）。
          </li>
          <li>將 MinIO 物件儲存端點切換為 AWS S3 或 Cloudflare R2。</li>
          <li>
            於{' '}
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">commerce-admin</code>{' '}
            與{' '}
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">commerce-storefront</code>{' '}
            調整{' '}
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">VITE_BRAND_*</code>、
            <code className="rounded bg-[var(--surface-alt)] px-1.5 py-0.5 font-mono text-xs">BRAND_PRESET</code>{' '}
            與 Favicon。
          </li>
        </ul>
      </Card>
    </div>
  );
}
