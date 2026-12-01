import React, { useEffect, useMemo, useState } from 'react';
import client from '../api/client';
import { useExecutionPlanner, PlannedCard } from '../utils/useExecutionPlanner';
import { Lane, User } from '../types';
import styles from './DailyExecutionPlanner.module.css';
import { Clock, Calendar, AlertCircle, Circle, CheckCircle2, Flame, AlertTriangle, PlayCircle, Sparkles, ShieldAlert, Phone, Mail, Zap } from 'lucide-react';

interface Props {
    lanes: Lane[];
    currentUser: User | null;
    onBack: () => void;
    onResolveTask?: (taskId: string) => void;
}

const DailyExecutionPlanner: React.FC<Props> = ({ lanes, currentUser, onBack, onResolveTask }) => {
    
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
const [snapshotLoading, setSnapshotLoading] = useState(false);


useEffect(() => {
    if (!currentUser?.id || !selectedDate || lanes.length === 0) return;

    let cancelled = false;

    const loadDailySnapshot = async () => {
        setSnapshotLoading(true);
        setInitialCount(null);
        setInitialCardIds([]);

        try {
            const response = await client.get('/daily-agenda/snapshot', {
                params: { dateKey: selectedDate }
            });

            if (cancelled) return;

            if (response.data) {
                setInitialCount(response.data.initialCount);
                setInitialCardIds(response.data.cardIds || []);
                return;
            }

            const startingCards = lanes.flatMap(lane =>
                lane.cards.filter(card =>
                    card.assignedUsers.some(user => user.id === currentUser.id) &&
                    card.plannedFinish?.slice(0, 10) === selectedDate
                )
            );

            const cardIds = startingCards.map(card => card.id);

            const saveResponse = await client.post('/daily-agenda/snapshot', {
                dateKey: selectedDate,
                cardIds
            });

            if (cancelled) return;

            setInitialCount(saveResponse.data.initialCount);
            setInitialCardIds(saveResponse.data.cardIds || cardIds);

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
    const initial = initialCount ?? 0;

    const currentCards = lanes.flatMap(lane => lane.cards);

    const pending = initialCardIds.filter(cardId => {
        const card = currentCards.find(item => item.id === cardId);

        return card?.plannedFinish?.slice(0, 10) === selectedDate;
    }).length;

    const completed = Math.max(0, initial - pending);

    const percentage = initial > 0
        ? Math.round((completed / initial) * 100)
        : 0;

    return {
        initial,
        pending,
        completed,
        percentage
    };
}, [initialCount, initialCardIds, lanes, selectedDate]);
const processCounts = useMemo(() => {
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
                card.plannedFinish?.slice(0, 10) === selectedDate
            ).length
            : 0;

        return { name, count };
    });
}, [lanes, currentUser.id, selectedDate]);
const followUpsCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return lanes.reduce((total, lane) => {
        if (lane.title.trim().toLowerCase() === 'del live') {
            return total;
        }

        const pendingFollowUps = lane.cards.filter(card => {
            if (!card.pickupDate || card.resolvedAt) return false;

            const isAssigned = card.assignedUsers?.some(
                user => user.id === currentUser.id
            );

            if (!isAssigned) return false;

            let baseDate = new Date(card.pickupDate);

            if (card.followUp?.lastFollowUpDate) {
                baseDate = new Date(card.followUp.lastFollowUpDate);
            } else if (card.comments?.length) {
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

                    if (parts.length > 1 && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) {
                        const [year, month, day] = parts[1].split('-').map(Number);
                        baseDate = new Date(year, month - 1, day);
                    } else {
                        baseDate = new Date(latestComment.createdAt);
                    }
                }
            }

            baseDate.setHours(0, 0, 0, 0);

            const daysSinceFollowUp = Math.floor(
                (today.getTime() - baseDate.getTime()) /
                (1000 * 60 * 60 * 24)
            );

            return daysSinceFollowUp >= 7;
        });

        return total + pendingFollowUps.length;
    }, 0);
}, [lanes, currentUser.id]);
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
const filteredPlan = useMemo(() => {
    const dateCards = plan.executionOrder.filter(card =>
        card.plannedFinish?.slice(0, 10) === selectedDate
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
}, [plan, selectedDate, selectedProcess]);

    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    const handlePriorityToggle = (priority: 'URGENT' | 'HIGH' | 'NORMAL') => {
        setSelectedPriority(prev => prev === priority ? null : priority);
    };

    const AgendaCard: React.FC<{ card: PlannedCard; onResolve: (id: string) => void; focused: boolean; onFocus: (id: string) => void }> = ({ card, onResolve, focused, onFocus }) => {
        const [isResolving, setIsResolving] = useState(false);

        const handleResolve = (e: React.MouseEvent) => {
            e.stopPropagation();
            if (isResolving) return;
            setIsResolving(true);
            setTimeout(() => {
                onResolve(card.id);
            }, 300);
        };

        return (
            <div 
                className={`${styles.agendaCard} ${focused ? styles.focused : ''}`}
                onClick={() => onFocus(card.id)}
            >
                <div className={styles.cardLeft}>
                    <div className={styles.cardIcon}>
                        {focused ? <PlayCircle size={20} /> : <Circle size={20} />}
                    </div>
                    <div className={styles.cardInfo}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <div className={styles.cardTitle}>{card.title}</div>
                            {card.riskForecast && card.riskForecast.riskLevel !== 'low' && (
                                <div 
                                    className={`${styles.riskBadge} ${styles[card.riskForecast.riskLevel]}`}
                                    title={card.riskForecast.explanation}
                                >
                                    <ShieldAlert size={12} />
                                    <span>Risk: {card.riskForecast.riskLevel}</span>
                                </div>
                            )}
                        </div>
                        <div className={styles.workflowContext}>
                            <span className={styles.workflowColumn}>Column: {card.columnName}</span>
                            <span className={styles.workflowDivider}>•</span>
                            <span className={styles.workflowLabel}>{card.workflowStatusLabel}</span>
                            <span className={styles.workflowDivider}>•</span>
                            <span className={styles.workflowTime}>{card.timeContext}</span>
                        </div>
                        <div className={styles.aiExplanation}>
                            <Sparkles size={12} className={styles.aiIcon} />
                            {card.aiUrgencyExplanation}
                        </div>
                    </div>
                </div>
                
                <div className={styles.cardRight}>
                    {card.orderNumber && (
                        <div className={styles.orderNumber}>
                            #{card.orderNumber}
                        </div>
                    )}
                    
                    {card.status === 'Blocked' && (
                        <div className={`${styles.statusIndicator} ${styles.blocked}`}>
                            <AlertCircle size={14} /> Blocked
                        </div>
                    )}
                    
                    {card.pickupDate && (
                        <div className={styles.dateBadge}>
                            <Calendar size={12} />
                            <span>{new Date(card.pickupDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                        </div>
                    )}

                    <div className={styles.dateBadge}>
                        <Clock size={12} />
                        <span>{card.estimatedHours}h</span>
                    </div>

                    <div className={`${styles.priorityBadge} ${styles[card.dynamicPriority.toLowerCase()]}`}>
                        {card.dynamicPriority}
                    </div>

                    <button 
                        className={`${styles.resolveBtn} ${isResolving ? styles.resolved : ''} btn`}
                        onClick={handleResolve}
                    >
                        {isResolving ? (
                            <><CheckCircle2 size={14} /> Resolved</>
                        ) : (
                            <><Circle size={14} /> Pending</>
                        )}
                    </button>
                </div>
            </div>
        );
    };

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <div className={styles.titleArea}>
                    <button onClick={onBack} className={`${styles.backBtn} btn btn-outline`}>← Back to Dashboard</button>
                    <div className={styles.titleContent}>
                        <div className={styles.date}>{today}</div>
                        <h1>Daily Focus Agenda</h1>
                    </div>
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

                        <div style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 14px',
                marginBottom: '20px',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)'
            }}>
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '9px'
                }}>
                    <div>
                        <div style={{ fontSize: '15px', fontWeight: 700, color: '#1e293b' }}>
                            Daily Progress
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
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
                            padding: '6px 9px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '7px',
                            color: '#334155',
                            fontSize: '12px'
                        }}
                    />
                </div>

                                
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                    gap: '8px 4px',
                    marginBottom: '10px'
                }}>
                    {processCounts.map(process => {
                        const isSelected = selectedProcess === process.name;

                        const processStyles: Record<string, { color: string; icon: any }> = {
                            'Welcome': { color: '#3B82F6', icon: Sparkles },
                            'Prep': { color: '#6366F1', icon: Calendar },
                            'Premove': { color: '#8B5CF6', icon: PlayCircle },
                            'PU Live': { color: '#0891B2', icon: Phone },
                            'FU1': { color: '#D97706', icon: Phone },
                            'FU2': { color: '#EA580C', icon: Phone },
                            'FU3': { color: '#E11D48', icon: Phone },
                            'LC': { color: '#059669', icon: CheckCircle2 },
                            'FU4': { color: '#0D9488', icon: Phone },
                            'Del Live': { color: '#475569', icon: Zap }
                        };

                        const config = processStyles[process.name] || {
                            color: '#64748B',
                            icon: Circle
                        };

                        const ProcessIcon = config.icon;
                        const color = config.color;

                        return (
                            <button
                                key={process.name}
                                type="button"
                                onClick={() => setSelectedProcess(
                                    prev => prev === process.name ? null : process.name
                                )}
                                title={`Filter ${process.name}`}
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '3px',
                                    minWidth: 0,
                                    padding: '3px 2px',
                                    border: 'none',
                                    borderBottom: isSelected
                                        ? `2px solid ${color}`
                                        : '2px solid transparent',
                                    borderRadius: 0,
                                    background: 'transparent',
                                    color,
                                    cursor: 'pointer',
                                    transition: 'color 0.2s ease'
                                }}
                            >
                                <ProcessIcon size={15} strokeWidth={2.3} />
                                <span style={{
                                    fontSize: '10px',
                                    fontWeight: isSelected ? 700 : 600,
                                    whiteSpace: 'nowrap'
                                }}>
                                    {process.name}
                                </span>
                                <strong style={{
                                    fontSize: '15px',
                                    fontWeight: 800,
                                    color,
                                    lineHeight: 1.1
                                }}>
                                    {process.count}
                                </strong>
                            </button>
                        );
                    })}

                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '3px',
                        padding: '3px 2px',
                        color: '#CA8A04'
                    }}>
                        <Phone size={15} strokeWidth={2.3} />
                        <span style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap'
                        }}>
                            Follow Ups
                        </span>
                        <strong style={{
                            fontSize: '15px',
                            fontWeight: 800,
                            color: '#CA8A04',
                            lineHeight: 1.1
                        }}>
                            {followUpsCount}
                        </strong>
                    </div>

                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '3px',
                        padding: '3px 2px',
                        color: '#16A34A'
                    }}>
                        <CheckCircle2 size={15} strokeWidth={2.3} />
                        <span style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap'
                        }}>
                            Tasks
                        </span>
                        <strong style={{
                            fontSize: '15px',
                            fontWeight: 800,
                            color: '#16A34A',
                            lineHeight: 1.1
                        }}>
                            {tasksPendingCount}
                        </strong>
                    </div>
                </div>

                {snapshotLoading || initialCount === null ? (
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                        Loading daily progress...
                    </div>
                ) : (
                    <>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '6px'
                        }}>
                            <div style={{ fontSize: '12px', color: '#475569' }}>
                                {dailyProgress.completed} of {dailyProgress.initial} completed
                            </div>

                            <div style={{
                                fontSize: '21px',
                                fontWeight: 800,
                                color: '#16a34a'
                            }}>
                                {dailyProgress.percentage}%
                            </div>
                        </div>

                        <div style={{
                            height: '8px',
                            background: '#e2e8f0',
                            borderRadius: '20px',
                            overflow: 'hidden'
                        }}>
                            <div style={{
                                width: `${dailyProgress.percentage}%`,
                                height: '100%',
                                background: '#16a34a',
                                borderRadius: '20px',
                                transition: 'width 0.3s ease'
                            }} />
                        </div>

                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginTop: '6px',
                            fontSize: '11px',
                            color: '#64748b'
                        }}>
                            <span>{dailyProgress.pending} remaining</span>
                            <span>{dailyProgress.initial} starting cards</span>
                        </div>
                    </>
                )}
            </div>

                            {filteredPlan.executionOrder.length === 0 ? (
                <div className={styles.emptyState}>
                    <CheckCircle2 size={48} color="#10b981" style={{ margin: '0 auto 1rem auto', opacity: 0.5 }} />
                    <h2>You're all caught up!</h2>
                    <p>No tasks assigned to you for execution today.</p>
                </div>
            ) : (
                <div className={styles.agendaContainer}>
                    {(selectedPriority === null) && plan.followUpAgenda.length > 0 && (
                        <div className={styles.agendaSection}>
                            <div className={`${styles.sectionHeader} ${styles.followUp}`}>
                                <Phone size={18} /> 📞 Follow-Ups Needed Today
                            </div>
                            <div className={styles.aiAgendaGrid}>
                                {plan.followUpAgenda.map((followUp, idx) => (
                                    <div key={`${followUp.cardId}-${idx}`} className={styles.aiActionCard}>
                                        <div className={`${styles.actionIcon} ${styles.follow_up}`}>
                                            <Mail size={16} />
                                        </div>
                                        <div className={styles.actionContent}>
                                            <div className={styles.actionTitle}>{followUp.cardTitle}</div>
                                            <div className={styles.actionReason}>{followUp.reason}</div>
                                        </div>
                                        <div className={`${styles.actionPriority} ${styles[followUp.priority]}`}>
                                            {followUp.daysSinceLastActivity}d idle
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}


                    {(selectedPriority === null || selectedPriority === 'URGENT') && filteredPlan.urgent.length > 0 && (
                        <div className={styles.agendaSection}>
                            <div className={`${styles.sectionHeader} ${styles.urgent}`}>
                                <Flame size={18} /> First Priority: Urgent
                            </div>
                            {filteredPlan.urgent.map(card => (
                                <AgendaCard 
                                    key={card.id} 
                                    card={card} 
                                    onResolve={(id) => onResolveTask?.(id)}
                                    focused={focusedTaskId === card.id}
                                    onFocus={setFocusedTaskId}
                                />
                            ))}
                        </div>
                    )}

                    {(selectedPriority === null || selectedPriority === 'HIGH') && filteredPlan.high.length > 0 && (
                        <div className={styles.agendaSection}>
                            <div className={`${styles.sectionHeader} ${styles.high}`}>
                                <AlertTriangle size={18} /> Second Priority: High
                            </div>
                            {filteredPlan.high.map(card => (
                                <AgendaCard 
                                    key={card.id} 
                                    card={card} 
                                    onResolve={(id) => onResolveTask?.(id)}
                                    focused={focusedTaskId === card.id}
                                    onFocus={setFocusedTaskId}
                                />
                            ))}
                        </div>
                    )}

                    {(selectedPriority === null || selectedPriority === 'NORMAL') && filteredPlan.normal.length > 0 && (
                        <div className={styles.agendaSection}>
                            <div className={`${styles.sectionHeader} ${styles.normal}`}>
                                <CheckCircle2 size={18} /> Third Priority: Normal
                            </div>
                            {filteredPlan.normal.map(card => (
                                <AgendaCard 
                                    key={card.id} 
                                    card={card} 
                                    onResolve={(id) => onResolveTask?.(id)}
                                    focused={focusedTaskId === card.id}
                                    onFocus={setFocusedTaskId}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default DailyExecutionPlanner;
