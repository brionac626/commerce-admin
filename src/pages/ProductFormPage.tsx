import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2, Wand2 } from 'lucide-react';
import { z } from 'zod';
import { api } from '@/api/client';
import { brandConfig } from '@/config/brand';
import { extractProblemMessage, slugify } from '@/lib/format';
import { generateSkuMatrix } from '@/lib/sku-matrix';
import { ImageUploader } from '@/components/products/ImageUploader';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';

const skuRowSchema = z.object({
  skuCode: z.string().trim().min(1, '請填寫 SKU 編號'),
  attributesText: z.string(),
  priceMinor: z.coerce.number().int().min(0, '價格不可為負數'),
  currency: z.string().trim().length(3, '幣別須為三碼'),
  stockQty: z.coerce.number().int().min(0, '庫存不可為負數'),
  isActive: z.boolean(),
});

const productFormSchema = z.object({
  title: z.string().trim().min(1, '請輸入商品標題').max(120),
  slug: z
    .string()
    .trim()
    .min(1, '請輸入商品 Slug')
    .regex(/^[a-z0-9-]+$/, 'Slug 僅支援小寫英文、數字與連字號'),
  description: z.string(),
  categoryId: z.string().uuid('請選擇商品分類'),
  status: z.enum(['draft', 'active', 'archived']),
  imageUrls: z.array(z.string().url()),
  skus: z
    .array(skuRowSchema)
    .min(1, '商品至少需要一個 SKU 規格')
    .superRefine((rows, ctx) => {
      const seen = new Set<string>();
      rows.forEach((row, idx) => {
        const key = row.skuCode.trim().toUpperCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            message: `重複的 SKU 編號：${row.skuCode}`,
            path: [idx, 'skuCode'],
          });
        }
        seen.add(key);
      });
    }),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

