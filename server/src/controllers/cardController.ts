import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();


export const createCard = async (req: Request, res: Response): Promise<void> => {
    const { title, laneId, description, orderNumber, priority, status, plannedStart, plannedFinish, pickupDate, loadingStart, loadingFinish, tags } = req.body;
    const assignedUserIds = req.body.assignedUserIds as string[] | undefined;

    try {
        // Generate a simple headerId if not provided
        const count = await prisma.card.count();
        const headerId = `CL-${100 + count + 1}`;

        const card = await prisma.card.create({
            data: {
                title,
                laneId,
                headerId,
                description,
                priority: priority || 'Normal',
                status: status || 'Unblocked',
                plannedStart: plannedStart ? new Date(plannedStart) : null,
                plannedFinish: plannedFinish ? new Date(plannedFinish) : null,
                pickupDate: pickupDate ? new Date(pickupDate) : null,
                loadingStart: loadingStart ? new Date(loadingStart) : null,
                loadingFinish: loadingFinish ? new Date(loadingFinish) : null,
                orderNumber,
                assignedUsers: assignedUserIds ? {
                    connect: assignedUserIds.map((id: string) => ({ id }))
                } : undefined,
            },
            include: {
                assignedUsers: true,
                tags: true,
                comments: true
            }
        });

        // Notify users assigned to the newly created client
        const senderId = (req as any).userId;
        let senderName = 'System';

        if (senderId) {
            const sender = await prisma.user.findUnique({
                where: { id: senderId }
            });

            if (sender) senderName = sender.name;
        }

        if (assignedUserIds && assignedUserIds.length > 0) {
            for (const userId of assignedUserIds) {
                // Prevent self-notification
                if (userId === senderId) continue;

                await prisma.notification.create({
                    data: {
                        userId,
                        senderName,
                        cardId: card.id,
                        cardTitle: card.title,
                    }
                }).catch(e => console.error("Failed to create notification:", e));
            }
        }

        res.json(card);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to create card' });
    }
};

