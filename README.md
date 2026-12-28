# GreenBasket — Backend API

REST and Server-Sent Events backend for **GreenBasket**, a grocery delivery platform. Built with Express 5, TypeScript, MongoDB, Mongoose, and Better Auth, and deployed as a Vercel serverless Express application.

🌐 **Live API:** [https://greenbasket-server-api.vercel.app](https://greenbasket-server-api.vercel.app)  
🛍️ **Frontend:** [https://greenbasket-ai.vercel.app](https://greenbasket-ai.vercel.app)

## Project Links

| | |
| :--- | :--- |
| **Developer** | [Rahat](https://rahatbytes.vercel.app/) |
| **Portfolio** | [rahatbytes.vercel.app](https://rahatbytes.vercel.app/) |
| **GitHub** | [@rahatBytes](https://github.com/rahatBytes) |
| **Backend Repository** | [rahatBytes/greenbasket-server](https://github.com/rahatBytes/greenbasket-server) |
| **Frontend Repository** | [rahatBytes/greenbasket-frontend](https://github.com/rahatBytes/greenbasket-frontend) |
| **Frontend Live** | [greenbasket-ai.vercel.app](https://greenbasket-ai.vercel.app) |
| **API Health Check** | [greenbasket-server-api.vercel.app/api/v1/health](https://greenbasket-server-api.vercel.app/api/v1/health) |

## Purpose

GreenBasket Backend powers the storefront, dashboards, and AI assistant of GreenBasket. It exposes a secured REST API for authentication, user profiles, store onboarding, product catalog, cart, checkout, SSLCommerz payments, and analytics, along with a streaming AI grocery assistant powered by Google Gemini. It is built for serverless deployment on Vercel with cached MongoDB connections and role-based access control for customers, store managers, and admins.

## Key Features

- **Authentication & sessions:** Better Auth with email/password, Google OAuth, password reset emails via Resend, role selection, and first-party session cookies.
- **Role-based access control:** Customer, manager, and admin permissions with account status and manager/store approval gates.
- **Store management:** Store onboarding, profile editing, cover image upload via Cloudinary, public store listing, and approval workflow.
- **Product catalog:** Public catalog with search, category/price filters, sorting, pagination, featured products, special offers, and category summaries; manager CRUD with image upload.
- **Cart & inventory:** Per-customer cart grouped by store, stock validation, and inventory updates during checkout and order status changes.
- **Orders & checkout:** Delivery details, delivery charge calculation, multi-store order handling, order history, pending-order cancellation, and manager order-status updates.
- **Payments:** SSLCommerz session initiation, success/fail/cancel callbacks, IPN verification, and transaction records.
- **Analytics:** KPI aggregations and chart data for admin, manager, and customer dashboards.
- **AI Grocery Assistant:** Google Gemini-powered multilingual, role-aware assistant with database-grounded product recommendations, budget baskets, add-to-cart actions, and SSE streaming (`POST /api/v1/ai/stream`).
- **Security & reliability:** Helmet, CORS with credentials, rate limiting, input sanitization, Zod validation, centralized error handling, health/readiness endpoints, and cached MongoDB connections.

## Tech Stack & npm Packages

**Core stack:** Node.js · TypeScript · Express 5 · MongoDB · Mongoose · Better Auth · Vercel Serverless Functions

### Dependencies

| Package | Purpose |
| :--- | :--- |
| `express` | Web framework and routing |
| `better-auth` | Authentication (email/password, Google OAuth, sessions, password reset) |
| `mongodb` | Native MongoDB driver for the Better Auth adapter and raw queries |
| `mongoose` | MongoDB ODM for application models |
| `@google/genai` | Google Gemini SDK for the AI assistant |
| `cloudinary` | Image uploads and storage |
| `sslcommerz-lts` | SSLCommerz payment gateway integration |
| `resend` | Transactional email for password resets |
| `zod` | Request validation schemas |
| `cookie-parser` | Cookie parsing for auth sessions |
| `cors` | Cross-origin requests with credentials |
| `helmet` | HTTP security headers |
| `express-rate-limit` | Rate limiting for global, auth, and AI routes |
| `morgan` | HTTP request logging in development |
| `multer` | Multipart file uploads before Cloudinary storage |
| `dotenv` | Loading environment variables locally |

### Dev Dependencies

| Package | Purpose |
| :--- | :--- |
| `typescript` | Type checking (`npm run typecheck`) |
| `tsx` | TypeScript execution/watch for local development and scripts |
| `nodemon` | Development process watcher |
| `@types/node` | Node.js type definitions |
| `@types/express` | Express type definitions |
| `@types/cors` | CORS type definitions |
| `@types/cookie-parser` | Cookie parser type definitions |
| `@types/morgan` | Morgan type definitions |
| `@types/multer` | Multer type definitions |

## API Overview

| Endpoint / Prefix | Description |
| :--- | :--- |
| `GET /` | API banner / basic health response |
| `GET /api/v1/health` | Liveness check with uptime and timestamp |
| `GET /api/v1/health/ready` | Readiness check with live MongoDB ping |
| `* /api/auth/*` | Better Auth endpoints (sign-up, sign-in, Google OAuth callback, session, sign-out, password reset) |
| `/api/v1/users` | Current profile (`/me`), profile updates, photo upload, admin manager listing and approvals |
| `/api/v1/stores` | Public stores, manager store setup/update, admin store approval flow |
| `/api/v1/products` | Catalog listing, filters, featured, special offers, categories, details; manager create/update/delete |
| `/api/v1/cart` | Customer cart fetch, add/update/remove items |
| `/api/v1/orders` | Checkout, customer orders, order details, cancellation, manager store orders and status updates |
| `/api/v1/payments` | Payment methods, SSLCommerz initiation, IPN, success/fail/cancel callbacks, transaction queries |
| `/api/v1/analytics` | Admin, manager, and customer dashboard analytics |
| `POST /api/v1/ai` | Non-streaming AI assistant reply |
| `POST /api/v1/ai/stream` | SSE-streamed AI assistant reply with products, actions, and cart updates |

Most API responses follow `{ success, message, data }`; errors follow `{ success: false, message, error }`.

## Folder Structure

```text
greenbasket-server/
├── api/
│   └── index.ts               # Vercel serverless entry point (exports the Express app)
├── src/
│   ├── app.ts                 # Express app, middleware, Better Auth handler, routes
│   ├── server.ts              # Local development server bootstrap
│   ├── config/                # env config, database, Better Auth, Cloudinary, mailer, constants
│   ├── middlewares/           # auth, ensureDb, validation, rate limits, sanitize, upload, errors
│   ├── modules/
│   │   ├── ai/                # Gemini assistant (context, prompt, streaming SSE)
│   │   ├── analytics/         # Admin, manager, and customer dashboard analytics
│   │   ├── cart/              # Customer cart operations
│   │   ├── health/            # Liveness and readiness probes
│   │   ├── order/             # Checkout, order lifecycle, store orders
│   │   ├── payment/           # SSLCommerz initiation, callbacks, IPN
│   │   ├── product/           # Catalog, offers, categories, filters
│   │   ├── store/             # Store onboarding, approvals, management
│   │   └── user/              # Profiles, approvals, account status
│   ├── scripts/               # seedAdmin.ts
│   ├── types/                 # Express augmentation and sslcommerz-lts typings
│   └── utils/                 # ApiError, catchAsync, sendResponse, inventory, helpers
├── .env.example               # Environment variable template
├── package.json
├── tsconfig.json
└── vercel.json                # Rewrites and function configuration
```

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- MongoDB database (local or MongoDB Atlas)
- Cloudinary, SSLCommerz sandbox, Google OAuth, Gemini, and Resend credentials (optional depending on enabled features)

### Installation

```bash
git clone https://github.com/rahatBytes/greenbasket-server.git
cd greenbasket-server
npm install
cp .env.example .env   # fill in your environment values
npm run seed:admin
npm run dev
```

The API runs at [http://localhost:5000](http://localhost:5000). Verify it with:

```bash
curl http://localhost:5000/api/v1/health
```

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the development server with `tsx watch` |
| `npm run start` | Run the server with `tsx` |
| `npm run seed:admin` | Create/ensure the admin auth identity and profile from `SEED_ADMIN_*` |
| `npm run typecheck` | TypeScript type check (`tsc --noEmit`) |

### Environment Variables

| Variable | Example | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Local server port |
| `NODE_ENV` | `development` | Runtime environment |
| `CLIENT_URL` | `http://localhost:3000` | Public frontend origin (CORS, trusted origin, password-reset links, payment redirects) |
| `SERVER_URL` | `http://localhost:5000` | Public backend origin (payment callbacks) |
| `MONGODB_URI` | `mongodb+srv://.../greenbasket` | MongoDB connection string |
| `BETTER_AUTH_SECRET` | long random string | Better Auth signing/encryption secret |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Public auth base URL (in production, the frontend origin because `/api/auth/*` is proxied there) |
| `GOOGLE_CLIENT_ID` | — | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | — | Google OAuth client secret |
| `CLOUDINARY_CLOUD_NAME` | — | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | — | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | — | Cloudinary API secret |
| `SSLCOMMERZ_STORE_ID` | — | SSLCommerz store ID |
| `SSLCOMMERZ_STORE_PASS` | — | SSLCommerz store password |
| `SSLCOMMERZ_IS_LIVE` | `false` | `true` for live payments, `false` for sandbox |
| `GEMINI_API_KEY` | — | Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model used by the AI assistant |
| `RESEND_API_KEY` | — | Resend API key for password reset emails |
| `MAIL_FROM` | `GreenBasket <onboarding@resend.dev>` | Sender address for password reset emails |
| `DELIVERY_CHARGE` | `60` | Default delivery charge (BDT) |
| `SEED_ADMIN_NAME` | `GreenBasket Admin` | Admin name used by the seed script |
| `SEED_ADMIN_EMAIL` | `admin@example.com` | Admin email used by the seed script |
| `SEED_ADMIN_PASSWORD` | strong password | Admin password used by the seed script |

## Database Collections

| Group | Collections |
| :--- | :--- |
| **Better Auth** | `user`, `account`, `session`, `verification` |
| **Application** | `users` (profiles linked via `authUserId`), `stores`, `products`, `carts`, `orders`, `transactions` |

## Deployment on Vercel

- **Production API:** [https://greenbasket-server-api.vercel.app](https://greenbasket-server-api.vercel.app)
- The project is Git-connected to `main`, so pushing to `main` triggers a production deployment.
- `api/index.ts` exports the Express app as the serverless entry point (Express framework preset). `vercel.json` keeps a catch-all rewrite to `/api` and sets `maxDuration: 60` for AI/SSE calls.
- **ESM note:** `package.json` uses `"type": "module"`; all relative imports under `src/` and `api/` must include the `.js` extension. `tsconfig.json` defines `typeRoots`, and `src/app.ts` references ambient declaration files so Vercel's entrypoint-based type check resolves them correctly.
- Configure all environment variables in Vercel Project Settings (Production and Preview). For production, use:
  - `CLIENT_URL=https://greenbasket-ai.vercel.app`
  - `BETTER_AUTH_URL=https://greenbasket-ai.vercel.app`
  - `SERVER_URL=https://greenbasket-server-api.vercel.app`
  - `NODE_ENV=production`
- Register the Google OAuth redirect URI `https://greenbasket-ai.vercel.app/api/auth/callback/google` in Google Cloud Console (plus `http://localhost:3000/api/auth/callback/google` for local development).
- The frontend proxies `/api/auth/*` and `/api/v1/*` to `https://greenbasket-server-api.vercel.app`.

## Author & Links

- **Portfolio:** [https://rahatbytes.vercel.app/](https://rahatbytes.vercel.app/)
- **GitHub:** [https://github.com/rahatBytes](https://github.com/rahatBytes)
- **Backend Repository:** [https://github.com/rahatBytes/greenbasket-server](https://github.com/rahatBytes/greenbasket-server)
- **Frontend Repository:** [https://github.com/rahatBytes/greenbasket-frontend](https://github.com/rahatBytes/greenbasket-frontend)
- **Live API:** [https://greenbasket-server-api.vercel.app](https://greenbasket-server-api.vercel.app)
- **Live Application:** [https://greenbasket-ai.vercel.app](https://greenbasket-ai.vercel.app)
