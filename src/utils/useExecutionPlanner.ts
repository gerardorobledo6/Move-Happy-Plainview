import { useMemo } from 'react';
import { Lane, Card, User } from '../types';
import { calculatePriority } from './priorityEngine';
import { calculateRiskForecast, RiskForecast, AIAction, generateAIActions, FollowUpAction, detectFollowUps } from './predictiveEngine';

export interface PlannedCard extends Card {
    dynamicPriority: 'Urgent' | 'High' | 'Normal' | 'Low';
    estimatedHours: number;
    score: number;
    columnName: string;
    workflowStatusLabel: string;
    timeContext: string;
    aiUrgencyExplanation: string;
    riskForecast: RiskForecast | null;
    aiActions: AIAction[];
}

export interface DailyPlan {
    aiAgenda: AIAction[];
    followUpAgenda: FollowUpAction[];
    urgent: PlannedCard[];
    high: PlannedCard[];
    normal: PlannedCard[];
    executionOrder: PlannedCard[];
    totalEstimatedHours: number;
}

export const useExecutionPlanner = (lanes: Lane[], currentUser: User | null): DailyPlan => {
    return useMemo(() => {
        const urgent: PlannedCard[] = [];
        const high: PlannedCard[] = [];
        const normal: PlannedCard[] = [];
        const aiAgenda: AIAction[] = [];
        const followUpAgenda: FollowUpAction[] = [];
        let totalEstimatedHours = 0;

        if (!currentUser) return { aiAgenda, followUpAgenda, urgent, high, normal, executionOrder: [], totalEstimatedHours: 0 };

        const allUserTasks: PlannedCard[] = [];

             lanes.forEach(lane => {
            const titleLower = lane.title.toLowerCase().trim();

            const isDoneLane = titleLower.includes('done') ||
                               titleLower.includes('finished') ||
                               titleLower.includes('archive');

            const isFollowUpLane = ['fu1', 'fu2', 'fu3'].includes(titleLower);

            if (isDoneLane || isFollowUpLane) return;

            lane.cards.forEach(card => {
                const isAssigned = card.assignedUsers.some(u => u.id === currentUser.id);
                if (!isAssigned) return;

                const dynamicPriority = calculatePriority(card, lane.title);
                
                // Assume 1.5 hours if estimatedHours is not explicitly set in the future
                const estimatedHours = (card as any).estimatedHours || 1.5;
                
                               let score = 0;
                let workflowStatusLabel = `Pending ${lane.title}`;
                let timeContext = "No date set";
                let aiUrgencyExplanation = "Normal priority based on standard workflow rules";
                const now = new Date();

                                if (
                    (titleLower.includes('welcome') ||
                     titleLower.includes('prep') ||
                     titleLower.includes('premove') ||
                     titleLower.includes('pu live') ||
                     titleLower.includes('pulive')) &&
                    card.pickupDate
                ) {
                    const pickup = new Date(card.pickupDate);
                    const today = new Date();

                    const todayCalendar = new Date(
                        today.getFullYear(),
                        today.getMonth(),
                        today.getDate()
                    );

                    const pickupCalendar = new Date(
                        pickup.getFullYear(),
                        pickup.getMonth(),
                        pickup.getDate()
                    );

                    const daysUntilPickup = Math.round(
                        (pickupCalendar.getTime() - todayCalendar.getTime()) / 86400000
                    );

                    const daysAfterPickup = -daysUntilPickup;

                    timeContext = daysUntilPickup >= 0
                        ? `${daysUntilPickup} days until pickup`
                        : `${daysAfterPickup} days since pickup`;

                    if (titleLower.includes('welcome')) {
                        if (daysUntilPickup >= 15) {
                            workflowStatusLabel = "Pending Welcome";
                            aiUrgencyExplanation = "On track — more than 14 days before pickup";
                        } else if (daysUntilPickup >= 13) {
                            workflowStatusLabel = "High Priority Welcome";
                            aiUrgencyExplanation = "Welcome deadline approaching — 14 to 13 days before pickup";
                        } else {
                            workflowStatusLabel = "Urgent Welcome";
                            aiUrgencyExplanation = "Welcome must be completed before the 10-day pickup window";
                        }

                    } else if (titleLower.includes('prep')) {
                        if (daysUntilPickup >= 8 && daysUntilPickup <= 10) {
                            workflowStatusLabel = "Pending Prep";
                            aiUrgencyExplanation = "Normal preparation window — 10 to 8 days before pickup";
                        } else if (daysUntilPickup >= 6 && daysUntilPickup <= 7) {
                            workflowStatusLabel = "High Priority Prep";
                            aiUrgencyExplanation = "Preparation deadline approaching — 7 to 6 days before pickup";
                        } else {
                            workflowStatusLabel = "Urgent Prep";
                            aiUrgencyExplanation = "Preparation is urgent — 5 days or less before pickup";
                        }

                    } else if (titleLower.includes('premove')) {
                        if (daysUntilPickup === 3) {
                            workflowStatusLabel = "Pending Premove";
                            aiUrgencyExplanation = "Normal Premove window — 3 days before pickup";
                        } else if (daysUntilPickup === 2) {
                            workflowStatusLabel = "High Priority Premove";
                            aiUrgencyExplanation = "Premove deadline approaching — 2 days before pickup";
                        } else {
                            workflowStatusLabel = "Urgent Premove";
                            aiUrgencyExplanation = "Premove is urgent — 1 day or less before pickup";
                        }

                    } else {
                        if (daysAfterPickup >= 0 && daysAfterPickup <= 3) {
                            workflowStatusLabel = "Pending PU Live";
                            aiUrgencyExplanation = "Normal post-pickup processing window — days 0 to 3";
                        } else if (daysAfterPickup >= 4 && daysAfterPickup <= 5) {
                            workflowStatusLabel = "Delayed PU Live";
                            aiUrgencyExplanation = "High priority — days 4 to 5 after pickup";
                        } else if (daysAfterPickup >= 6 && daysAfterPickup <= 7) {
                            workflowStatusLabel = "Overdue PU Live";
                            aiUrgencyExplanation = "Urgent — days 6 to 7 after pickup";
                        } else if (daysAfterPickup < 0) {
                            workflowStatusLabel = "Pending PU Live";
                            aiUrgencyExplanation = "Pickup day has not arrived yet";
                        } else {
                            workflowStatusLabel = "Overdue PU Live";
                            aiUrgencyExplanation = "Pickup Live is beyond its 7-day workflow window";
                        }
                    }

                    score = pickupCalendar.getTime();

                } else {
                    if (card.pickupDate) score = new Date(card.pickupDate).getTime();
                    else if (card.plannedStart) score = new Date(card.plannedStart).getTime();
                    else score = Date.now() + 10000000000;
                }
                // If task is blocked, it shouldn't be executed immediately, lower priority score artificially
                if (card.status === 'Blocked') {
                    score += 10000000000;
                    workflowStatusLabel = "Blocked";
                }

                const riskForecast = calculateRiskForecast(card, lane.title);
                const aiActions = generateAIActions(card, lane.title, riskForecast);
                aiAgenda.push(...aiActions);

                const followUps = detectFollowUps(card, lane.title);
                followUpAgenda.push(...followUps);

                const plannedCard: PlannedCard = {
                    ...card,
                    dynamicPriority,
                    estimatedHours,
                    score,
                    columnName: lane.title,
                    workflowStatusLabel,
                    timeContext,
                    aiUrgencyExplanation,
                    riskForecast,
                    aiActions
                };

                allUserTasks.push(plannedCard);
                totalEstimatedHours += estimatedHours;
            });
        });

        // Sort by time sensitivity
        allUserTasks.sort((a, b) => a.score - b.score);

        // Group by priority
        allUserTasks.forEach(card => {
            if (card.dynamicPriority === 'Urgent') urgent.push(card);
            else if (card.dynamicPriority === 'High') high.push(card);
            else normal.push(card);
        });

        const executionOrder = [...urgent, ...high, ...normal];

        // Sort AI Agenda by priority
        aiAgenda.sort((a, b) => a.priority - b.priority);

        return {
            aiAgenda,
            followUpAgenda,
            urgent,
            high,
            normal,
            executionOrder,
            totalEstimatedHours
        };
    }, [lanes, currentUser]);
};
