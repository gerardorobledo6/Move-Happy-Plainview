
import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const saveDailyAgendaSnapshot = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;
        const { dateKey, cardIds } = req.body;

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        if (
            typeof dateKey !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
            !Array.isArray(cardIds) ||
            !cardIds.every((id: unknown) => typeof id === 'string')
        ) {
            return res.status(400).json({ error: 'Invalid date or card list' });
        }

        const todayInMexico = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Mexico_City',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(new Date());

        const isFutureDate = dateKey > todayInMexico;

        const existingSnapshot = await prisma.dailyAgendaSnapshot.findUnique({
            where: {
                userId_dateKey: {
                    userId,
                    dateKey
                }
            }
        });

        const shouldRepairEmptyTodaySnapshot =
            dateKey === todayInMexico &&
            existingSnapshot !== null &&
            existingSnapshot.cardIds.length === 0 &&
            cardIds.length > 0;

        const snapshot = await prisma.dailyAgendaSnapshot.upsert({
            where: {
                userId_dateKey: {
                    userId,
                    dateKey
                }
            },
            update: isFutureDate
                ? {
                    cardIds,
                    initialCount: cardIds.length,
                    completedCardIds: [],
                    rescheduledCardIds: []
                }
                : shouldRepairEmptyTodaySnapshot
                    ? {
                        cardIds,
                        initialCount: cardIds.length
                    }
                    : {},
            create: {
                userId,
                dateKey,
                cardIds,
                initialCount: cardIds.length
            }
        });

        return res.json(snapshot);
    } catch (error) {
        console.error('Error saving daily agenda snapshot:', error);
        return res.status(500).json({ error: 'Failed to save daily agenda snapshot' });
    }
};

export const getDailyAgendaSnapshot = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;
        const dateKey = req.query.dateKey;

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        if (
            typeof dateKey !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)
        ) {
            return res.status(400).json({ error: 'Invalid date' });
        }

        const snapshot = await prisma.dailyAgendaSnapshot.findUnique({
            where: {
                userId_dateKey: {
                    userId,
                    dateKey
                }
            }
        });

        return res.json(snapshot);
    } catch (error) {
        console.error('Error retrieving daily agenda snapshot:', error);
        return res.status(500).json({ error: 'Failed to retrieve daily agenda snapshot' });
    }
};
export const completeDailyAgendaCard = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;
        const { dateKey, cardId } = req.body;

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        if (
            typeof dateKey !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
            typeof cardId !== 'string' ||
            !cardId.trim()
        ) {
            return res.status(400).json({ error: 'Invalid date or card ID' });
        }

        const snapshot = await prisma.dailyAgendaSnapshot.findUnique({
            where: {
                userId_dateKey: {
                    userId,
                    dateKey
                }
            }
        });

        if (!snapshot) {
            return res.status(404).json({ error: 'Daily agenda snapshot not found' });
        }

        if (!snapshot.cardIds.includes(cardId)) {
            return res.status(400).json({ error: 'Card does not belong to this daily agenda' });
        }

        const completedCardIds = snapshot.completedCardIds.includes(cardId)
            ? snapshot.completedCardIds
            : [...snapshot.completedCardIds, cardId];

        const updatedSnapshot = await prisma.dailyAgendaSnapshot.update({
            where: {
                userId_dateKey: {
                    userId,
                    dateKey
                }
            },
            data: {
                completedCardIds
            }
        });

        return res.json(updatedSnapshot);
    } catch (error) {
        console.error('Error completing daily agenda card:', error);
        return res.status(500).json({ error: 'Failed to complete daily agenda card' });
    }
};
