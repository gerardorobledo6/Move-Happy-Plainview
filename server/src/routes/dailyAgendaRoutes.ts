
import { Router } from 'express';
import {
    saveDailyAgendaSnapshot,
    getDailyAgendaSnapshot
} from '../controllers/dailyAgendaController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.post('/snapshot', authMiddleware, saveDailyAgendaSnapshot);
router.get('/snapshot', authMiddleware, getDailyAgendaSnapshot);

export default router;
