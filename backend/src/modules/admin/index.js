/* /v1/admin — staff API. Every route below `requireAdmin` also checks its own RBAC permission. */
import { Router } from 'express';
import { requireAdmin } from '../../middleware/index.js';
import { authRouter, meRouter } from './auth.js';
import operations from './operations.js';
import financeSupport from './finance-support.js';
import settings from './settings.js';
import portal from './portal.js';

const r = Router();
r.use('/auth', authRouter);
r.use('/me', meRouter);
r.use(requireAdmin, portal, operations, financeSupport, settings);
export default r;
