import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, PackageCheck, ReceiptText, Wallet } from 'lucide-react';
import { api } from '@/api/client';
import { brandConfig } from '@/config/brand';
import {
  extractProblemMessage,
  formatDateTime,
  formatMoney,
  ORDER_STATUS_META,
} from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function DashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/dashboard/summary');
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入營運摘要'));
      return data;
    },
  });

  const recentOrdersQuery = useQuery({
    queryKey: ['recent-orders'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/orders', {
        params: { query: { page: 1, pageSize: 5 } },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入近期訂單'));
      return data.items;
    },
  });

  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-2xl font-bold text-[var(--text)]">營運概覽</h1>
          <p className="mt-1 mb-0 text-sm text-[var(--muted)]">
            {brandConfig.name} 即時銷售摘要、待出貨訂單與低庫存預警
          </p>
        </div>
        <Button asChild>
          <Link to="/products/new" className="no-underline">
            新增商品
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* KPI Strip */}
      <section aria-label="核心營運指標" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="space-y-2">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-sm font-medium">已付款營收</span>
            <Wallet className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="m-0 text-2xl font-bold tabular-nums text-[var(--text)]">
            {summaryQuery.isLoading ? '…' : formatMoney(summary?.paidRevenue)}
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-sm font-medium">總訂單數</span>
            <ReceiptText className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="m-0 text-2xl font-bold tabular-nums text-[var(--text)]">
            {summaryQuery.isLoading ? '…' : (summary?.totalOrders ?? 0)}
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-sm font-medium">待出貨訂單</span>
            <PackageCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="m-0 text-2xl font-bold tabular-nums text-[var(--text)]">
            {summaryQuery.isLoading ? '…' : (summary?.pendingShipmentCount ?? 0)}
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-sm font-medium">低庫存 SKU（≤ {brandConfig.lowStockThreshold}）</span>
            <AlertTriangle className="h-4 w-4 text-[var(--warn-fg)]" aria-hidden="true" />
          </div>
          <p className="m-0 text-2xl font-bold tabular-nums text-[var(--text)]">
            {summaryQuery.isLoading ? '…' : (summary?.lowStockSkus.length ?? 0)}
          </p>
        </Card>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Low Stock Alerts */}
        <Card className="p-0 overflow-hidden">
          <div className="px-5 pt-5 pb-3">
            <CardHeader className="mb-0">
              <div>
                <CardTitle>低庫存警示清單</CardTitle>
                <CardDescription>庫存低於或等於 {brandConfig.lowStockThreshold} 件的啟用中 SKU</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/products" className="no-underline">
                  管理商品
                </Link>
              </Button>
            </CardHeader>
          </div>
          <div className="table-wrapper rounded-none border-x-0 border-b-0">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">SKU 編號</th>
                  <th scope="col">商品名稱</th>
                  <th scope="col">剩餘庫存</th>
                </tr>
              </thead>
              <tbody>
                {summaryQuery.isLoading ? (
                  <tr>
                    <td colSpan={3} className="text-center text-[var(--muted)]">
                      載入中…
                    </td>
                  </tr>
                ) : (summary?.lowStockSkus.length ?? 0) === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center text-[var(--muted)]">
                      目前沒有低庫存 SKU。
                    </td>
                  </tr>
                ) : (
                  summary?.lowStockSkus.map((sku) => (
                    <tr key={sku.skuId}>
                      <td className="font-mono text-xs font-semibold">{sku.skuCode}</td>
                      <td>{sku.productTitle}</td>
                      <td>
                        <Badge tone={sku.stockQty === 0 ? 'err' : 'warn'} icon={sku.stockQty === 0 ? '✕' : '!'}>
                          {sku.stockQty} 件
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Recent Orders */}
        <Card className="p-0 overflow-hidden">
          <div className="px-5 pt-5 pb-3">
            <CardHeader className="mb-0">
              <div>
                <CardTitle>最新訂單</CardTitle>
                <CardDescription>最近建立的 5 筆訂單動態</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/orders" className="no-underline">
                  全部訂單
                </Link>
              </Button>
            </CardHeader>
          </div>
          <div className="table-wrapper rounded-none border-x-0 border-b-0">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">訂單編號</th>
                  <th scope="col">金額</th>
                  <th scope="col">狀態</th>
                </tr>
              </thead>
              <tbody>
                {recentOrdersQuery.isLoading ? (
                  <tr>
                    <td colSpan={3} className="text-center text-[var(--muted)]">
                      載入中…
                    </td>
                  </tr>
                ) : (recentOrdersQuery.data?.length ?? 0) === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center text-[var(--muted)]">
                      目前尚未有任何訂單紀錄。
                    </td>
                  </tr>
                ) : (
                  recentOrdersQuery.data?.map((ord) => {
                    const meta = ORDER_STATUS_META[ord.status];
                    return (
                      <tr key={ord.id}>
                        <td>
                          <Link
                            to={`/orders?orderId=${ord.id}`}
                            className="font-mono text-xs font-semibold text-[var(--accent)] no-underline hover:underline"
                          >
                            {ord.orderNumber}
                          </Link>
                          <p className="m-0 text-xs text-[var(--muted)]">
                            {formatDateTime(ord.createdAt)}
                          </p>
                        </td>
                        <td className="tabular-nums font-medium">{formatMoney(ord.totalAmount)}</td>
                        <td>
                          <Badge tone={meta.tone} icon={meta.icon}>
                            {meta.label}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
