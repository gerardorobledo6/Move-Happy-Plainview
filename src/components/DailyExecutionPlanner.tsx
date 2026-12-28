import React, { useEffect, useMemo, useState } from 'react';
import client from '../api/client';
import { useExecutionPlanner, PlannedCard } from '../utils/useExecutionPlanner';
import { Lane, Card, User } from '../types';
import styles from './DailyExecutionPlanner.module.css';
import calendarStyles from './FollowUpCenter.module.css';
import { Clock, Calendar, ChevronLeft, ChevronRight, AlertCircle, Circle, CheckCircle2, Flame, AlertTriangle, PlayCircle, Sparkles, ShieldAlert, Phone, Mail, Zap } from 'lucide-react';

interface Props {
    lanes: Lane[];
    currentUser: User | null;
    onBack: () => void;
    onResolveTask?: (taskId: string) => void;
    onNavigate?: (view: 'followUps' | 'tasks') => void;
    onRefresh?: () => void;
}
const getDateKey = (value?: string | Date | null): string | null => {
    if (!value) return null;

    const dateString = value instanceof Date
        ? value.toISOString()
        : value;

    return dateString.slice(0, 10);
};

const isCardInDailyAgenda = (
    card: Card,
    laneTitle: string,
    dateKey: string
): boolean => {
    return getDateKey(card.plannedFinish) === dateKey;
};const DailyExecutionPlanner: React.FC<Props> = ({ lanes, currentUser, onBack, onResolveTask, onNavigate, onRefresh }) => {
    
const plan = useExecutionPlanner(lanes, currentUser);
const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
const [selectedPriority, setSelectedPriority] = useState<'URGENT' | 'HIGH' | 'NORMAL' | null>(null);
const [selectedProcess, setSelectedProcess] = useState<string | null>(null);
const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
});

const [initialCount, setInitialCount] = useState<number | null>(null);
const [initialCardIds, setInitialCardIds] = useState<string[]>([]);
const [completedCardIds, setCompletedCardIds] = useState<string[]>([]);
const [rescheduledCardIds, setRescheduledCardIds] = useState<string[]>([]);
const [snapshotLoading, setSnapshotLoading] = useState(false);

useEffect(() => {
    if (!currentUser?.id || !selectedDate || lanes.length === 0) return;

    let cancelled = false;

    const loadDailySnapshot = async () => {
        setSnapshotLoading(true);
        setInitialCount(null);
        setInitialCardIds([]);
        setCompletedCardIds([]);
        setRescheduledCardIds([]);

        try {
            const response = await client.get('/daily-agenda/snapshot', {
                params: { dateKey: selectedDate }
            });

            if (cancelled) return;

                        const todayInMexico = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Mexico_City',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).format(new Date());

            const isFutureDate = selectedDate > todayInMexico;

            const startingCards = lanes.flatMap(lane =>
                lane.cards.filter(card =>
                    card.assignedUsers.some(user => user.id === currentUser.id) &&
                    isCardInDailyAgenda(card, lane.title, selectedDate)
                )
            );

            const cardIds = startingCards.map(card => card.id);

            if (
                response.data &&
                !isFutureDate &&
                (
                    (response.data.cardIds || []).length > 0 ||
                    cardIds.length === 0
                )
            ) {
                setInitialCount(response.data.initialCount);
                setInitialCardIds(response.data.cardIds || []);
                setCompletedCardIds(response.data.completedCardIds || []);
                setRescheduledCardIds(response.data.rescheduledCardIds || []);
                return;
            }
            const saveResponse = await client.post('/daily-agenda/snapshot', {
                dateKey: selectedDate,
                cardIds
            });

            if (cancelled) return;

            setInitialCount(saveResponse.data.initialCount);
            setInitialCardIds(saveResponse.data.cardIds || cardIds);
            setCompletedCardIds(saveResponse.data.completedCardIds || []);
            setRescheduledCardIds(saveResponse.data.rescheduledCardIds || []);

            if (cancelled) return;

            setInitialCount(saveResponse.data.initialCount);
            setInitialCardIds(saveResponse.data.cardIds || cardIds);
            setCompletedCardIds(saveResponse.data.completedCardIds || []);
            setRescheduledCardIds(saveResponse.data.rescheduledCardIds || []);

        } catch (error) {
            console.error('Failed to load daily agenda snapshot:', error);
        } finally {
            if (!cancelled) {
                setSnapshotLoading(false);
            }
        }
    };

    loadDailySnapshot();

    return () => {
        cancelled = true;
    };
}, [currentUser?.id, selectedDate, lanes]);

