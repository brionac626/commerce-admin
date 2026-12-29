import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@commerce.local';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Admin1234!';
const CUSTOMER_EMAIL = process.env.E2E_CUSTOMER_EMAIL || 'customer@commerce.local';
const CUSTOMER_PASSWORD = process.env.E2E_CUSTOMER_PASSWORD || 'Customer1234!';
const PAYMENT_MOCK_URL = process.env.E2E_PAYMENT_MOCK_URL || 'http://127.0.0.1:8081';

// Minimal valid 1x1 PNG buffer
const SAMPLE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkWPjfDwAEfQHz9N4X8wAAAABJRU5ErkJggg==',
  'base64',
);

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.getByLabel('管理員 Email').fill(ADMIN_EMAIL);
  await page.getByLabel('密碼', { exact: true }).fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: '登入管理後台' }).click();
  await expect(page.getByRole('heading', { name: '營運概覽' })).toBeVisible();
}

async function createCustomerOrder(
  request: APIRequestContext,
  baseURL: string,
  skuId: string,
  suffix: string,
) {
  const loginResp = await request.post(`${baseURL}/api/v1/auth/login`, {
    data: { email: CUSTOMER_EMAIL, password: CUSTOMER_PASSWORD },
  });
  expect(loginResp.ok(), `customer login failed: ${loginResp.status()}`).toBeTruthy();
  const auth = (await loginResp.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${auth.accessToken}` };

  // Ensure cart starts clean
  const cartResp = await request.get(`${baseURL}/api/v1/cart`, { headers });
  if (cartResp.ok()) {
    const cart = (await cartResp.json()) as { items?: Array<{ skuId: string }> };
    for (const item of cart.items ?? []) {
      await request.put(`${baseURL}/api/v1/cart/items`, {
        headers,
        data: { skuId: item.skuId, quantity: 0 },
      });
    }
  }

  const upsertResp = await request.put(`${baseURL}/api/v1/cart/items`, {
    headers,
    data: { skuId, quantity: 1 },
  });
  expect(upsertResp.ok(), `cart upsert failed: ${upsertResp.status()}`).toBeTruthy();

  const orderResp = await request.post(`${baseURL}/api/v1/orders`, {
    headers: {
      ...headers,
      'Idempotency-Key': `e2e-adm-${suffix}-${Date.now()}`,
    },
    data: {
      shippingAddress: {
        recipientName: `E2E 買家 ${suffix}`,
        phone: '0912345678',
        postalCode: '100',
        city: '台北市',
        addressLine: '中正區測試路 100 號',
      },
      customerNote: 'Playwright Admin E2E order',
      returnUrl: 'http://localhost:3000/checkout/result',
    },
  });
  expect(orderResp.ok(), `order create failed: ${orderResp.status()} ${await orderResp.text()}`).toBeTruthy();
  return (await orderResp.json()) as {
    order: { id: string; orderNumber: string; status: string };
    paymentSessionId: string;
  };
}

test.describe.serial('Commerce Admin MVP E2E', () => {
  test('E2E-1: Auth guard, invalid login error, admin login, and dashboard KPIs', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);

    // Wrong password shows alert
    await page.getByLabel('管理員 Email').fill(ADMIN_EMAIL);
    await page.getByLabel('密碼', { exact: true }).fill('WrongPass123!');
    await page.getByRole('button', { name: '登入管理後台' }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    // Correct login lands on Dashboard with KPI cards
    await page.getByLabel('密碼', { exact: true }).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: '登入管理後台' }).click();
    await expect(page.getByRole('heading', { name: '營運概覽' })).toBeVisible();

    const kpiSection = page.getByRole('region', { name: '核心營運指標' });
    await expect(kpiSection.getByText('已付款營收')).toBeVisible();
    await expect(kpiSection.getByText('總訂單數')).toBeVisible();
    await expect(kpiSection.getByText('待出貨訂單')).toBeVisible();
    await expect(kpiSection.getByText(/低庫存 SKU/)).toBeVisible();

    expect(pageErrors).toEqual([]);
    // Only the intentional bad-password 401 may log a network error; filter it cleanly
    const unexpectedErrors = consoleErrors.filter((e) => !e.includes('401'));
    expect(unexpectedErrors).toEqual([]);
  });

  test('E2E-2: Categories CRUD lifecycle', async ({ page }) => {
    const runId = Date.now().toString().slice(-6);
    const catName = `E2E 測試分類 ${runId}`;
    const catNameEdited = `E2E 分類已編輯 ${runId}`;
    const catSlug = `e2e-cat-${runId}`;

    await loginAsAdmin(page);
    await page.getByRole('link', { name: '分類管理' }).click();
    await expect(page.getByRole('heading', { name: '分類管理' })).toBeVisible();

    // Create
    await page.getByRole('button', { name: '新增分類' }).click();
    const createDialog = page.getByRole('dialog', { name: '新增商品分類' });
    await createDialog.getByLabel('分類名稱 *').fill(catName);
    await createDialog.getByLabel('分類 Slug *').fill(catSlug);
    await createDialog.getByRole('button', { name: '建立分類' }).click();
    await expect(createDialog).toBeHidden();

    const createdRow = page.locator('tbody tr', { hasText: catSlug });
    await expect(createdRow).toContainText(catName);

    // Edit
    await createdRow.getByRole('button', { name: '編輯' }).click();
    const editDialog = page.getByRole('dialog', { name: /編輯分類/ });
    await editDialog.getByLabel('分類名稱 *').fill(catNameEdited);
    await editDialog.getByRole('button', { name: '儲存變更' }).click();
    await expect(editDialog).toBeHidden();
    await expect(createdRow).toContainText(catNameEdited);

    // Delete
    await createdRow.getByRole('button', { name: '刪除' }).click();
    const deleteDialog = page.getByRole('dialog', { name: '確認刪除分類' });
    await deleteDialog.getByRole('button', { name: '確認刪除' }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(page.locator('tbody tr', { hasText: catSlug })).toHaveCount(0);
  });

  test('E2E-3: Product create with SKU matrix, real MinIO PNG upload, batch status & delete', async ({
    page,
    request,
    baseURL,
  }) => {
    const runId = Date.now().toString().slice(-6);
    const title = `E2E 海洋亞麻襯衫 ${runId}`;
    const slug = `e2e-ocean-shirt-${runId}`;
    const prefix = `E2E${runId.slice(-4)}`;

    await loginAsAdmin(page);
    await page.getByRole('link', { name: '商品管理' }).click();
    await page.getByRole('link', { name: '新增商品' }).click();
    await expect(page.getByRole('heading', { name: '新增商品' })).toBeVisible();

    await page.getByLabel('商品標題 *').fill(title);
    await page.getByLabel('商品 Slug *').fill(slug);
    await page.getByLabel('商品分類 *').selectOption({ index: 1 });
    await page.getByLabel('商品描述').fill('Playwright E2E 建立的測試商品');

    // Upload real PNG via MinIO presigned PUT
    await page.locator('#product-image-upload').setInputFiles({
      name: `e2e-${runId}.png`,
      mimeType: 'image/png',
      buffer: SAMPLE_PNG,
    });

    const uploadedImg = page.getByAltText('商品圖片 1');
    await expect(uploadedImg).toBeVisible();
    await expect
      .poll(async () => uploadedImg.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    // Generate 2x2 = 4 SKUs
    await page.getByLabel('SKU 前綴').fill(prefix);
    await page.getByLabel('預設價格 (TWD)').fill('1480');
    await page.getByLabel('預設庫存').fill('12');
    await page.getByRole('button', { name: '產生 SKU 組合' }).click();
    await expect(page.getByLabel('SKU 4 編號')).toBeVisible();

    await page.getByRole('button', { name: '建立商品' }).click();
    await expect(page).toHaveURL(/\/products$/);

    const row = page.locator('tbody tr', { hasText: slug });
    await expect(row).toContainText(title);
    await expect(row).toContainText('4');

    // Confirm publicly served by commerce-core through Nginx proxy
    const publicResp = await request.get(`${baseURL}/api/v1/products/${slug}`);
    expect(publicResp.ok()).toBeTruthy();
    const publicProduct = (await publicResp.json()) as {
      slug: string;
      skus: unknown[];
      imageUrls: string[];
    };
    expect(publicProduct.slug).toBe(slug);
    expect(publicProduct.skus).toHaveLength(4);
    expect(publicProduct.imageUrls).toHaveLength(1);

    // Batch status toggle: active -> draft -> active
    await row.getByLabel(`選取 ${title}`).check();
    await page.getByRole('button', { name: '批次轉草稿' }).click();
    await expect(row).toContainText('草稿');

    await row.getByLabel(`選取 ${title}`).check();
    await page.getByRole('button', { name: '批次上架' }).click();
    await expect(row).toContainText('上架中');

    // Delete created test product
    await row.getByRole('button', { name: '刪除' }).click();
    const deleteDialog = page.getByRole('dialog', { name: '確認刪除商品' });
    await deleteDialog.getByRole('button', { name: '確認刪除' }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(page.locator('tbody tr', { hasText: slug })).toHaveCount(0);
  });

  test('E2E-4: Orders ship, async Mock refund polling, and cancel with restock', async ({
    page,
    request,
    baseURL,
  }) => {
    const apiBase = baseURL || 'http://127.0.0.1:5173';
    const catalogResp = await request.get(`${apiBase}/api/v1/products`);
    expect(catalogResp.ok()).toBeTruthy();
    const catalog = (await catalogResp.json()) as {
      items: Array<{ skus: Array<{ id: string; stockQty: number; isActive: boolean }> }>;
    };
    const sku = catalog.items
      .flatMap((p) => p.skus)
      .find((s) => s.isActive && s.stockQty >= 5);
    expect(sku, 'need at least one active SKU with stockQty >= 5').toBeTruthy();

    const suffix = Date.now().toString().slice(-5);
    const paidOrder = await createCustomerOrder(request, apiBase, sku!.id, `P${suffix}`);
    const simResp = await request.post(
      `${PAYMENT_MOCK_URL}/api/v1/sessions/${paidOrder.paymentSessionId}/simulate`,
      { data: { action: 'succeed' } },
    );
    expect(simResp.ok(), `simulate payment failed: ${simResp.status()}`).toBeTruthy();

    const pendingOrder = await createCustomerOrder(request, apiBase, sku!.id, `C${suffix}`);

    await loginAsAdmin(page);
    await page.getByRole('link', { name: '訂單管理' }).click();
    await expect(page.getByRole('heading', { name: '訂單管理' })).toBeVisible();

    // Paid order -> Ship -> Mock Refund -> Auto-poll to REFUNDED
    const paidRow = page.locator('tbody tr', { hasText: paidOrder.order.orderNumber });
    await expect(paidRow).toContainText('已付款・待出貨');
    await paidRow.getByRole('button', { name: '檢視' }).click();

    const drawer = page.getByRole('dialog', { name: new RegExp(paidOrder.order.orderNumber) });
    await expect(drawer).toBeVisible();

    await drawer.getByRole('button', { name: '標記出貨' }).click();
    const shipModal = page.getByRole('dialog', { name: '標記訂單已出貨' });
    await shipModal.getByRole('button', { name: '確認出貨' }).click();
    await expect(shipModal).toBeHidden();
    await expect(drawer).toContainText('已出貨');

    await drawer.getByRole('button', { name: '發起 Mock 退款' }).click();
    const refundModal = page.getByRole('dialog', { name: '發起 Mock 全額退款' });
    await refundModal.getByRole('button', { name: '確認發起退款' }).click();
    await expect(refundModal).toBeHidden();

    // Verify automatic polling transitions REFUNDING -> REFUNDED via webhook
    await expect(drawer.getByText('已退款', { exact: true })).toBeVisible({ timeout: 15_000 });
    await drawer.getByRole('button', { name: '關閉對話框' }).click();
    await expect(drawer).toBeHidden();

    // Pending order -> Cancel and restock
    const pendingRow = page.locator('tbody tr', { hasText: pendingOrder.order.orderNumber });
    await expect(pendingRow).toContainText('待付款');
    await pendingRow.getByRole('button', { name: '檢視' }).click();

    const cancelDrawer = page.getByRole('dialog', { name: new RegExp(pendingOrder.order.orderNumber) });
    await expect(cancelDrawer).toBeVisible();
    await cancelDrawer.getByRole('button', { name: '取消訂單並回補庫存' }).click();

    const cancelModal = page.getByRole('dialog', { name: '取消未付款訂單' });
    await cancelModal.getByLabel('取消原因（選填）').fill('E2E 取消回補測試');
    await cancelModal.getByRole('button', { name: '確認取消並回補庫存' }).click();
    await expect(cancelModal).toBeHidden();
    await expect(cancelDrawer.getByText('已取消', { exact: true })).toBeVisible();
  });

  test('E2E-5: Settings page, dark/light theme toggle, and zero console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginAsAdmin(page);
    await page.getByRole('link', { name: '品牌設定' }).click();
    await expect(page.getByRole('heading', { name: '單品牌設定預覽' })).toBeVisible();
    await expect(page.getByText('Single-Tenant', { exact: true })).toBeVisible();
    await expect(page.getByText('新品牌開站檢核清單')).toBeVisible();

    // Toggle dark mode, verify active nav link contrast, and toggle back to light
    await page.getByRole('button', { name: '切換為深色主題' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect
      .poll(() =>
        page.locator('aside nav a[aria-current="page"]').evaluate((el) => {
          const style = getComputedStyle(el);
          return { color: style.color, backgroundColor: style.backgroundColor };
        }),
      )
      .toEqual({
        color: 'rgb(8, 47, 73)',
        backgroundColor: 'rgb(56, 189, 248)',
      });
    await page.getByRole('button', { name: '切換為淺色主題' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Visit key routes to verify zero console errors and zero /products horizontal overflow at 1280x800
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('link', { name: '商品管理' }).click();
    await expect(page.getByRole('heading', { name: '商品管理' })).toBeVisible();
    await expect(page.locator('tbody tr').first()).toBeVisible();
    const productsOverflow = await page
      .getByRole('region', { name: '商品列表表格' })
      .evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    expect(
      productsOverflow.scrollWidth,
      `products table overflows horizontally: ${productsOverflow.scrollWidth} > ${productsOverflow.clientWidth}`,
    ).toBeLessThanOrEqual(productsOverflow.clientWidth);

    await page.getByRole('link', { name: '分類管理' }).click();
    await expect(page.getByRole('heading', { name: '分類管理' })).toBeVisible();
    await page.getByRole('link', { name: '訂單管理' }).click();
    await expect(page.getByRole('heading', { name: '訂單管理' })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
