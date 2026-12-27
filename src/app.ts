import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import helmet from 'helmet';
import config from './config';

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(cookieParser());
if (config.nodeEnv === 'development') app.use(morgan('dev'));

app.get('/', (_req, res) => {
  res.json({ success: true, message: 'GreenBasket API is running' });
});

export default app;