const dailyProgress = useMemo(() => {
    const excludedLaneCardIds = lanes
        .filter(lane =>
            [
                'fu1',
                'fu2',
                'fu3',
                'finished',
                'del live',
                'with claim'
            ].includes(lane.title.trim().toLowerCase())
        )
        .flatMap(lane => lane.cards.map(card => card.id));

    const eligibleCardIds = initialCardIds.filter(
        cardId => !excludedLaneCardIds.includes(cardId)
    );

    const initial = eligibleCardIds.length;

    const completed = eligibleCardIds.filter(cardId =>
        completedCardIds.includes(cardId)
    ).length;

    const rescheduledPending = rescheduledCardIds.filter(cardId =>
        eligibleCardIds.includes(cardId) &&
        !completedCardIds.includes(cardId)
    ).length;

    const eligible = Math.max(0, initial - rescheduledPending);
    const pending = Math.max(0, eligible - completed);

    const percentage = eligible > 0
        ? Math.round((completed / eligible) * 100)
        : 0;

    return {
        initial,
        eligible,
        pending,
        completed,
        percentage
    };
}, [initialCount, initialCardIds, completedCardIds, rescheduledCardIds, lanes]);const processCounts = useMemo(() => {
    const processNames = [
        'Welcome',
        'Prep',
        'Premove',
        'PU Live',
        'FU1',
        'FU2',
        'FU3',
        'LC',
        'FU4',
        'Del Live'
    ];

    return processNames.map(name => {
        const matchingLane = lanes.find(
            lane => lane.title.trim().toLowerCase() === name.toLowerCase()
        );

        const count = matchingLane
    ? matchingLane.cards.filter(card =>
        card.assignedUsers?.some(user => user.id === currentUser.id) &&
        isCardInDailyAgenda(card, matchingLane.title, selectedDate) &&
        !completedCardIds.includes(card.id)
    ).length
    : 0;

        return { name, count };
    });
}, [lanes, currentUser.id, selectedDate, completedCardIds]);

const followUpsCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return lanes.reduce((total, lane) => {
        const isCompleteLane = [
            'del live',
            'with claim',
            'finished'
        ].includes(lane.title.trim().toLowerCase());

        if (isCompleteLane) {
            return total;
        }

        const pendingFollowUps = lane.cards.filter(card => {
            if (!card.pickupDate) return false;

            if (card.resolvedAt) return false;

            const isAssigned = card.assignedUsers?.some(
                user => user.id === currentUser?.id
            );

            if (!isAssigned) return false;

            const pickupDate = new Date(
                card.pickupDate.toString().slice(0, 10) + 'T00:00:00'
            );

            let lastFollowUpDate: Date | null = null;

            if (card.followUp) {
                lastFollowUpDate = new Date(
                    card.followUp.lastFollowUpDate
                );
            } else if (card.comments && card.comments.length > 0) {
                const followUpComments = card.comments
                    .filter(comment =>
                        comment.content.startsWith('✅ Follow-up completed')
                    )
                    .sort((a, b) =>
                        new Date(b.createdAt).getTime() -
                        new Date(a.createdAt).getTime()
                    );

                if (followUpComments.length > 0) {
                    const latestComment = followUpComments[0];
                    const parts = latestComment.content.split(': ');

                    if (
                        parts.length > 1 &&
                        /^\d{4}-\d{2}-\d{2}$/.test(parts[1])
                    ) {
                        const [year, month, day] = parts[1]
                            .split('-')
                            .map(Number);

                        lastFollowUpDate = new Date(
                            year,
                            month - 1,
                            day
                        );
                    } else {
                        lastFollowUpDate = new Date(
                            latestComment.createdAt
                        );
                    }
                }
            }

            const baseDate = lastFollowUpDate || pickupDate;

            const daysSinceLastFollowUp = Math.floor(
                (today.getTime() - baseDate.getTime()) /
                (1000 * 60 * 60 * 24)
            );

            return daysSinceLastFollowUp >= 7;
        });

        return total + pendingFollowUps.length;
    }, 0);
}, [lanes, currentUser?.id]);
const [allTasks, setAllTasks] = useState<any[]>([]);

