# GreenBasket Server

Express + TypeScript backend for GreenBasket, deployed on Vercel.

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and fill in the values. Password reset emails use Resend (`RESEND_API_KEY`, `MAIL_FROM`); without a key, the reset link is logged in dev.
3. Run locally: `npm run dev`
4. Typecheck: `npm run typecheck`
5. Seed admin: `npm run seed:admin`

## Key endpoints

- `GET /` health check
- `POST /api/v1/auth/sign-up/email` and related Better Auth routes under `/api/v1/auth`
- `GET /api/v1/products`, `GET /api/v1/stores`
- `POST /api/v1/orders/checkout`
- `POST /api/v1/payments/ssl/*`
- `GET /api/v1/analytics/*`
- `POST /api/v1/ai` and `/api/v1/ai/stream`

## Vercel

Deploy as a separate project. Set all environment variables in the Vercel dashboard. The entry point is `src/server.ts` via `vercel.json`.
