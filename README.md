# commerce-admin

單品牌範本電商微服務 Demo 的 **商品與營運管理後台 MVP**（Repo 3 / 5）。

採用 **React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui + TanStack Table v8 + React Hook Form + Zod v4 + OpenAPI 型別產生客戶端**，透過 Nginx 同源反向代理連線至 `commerce-core` API，並支援 MinIO Presigned URL 圖片直傳與 Mock 支付退款狀態輪詢。

## 功能範圍（ADM-M1 ~ ADM-M4）

- **ADM-M1｜後台基礎建設與管理員驗證**：設計系統（海洋藍灰 Light/Dark 主題切換）、OpenAPI 型別客戶端與 Single-Flight JWT Refresh 互斥鎖、路由守衛、管理員登入頁面與響應式側邊導覽列。
- **ADM-M2｜分類與商品/SKU 管理**：階層式分類樹 CRUD、TanStack Table v8 商品列表（排序、批次選取與批次上下架、關鍵字/狀態篩選、分頁）、笛卡兒積 SKU 矩陣產生器、拖曳式 MinIO Presigned PUT 圖片上傳與排序。
- **ADM-M3｜訂單管理與營運總覽**：4 大營運 KPI 卡片、低庫存 SKU 警示清單、近期訂單總覽、訂單列表與側邊詳情抽屜（出貨標記、取消訂單回補庫存、Mock 退款觸發與 Webhook 狀態自動輪詢）、單品牌範本設定頁。
- **ADM-M4｜測試、容器化與 CI**：Vitest 單元測試、Playwright E2E 全鏈路測試（含真實 MinIO 圖片上傳與 Mock 支付退款輪詢）、多階段 Nginx Dockerfile 與 GitHub Actions CI。

## 目錄結構

```text
commerce-admin/
├── src/
│   ├── api/                 # OpenAPI schema.d.ts、auth-storage、single-flight refresh client
│   ├── components/
│   │   ├── layout/          # AdminLayout（響應式側欄、主題切換、登出）
│   │   ├── orders/          # OrderDetailDrawer（側邊抽屜與訂單操作）
│   │   ├── products/        # ImageUploader（MinIO Presigned PUT 直傳）
│   │   └── ui/              # shadcn 風格基礎元件與原生 <dialog> 封裝
│   ├── config/              # 單品牌範本設定（brand.ts）
│   ├── features/auth/       # AuthContext 與登入狀態管理
│   ├── lib/                 # format、sku-matrix、utils 與對應 Vitest 測試
│   └── pages/               # Dashboard / Login / Categories / Products / ProductForm / Orders / Settings
├── e2e/                     # Playwright E2E 測試套件
├── nginx/                   # Nginx SPA fallback + /api 與 /healthz 反向代理模板
├── Dockerfile               # node:22-alpine 建置 → nginx:1.27-alpine 部署
└── .github/workflows/ci.yml # 型別檢查、單元測試、建置與 Docker image 驗證
```

## 本機開發

### 1. 前置需求

- Node.js `22+`
- pnpm `12+`
- 運作中的 `commerce-backend`（`commerce-core :8080`）、獨立 [`payment-mock-service`](https://github.com/brionac626/payment-mock-service)（`:8081`，控制台 `http://localhost:8081/console`）與基礎設施（PostgreSQL、Redis、MinIO）

### 2. 安裝與啟動

```bash
pnpm install
cp .env.example .env
pnpm dev
```

開發伺服器會啟動於 `http://127.0.0.1:5173`，並由 Vite dev proxy 自動將 `/api` 與 `/healthz` 轉發至 `http://127.0.0.1:8080`。

### 3. 預設管理員測試帳號（由 `commerce-backend` `cmd/seed` 建立）

- Email：`admin@commerce.local`
- 密碼：`Admin1234!`

## 常用指令

| 指令 | 說明 |
| --- | --- |
| `pnpm gen:api` | 由 `../commerce-docs-hub/specs/commerce-core.openapi.yaml` 重新產生 `src/api/schema.d.ts` |
| `pnpm typecheck` | 執行 TypeScript 嚴格型別檢查（`tsc --noEmit`） |
| `pnpm test` | 執行 Vitest 單元測試（SKU 矩陣、格式化、Single-Flight JWT Refresh） |
| `pnpm build` | 型別檢查並產出 `dist/` 靜態資源 |
| `pnpm test:e2e` | 執行 Playwright E2E 測試（預設連線 `http://127.0.0.1:5173`） |

## Docker Compose 整合啟動

從兄弟 repo `commerce-docs-hub/infra/` 啟動完整後端與管理後台：

```bash
docker compose -f ../commerce-docs-hub/infra/docker-compose.yml \
  --env-file ../commerce-docs-hub/infra/.env.example \
  --profile backend --profile admin up -d --build --wait
```

- 管理後台：`http://localhost:5173`（Nginx 同源代理 `/api/` 與 `/healthz` 至 `API_UPSTREAM=http://commerce-core:8080`）
- 注意：`VITE_API_BASE_URL` 在 Docker 建置期預設為空字串（`""`），讓瀏覽器統一透過同源 `/api/*` 存取後端。