useEffect(() => {
    const fetchTasks = async () => {
        try {
            const response = await client.get('/tasks');

            if (Array.isArray(response.data)) {
                setAllTasks(response.data);
            }
        } catch (error) {
            console.error('Failed to fetch pending tasks:', error);
        }
    };

    fetchTasks();
}, []);

const tasksPendingCount = useMemo(() => {
    return allTasks.filter(task =>
        task.assigneeId === currentUser.id &&
        task.status === 'Pending'
    ).length;
}, [allTasks, currentUser.id]);
const handleReschedule = (cardId: string) => {
    setRescheduledCardIds(prev =>
        prev.includes(cardId) ? prev : [...prev, cardId]
    );
};

const filteredPlan = useMemo(() => {
    const dateCards = plan.executionOrder.filter(card =>
        isCardInDailyAgenda(card, card.columnName, selectedDate) &&
        !completedCardIds.includes(card.id) &&
        !rescheduledCardIds.includes(card.id)
    );

    const processCards = selectedProcess
        ? dateCards.filter(card =>
            card.columnName.trim().toLowerCase() === selectedProcess.toLowerCase()
        )
        : dateCards;

    const visibleIds = new Set(processCards.map(card => card.id));

    return {
        ...plan,
        executionOrder: processCards,
        urgent: plan.urgent.filter(card => visibleIds.has(card.id)),
        high: plan.high.filter(card => visibleIds.has(card.id)),
        normal: plan.normal.filter(card => visibleIds.has(card.id))
    };
}, [
    plan,
    selectedDate,
    selectedProcess,
    completedCardIds,
    rescheduledCardIds
]);    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    const handlePriorityToggle = (priority: 'URGENT' | 'HIGH' | 'NORMAL') => {
        setSelectedPriority(prev => prev === priority ? null : priority);
    };

    


