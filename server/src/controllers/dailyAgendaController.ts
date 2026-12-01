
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

        const snapshot = await prisma.dailyAgendaSnapshot.upsert({
            where: {
                userId_dateKey: {
                    userId,
                    dateKey
                }
            },
            update: {},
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
