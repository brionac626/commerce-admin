import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowUpDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import {
  extractProblemMessage,
  formatDateTime,
  formatMoney,
  PRODUCT_STATUS_META,
} from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';

type Product = components['schemas']['Product'];
type ProductStatus = Product['status'];

export function ProductsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();

  const [statusFilter, setStatusFilter] = useState<'' | ProductStatus>('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/categories');
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入分類'));
      return data.items;
    },
  });

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categoriesQuery.data ?? []) map.set(c.id, c.name);
    return map;
  }, [categoriesQuery.data]);

  const productsQuery = useQuery({
    queryKey: ['admin-products', statusFilter, searchQuery, page],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/products', {
        params: {
          query: {
            status: statusFilter || undefined,
            q: searchQuery || undefined,
            page,
            pageSize: 20,
          },
        },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入商品列表'));
      return data;
    },
  });

  const batchStatusMutation = useMutation({
    mutationFn: async ({ products, nextStatus }: { products: Product[]; nextStatus: ProductStatus }) => {
      for (const p of products) {
        const { error } = await api.PUT('/api/v1/admin/products/{productId}', {
          params: { path: { productId: p.id } },
          body: {
            slug: p.slug,
            title: p.title,
            description: p.description ?? '',
            status: nextStatus,
            categoryId: p.categoryId,
            imageUrls: p.imageUrls,
            skus: p.skus.map((sku) => ({
              skuCode: sku.skuCode,
              attributes: sku.attributes,
              price: sku.price,
              stockQty: sku.stockQty,
              isActive: sku.isActive,
            })),
          },
        });
        if (error) throw new Error(extractProblemMessage(error, `更新 ${p.title} 失敗`));
      }
    },
    onSuccess: (_data, vars) => {
      notify(`已批次將 ${vars.products.length} 筆商品設為「${PRODUCT_STATUS_META[vars.nextStatus].label}」`, 'ok');
      setRowSelection({});
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : '批次更新失敗', 'err'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (productId: string) => {
      const { error } = await api.DELETE('/api/v1/admin/products/{productId}', {
        params: { path: { productId } },
      });
      if (error) throw new Error(extractProblemMessage(error, '刪除商品失敗'));
    },
    onSuccess: () => {
      notify('商品已刪除或封存', 'ok');
      setDeleteTarget(null);
      setRowSelection({});
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : '刪除商品失敗', 'err');
      setDeleteTarget(null);
    },
  });

  const items = productsQuery.data?.items ?? [];
  const pagination = productsQuery.data?.pagination;

  const columns = useMemo<ColumnDef<Product>[]>(
    () => [
      {
        id: 'select',
        enableSorting: false,
        header: ({ table }) => (
          <input
            type="checkbox"
            aria-label="全選目前頁面商品"
            className="h-4 w-4 cursor-pointer"
            checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`選取 ${row.original.title}`}
            className="h-4 w-4 cursor-pointer"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
          />
        ),
      },
      {
        accessorKey: 'title',
        header: '商品',
        cell: ({ row }) => {
          const p = row.original;
          const thumb = p.imageUrls[0];
          return (
            <div className="flex items-center gap-2.5">
              {thumb ? (
                <img
                  src={thumb}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-md border border-[var(--border-subtle)] object-cover"
                />
              ) : (
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-alt)] text-xs text-[var(--muted)]">
                  無圖
                </div>
              )}
              <div className="min-w-0 max-w-[11rem]">
                <p className="m-0 truncate font-semibold text-[var(--text)]">{p.title}</p>
                <p className="m-0 truncate font-mono text-xs text-[var(--muted)]">{p.slug}</p>
              </div>
            </div>
          );
        },
      },
      {
        id: 'category',
        accessorFn: (p) => categoryMap.get(p.categoryId) ?? '未分類',
        header: '分類',
        cell: ({ getValue }) => {
          const val = getValue<string>();
          return (
            <span className="block max-w-[6.5rem] truncate" title={val}>
              {val}
            </span>
          );
        },
      },
      {
        id: 'price',
        accessorFn: (p) => (p.skus.length > 0 ? Math.min(...p.skus.map((s) => s.price.amountMinor)) : 0),
        header: '價格區間',
        cell: ({ row }) => {
          const skus = row.original.skus;
          if (skus.length === 0) return '—';
          const currency = skus[0].price.currency;
          const min = Math.min(...skus.map((s) => s.price.amountMinor));
          const max = Math.max(...skus.map((s) => s.price.amountMinor));
          if (min === max) return <span className="tabular-nums whitespace-nowrap">{formatMoney({ amountMinor: min, currency })}</span>;
          return (
            <span className="tabular-nums whitespace-nowrap">
              {formatMoney({ amountMinor: min, currency })} – {formatMoney({ amountMinor: max, currency })}
            </span>
          );
        },
      },
      {
        id: 'stock',
        accessorFn: (p) => p.skus.reduce((sum, s) => sum + (s.isActive ? s.stockQty : 0), 0),
        header: '庫存 / SKU',
        cell: ({ row, getValue }) => {
          const qty = getValue<number>();
          return (
            <div className="leading-tight whitespace-nowrap">
              <p className={`m-0 tabular-nums font-medium ${qty <= 5 ? 'text-[var(--warn-fg)]' : ''}`}>
                {qty}
              </p>
              <p className="m-0 text-xs text-[var(--muted)] tabular-nums">
                {row.original.skus.length} SKU
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: '狀態',
        cell: ({ row }) => {
          const meta = PRODUCT_STATUS_META[row.original.status];
          return (
            <Badge tone={meta.tone} icon={meta.icon}>
              {meta.label}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'updatedAt',
        header: '更新時間',
        cell: ({ row }) => {
          const dt = new Date(row.original.updatedAt);
          if (Number.isNaN(dt.getTime())) {
            return (
              <span className="whitespace-nowrap text-xs text-[var(--muted)]">
                {formatDateTime(row.original.updatedAt)}
              </span>
            );
          }
          const dateText = new Intl.DateTimeFormat('zh-TW', {
            month: '2-digit',
            day: '2-digit',
          }).format(dt);
          const timeText = new Intl.DateTimeFormat('zh-TW', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }).format(dt);
          return (
            <div className="leading-tight whitespace-nowrap text-xs text-[var(--muted)] tabular-nums" title={formatDateTime(row.original.updatedAt)}>
              <p className="m-0">{dateText}</p>
              <p className="m-0">{timeText}</p>
            </div>
          );
        },
      },
      {
        id: 'actions',
        enableSorting: false,
        header: '操作',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" asChild>
              <Link to={`/products/${row.original.id}/edit`} className="px-2.5 no-underline">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                編輯
              </Link>
            </Button>
            <Button variant="danger" size="sm" className="px-2.5" onClick={() => setDeleteTarget(row.original)}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              刪除
            </Button>
          </div>
        ),
      },
    ],
    [categoryMap],
  );

  const table = useReactTable({
    data: items,
    columns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const selectedProducts = table.getSelectedRowModel().rows.map((r) => r.original);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-2xl font-bold text-[var(--text)]">商品管理</h1>
          <p className="mt-1 mb-0 text-sm text-[var(--muted)]">
            管理商品上下架、多規格 SKU 庫存價格、批次狀態變更與 MinIO 商品圖檔
          </p>
        </div>
        <Button asChild>
          <Link to="/products/new" className="no-underline">
            <Plus className="h-4 w-4" aria-hidden="true" />
            新增商品
          </Link>
        </Button>
      </div>

      {/* Filters & Search */}
      <search className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="篩選商品狀態">
          {([
            ['', '全部'],
            ['active', '上架中'],
            ['draft', '草稿'],
            ['archived', '已封存'],
          ] as Array<['' | ProductStatus, string]>).map(([val, label]) => (
            <Button
              key={val || 'all'}
              size="sm"
              variant={statusFilter === val ? 'primary' : 'outline'}
              aria-pressed={statusFilter === val}
              onClick={() => {
                setStatusFilter(val);
                setPage(1);
                setRowSelection({});
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <form
          className="flex w-full gap-2 sm:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput.trim());
            setPage(1);
          }}
        >
          <Input
            type="search"
            aria-label="搜尋商品名稱或描述"
            placeholder="搜尋商品標題或描述…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="sm:w-64"
          />
          <Button type="submit" variant="outline">
            <Search className="h-4 w-4" aria-hidden="true" />
            搜尋
          </Button>
        </form>
      </search>

      {/* Batch Action Bar */}
      {selectedProducts.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm">
          <span className="font-semibold text-[var(--text)]">
            已選取 {selectedProducts.length} 筆商品
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={batchStatusMutation.isPending}
              onClick={() => batchStatusMutation.mutate({ products: selectedProducts, nextStatus: 'active' })}
            >
              批次上架
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={batchStatusMutation.isPending}
              onClick={() => batchStatusMutation.mutate({ products: selectedProducts, nextStatus: 'draft' })}
            >
              批次轉草稿
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={batchStatusMutation.isPending}
              onClick={() => batchStatusMutation.mutate({ products: selectedProducts, nextStatus: 'archived' })}
            >
              批次封存
            </Button>
          </div>
        </div>
      ) : null}

      {/* TanStack Table */}
      <div tabIndex={0} role="region" aria-label="商品列表表格" className="table-wrapper">
        <table className="admin-table">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th key={header.id} scope="col">
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--text)] hover:text-[var(--accent)]"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {productsQuery.isLoading ? (
              <tr>
                <td colSpan={columns.length} className="text-center text-[var(--muted)]">
                  載入商品中…
                </td>
              </tr>
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="text-center text-[var(--muted)]">
                  目前沒有符合條件的商品。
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

      {/* Pagination */}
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

      <NativeDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="確認刪除商品"
        description={`確定要刪除「${deleteTarget?.title ?? ''}」嗎？若此商品已被歷史訂單引用，後端將自動改為封存（archived）。`}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" autoFocus onClick={() => setDeleteTarget(null)}>
            取消
          </Button>
          <Button
            variant="danger"
            disabled={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
          >
            {deleteMutation.isPending ? '處理中…' : '確認刪除'}
          </Button>
        </div>
      </NativeDialog>
    </div>
  );
}
