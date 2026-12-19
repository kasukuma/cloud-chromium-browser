import { rateLimit } from 'express-rate-limit';

export const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: '試行回数が上限に達しました。しばらくしてから再試行してください。' } });
export const apiLimiter = rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: '操作が多すぎます。少し待って再試行してください。' } });