const AgendaCard: React.FC<{
    card: PlannedCard;
    onResolve: (id: string) => void | Promise<void>;
    onReschedule: (id: string) => void;
    focused: boolean;
    onFocus: (id: string) => void;
    selectedDate: string;
}> = ({ card, onResolve, onReschedule, focused, onFocus, selectedDate }) => {
    const [isResolving, setIsResolving] = useState(false);
    const [openCalendar, setOpenCalendar] = useState(false);
    const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
        const dateKey = getDateKey(card.plannedFinish);
        if (!dateKey) return new Date();

        const [year, month, day] = dateKey.split('-').map(Number);
        return new Date(year, month - 1, day);
    });
    const [followUpDateOverride, setFollowUpDateOverride] = useState<string | null>(null);
    const [isSavingFollowUpDate, setIsSavingFollowUpDate] = useState(false);

    const handleFollowUpDateChange = async (dateString: string) => {
    try {
        setIsSavingFollowUpDate(true);

        await client.put(`/cards/${card.id}`, {
            plannedFinish: dateString
        });

        setFollowUpDateOverride(dateString);
        setOpenCalendar(false);

        if (dateString !== selectedDate) {
            onReschedule(card.id);
        }
    } catch (error) {
        console.error('Error updating Follow Up Date:', error);
        alert('Could not update Follow Up Date. Please try again.');
    } finally {
        setIsSavingFollowUpDate(false);
    }
};	

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pickup = card.pickupDate
        ? new Date(`${card.pickupDate.slice(0, 10)}T00:00:00`)
        : null;

    const daysUntilPickup = pickup
        ? Math.round((pickup.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
        : null;

    const deadlineText = daysUntilPickup === null
        ? 'NO PICKUP DATE'
        : daysUntilPickup < 0
            ? `${Math.abs(daysUntilPickup)} DAYS OVERDUE`
            : daysUntilPickup === 0
                ? 'PICKUP TODAY'
                : `${daysUntilPickup} DAYS LEFT`;

    const deadlineColor = daysUntilPickup === null
        ? '#64748b'
        : daysUntilPickup <= 0
            ? '#dc2626'
            : daysUntilPickup <= 2
                ? '#d97706'
                : '#475569';
const effectiveFollowUpDate = followUpDateOverride || card.plannedFinish;
const followUpDateKey = getDateKey(effectiveFollowUpDate);

const isFollowUpOutdated = Boolean(
    followUpDateKey && followUpDateKey < selectedDate
);

const outdatedDateLabel = followUpDateKey
    ? new Date(`${followUpDateKey}T00:00:00`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric'
    })
    : '';
    const handleResolve = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isResolving) return;

    setIsResolving(true);

    try {
        await onResolve(card.id);
        } catch (error: any) {
        console.error('Failed to complete daily agenda card:', error);
        console.error('BACKEND RESPONSE:', error.response?.data);
        setIsResolving(false);
    }
};

    return (
                <div
            className={`${styles.agendaCard} ${focused ? styles.focused : ''}`}
            onClick={() => onFocus(card.id)}
            style={{
                display: 'grid',
                gridTemplateColumns: '1.35fr 1fr 0.85fr 1.35fr 1.2fr 0.85fr 1fr',
                gap: '5px',
                alignItems: 'center',
                width: '100%',
                minWidth: 0,
                padding: '8px 10px',
                minHeight: '52px',
                marginBottom: '5px',
                borderRadius: '8px',
                background: focused ? '#f0f7ff' : '#ffffff',
                border: focused ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                boxSizing: 'border-box',
                cursor: 'pointer',
                position: 'relative',
                zIndex: openCalendar ? 1000 : 1,
                overflow: 'visible'
            }}
        >
            <div style={{
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    gap: '3px'
}}>
    <strong style={{
        fontSize: '12px',
        color: '#1e293b',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis'
    }}>
        {card.title}
    </strong>

    {isFollowUpOutdated && (
        <span style={{
            color: '#dc2626',
            fontSize: '9px',
            fontWeight: 800,
            whiteSpace: 'nowrap'
        }}>
            <AlertCircle size={10} style={{ verticalAlign: 'middle', marginRight: '3px' }} />
            Follow Up Date Outdated · {outdatedDateLabel}
        </span>
    )}
</div>

            <span style={{
                fontSize: '11px',
                color: '#2563eb',
                fontWeight: 700,
                whiteSpace: 'nowrap'
            }}>
                #{card.orderNumber || 'N/A'}
            </span>

            <span style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                color: '#64748b',
                whiteSpace: 'nowrap'
            }}>
                <Calendar size={12} />
                {pickup
                    ? pickup.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    : 'No pickup'}
            </span>

            <span style={{
                background: '#eff6ff',
                color: '#1d4ed8',
                padding: '5px 8px',
                borderRadius: '5px',
                fontSize: '10px',
                fontWeight: 800,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
            }}>
                {card.workflowStatusLabel}
            </span>

            <div className={calendarStyles.calendarWrapper} style={{ position: 'relative' }}>
    <button
        type="button"
        className={calendarStyles.calendarTrigger}
        onClick={() => {
            const currentKey = getDateKey(followUpDateOverride ?? card.plannedFinish);
            if (currentKey) {
                const [year, month, day] = currentKey.split('-').map(Number);
                setCalendarMonth(new Date(year, month - 1, day));
            } else {
                setCalendarMonth(new Date());
            }
            setOpenCalendar(!openCalendar);
        }}
        disabled={isSavingFollowUpDate}
    >
        <Calendar size={13} />
        {followUpDateOverride ?? card.plannedFinish
            ? new Date(`${getDateKey(followUpDateOverride ?? card.plannedFinish)}T00:00:00`).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric'
            })
            : 'Select date'}
    </button>

    {openCalendar && (
        <div className={calendarStyles.calendarPopup}>
            <div className={calendarStyles.calendarHeader}>
                <button
                    type="button"
                    className={calendarStyles.calendarNavButton}
                    onClick={() => setCalendarMonth(new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth() - 1,
                        1
                    ))}
                >
                    <ChevronLeft size={16} />
                </button>

                <span className={calendarStyles.calendarMonthLabel}>
                    {calendarMonth.toLocaleDateString('en-US', {
                        month: 'long',
                        year: 'numeric'
                    })}
                </span>

                <button
                    type="button"
                    className={calendarStyles.calendarNavButton}
                    onClick={() => setCalendarMonth(new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth() + 1,
                        1
                    ))}
                >
                    <ChevronRight size={16} />
                </button>
            </div>

            <div className={calendarStyles.calendarWeekdays}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <span key={day} className={calendarStyles.calendarWeekday}>
                        {day}
                    </span>
                ))}
            </div>

            <div className={calendarStyles.calendarGrid}>
                {Array.from({
                    length: new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth(),
                        1
                    ).getDay()
                }).map((_, index) => (
                    <span key={`empty-${index}`} />
                ))}

                {Array.from({
                    length: new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth() + 1,
                        0
                    ).getDate()
                }).map((_, index) => {
                    const day = index + 1;
                    const year = calendarMonth.getFullYear();
                    const month = calendarMonth.getMonth();
                    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const selectedKey = getDateKey(followUpDateOverride ?? card.plannedFinish);

                    return (
                        <button
                            key={dateString}
                            type="button"
                            className={`${calendarStyles.calendarDay} ${selectedKey === dateString ? calendarStyles.calendarDaySelected : ''}`}
                            disabled={isSavingFollowUpDate}
                            onClick={() => handleFollowUpDateChange(dateString)}
                        >
                            {day}
                        </button>
                    );
                })}
            </div>

            <div className={calendarStyles.calendarFooter}>
                <button
                    type="button"
                    className={calendarStyles.calendarCloseButton}
                    onClick={() => setOpenCalendar(false)}
                >
                    Close
                </button>
            </div>
        </div>
    )}
