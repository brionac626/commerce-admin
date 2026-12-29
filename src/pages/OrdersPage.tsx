import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { Eye, Search } from 'lucide-react';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import {
  extractProblemMessage,
  formatDateTime,
  formatMoney,
  ORDER_STATUS_META,
  type OrderStatus,
} from '@/lib/format';
import { OrderDetailDrawer } from '@/components/orders/OrderDetailDrawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Order = components['schemas']['Order'];

const STATUS_TABS: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: '全部' },
  { value: 'PENDING_PAYMENT', label: '待付款' },
  { value: 'PAID', label: '已付款・待出貨' },
  { value: 'SHIPPED', label: '已出貨' },
  { value: 'REFUNDING', label: '退款中' },
  { value: 'REFUNDED', label: '已退款' },
  { value: 'CANCELLED', label: '已取消' },
];

export function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState<'' | OrderStatus>('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const selectedOrderId = searchParams.get('orderId');

  const ordersQuery = useQuery({
    queryKey: ['admin-orders', statusFilter, searchQuery, page],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/orders', {
        params: {
          query: {
            status: statusFilter || undefined,
            q: searchQuery || undefined,
            page,
            pageSize: 20,
          },
        },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入訂單列表'));
      return data;
    },
  });

  const openOrder = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('orderId', id);
    setSearchParams(next);
  };

  const closeOrder = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('orderId');
    setSearchParams(next);
  };

  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: '訂單編號',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-[var(--text)]">
            {row.original.orderNumber}
          </span>
        ),
      },
      {
        id: 'recipient',
        header: '收件人 / 地區',
        cell: ({ row }) => (
          <div>
            <p className="m-0 font-medium text-[var(--text)]">
              {row.original.shippingAddress.recipientName}
            </p>
            <p className="m-0 text-xs text-[var(--muted)]">
              {row.original.shippingAddress.city}
            </p>
          </div>
        ),
      },
      {
        id: 'total',
        header: '訂單金額',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatMoney(row.original.totalAmount)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: '狀態',
        cell: ({ row }) => {
          const meta = ORDER_STATUS_META[row.original.status];
          return (
            <Badge tone={meta.tone} icon={meta.icon}>
              {meta.label}
            </Badge>
          );
        },
      },
      {
        id: 'paymentSession',
        header: 'Mock 交易編號',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--muted)]">
            {row.original.paymentSessionId
              ? `${row.original.paymentSessionId.slice(0, 14)}…`
              : '—'}
          </span>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: '建立時間',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-[var(--muted)]">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '操作',
        cell: ({ row }) => (
          <Button variant="outline" size="sm" onClick={() => openOrder(row.original.id)}>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            檢視
          </Button>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchParams],
  );

  const items = ordersQuery.data?.items ?? [];
  const pagination = ordersQuery.data?.pagination;

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="m-0 text-2xl font-bold text-[var(--text)]">訂單管理</h1>
        <p className="mt-1 mb-0 text-sm text-[var(--muted)]">
          檢視訂單明細、Mock 金流狀態軌跡，並執行標記出貨、取消或發起 Mock 退款
        </p>
      </div>

      <search className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="依狀態篩選訂單">
          {STATUS_TABS.map((tab) => (
            <Button
              key={tab.value || 'all'}
              size="sm"
              variant={statusFilter === tab.value ? 'primary' : 'outline'}
              aria-pressed={statusFilter === tab.value}
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <form
          className="flex w-full gap-2 sm:max-w-md"
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput.trim());
            setPage(1);
          }}
        >
          <Input
            type="search"
            aria-label="搜尋訂單編號或買家 Email"
            placeholder="輸入訂單編號或買家 Email…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Button type="submit" variant="outline">
            <Search className="h-4 w-4" aria-hidden="true" />
            搜尋
          </Button>
        </form>
      </search>

      <div tabIndex={0} role="region" aria-label="全站訂單列表" className="table-wrapper">
        <table className="admin-table">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th key={h.id} scope="col">
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {ordersQuery.isLoading ? (
              <tr>
                <td colSpan={columns.length} className="text-center text-[var(--muted)]">
                  載入訂單中…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="text-center text-[var(--muted)]">
                  目前沒有符合篩選條件的訂單。
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted)]">
          <span>
            共 {pagination.totalItems} 筆 · 第 {pagination.page} / {Math.max(1, pagination.totalPages)} 頁
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              上一頁
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              下一頁
            </Button>
          </div>
        </div>
      ) : null}

      <OrderDetailDrawer orderId={selectedOrderId} onClose={closeOrder} />
    </div>
  );
}
