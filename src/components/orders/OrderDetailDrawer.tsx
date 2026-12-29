import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, ExternalLink, RotateCcw, Truck } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';

interface OrderDetailDrawerProps {
  orderId: string | null;
  onClose: () => void;
}

export function OrderDetailDrawer({ orderId, onClose }: OrderDetailDrawerProps) {
  const qc = useQueryClient();
  const { notify } = useToast();

  const [actionModal, setActionModal] = useState<'ship' | 'cancel' | 'refund' | null>(null);
  const [carrier, setCarrier] = useState('黑貓宅急便');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [reason, setReason] = useState('');

  const orderQuery = useQuery({
    queryKey: ['admin-order', orderId],
    enabled: Boolean(orderId),
    refetchInterval: (query) => (query.state.data?.status === 'REFUNDING' ? 1500 : false),
    queryFn: async () => {
      const { data, error } = await api.GET('/api/v1/admin/orders/{orderId}', {
        params: { path: { orderId: orderId! } },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '無法載入訂單詳情'));
      return data;
    },
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['admin-order', orderId] });
    void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const shipMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/v1/admin/orders/{orderId}/ship', {
        params: { path: { orderId: orderId! } },
        body: { carrier: carrier.trim(), trackingNumber: trackingNumber.trim() },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '標記出貨失敗'));
      return data;
    },
    onSuccess: () => {
      notify('訂單已標記出貨', 'ok');
      setActionModal(null);
      setTrackingNumber('');
      invalidateAll();
    },
    onError: (err) => notify(err instanceof Error ? err.message : '出貨失敗', 'err'),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/v1/admin/orders/{orderId}/cancel', {
        params: { path: { orderId: orderId! } },
        body: reason.trim() ? { reason: reason.trim() } : {},
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '取消訂單失敗'));
      return data;
    },
    onSuccess: () => {
      notify('訂單已取消並回補庫存', 'ok');
      setActionModal(null);
      setReason('');
      invalidateAll();
    },
    onError: (err) => notify(err instanceof Error ? err.message : '取消訂單失敗', 'err'),
  });

  const refundMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/v1/admin/orders/{orderId}/refund', {
        params: { path: { orderId: orderId! } },
        body: { reason: reason.trim() },
      });
      if (error || !data) throw new Error(extractProblemMessage(error, '發起退款失敗'));
      return data;
    },
    onSuccess: () => {
      notify('已向 Mock 金流發起全額退款，等待非同步 Webhook 完成確認', 'ok');
      setActionModal(null);
      setReason('');
      invalidateAll();
    },
    onError: (err) => notify(err instanceof Error ? err.message : '發起退款失敗', 'err'),
  });

  const order = orderQuery.data;
  const meta = order ? ORDER_STATUS_META[order.status] : null;

  return (
    <>
      <NativeDialog
        open={Boolean(orderId)}
        onClose={onClose}
        title={order ? `訂單 ${order.orderNumber}` : '訂單詳情'}
        description={order ? `建立時間：${formatDateTime(order.createdAt)}` : undefined}
        variant="drawer-right"
      >
        {orderQuery.isLoading ? (
          <p className="text-sm text-[var(--muted)]">載入訂單明細中…</p>
        ) : orderQuery.isError ? (
          <p className="rounded-md border border-[var(--err-bd)] bg-[var(--err-bg)] px-3 py-2 text-sm text-[var(--err-fg)]">
            {orderQuery.error instanceof Error ? orderQuery.error.message : '載入失敗'}
          </p>
        ) : order ? (
          <div className="space-y-6">
            {/* Status & Action Buttons */}
            <section className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-alt)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {meta ? (
                  <Badge tone={meta.tone} icon={meta.icon} className="text-sm px-2.5 py-1">
                    {meta.label}
                  </Badge>
                ) : null}
                <span className="text-lg font-bold tabular-nums text-[var(--text)]">
                  {formatMoney(order.totalAmount)}
                </span>
              </div>

              {order.status === 'REFUNDING' ? (
                <p className="m-0 text-xs text-[var(--warn-fg)]">
                  正在等待{' '}
                  <code className="rounded bg-[var(--surface-alt)] px-1 py-0.5 font-mono text-[11px]">payment-mock-service</code>{' '}
                  送出{' '}
                  <code className="rounded bg-[var(--surface-alt)] px-1 py-0.5 font-mono text-[11px]">refund.succeeded</code>{' '}
                  Webhook（自動輪詢中）…
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {order.status === 'PAID' ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setTrackingNumber(`MOCK-TRACK-${order.orderNumber.slice(-6)}`);
                      setActionModal('ship');
                    }}
                  >
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                    標記出貨
                  </Button>
                ) : null}

                {order.status === 'PENDING_PAYMENT' ? (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setReason('');
                      setActionModal('cancel');
                    }}
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    取消訂單並回補庫存
                  </Button>
                ) : null}

                {order.status === 'PAID' || order.status === 'SHIPPED' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setReason('買家申請退貨');
                      setActionModal('refund');
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    發起 Mock 退款
                  </Button>
                ) : null}
              </div>
            </section>

            {/* Buyer & Shipping Address */}
            <section className="space-y-2">
              <h2 className="m-0 text-sm font-bold text-[var(--text)]">收件資訊</h2>
              <dl className="m-0 grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-sm">
                <dt className="text-[var(--muted)]">收件人</dt>
                <dd className="m-0 font-medium">{order.shippingAddress.recipientName}</dd>
                <dt className="text-[var(--muted)]">電話</dt>
                <dd className="m-0 tabular-nums">{order.shippingAddress.phone}</dd>
                <dt className="text-[var(--muted)]">地址</dt>
                <dd className="m-0">
                  {order.shippingAddress.postalCode} {order.shippingAddress.city}{' '}
                  {order.shippingAddress.addressLine}
                </dd>
                {order.trackingNumber ? (
                  <>
                    <dt className="text-[var(--muted)]">物流追蹤</dt>
                    <dd className="m-0 font-mono text-xs">{order.trackingNumber}</dd>
                  </>
                ) : null}
              </dl>
            </section>

            {/* Line Items */}
            <section className="space-y-2">
              <h2 className="m-0 text-sm font-bold text-[var(--text)]">訂購明細</h2>
              <div className="table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">商品 / SKU</th>
                      <th scope="col">單價</th>
                      <th scope="col">數量</th>
                      <th scope="col">小計</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.skuId}>
                        <td>
                          <p className="m-0 font-medium text-[var(--text)]">{item.productTitle}</p>
                          <p className="m-0 font-mono text-xs text-[var(--muted)]">{item.skuCode}</p>
                        </td>
                        <td className="tabular-nums">{formatMoney(item.unitPrice)}</td>
                        <td className="tabular-nums">{item.quantity}</td>
                        <td className="tabular-nums font-semibold">{formatMoney(item.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Mock Payment & Status Timeline */}
            <section className="space-y-2">
              <h2 className="m-0 text-sm font-bold text-[var(--text)]">Mock 金流與狀態紀錄</h2>
              <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-sm">
                <dl className="m-0 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5">
                  <dt className="text-[var(--muted)]">Payment Session</dt>
                  <dd className="m-0 break-all font-mono text-xs">
                    {order.paymentSessionId || '—'}
                  </dd>
                  <dt className="text-[var(--muted)]">Payment Ref</dt>
                  <dd className="m-0 break-all font-mono text-xs">
                    {order.paymentReference || '—'}
                  </dd>
                  <dt className="text-[var(--muted)]">最後狀態更新</dt>
                  <dd className="m-0">{formatDateTime(order.updatedAt)}</dd>
                </dl>

                {order.paymentSessionId && order.status === 'PENDING_PAYMENT' ? (
                  <a
                    href={`${brandConfig.paymentMockUrl}/checkout/${order.paymentSessionId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] no-underline hover:underline"
                  >
                    開啟 Mock 金流模擬結帳頁
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}

                <ol className="m-0 list-none space-y-2 border-t border-[var(--border-subtle)] pt-3 pl-0 text-xs">
                  <li className="flex items-center gap-2 text-[var(--ok-fg)]">
                    <span aria-hidden="true">✓</span>
                    <span>已建立訂單並預扣 SKU 庫存（{formatDateTime(order.createdAt)}）</span>
                  </li>
                  <li
                    className={`flex items-center gap-2 ${
                      order.paymentReference ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    <span aria-hidden="true">{order.paymentReference ? '✓' : '○'}</span>
                    <span>
                      {order.paymentReference
                        ? '已接收 HMAC-SHA256 payment.succeeded Webhook'
                        : order.status === 'CANCELLED'
                          ? '訂單已取消並回補庫存'
                          : '等待 Mock 金流非同步回呼'}
                    </span>
                  </li>
                  <li
                    className={`flex items-center gap-2 ${
                      order.trackingNumber ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    <span aria-hidden="true">{order.trackingNumber ? '✓' : '○'}</span>
                    <span>
                      {order.trackingNumber ? `已出貨（單號：${order.trackingNumber}）` : '尚未出貨'}
                    </span>
                  </li>
                  <li
                    className={`flex items-center gap-2 ${
                      order.status === 'REFUNDED'
                        ? 'text-[var(--ok-fg)]'
                        : order.status === 'REFUNDING'
                          ? 'text-[var(--warn-fg)]'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    <span aria-hidden="true">
                      {order.status === 'REFUNDED' ? '✓' : order.status === 'REFUNDING' ? '↻' : '○'}
                    </span>
                    <span>
                      {order.status === 'REFUNDED'
                        ? '已收到 refund.succeeded Webhook，退款完成'
                        : order.status === 'REFUNDING'
                          ? '退款處理中，等待非同步 Webhook'
                          : '無退款紀錄'}
                    </span>
                  </li>
                </ol>
              </div>
            </section>
          </div>
        ) : null}
      </NativeDialog>

      {/* Ship Modal */}
      <NativeDialog
        open={actionModal === 'ship'}
        onClose={() => setActionModal(null)}
        title="標記訂單已出貨"
        description={`訂單編號：${order?.orderNumber ?? ''}`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            shipMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="ship-carrier">物流業者 *</Label>
            <Input
              id="ship-carrier"
              autoFocus
              required
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ship-tracking">託運追蹤單號 *</Label>
            <Input
              id="ship-tracking"
              required
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="outline" onClick={() => setActionModal(null)}>
              取消
            </Button>
            <Button type="submit" disabled={shipMutation.isPending}>
              {shipMutation.isPending ? '更新中…' : '確認出貨'}
            </Button>
          </div>
        </form>
      </NativeDialog>

      {/* Cancel Modal */}
      <NativeDialog
        open={actionModal === 'cancel'}
        onClose={() => setActionModal(null)}
        title="取消未付款訂單"
        description={`取消「${order?.orderNumber ?? ''}」後系統將自動回補全部 SKU 庫存。`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            cancelMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">取消原因（選填）</Label>
            <Textarea
              id="cancel-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="outline" autoFocus onClick={() => setActionModal(null)}>
              返回
            </Button>
            <Button type="submit" variant="danger" disabled={cancelMutation.isPending}>
              {cancelMutation.isPending ? '取消中…' : '確認取消並回補庫存'}
            </Button>
          </div>
        </form>
      </NativeDialog>

      {/* Refund Modal */}
      <NativeDialog
        open={actionModal === 'refund'}
        onClose={() => setActionModal(null)}
        title="發起 Mock 全額退款"
        description={`將呼叫 payment-mock-service 針對「${order?.orderNumber ?? ''}」發起退款 ${formatMoney(order?.totalAmount)}。`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            refundMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="refund-reason">退款原因 *</Label>
            <Textarea
              id="refund-reason"
              autoFocus
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="outline" onClick={() => setActionModal(null)}>
              取消
            </Button>
            <Button type="submit" variant="danger" disabled={refundMutation.isPending}>
              {refundMutation.isPending ? '發起退款中…' : '確認發起退款'}
            </Button>
          </div>
        </form>
      </NativeDialog>
    </>
  );
}
