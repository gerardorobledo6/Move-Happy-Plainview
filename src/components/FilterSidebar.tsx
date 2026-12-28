import styles from './FilterSidebar.module.css';
import { User, Lane } from '../types';
import client from '../api/client';

import { ChevronRight, Search, PanelLeft, Users, Calendar, ClipboardList, AlertCircle } from 'lucide-react';
import { useState } from 'react';

interface FilterState {
    search: string;
    userIds: string[];
    priorities: string[];
    plannedStart: string;
    plannedFinish: string;
    overdueOnly: boolean;
}

interface Props {
    isOpen: boolean;
    filters: FilterState;
    setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
    users: User[];
    lanes: Lane[];
    onToggleSidebar: () => void;
}

const FilterSidebar: React.FC<Props> = ({ isOpen, filters, setFilters, users, lanes, onToggleSidebar }) => {
    const [isUsersExpanded, setIsUsersExpanded] = useState(false);
    const [isPlannedStartExpanded, setIsPlannedStartExpanded] = useState(false);
    const [isPlannedFinishExpanded, setIsPlannedFinishExpanded] = useState(false);

    // New Task form
    const [isNewTaskExpanded, setIsNewTaskExpanded] = useState(false);
    const [newTaskName, setNewTaskName] = useState('');
    const [newTaskAssignee, setNewTaskAssignee] = useState('');
    const [newTaskPriority, setNewTaskPriority] = useState('Normal');
    const [selectedOrderNumber, setSelectedOrderNumber] = useState('');
    const [isCreatingTask, setIsCreatingTask] = useState(false);

    const todayInMexico = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Mexico_City',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());

    const overdueCount = lanes
        .filter(lane => !['finished', 'del live', 'with claim'].includes(lane.title.trim().toLowerCase()))
        .flatMap(lane => lane.cards)
        .filter(card =>
            card.plannedFinish &&
            card.plannedFinish.slice(0, 10) < todayInMexico &&
            (
                filters.userIds.length === 0 ||
                card.assignedUsers?.some(user => filters.userIds.includes(user.id))
            )
        ).length;
    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFilters(prev => ({ ...prev, search: e.target.value }));
    };

    const toggleUser = (userId: string) => {
        setFilters(prev => ({
            ...prev,
            userIds: prev.userIds.includes(userId)
                ? prev.userIds.filter(id => id !== userId)
                : [...prev.userIds, userId]
        }));
    };

    const handleCreateTask = async () => {
        if (!newTaskName.trim()) {
            alert('Please enter a Task Name.');
            return;
        }

        if (!selectedOrderNumber) {
            alert('Please select an Order Number.');
            return;
        }

        const normalizedOrderNumber = selectedOrderNumber.trim().toLowerCase();

        const selectedCard = lanes
            .flatMap(lane => lane.cards)
            .find(card =>
                String(card.orderNumber || '').trim().toLowerCase() === normalizedOrderNumber
            );

        if (!selectedCard) {
            alert('Could not find the client associated with this Order Number.');
            return;
        }

        const assignee = users.find(u => u.id === newTaskAssignee);
        const assigneeId = assignee ? assignee.id : null;

        try {
            setIsCreatingTask(true);

            await client.post('/tasks', {
                cardId: selectedCard.id,
                orderNumber: selectedOrderNumber,
                assigneeId,
                taskName: newTaskName.trim(),
                priority: newTaskPriority
            });

            if (assigneeId) {
                try {
                    await client.post('/notifications', {
                        userId: assigneeId,
                        cardId: selectedCard.id,
                        cardTitle: 'New Task'
                    });
                } catch (error) {
                    console.error('Failed to create task notification:', error);
                }
            }

            setNewTaskName('');
            setNewTaskAssignee('');
            setNewTaskPriority('Normal');
            setSelectedOrderNumber('');
            alert('Task created successfully!');

        } catch (error: any) {
            console.error('Failed to create task:', error);
            alert(
                error.response?.data?.error ||
                'Could not create the task. Please try again.'
            );
        } finally {
            setIsCreatingTask(false);
        }
    };

    return (
        <div className={`${styles.sidebar} ${!isOpen ? styles.collapsed : ''}`}>
            <div className={styles.section}>
                <h3>Search</h3>
                <div className={styles.searchWrapper}>
                    <div className={styles.searchContainer}>
                        <Search size={14} className={styles.searchIcon} />
                        <input
                            type="text"
                            placeholder="Client Name or ID..."
                            value={filters.search}
                            onChange={handleSearchChange}
                            className={styles.input}
                        />
                    </div>
                    <button onClick={onToggleSidebar} className={styles.filterBtn}>
                        <PanelLeft size={16} />
                    </button>
                </div>
            </div>

            {isOpen && (
                <>
                    <div className={styles.filterCard}>
                        <div className={styles.filterHeader} onClick={() => setIsUsersExpanded(!isUsersExpanded)}>
                            <div>
                                <div className={styles.filterTitle}>
                                    <Users size={14} /> Assigned User
                                </div>
                                {!isUsersExpanded && (
                                    <div className={styles.filterPreview}>
                                        {filters.userIds.length > 0
                                            ? filters.userIds.map(id => users.find(u => u.id === id)?.name).join(', ')
                                            : 'Any user'}
                                    </div>
                                )}
                            </div>
                            <ChevronRight size={16} style={{ transition: 'transform 0.2s', transform: isUsersExpanded ? 'rotate(90deg)' : 'none', color: '#94a3b8' }} />
                        </div>
                        {isUsersExpanded && (
                            <div className={styles.filterContent}>
                                <div className={styles.list}>
                                    {users.map(u => (
                                        <label key={u.id} className={styles.checkbox}>
                                            <input
                                                type="checkbox"
                                                checked={filters.userIds.includes(u.id)}
                                                onChange={() => toggleUser(u.id)}
                                            />
                                            <span className={styles.avatar} style={{ backgroundColor: u.avatarColor }}>{u.name.charAt(0)}</span>
                                            {u.name}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* NEW TASK */}
                    <div className={styles.filterCard}>
                        <div
                            className={styles.filterHeader}
                            onClick={() => setIsNewTaskExpanded(!isNewTaskExpanded)}
                        >
                            <div>
                                <div className={styles.filterTitle}>
                                    <ClipboardList size={14} /> New Task
                                </div>
                                {!isNewTaskExpanded && (
                                    <div className={styles.filterPreview}>
                                        Create a task
                                    </div>
                                )}
                            </div>
                            <ChevronRight
                                size={16}
                                style={{
                                    transition: 'transform 0.2s',
                                    transform: isNewTaskExpanded ? 'rotate(90deg)' : 'none',
                                    color: '#94a3b8'
                                }}
                            />
                        </div>

                        {isNewTaskExpanded && (
                            <div className={styles.filterContent}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '12px', marginBottom: '5px' }}>
                                            Task Name
                                        </label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="What needs to be done?"
                                            value={newTaskName}
                                            onChange={(e) => setNewTaskName(e.target.value)}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: '12px', marginBottom: '5px' }}>
                                            Assignee
                                        </label>
                                        <select
                                            className={styles.input}
                                            value={newTaskAssignee}
                                            onChange={(e) => setNewTaskAssignee(e.target.value)}
                                        >
                                            <option value="">Select Assignee...</option>
                                            {users.map(u => (
                                                <option key={u.id} value={u.id}>
                                                    {u.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: '12px', marginBottom: '5px' }}>
                                            Priority
                                        </label>
                                        <select
                                            className={styles.input}
                                            value={newTaskPriority}
                                            onChange={(e) => setNewTaskPriority(e.target.value)}
                                        >
                                            <option value="Normal">Normal</option>
                                            <option value="Critical">Critical</option>
                                            <option value="Urgent">Urgent</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: '12px', marginBottom: '5px' }}>
                                            Order Number
                                        </label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="Enter Order Number..."
                                            value={selectedOrderNumber}
                                            onChange={(e) => setSelectedOrderNumber(e.target.value)}
                                        />
                                    </div>

                                    <button
                                        className="btn btn-primary"
                                        onClick={handleCreateTask}
                                        disabled={isCreatingTask}
                                        style={{ width: '100%' }}
                                    >
                                        {isCreatingTask ? 'Creating...' : 'Create Task'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className={styles.filterCard}>
                        <div className={styles.filterHeader} onClick={() => setIsPlannedStartExpanded(!isPlannedStartExpanded)}>
                            <div>
                                <div className={styles.filterTitle}>
                                    <Calendar size={14} /> Assigned Date
                                </div>
                                {!isPlannedStartExpanded && (
                                    <div className={styles.filterPreview}>
                                        {filters.plannedStart || 'Not set'}
                                    </div>
                                )}
                            </div>
                            <ChevronRight size={16} style={{ transition: 'transform 0.2s', transform: isPlannedStartExpanded ? 'rotate(90deg)' : 'none', color: '#94a3b8' }} />
                        </div>
                        {isPlannedStartExpanded && (
                            <div className={styles.filterContent}>
                                <div className={styles.list}>
                                    <input
                                        type="date"
                                        value={filters.plannedStart}
                                        onChange={(e) => setFilters(prev => ({ ...prev, plannedStart: e.target.value }))}
                                        onClick={(e) => {
                                            try {
                                                if ('showPicker' in HTMLInputElement.prototype) {
                                                    (e.target as HTMLInputElement).showPicker();
                                                }
                                            } catch (err) {}
                                        }}
                                        className={styles.input}
                                        style={{ padding: '0.25rem', width: '100%', border: '1px solid #e2e8f0', borderRadius: '4px', cursor: 'pointer' }}
                                    />
                                    {filters.plannedStart && (
                                        <button onClick={() => setFilters(prev => ({ ...prev, plannedStart: '' }))} className="btn btn-outline" style={{width: '100%', fontSize: '11px', padding: '4px'}}>
                                            Clear Filter
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className={styles.filterCard}>
                        <div className={styles.filterHeader} onClick={() => setIsPlannedFinishExpanded(!isPlannedFinishExpanded)}>
                            <div>
                                <div className={styles.filterTitle}>
                                    <Calendar size={14} /> Follow Up Date
                                </div>
                                {!isPlannedFinishExpanded && (
                                    <div className={styles.filterPreview}>
                                        {filters.plannedFinish || 'Not set'}
                                    </div>
                                )}
                            </div>
                            <ChevronRight size={16} style={{ transition: 'transform 0.2s', transform: isPlannedFinishExpanded ? 'rotate(90deg)' : 'none', color: '#94a3b8' }} />
                        </div>
                        {isPlannedFinishExpanded && (
                            <div className={styles.filterContent}>
                                <div className={styles.list}>
                                    <input
                                        type="date"
                                        value={filters.plannedFinish}
                                        onChange={(e) => setFilters(prev => ({ ...prev, plannedFinish: e.target.value }))}
                                        onClick={(e) => {
                                            try {
                                                if ('showPicker' in HTMLInputElement.prototype) {
                                                    (e.target as HTMLInputElement).showPicker();
                                                }
                                            } catch (err) {}
                                        }}
                                        className={styles.input}
                                        style={{ padding: '0.25rem', width: '100%', border: '1px solid #e2e8f0', borderRadius: '4px', cursor: 'pointer' }}
                                    />
                                    {filters.plannedFinish && (
                                        <button onClick={() => setFilters(prev => ({ ...prev, plannedFinish: '' }))} className="btn btn-outline" style={{width: '100%', fontSize: '11px', padding: '4px'}}>
                                            Clear Filter
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* OVERDUE CARDS */}
                    <button
                        type="button"
                        onClick={() => setFilters(prev => ({ ...prev, overdueOnly: !prev.overdueOnly }))}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            border: filters.overdueOnly ? '1px solid #dc2626' : '1px solid #e2e8f0',
                            background: filters.overdueOnly ? '#fff1f2' : '#fff',
                            color: '#1e293b',
                            cursor: 'pointer',
                            padding: '12px',
                            borderRadius: '8px',
                            marginTop: '8px',
                            fontSize: '13px'
                        }}
                    >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                            <AlertCircle size={16} color="#dc2626" />
                            Overdue Cards
                        </span>
                        <span style={{ fontWeight: 700 }}>{overdueCount}</span>
                    </button>
                </>
            )}
        </div>
    );
};

export default FilterSidebar;