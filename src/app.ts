/// <reference path="./types/express.d.ts" />
/// <reference path="./types/sslcommerz-lts.d.ts" />
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import helmet from 'helmet';
import { toNodeHandler } from 'better-auth/node';
import config from './config/index.js';
import { getAuth } from './config/auth.js';
import { globalLimiter } from './middlewares/rateLimit.js';
import { globalErrorHandler } from './middlewares/globalErrorHandler.js';
import notFound from './middlewares/notFound.js';
import { ensureDb } from './middlewares/ensureDb.js';
import sanitize from './middlewares/sanitize.js';
import healthRoute from './modules/health/health.route.js';
import userRoute from './modules/user/user.route.js';
import storeRoute from './modules/store/store.route.js';
import productRoute from './modules/product/product.route.js';
import cartRoute from './modules/cart/cart.route.js';
import orderRoute from './modules/order/order.route.js';
import paymentRoute from './modules/payment/payment.route.js';
import analyticsRoute from './modules/analytics/analytics.route.js';
import aiRoute from './modules/ai/ai.route.js';
import offerRoute from './modules/offer/offer.route.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: config.clientUrl, credentials: true }));
if (config.nodeEnv === 'development') app.use(morgan('dev'));

// Better Auth must get raw requests before the body parsers.
app.all('/api/auth/*splat', async (req, res, next) => {
  try {
    const auth = await getAuth();
    return await toNodeHandler(auth)(req, res);
  } catch (error) {
    return next(error);
  }
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitize);
app.use(cookieParser());

app.get('/', (_req, res) => {
  res.json({ success: true, message: 'GreenBasket API is running' });
});

app.use('/api/v1/health', healthRoute);
app.use('/api/v1', globalLimiter, ensureDb);
app.use('/api/v1/users', userRoute);
app.use('/api/v1/stores', storeRoute);
app.use('/api/v1/products', productRoute);
app.use('/api/v1/cart', cartRoute);
app.use('/api/v1/orders', orderRoute);
app.use('/api/v1/payments', paymentRoute);
app.use('/api/v1/analytics', analyticsRoute);
app.use('/api/v1/ai', aiRoute);
app.use('/api/v1/offers', offerRoute);

app.use(notFound);
app.use(globalErrorHandler);

export default app;