</div>

            <span className={`${styles.priorityBadge} ${styles[card.dynamicPriority.toLowerCase()]}`}>
                {card.dynamicPriority}
            </span>

            <button
    className={`${styles.resolveBtn} ${isResolving ? styles.resolved : ''} btn`}
    onClick={handleResolve}
    style={{
        padding: '5px 3px',
        fontSize: '10px',
        whiteSpace: 'nowrap',
        width: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        justifyContent: 'center',
        gap: '3px'
    }}
>
                {isResolving ? (
                    <><CheckCircle2 size={13} /> Done</>
                ) : (
                    <><Circle size={13} /> Pending</>
                )}
            </button>
        </div>
    );
};



    return (
        <div className={styles.container}>
            <div className={styles.header}>
    <div className={styles.titleArea}>
        <button onClick={onBack} className={`${styles.backBtn} btn btn-outline`}>
            ← Back
        </button>

        <div className={styles.titleContent}>
            <div className={styles.date}>{today}</div>
            <h1>Daily Focus Agenda</h1>
        </div>

        <div className={styles.metricsRow}>
            <div className={styles.miniStats}>
                <div
                    className={`${styles.statItem} ${styles.urgent} ${selectedPriority === 'URGENT' ? styles.active : (selectedPriority !== null ? styles.muted : '')}`}
                    title="Urgent Tasks"
                    onClick={() => handlePriorityToggle('URGENT')}
                >
                    <Flame size={14} />
                    <span>{filteredPlan.urgent.length} Urgent</span>
                </div>

                <div
                    className={`${styles.statItem} ${styles.high} ${selectedPriority === 'HIGH' ? styles.active : (selectedPriority !== null ? styles.muted : '')}`}
                    title="High Priority"
                    onClick={() => handlePriorityToggle('HIGH')}
                >
                    <AlertTriangle size={14} />
                    <span>{filteredPlan.high.length} High</span>
                </div>

                <div
                    className={`${styles.statItem} ${styles.normal} ${selectedPriority === 'NORMAL' ? styles.active : (selectedPriority !== null ? styles.muted : '')}`}
                    title="Normal Priority"
                    onClick={() => handlePriorityToggle('NORMAL')}
                >
                    <CheckCircle2 size={14} />
                    <span>{filteredPlan.normal.length} Normal</span>
                </div>

                <div
                    className={`${styles.statItem} ${styles.total} ${selectedPriority === null ? styles.active : styles.muted}`}
                    title="Total Tasks Today"
                    onClick={() => setSelectedPriority(null)}
                >
                    <Clock size={14} />
                    <span>{filteredPlan.executionOrder.length} Total</span>
                </div>
            </div>
        </div>
    </div>
            
                        </div>

                        <div style={{
    display: 'grid',
    gridTemplateColumns: '320px minmax(0, 1fr)',
    gridTemplateRows: 'minmax(0, 1fr)',
    gap: '16px',
    alignItems: 'stretch',
    width: '100%',
    flex: 1,
    minHeight: 0,
    overflow: 'hidden'
}}>
                        
                <div style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '14px',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
                    marginBottom: '20px'
                }}>
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '12px'
                    }}>
                        <div>
                            <div style={{ fontSize: '15px', fontWeight: 800, color: '#1e293b' }}>
                                Daily Progress
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                                Follow Up Date completion
                            </div>
                        </div>

                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => {
                                setSelectedDate(e.target.value);
                                setSelectedProcess(null);
                            }}
                            style={{
                                width: '125px',
                                padding: '6px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '7px',
                                color: '#334155',
                                fontSize: '11px'
                            }}
                        />
                    </div>

                    <div style={{
                        padding: '12px',
                        background: '#f8fafc',
                        borderRadius: '9px',
                        marginBottom: '14px'
                    }}>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '8px'
                        }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                                Completed
                            </span>

                            <strong style={{
                                fontSize: '25px',
                                fontWeight: 800,
                                color: '#16a34a'
                            }}>
                                {snapshotLoading || initialCount === null
                                    ? '—'
                                    : `${dailyProgress.percentage}%`}
                            </strong>
                        </div>

                        <div style={{
                            height: '9px',
                            background: '#e2e8f0',
                            borderRadius: '20px',
                            overflow: 'hidden'
                        }}>
                            <div style={{
                                width: `${snapshotLoading ? 0 : dailyProgress.percentage}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #16a34a, #34d399)',
                                borderRadius: '20px',
                                transition: 'width 0.3s ease'
                            }} />
                        </div>

                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginTop: '7px',
                            fontSize: '10px',
                            color: '#64748b'
                        }}>
                            <span>
                                {snapshotLoading || initialCount === null
                                    ? 'Loading progress...'
                                    : `${dailyProgress.completed} completed`}
                            </span>
                            <span>
                                {snapshotLoading || initialCount === null
                                    ? ''
                                    : `${dailyProgress.pending} remaining`}
                            </span>
                        </div>
                    </div>

                    <div style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: '#64748b',
                        textTransform: 'uppercase',
                        letterSpacing: '0.7px',
                        marginBottom: '8px'
                    }}>
                        Pending by Process
                    </div>

                    
{(() => {
    const processStyles: Record<string, { color: string; icon: any }> = {
        'Welcome': { color: '#3B82F6', icon: Sparkles },
        'Prep': { color: '#6366F1', icon: Calendar },
        'Premove': { color: '#8B5CF6', icon: PlayCircle },
        'PU Live': { color: '#0891B2', icon: Phone },
        'FU1': { color: '#D97706', icon: Phone },
        'FU2': { color: '#EA5808', icon: Phone },
        'FU3': { color: '#E11D48', icon: Phone },
        'LC': { color: '#059669', icon: CheckCircle2 },
        'FU4': { color: '#0D9488', icon: Phone },
        'Del Live': { color: '#475569', icon: Zap }
    };

    const indicators = [
        ...processCounts.map(process => ({
            name: process.name,
            count: process.count,
            color: processStyles[process.name].color,
            icon: processStyles[process.name].icon,
            clickable: true
        })),
        {
            name: 'Follow Ups',
            count: followUpsCount,
            color: '#CA8A04',
            icon: Phone,
            clickable: true,
            destination: 'followUps' as const
        },
        {
            name: 'Tasks',
            count: tasksPendingCount,
            color: '#16A34A',
            icon: CheckCircle2,
            clickable: true,
            destination: 'tasks' as const
        }
    ];

    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            columnGap: '8px',
            rowGap: '3px',
            width: '100%'
        }}>
            {indicators.map(item => {
                const IndicatorIcon = item.icon;
                const isSelected = selectedProcess === item.name;

                return (
                    <button
                        key={item.name}
                        type="button"
                        disabled={!item.clickable}
                        onClick={() => {
                            if (item.destination) {
                                onNavigate?.(item.destination);
                                return;
                            }

                            if (item.clickable) {
                                setSelectedProcess(prev =>
                                    prev === item.name ? null : item.name
                                );
                            }
                        }}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            minWidth: 0,
                            width: '100%',
                            gap: '6px',
                            padding: '7px 4px',
                            border: 'none',
                            borderLeft: isSelected
                                ? `3px solid ${item.color}`
                                : '3px solid transparent',
                            borderRadius: '6px',
                            background: isSelected ? '#f1f5f9' : 'transparent',
                            cursor: item.clickable ? 'pointer' : 'default',
                            textAlign: 'left'
                        }}
                    >
                        <IndicatorIcon
                            size={15}
                            color={item.color}
                            strokeWidth={2.3}
                        />

                        <span style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: '11px',
                            fontWeight: isSelected ? 800 : 600,
                            color: '#475569'
                        }}>
                            {item.name}
                        </span>

                        <strong style={{
                            fontSize: '13px',
                            fontWeight: 800,
                            color: item.color
                        }}>
                            {item.count}
                        </strong>
                    </button>
                );
            })}
        </div>
    );
})()}


                </div>

{filteredPlan.executionOrder.length === 0 ? (
    <div className={styles.emptyState}>
        <CheckCircle2 size={48} color="#10b981" style={{ margin: '0 auto 1rem auto', opacity: 0.5 }} />
        <h2>You're all caught up!</h2>
        <p>No tasks assigned to you for execution today.</p>
    </div>
) : (
    <div className={styles.agendaContainer}>

        {(selectedPriority === null || selectedPriority === 'URGENT') && filteredPlan.urgent.length > 0 && (
            <div className={styles.agendaSection}>
                <div className={`${styles.sectionHeader} ${styles.urgent}`}>
                    <Flame size={18} /> First Priority: Urgent
                </div>

                <div className={styles.agendaColumnHeader}>
                    <span>Client</span>
                    <span>Order Number</span>
                    <span>Pickup</span>
                    <span>Pending Process</span>
                    <span>Follow Up Date</span>
                    <span>Priority</span>
                    <span>Status</span>
                </div>

                {filteredPlan.urgent.map(card => (
                    <AgendaCard
                        key={card.id}
                        card={card}
                        onResolve={async (id) => {
    if (onResolveTask) {
        await onResolveTask(id);
    }

    await client.post('/daily-agenda/complete-card', {
        dateKey: selectedDate,
        cardId: id
    });

    setCompletedCardIds(prev =>
        prev.includes(id) ? prev : [...prev, id]
    );
}}
                        focused={focusedTaskId === card.id}
                        onFocus={setFocusedTaskId}
                        onReschedule={handleReschedule}
                        selectedDate={selectedDate}
                    />
                ))}
            </div>
        )}

        {(selectedPriority === null || selectedPriority === 'HIGH') && filteredPlan.high.length > 0 && (
            <div className={styles.agendaSection}>
                <div className={`${styles.sectionHeader} ${styles.high}`}>
                    <AlertTriangle size={18} /> Second Priority: High
                </div>

                <div className={styles.agendaColumnHeader}>
                    <span>Client</span>
                    <span>Order Number</span>
                    <span>Pickup</span>
                    <span>Pending Process</span>
                    <span>Follow Up Date</span>
                    <span>Priority</span>
                    <span>Status</span>
                </div>

                {filteredPlan.high.map(card => (
                    <AgendaCard
                        key={card.id}
                        card={card}
                        onResolve={async (id) => {
    if (onResolveTask) {
        await onResolveTask(id);
    }

    await client.post('/daily-agenda/complete-card', {
        dateKey: selectedDate,
        cardId: id
    });

    setCompletedCardIds(prev =>
        prev.includes(id) ? prev : [...prev, id]
    );
}}
                        focused={focusedTaskId === card.id}
                        onFocus={setFocusedTaskId}
selectedDate={selectedDate}
                    />
                ))}
            </div>
        )}

        {(selectedPriority === null || selectedPriority === 'NORMAL') && filteredPlan.normal.length > 0 && (
            <div className={styles.agendaSection}>
                <div className={`${styles.sectionHeader} ${styles.normal}`}>
                    <CheckCircle2 size={18} /> Third Priority: Normal
                </div>

                <div className={styles.agendaColumnHeader}>
                    <span>Client</span>
                    <span>Order Number</span>
                    <span>Pickup</span>
                    <span>Pending Process</span>
                    <span>Follow Up Date</span>
                    <span>Priority</span>
                    <span>Status</span>
                </div>

                {filteredPlan.normal.map(card => (
                    <AgendaCard
                        key={card.id}
                        card={card}
                        onResolve={async (id) => {
    if (onResolveTask) {
        await onResolveTask(id);
    }

    await client.post('/daily-agenda/complete-card', {
        dateKey: selectedDate,
        cardId: id
    });

    setCompletedCardIds(prev =>
        prev.includes(id) ? prev : [...prev, id]
    );
}}
                        focused={focusedTaskId === card.id}
                        onFocus={setFocusedTaskId}
selectedDate={selectedDate}
                    />
                ))}
            </div>
        )}

    </div>
)}
            </div>
        </div>
    );
};

export default DailyExecutionPlanner;