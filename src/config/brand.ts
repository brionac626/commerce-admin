const thresholdRaw = Number(import.meta.env.VITE_BRAND_LOW_STOCK_THRESHOLD || 5);

export const brandConfig = {
  name: import.meta.env.VITE_BRAND_NAME || 'Atelier Nord',
  slug: import.meta.env.VITE_BRAND_SLUG || 'atelier-nord',
  defaultCurrency: (import.meta.env.VITE_BRAND_CURRENCY || 'TWD').toUpperCase(),
  lowStockThreshold: Number.isFinite(thresholdRaw) && thresholdRaw > 0 ? thresholdRaw : 5,
  storefrontUrl: import.meta.env.VITE_STOREFRONT_URL || 'http://localhost:3000',
  paymentMockUrl: (import.meta.env.VITE_PAYMENT_MOCK_URL || 'http://localhost:8081').replace(/\/+$/, ''),
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '',
};
