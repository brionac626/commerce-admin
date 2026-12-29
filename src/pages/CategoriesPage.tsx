import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { extractProblemMessage, slugify } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { NativeDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';

type Category = components['schemas']['Category'];

const categorySchema = z.object({
  name: z.string().trim().min(1, '請輸入分類名稱').max(80),
  slug: z
    .string()
    .trim()
    .min(1, '請輸入分類 Slug')
    .regex(/^[a-z0-9-]+$/, 'Slug 僅支援小寫英文、數字與連字號'),
  parentId: z.string(),
  sortOrder: z.coerce.number().int().min(0, '排序值不可為負數'),
  isActive: z.boolean(),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

interface TreeCategory extends Category {
  depth: number;
}

function buildCategoryTree(items: Category[]): TreeCategory[] {
  const byParent = new Map<string, Category[]>();
  const allIds = new Set(items.map((i) => i.id));
  for (const item of items) {
    const key = item.parentId && allIds.has(item.parentId) ? item.parentId : '__root__';
    const list = byParent.get(key) ?? [];
    list.push(item);
    byParent.set(key, list);
  }
  const sortFn = (a: Category, b: Category) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  const out: TreeCategory[] = [];
  const visit = (parentKey: string, depth: number) => {
    const children = (byParent.get(parentKey) ?? []).sort(sortFn);
    for (const child of children) {
      out.push({ ...child, depth });
      visit(child.id, depth + 1);
    }
  };
  visit('__root__', 0);
  return out;
}

export function CategoriesPage() {
  const qc = useQueryClient();
  const { notify } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/categories');
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入分類'));
      return data.items;
    },
  });

  const treeItems = useMemo(() => buildCategoryTree(categoriesQuery.data ?? []), [categoriesQuery.data]);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema) as any,
    defaultValues: {
      name: '',
      slug: '',
      parentId: '',
      sortOrder: 0,
      isActive: true,
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      const body = {
        name: values.name,
        slug: values.slug,
        parentId: values.parentId ? values.parentId : null,
        sortOrder: values.sortOrder,
        isActive: values.isActive,
      };
      if (editing) {
        const { data, error } = await api.PUT('/api/v1/admin/categories/{categoryId}', {
          params: { path: { categoryId: editing.id } },
          body,
        });
        if (error || !data) throw new Error(extractProblemMessage(error, '更新分類失敗'));
        return data;
      }
      const { data, error } = await api.POST('/api/v1/admin/categories', { body });
      if (error || !data) throw new Error(extractProblemMessage(error, '新增分類失敗'));
      return data;
    },
    onSuccess: () => {
      notify(editing ? '分類已更新' : '分類已新增', 'ok');
      setModalOpen(false);
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['admin-categories'] });
    },
    onError: (err) => notify(err instanceof Error ? err.message : '儲存分類失敗', 'err'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/api/v1/admin/categories/{categoryId}', {
        params: { path: { categoryId: id } },
      });
      if (error) throw new Error(extractProblemMessage(error, '刪除分類失敗'));
    },
    onSuccess: () => {
      notify('分類已刪除', 'ok');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin-categories'] });
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : '刪除分類失敗', 'err');
      setDeleteTarget(null);
    },
  });

  function openCreate() {
    setEditing(null);
    form.reset({
      name: '',
      slug: '',
      parentId: '',
      sortOrder: (categoriesQuery.data?.length ?? 0) + 1,
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(cat: Category) {
    setEditing(cat);
    form.reset({
      name: cat.name,
      slug: cat.slug,
      parentId: cat.parentId ?? '',
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
    });
    setModalOpen(true);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-2xl font-bold text-[var(--text)]">分類管理</h1>
          <p className="mt-1 mb-0 text-sm text-[var(--muted)]">
            維護樹狀商品分類、前台顯示排序與啟用狀態
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          新增分類
        </Button>
      </div>

      {categoriesQuery.isError ? (
        <Card className="border-[var(--err-bd)] bg-[var(--err-bg)] text-[var(--err-fg)]">
          {categoriesQuery.error instanceof Error ? categoriesQuery.error.message : '載入分類失敗'}
        </Card>
      ) : null}

      <div tabIndex={0} role="region" aria-label="商品分類樹清單" className="table-wrapper">
        <table className="admin-table stack-mobile">
          <thead>
            <tr>
              <th scope="col">分類名稱</th>
              <th scope="col">Slug</th>
              <th scope="col">排序</th>
              <th scope="col">狀態</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {categoriesQuery.isLoading ? (
              <tr>
                <td colSpan={5} className="text-center text-[var(--muted)]">
                  載入分類中…
                </td>
              </tr>
            ) : treeItems.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-[var(--muted)]">
                  尚未建立任何分類，請點擊右上角「新增分類」。
                </td>
              </tr>
            ) : (
              treeItems.map((cat) => (
                <tr key={cat.id}>
                  <td data-label="分類名稱">
                    <span
                      className="font-semibold text-[var(--text)]"
                      style={{ paddingInlineStart: `${cat.depth * 1.5}rem` }}
                    >
                      {cat.depth > 0 ? '└ ' : ''}
                      {cat.name}
                    </span>
                  </td>
                  <td data-label="Slug" className="font-mono text-xs text-[var(--muted)]">
                    {cat.slug}
                  </td>
                  <td data-label="排序" className="tabular-nums">
                    {cat.sortOrder}
                  </td>
                  <td data-label="狀態">
                    <Badge tone={cat.isActive ? 'ok' : 'neutral'} icon={cat.isActive ? '✓' : '−'}>
                      {cat.isActive ? '啟用' : '停用'}
                    </Badge>
                  </td>
                  <td data-label="操作">
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(cat)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        編輯
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setDeleteTarget(cat)}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        刪除
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Category Modal */}
      <NativeDialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? `編輯分類：${editing.name}` : '新增商品分類'}
        description="Slug 會用於前台網址與分類篩選參數。"
      >
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
        >
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">分類名稱 *</Label>
            <Input
              id="cat-name"
              autoFocus
              aria-invalid={Boolean(form.formState.errors.name)}
              {...form.register('name', {
                onChange: (e) => {
                  if (!editing && !form.getFieldState('slug').isDirty) {
                    form.setValue('slug', slugify(e.target.value));
                  }
                },
              })}
            />
            {form.formState.errors.name ? (
              <p className="m-0 text-xs text-[var(--err-fg)]">{form.formState.errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-slug">分類 Slug *</Label>
            <Input
              id="cat-slug"
              placeholder="e.g. seasonal-outerwear"
              spellCheck={false}
              aria-invalid={Boolean(form.formState.errors.slug)}
              {...form.register('slug')}
            />
            {form.formState.errors.slug ? (
              <p className="m-0 text-xs text-[var(--err-fg)]">{form.formState.errors.slug.message}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cat-parent">上層分類（選填）</Label>
              <Select id="cat-parent" {...form.register('parentId')}>
                <option value="">無（根分類）</option>
                {(categoriesQuery.data ?? [])
                  .filter((c) => c.id !== editing?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.slug})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-sort">排序順序</Label>
              <Input
                id="cat-sort"
                type="number"
                min={0}
                inputMode="numeric"
                {...form.register('sortOrder')}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-4 w-4" {...form.register('isActive')} />
            <span>在前台啟用此分類</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              取消
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? '儲存中…' : editing ? '儲存變更' : '建立分類'}
            </Button>
          </div>
        </form>
      </NativeDialog>

      {/* Delete Confirmation Modal */}
      <NativeDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="確認刪除分類"
        description={`確定要刪除分類「${deleteTarget?.name ?? ''}」嗎？若分類下仍有商品，後端將拒絕刪除。`}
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
            {deleteMutation.isPending ? '刪除中…' : '確認刪除'}
          </Button>
        </div>
      </NativeDialog>
    </div>
  );
}
