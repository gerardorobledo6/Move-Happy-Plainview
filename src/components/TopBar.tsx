
import React from 'react';
import { useAuth } from '../context/AuthContext';
import styles from './TopBar.module.css';
import {
    Plus,
    FileSpreadsheet,
    LayoutDashboard,
    Sparkles,
    Bell,
    Users,
    ListFilter
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { Lane } from '../types';
import ProductivityScore from './ProductivityScore';

interface TopBarProps {
    onNewClient: () => void;
    onExport: () => void;
    onManageUsers?: () => void;
    onShowTasks?: () => void;
    onShowPlanner?: () => void;
    onShowDashboard?: () => void;
    onShowFollowUps?: () => void;
    onOpenCard?: (cardId: string) => void;
    lanes: Lane[];
}

const TopBar: React.FC<TopBarProps> = ({
    onNewClient,
    onExport,
    onManageUsers,
    onShowTasks,
    onShowPlanner,
    onShowDashboard,
    onShowFollowUps,
    onOpenCard,
    lanes
}) => {
    const { user, logout, isAdmin } = useAuth();
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

    const allCards = React.useMemo(
        () => lanes.flatMap(lane => lane.cards),
        [lanes]
    );

    const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
    const dropdownRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };

        if (isDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isDropdownOpen]);

    return (
        <div className={styles.topbar}>
            <div className={styles.left}>
                <div className={styles.brand}>
    <img
    src="/move-happy-logo.webp"
    alt="Move Happy"
    className={styles.brandMark}
/>

    <span className={styles.logo}>Move Happy</span>
</div>
                <button onClick={onShowPlanner} className={`${styles.actionBtn} btn btn-primary`} style={{ backgroundColor: '#f59e0b' }}>
                    <Sparkles size={16} /> My Day
                </button>

                <button onClick={onShowFollowUps} className={`${styles.actionBtn} btn btn-primary`} style={{ backgroundColor: '#02457A' }}>
                    <Bell size={16} /> Follow-Ups
                </button>

                <button onClick={onShowTasks} className={`${styles.actionBtn} btn btn-primary`}>
                    <ListFilter size={16} /> Tasks
                </button>

                {isAdmin && (
                    <button onClick={onShowDashboard} className={`${styles.actionBtn} btn btn-primary`} style={{ backgroundColor: '#8b5cf6' }}>
                        <LayoutDashboard size={16} /> Dashboard
                    </button>
                )}

                {isAdmin && (
                    <button onClick={onNewClient} className={`${styles.actionBtn} btn btn-primary`}>
                        <Plus size={16} /> New Client
                    </button>
                )}

                {isAdmin && (
                    <button onClick={onExport} className={`${styles.actionBtn} btn btn-primary`} style={{ marginLeft: '0.5rem', backgroundColor: '#10b981' }}>
                        <FileSpreadsheet size={16} /> Export to Excel
                    </button>
                )}

                {isAdmin && (
                    <button onClick={onManageUsers} className={`${styles.actionBtn} btn btn-primary`} style={{ marginLeft: '0.5rem', backgroundColor: '#6366f1' }}>
                        <Users size={16} /> Manage Users
                    </button>
                )}
            </div>

            <div className={styles.right}>
                {user && <ProductivityScore cards={allCards} userId={user.id} />}

                <div className={styles.profileWrapper} ref={dropdownRef}>
                    <button
                        className={styles.userProfileBtn}
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        type="button"
                    >
                        <div
                            className={styles.avatar}
                            style={{
                                backgroundColor: user?.avatarColor || '#3b82f6',
                                transform: isDropdownOpen ? 'scale(0.95)' : 'scale(1)',
                                position: 'relative'
                            }}
                        >
                            {user?.name?.charAt(0) || 'U'}

                            {unreadCount > 0 && (
                                <div className={styles.badge}>
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </div>
                            )}
                        </div>

                        <span>{user?.name}</span>
                    </button>

                    {isDropdownOpen && (
                        <div className={styles.dropdown} onClick={(e) => e.stopPropagation()}>
                            <div className={styles.dropdownHeader}>
                                Notifications

                                {unreadCount > 0 && (
                                    <button onClick={markAllAsRead} className={styles.markAllBtn}>
                                        Mark all read
                                    </button>
                                )}
                            </div>

                            <div className={styles.dropdownList}>
                                {notifications.length === 0 ? (
                                    <div className={styles.dropdownEmpty}>
                                        • No notifications
                                    </div>
                                ) : (
                                    notifications.map(n => (
                                        <div
                                            key={n.id}
                                            className={`${styles.notificationItem} ${!n.read ? styles.unread : ''}`}
                                            onClick={() => {
                                                markAsRead(n.id);

                                                if (
                                                    n.cardTitle === 'New Task' ||
                                                    n.cardTitle.startsWith('Task Completed:')
                                                ) {
                                                    if (onShowTasks) onShowTasks();
                                                } else {
                                                    if (onOpenCard) onOpenCard(n.cardId);
                                                }

                                                setIsDropdownOpen(false);
                                            }}
                                        >
                                            <div className={styles.notifMessage}>
                                                {n.cardTitle === 'New Task' ? (
                                                    `New task assigned by ${n.senderName}`
                                                ) : n.cardTitle.startsWith('Task Completed:') ? (
                                                    <>
                                                        <strong>Task Completed</strong>
                                                        <br />
                                                        {n.senderName} completed the task "{n.cardTitle.replace('Task Completed: ', '').split(' | Order Number:')[0]}".
                                                        <br />
                                                        Order Number: {n.cardTitle.split(' | Order Number:')[1] || 'N/A'}
                                                    </>
                                                ) : (
                                                    <>
                                                        <strong>New client</strong>
                                                        <br />
                                                        Order Number: {allCards.find(card => card.id === n.cardId)?.orderNumber || 'N/A'}
                                                    </>
                                                )}
                                            </div>

                                            <div className={styles.notifTime}>
                                                {new Date(n.createdAt).toLocaleDateString()}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <button onClick={logout} className="btn btn-outline" style={{ fontSize: '0.875rem', padding: '0.4rem 0.8rem' }}>
                    Logout
                </button>
            </div>
        </div>
    );
};

export default TopBar;
