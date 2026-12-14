
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

import authRoutes from './routes/authRoutes';
import laneRoutes from './routes/laneRoutes';
import cardRoutes from './routes/cardRoutes';
import userRoutes from './routes/userRoutes';
import notificationRoutes from './routes/notificationRoutes';
import taskRoutes from './routes/taskRoutes';
import dailyAgendaRoutes from './routes/dailyAgendaRoutes';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const prisma = new PrismaClient();

app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/cards', cardRoutes);
app.use('/api/lanes', laneRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/daily-agenda', dailyAgendaRoutes);

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

// AUTOMATIC FOLLOW-UP COMPLETION
const moveCompletedFollowUps = async () => {
    try {
        // Get today's date in Guadalajara/Mexico City time
        const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Mexico_City',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(new Date());

        const endOfToday = new Date(`${today}T23:59:59.999Z`);

        // Find the exact destination lane
        const delLiveLane = await prisma.lane.findFirst({
            where: {
                title: 'Del live'
            }
        });

        if (!delLiveLane) {
            console.error('[FOLLOW-UP AUTOMATION] Lane "Del Live" was not found.');
            return;
        }

        // Move eligible accounts to Del Live.
        // Never override a manual lane movement.
        const result = await prisma.card.updateMany({
            where: {
                pickupDate: { not: null },
                loadingFinish: {
                    not: null,
                    lte: endOfToday
                },
                laneId: { not: delLiveLane.id },
                resolvedAt: null,
                manualLaneOverride: false
            },
            data: {
                laneId: delLiveLane.id
            }
        });

        if (result.count > 0) {
            console.log(
                `[FOLLOW-UP AUTOMATION] ${result.count} account(s) moved to Del Live.`
            );
        }
    } catch (error) {
        console.error('[FOLLOW-UP AUTOMATION] Error:', error);
    }
};

// AUTOMATIC WORKFLOW MOVEMENT BASED ON PICKUP DATE
let isMovingCardsByPickupDate = false;

const moveCardsByPickupDate = async () => {
    if (isMovingCardsByPickupDate) return;

    isMovingCardsByPickupDate = true;

    try {
        const timeZone = 'America/Mexico_City';

        // Convert a date to a calendar-day number in Mexico City.
        const getMexicoDayNumber = (date: Date): number => {
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).formatToParts(date);

            const year = Number(parts.find(p => p.type === 'year')?.value);
            const month = Number(parts.find(p => p.type === 'month')?.value);
            const day = Number(parts.find(p => p.type === 'day')?.value);

            return Date.UTC(year, month - 1, day) / 86400000;
        };

        const todayNumber = getMexicoDayNumber(new Date());

        const requiredLaneTitles = [
            'Welcome',
            'Prep',
            'Premove',
            'PU live',
            'fu1'
        ];

        // Find the workflow lanes.
        const lanes = await prisma.lane.findMany({
            where: {
                title: { in: requiredLaneTitles }
            }
        });

        const laneByTitle = new Map(
            lanes.map(lane => [lane.title, lane])
        );

        const missingLanes = requiredLaneTitles.filter(
            title => !laneByTitle.has(title)
        );

        if (missingLanes.length > 0) {
            console.error(
                '[PICKUP AUTOMATION] Missing lanes:',
                missingLanes.join(', ')
            );
            return;
        }

        const welcomeId = laneByTitle.get('Welcome')!.id;
        const prepId = laneByTitle.get('Prep')!.id;
        const premoveId = laneByTitle.get('Premove')!.id;
        const puLiveId = laneByTitle.get('PU live')!.id;
        const fu1Id = laneByTitle.get('fu1')!.id;

        // Only check cards currently in the first four workflow stages.
        // Completed cards and manually moved cards are excluded.
        const cards = await prisma.card.findMany({
            where: {
                laneId: {
                    in: [welcomeId, prepId, premoveId, puLiveId]
                },
                pickupDate: { not: null },
                resolvedAt: null,
                manualLaneOverride: false
            },
            select: {
                id: true,
                title: true,
                pickupDate: true,
                laneId: true
            }
        });

        let movedCount = 0;

        for (const card of cards) {
            if (!card.pickupDate) continue;

            // Read the UTC calendar date stored for Pickup Date.
            const pickupDayNumber = Date.UTC(
                card.pickupDate.getUTCFullYear(),
                card.pickupDate.getUTCMonth(),
                card.pickupDate.getUTCDate()
            ) / 86400000;

            const daysRemaining = pickupDayNumber - todayNumber;

            let destinationLaneId: string;

            if (daysRemaining > 10) {
                destinationLaneId = welcomeId;
            } else if (daysRemaining >= 4) {
                destinationLaneId = prepId;
            } else if (daysRemaining >= 1) {
                destinationLaneId = premoveId;
            } else if (daysRemaining >= -6) {
                destinationLaneId = puLiveId;
            } else {
                // Seven complete calendar days have elapsed since pickup.
                destinationLaneId = fu1Id;
            }

            // Do nothing if the card is already in the correct lane.
            if (card.laneId === destinationLaneId) continue;

            // Update only if the card is still in the original lane
            // and has not been manually moved.
            const result = await prisma.card.updateMany({
                where: {
                    id: card.id,
                    laneId: card.laneId,
                    resolvedAt: null,
                    manualLaneOverride: false
                },
                data: {
                    laneId: destinationLaneId
                }
            });

            movedCount += result.count;
        }

        if (movedCount > 0) {
            console.log(
                `[PICKUP AUTOMATION] ${movedCount} account(s) moved to the correct workflow stage.`
            );
        }
    } catch (error) {
        console.error('[PICKUP AUTOMATION] Error:', error);
    } finally {
        isMovingCardsByPickupDate = false;
    }
};

// Run automations once when the server starts
moveCompletedFollowUps();
moveCardsByPickupDate();

// Check every minute
setInterval(moveCompletedFollowUps, 60 * 1000);
setInterval(moveCardsByPickupDate, 60 * 1000);

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});