export const updateCard = async (req: Request, res: Response): Promise<void> => {
    console.log('[CARD UPDATE] updateCard function reached', {
        cardId: req.params.id,
        body: req.body
    });

    const id = req.params.id as string;
    const { title, laneId, description, orderNumber, priority, status, plannedStart, plannedFinish, pickupDate, loadingStart, loadingFinish } = req.body;
    const assignedUserIds = req.body.assignedUserIds as string[] | undefined;

        try {
                        // Get the current lane and follow-up date before applying the update
const currentCard = await prisma.card.findUnique({
    where: { id },
    select: {
        laneId: true,
        plannedFinish: true,
        loadingStart: true,
        loadingFinish: true
    }
});

        if (!currentCard) {
            res.status(404).json({ error: 'Card not found' });
            return;
        }

        // Build the data object dynamically to avoid overwriting with undefined
        const data: any = {};

        if (laneId !== undefined) {
            data.laneId = laneId;

            // Activate manual override only when the card actually changes lanes
            if (currentCard.laneId !== laneId) {
                data.manualLaneOverride = true;
            }

            const targetLane = await prisma.lane.findUnique({ where: { id: laneId } });

            if (targetLane && targetLane.title.toLowerCase().includes('done')) {
                data.resolvedAt = new Date();
            } else {
                data.resolvedAt = null;
            }
        }

        if (description !== undefined) data.description = description;
        if (orderNumber !== undefined) data.orderNumber = orderNumber;
        if (priority !== undefined) data.priority = priority;
        if (status !== undefined) data.status = status;

        // Explicitly handle dates to allow clearing (null) or updating
        if (plannedStart !== undefined) {
            data.plannedStart = plannedStart ? new Date(plannedStart) : null;
        }
        if (plannedFinish !== undefined) {
            data.plannedFinish = plannedFinish ? new Date(plannedFinish) : null;
        }
        if (pickupDate !== undefined) {
            data.pickupDate = pickupDate ? new Date(pickupDate) : null;
        }
        if (loadingStart !== undefined) {
            data.loadingStart = loadingStart ? new Date(loadingStart) : null;
        }
        if (loadingFinish !== undefined) {
            data.loadingFinish = loadingFinish ? new Date(loadingFinish) : null;
        }

        // Get current and destination lane names
        const currentLane = await prisma.lane.findUnique({
            where: { id: currentCard.laneId }
        });

        const destinationLane = laneId
            ? await prisma.lane.findUnique({ where: { id: laneId } })
            : null;

        const currentLaneName = currentLane?.title.toLowerCase().replace(/\s+/g, '');
        const destinationLaneName = destinationLane?.title.toLowerCase().replace(/\s+/g, '');

        // Update Follow-Up dates when manually moving FU1 -> FU2 or FU2 -> FU3
        if (
            laneId !== undefined &&
            currentLaneName &&
            destinationLaneName &&
            (
                (currentLaneName === 'fu1' && destinationLaneName === 'fu2') ||
                (currentLaneName === 'fu2' && destinationLaneName === 'fu3')
            )
        ) {
            const lastDate = new Date();
            const nextDate = new Date(lastDate);
            nextDate.setDate(nextDate.getDate() + 7);

            await prisma.followUp.upsert({
                where: { cardId: id },
                update: {
                    lastFollowUpDate: lastDate,
                    nextFollowUpDate: nextDate
                },
                create: {
                    cardId: id,
                    lastFollowUpDate: lastDate,
                    nextFollowUpDate: nextDate
                }
            });
        }

        // Automatically move FU3 cards to LC when either Loading Confirmation date exists
        const effectiveLoadingStart = loadingStart !== undefined
            ? (loadingStart ? new Date(loadingStart) : null)
            : currentCard.loadingStart;

        const effectiveLoadingFinish = loadingFinish !== undefined
            ? (loadingFinish ? new Date(loadingFinish) : null)
            : currentCard.loadingFinish;

        if (
            currentLaneName === 'fu3' &&
            (laneId === undefined || laneId === currentCard.laneId) &&
            (effectiveLoadingStart || effectiveLoadingFinish)
        ) {
            const allLanes = await prisma.lane.findMany({
                select: { id: true, title: true }
            });

            const lcLane = allLanes.find(
                lane => lane.title.toLowerCase().replace(/\s+/g, '') === 'lc'
            );

            if (lcLane) {
                data.laneId = lcLane.id;
                data.manualLaneOverride = true;
            }
        }

        let newAssignees: string[] = [];
        if (assignedUserIds !== undefined) {
            const existingCard = await prisma.card.findUnique({
                where: { id },
                include: { assignedUsers: true }
            });
            const existingIds = existingCard?.assignedUsers.map(u => u.id) || [];
            newAssignees = assignedUserIds.filter(id => !existingIds.includes(id));

            data.assignedUsers = {
                set: assignedUserIds.map((uid: string) => ({ id: uid }))
            };
        }

        const card = await prisma.card.update({
            where: { id },
            data,
            include: {
                assignedUsers: true,
                tags: true,
                comments: { include: { user: true } }
            }
        });

                // Track daily agenda rescheduling for the user making the change
        if (plannedFinish !== undefined) {
            const userId = (req as any).userId as string;

            const todayInMexico = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Mexico_City',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).format(new Date());

            const previousDateKey = currentCard.plannedFinish
                ? currentCard.plannedFinish.toISOString().slice(0, 10)
                : null;

            const newDateKey = plannedFinish
                ? new Date(plannedFinish).toISOString().slice(0, 10)
                : null;

            if (userId) {
                const snapshot = await prisma.dailyAgendaSnapshot.findUnique({
                    where: {
                        userId_dateKey: {
                            userId,
                            dateKey: todayInMexico
                        }
                    }
                });

                if (
                    snapshot &&
                    snapshot.cardIds.includes(id) &&
                    (
                        previousDateKey === todayInMexico ||
                        snapshot.rescheduledCardIds.includes(id)
                    )
                        // Track daily agenda rescheduling and manual completion
        const todayInMexico = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Mexico_City',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(new Date());

        // Track rescheduled cards
        if (plannedFinish !== undefined) {
            const userId = (req as any).userId as string;

            const previousDateKey = currentCard.plannedFinish
                ? currentCard.plannedFinish.toISOString().slice(0, 10)
                : null;

            const newDateKey = plannedFinish
                ? new Date(plannedFinish).toISOString().slice(0, 10)
                : null;

            if (userId) {
                const snapshot = await prisma.dailyAgendaSnapshot.findUnique({
                    where: {
                        userId_dateKey: {
                            userId,
                            dateKey: todayInMexico
                        }
                    }
                });

                if (
                    snapshot &&
                    snapshot.cardIds.includes(id) &&
                    (
                        previousDateKey === todayInMexico ||
                        snapshot.rescheduledCardIds.includes(id)
                    )
                ) {
                    const rescheduledCardIds = newDateKey === todayInMexico
                        ? snapshot.rescheduledCardIds.filter(cardId => cardId !== id)
                        : snapshot.rescheduledCardIds.includes(id)
                            ? snapshot.rescheduledCardIds
                            : [...snapshot.rescheduledCardIds, id];

                    await prisma.dailyAgendaSnapshot.update({
                        where: {
                            userId_dateKey: {
                                userId,
                                dateKey: todayInMexico
                            }
                        },
                        data: {
                            rescheduledCardIds
                        }
                    });
                }
            }
        }

        // Count a manually moved card as completed in today's My Day
        if (
            laneId !== undefined &&
            currentCard.laneId !== laneId
        ) {
            const snapshots = await prisma.dailyAgendaSnapshot.findMany({
                where: {
                    dateKey: todayInMexico,
                    cardIds: {
                        has: id
                    }
                }
            });

            for (const snapshot of snapshots) {
                if (snapshot.completedCardIds.includes(id)) {
                    continue;
                }

                await prisma.dailyAgendaSnapshot.update({
                    where: {
                        userId_dateKey: {
                            userId: snapshot.userId,
                            dateKey: todayInMexico
                        }
                    },
                    data: {
                        completedCardIds: [
                            ...snapshot.completedCardIds,
                            id
                        ]
                    }
                });
            }
        }
        // Create notifications for newly assigned users
        console.log("NOTIFICATION TRIGGER REACHED", { newAssignees, assignedUserIds });
        if (newAssignees.length > 0) {
            const senderId = (req as any).userId;
            let senderName = 'System';
            if (senderId) {
                const sender = await prisma.user.findUnique({ where: { id: senderId } });
                if (sender) senderName = sender.name;
            }

            for (const userId of newAssignees) {
                // Prevent self-notification
                if (userId === senderId) continue;

                await prisma.notification.create({
                    data: {
                        userId,
                        senderName,
                        cardId: card.id,
                        cardTitle: card.title,
                    }
                }).catch(e => console.error("Failed to create notification:", e));
            }
        }



        
        res.json(card);
    } catch (error) {
        console.error("Error updating card:", error);
        res.status(500).json({ error: 'Failed to update card' });
    }
};

export const deleteCard = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    try {
        await prisma.card.delete({ where: { id } });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete card' });
    }
};

export const addComment = async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const { content } = req.body;
    const assignedUserIds = req.body.assignedUserIds as string[] | undefined;

    // Validate if necessary or just expect array
    // ...

   try {
    const userId = (req as any).userId as string;

    const comment = await prisma.comment.create({
        data: {
            content,
            card: { connect: { id } },
            user: { connect: { id: userId } }
        },
        include: {
            user: true
            }
        });
        res.json(comment);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to add comment' });
    }
};

export const updateFollowUp = async (req: Request, res: Response): Promise<void> => {
    const cardId = req.params.id as string;
    const { lastFollowUpDate, nextFollowUpDate } = req.body;

    try {
        const card = await prisma.card.findUnique({
            where: { id: cardId },
            select: {
                laneId: true,
                loadingStart: true,
                loadingFinish: true
            }
        });

        if (!card) {
            res.status(404).json({ error: 'Card not found' });
            return;
        }

        const followUp = await prisma.followUp.upsert({
            where: { cardId },
            update: {
                lastFollowUpDate: new Date(lastFollowUpDate),
                nextFollowUpDate: new Date(nextFollowUpDate)
            },
            create: {
                cardId,
                lastFollowUpDate: new Date(lastFollowUpDate),
                nextFollowUpDate: new Date(nextFollowUpDate)
            }
        });

        const lanes = await prisma.lane.findMany({
            select: {
                id: true,
                title: true
            }
        });

        const currentLane = lanes.find(lane => lane.id === card.laneId);

        if (currentLane) {
            const currentLaneName = currentLane.title
                .toLowerCase()
                .replace(/\s+/g, '');

            let targetLaneName: string | null = null;

            if (currentLaneName === 'fu1') {
                targetLaneName = 'fu2';
            } else if (currentLaneName === 'fu2') {
                targetLaneName = 'fu3';
            } else if (
                currentLaneName === 'fu3' &&
                (card.loadingStart || card.loadingFinish)
            ) {
                targetLaneName = 'lc';
            }

            if (targetLaneName) {
                const targetLane = lanes.find(
                    lane =>
                        lane.title.toLowerCase().replace(/\s+/g, '') === targetLaneName
                );

                if (targetLane) {
                    await prisma.card.update({
                        where: { id: cardId },
                        data: {
                            laneId: targetLane.id,
                            manualLaneOverride: true
                        }
                    });
                }
            }
        }

        res.json(followUp);
    } catch (error) {
        console.error("Error upserting follow up:", error);
        res.status(500).json({ error: 'Failed to update follow up' });
    }
};