function attrsToText(attrs: Record<string, string>): string {
  return Object.entries(attrs)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

function textToAttrs(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of text.split(/[,，]/)) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

export function ProductFormPage() {
  const { productId } = useParams();
  const isEdit = Boolean(productId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { notify } = useToast();

  // SKU Matrix Generator state
  const [matrixPrefix, setMatrixPrefix] = useState('ITEM');
  const [dim1Key, setDim1Key] = useState('color');
  const [dim1Vals, setDim1Vals] = useState('BLK, WHT');
  const [dim2Key, setDim2Key] = useState('size');
  const [dim2Vals, setDim2Vals] = useState('M, L');
  const [matrixPrice, setMatrixPrice] = useState(1280);
  const [matrixStock, setMatrixStock] = useState(10);

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/categories');
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入分類'));
      return data.items;
    },
  });

  const productQuery = useQuery({
    queryKey: ['admin-product', productId],
    enabled: isEdit,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/products/{productId}', {
        params: { path: { productId: productId! } },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入商品資料'));
      return data;
    },
  });

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema) as any,
    defaultValues: {
      title: '',
      slug: '',
      description: '',
      categoryId: '',
      status: 'active',
      imageUrls: [],
      skus: [
        {
          skuCode: 'ITEM-DEFAULT-01',
          attributesText: 'color=Default',
          priceMinor: 1000,
          currency: brandConfig.defaultCurrency,
          stockQty: 10,
          isActive: true,
        },
      ],
    },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: 'skus',
  });

  useEffect(() => {
    if (productQuery.data) {
      const p = productQuery.data;
      form.reset({
        title: p.title,
        slug: p.slug,
        description: p.description ?? '',
        categoryId: p.categoryId,
        status: p.status,
        imageUrls: p.imageUrls,
        skus: p.skus.map((sku) => ({
          skuCode: sku.skuCode,
          attributesText: attrsToText(sku.attributes),
          priceMinor: sku.price.amountMinor,
          currency: sku.price.currency,
          stockQty: sku.stockQty,
          isActive: sku.isActive,
        })),
      });
    }
  }, [productQuery.data, form]);

  useEffect(() => {
    if (!isEdit && categoriesQuery.data && categoriesQuery.data.length > 0 && !form.getValues('categoryId')) {
      form.setValue('categoryId', categoriesQuery.data[0].id);
    }
  }, [isEdit, categoriesQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const body = {
        slug: values.slug,
        title: values.title,
        description: values.description,
        categoryId: values.categoryId,
        status: values.status,
        imageUrls: values.imageUrls,
        skus: values.skus.map((row) => ({
          skuCode: row.skuCode.trim(),
          attributes: textToAttrs(row.attributesText),
          price: {
            amountMinor: row.priceMinor,
            currency: row.currency.toUpperCase(),
          },
          stockQty: row.stockQty,
          isActive: row.isActive,
        })),
      };
      if (isEdit) {
        const { data, error } = await api.PUT('/api/v1/admin/products/{productId}', {
          params: { path: { productId: productId! } },
          body,
        });
        if (error || !data) throw new Error(extractProblemMessage(error, '更新商品失敗'));
        return data;
      }
      const { data, error } = await api.POST('/api/v1/admin/products', { body });
      if (error || !data) throw new Error(extractProblemMessage(error, '新增商品失敗'));
      return data;
    },
    onSuccess: () => {
      notify(isEdit ? '商品已更新' : '商品已建立', 'ok');
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-product', productId] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void navigate('/products');
    },
    onError: (err) => notify(err instanceof Error ? err.message : '儲存商品失敗', 'err'),
  });

  function handleGenerateMatrix() {
    const generated = generateSkuMatrix({
      prefix: matrixPrefix,
      dimensions: [
        { key: dim1Key, valuesText: dim1Vals },
        { key: dim2Key, valuesText: dim2Vals },
      ],
      defaultPriceMinor: matrixPrice,
      currency: brandConfig.defaultCurrency,
      defaultStockQty: matrixStock,
    });
    if (generated.length === 0) {
      notify('請至少輸入一組規格維度與逗號分隔值', 'err');
      return;
    }
    replace(
      generated.map((row) => ({
        skuCode: row.skuCode,
        attributesText: attrsToText(row.attributes),
        priceMinor: row.price.amountMinor,
        currency: row.price.currency,
        stockQty: row.stockQty,
        isActive: row.isActive,
      })),
    );
    notify(`已產生 ${generated.length} 組 SKU 規格組合`, 'ok');
  }

  function applyBatchPrice() {
    const current = form.getValues('skus');
    replace(current.map((row) => ({ ...row, priceMinor: matrixPrice })));
    notify(`已將所有 SKU 價格設為 ${matrixPrice}`, 'info');
  }

  function applyBatchStock() {
    const current = form.getValues('skus');
    replace(current.map((row) => ({ ...row, stockQty: matrixStock })));
    notify(`已將所有 SKU 庫存設為 ${matrixStock}`, 'info');
  }

  const imageUrls = form.watch('imageUrls');

  if (isEdit && productQuery.isLoading) {
    return <p className="text-sm text-[var(--muted)]">載入商品資料中…</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/products"
            className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] no-underline hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            返回商品列表
          </Link>
          <h1 className="m-0 text-2xl font-bold text-[var(--text)]">
            {isEdit ? `編輯商品：${productQuery.data?.title ?? ''}` : '新增商品'}
          </h1>
        </div>
      </div>

      <form
        className="space-y-5"
        onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
      >
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>基本資訊</CardTitle>
              <CardDescription>設定商品名稱、前台網址 Slug、所屬分類與上下架狀態</CardDescription>
            </div>
          </CardHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prod-title">商品標題 *</Label>
              <Input
                id="prod-title"
                aria-invalid={Boolean(form.formState.errors.title)}
                {...form.register('title', {
                  onChange: (e) => {
                    if (!isEdit && !form.getFieldState('slug').isDirty) {
                      const s = slugify(e.target.value);
                      if (s) form.setValue('slug', s);
                    }
                  },
                })}
              />
              {form.formState.errors.title ? (
                <p className="m-0 text-xs text-[var(--err-fg)]">{form.formState.errors.title.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-slug">商品 Slug *</Label>
              <Input
                id="prod-slug"
                placeholder="e.g. heavyweight-cotton-tee"
                spellCheck={false}
                aria-invalid={Boolean(form.formState.errors.slug)}
                {...form.register('slug')}
              />
              {form.formState.errors.slug ? (
                <p className="m-0 text-xs text-[var(--err-fg)]">{form.formState.errors.slug.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-category">商品分類 *</Label>
              <Select
                id="prod-category"
                aria-invalid={Boolean(form.formState.errors.categoryId)}
                {...form.register('categoryId')}
              >
                <option value="">請選擇分類</option>
                {(categoriesQuery.data ?? []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
              {form.formState.errors.categoryId ? (
                <p className="m-0 text-xs text-[var(--err-fg)]">{form.formState.errors.categoryId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-status">狀態 *</Label>
              <Select id="prod-status" {...form.register('status')}>
                <option value="active">上架中 (active)</option>
                <option value="draft">草稿 (draft)</option>
                <option value="archived">已封存 (archived)</option>
              </Select>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <Label htmlFor="prod-description">商品描述</Label>
            <Textarea id="prod-description" rows={4} {...form.register('description')} />
          </div>
        </Card>

        {/* MinIO Media Uploader */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>商品圖片（MinIO 預簽名直傳）</CardTitle>
              <CardDescription>第一張圖片將作為商品列表主圖；支援拖曳或點擊選取上傳</CardDescription>
            </div>
          </CardHeader>
          <ImageUploader
            value={imageUrls}
            onChange={(urls) => form.setValue('imageUrls', urls, { shouldDirty: true })}
          />
        </Card>

        {/* SKU Matrix Generator & Editor */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>多規格 SKU 矩陣管理</CardTitle>
              <CardDescription>
                可透過上方產生器快速展開笛卡兒積組合，或手動新增／編輯單一 SKU 價格與庫存（最小貨幣單位整數）
              </CardDescription>
            </div>
          </CardHeader>

          <div className="mb-5 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-alt)] p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="mx-prefix">SKU 前綴</Label>
                <Input
                  id="mx-prefix"
                  value={matrixPrefix}
                  onChange={(e) => setMatrixPrefix(e.target.value)}
                  placeholder="TEE"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mx-price">預設價格 ({brandConfig.defaultCurrency})</Label>
                <Input
                  id="mx-price"
                  type="number"
                  min={0}
                  value={matrixPrice}
                  onChange={(e) => setMatrixPrice(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mx-stock">預設庫存</Label>
                <Input
                  id="mx-stock"
                  type="number"
                  min={0}
                  value={matrixStock}
                  onChange={(e) => setMatrixStock(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid grid-cols-[6rem_1fr] gap-2">
                <div className="space-y-1">
                  <Label htmlFor="mx-d1k">維度 1</Label>
                  <Input id="mx-d1k" value={dim1Key} onChange={(e) => setDim1Key(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mx-d1v">值（逗號分隔）</Label>
                  <Input id="mx-d1v" value={dim1Vals} onChange={(e) => setDim1Vals(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-[6rem_1fr] gap-2">
                <div className="space-y-1">
                  <Label htmlFor="mx-d2k">維度 2</Label>
                  <Input id="mx-d2k" value={dim2Key} onChange={(e) => setDim2Key(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mx-d2v">值（逗號分隔）</Label>
                  <Input id="mx-d2v" value={dim2Vals} onChange={(e) => setDim2Vals(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button variant="primary" size="sm" onClick={handleGenerateMatrix}>
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                產生 SKU 組合
              </Button>
              <Button variant="outline" size="sm" onClick={applyBatchPrice}>
                套用預設價格至全部列
              </Button>
              <Button variant="outline" size="sm" onClick={applyBatchStock}>
                套用預設庫存至全部列
              </Button>
            </div>
          </div>

          {form.formState.errors.skus?.root?.message ? (
            <p className="mb-3 text-sm text-[var(--err-fg)]">
              {form.formState.errors.skus.root.message}
            </p>
          ) : null}

          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">SKU 編號 *</th>
                  <th scope="col">規格屬性 (k=v, ...)</th>
                  <th scope="col">價格 ({brandConfig.defaultCurrency})</th>
                  <th scope="col">幣別</th>
                  <th scope="col">庫存</th>
                  <th scope="col">啟用</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {fields.map((field, index) => (
                  <tr key={field.id}>
                    <td>
                      <Input
                        aria-label={`SKU ${index + 1} 編號`}
                        className="min-w-36 font-mono text-xs"
                        {...form.register(`skus.${index}.skuCode`)}
                      />
                      {form.formState.errors.skus?.[index]?.skuCode ? (
                        <p className="m-0 mt-1 text-xs text-[var(--err-fg)]">
                          {form.formState.errors.skus[index]?.skuCode?.message}
                        </p>
                      ) : null}
                    </td>
                    <td>
                      <Input
                        aria-label={`SKU ${index + 1} 規格屬性`}
                        className="min-w-40 text-xs"
                        placeholder="color=BLK, size=M"
                        {...form.register(`skus.${index}.attributesText`)}
                      />
                    </td>
                    <td>
                      <Input
                        aria-label={`SKU ${index + 1} 價格`}
                        type="number"
                        min={0}
                        className="w-24 tabular-nums"
                        {...form.register(`skus.${index}.priceMinor`)}
                      />
                    </td>
                    <td>
                      <Input
                        aria-label={`SKU ${index + 1} 幣別`}
                        className="w-20 font-mono text-xs uppercase"
                        maxLength={3}
                        {...form.register(`skus.${index}.currency`)}
                      />
                    </td>
                    <td>
                      <Input
                        aria-label={`SKU ${index + 1} 庫存`}
                        type="number"
                        min={0}
                        className="w-20 tabular-nums"
                        {...form.register(`skus.${index}.stockQty`)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`啟用 SKU ${index + 1}`}
                        className="h-4 w-4 cursor-pointer"
                        {...form.register(`skus.${index}.isActive`)}
                      />
                    </td>
                    <td>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`移除 SKU ${index + 1}`}
                        disabled={fields.length <= 1}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--err-fg)]" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                append({
                  skuCode: `${matrixPrefix || 'SKU'}-${fields.length + 1}`,
                  attributesText: '',
                  priceMinor: matrixPrice,
                  currency: brandConfig.defaultCurrency,
                  stockQty: matrixStock,
                  isActive: true,
                })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              手動新增單一 SKU
            </Button>
          </div>
        </Card>

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" asChild>
            <Link to="/products" className="no-underline">
              取消
            </Link>
          </Button>
          <Button type="submit" size="lg" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? '儲存中…' : isEdit ? '儲存商品變更' : '建立商品'}
          </Button>
        </div>
      </form>
    </div>
  );
}
