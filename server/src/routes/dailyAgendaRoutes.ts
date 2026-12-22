
import { Router } from 'express';
import {
    saveDailyAgendaSnapshot,
    getDailyAgendaSnapshot,
    completeDailyAgendaCard
} from '../controllers/dailyAgendaController';import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.post('/snapshot', authMiddleware, saveDailyAgendaSnapshot);
router.get('/snapshot', authMiddleware, getDailyAgendaSnapshot);
router.post('/complete-card', authMiddleware, completeDailyAgendaCard);

export default router;
