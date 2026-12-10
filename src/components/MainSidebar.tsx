
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
    LayoutDashboard,
    Sun,
    Bell,
    ListTodo,
    Truck,
    BarChart3,
    Users,
    Settings,
    ChevronDown,
    ChevronRight,
    LogOut
} from 'lucide-react';
import styles from './MainSidebar.module.css';

interface MainSidebarProps {
    activeView: string;
    onNavigate: (view: string) => void;
    isAdmin: boolean;
}

const MainSidebar: React.FC<MainSidebarProps> = ({
    activeView,
    onNavigate,
    isAdmin
}) => {
    const { logout } = useAuth();
    const [operationsOpen, setOperationsOpen] = useState(true);

    const operationsItems = [
        { id: 'dashboard', label: 'CS Dashboard', icon: LayoutDashboard },
        { id: 'planner', label: 'My Day', icon: Sun },
        { id: 'followUps', label: 'Follow Ups', icon: Bell },
        { id: 'tasks', label: 'Tasks', icon: ListTodo },
        { id: 'trips', label: 'Trips', icon: Truck }
    ];

    return (
        <aside className={styles.sidebar}>
            <div>
                {/* Move Happy Brand */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '11px',
                        padding: '4px 10px',
                        marginBottom: '30px'
                    }}
                >
                    <img
                        src="/move-happy-logo.webp"
                        alt="Move Happy"
                        style={{
                            width: '39px',
                            height: '39px',
                            objectFit: 'contain'
                        }}
                    />

                    <span
                        style={{
                            color: '#FFFFFF',
                            fontSize: '19px',
                            fontWeight: 700,
                            letterSpacing: '-0.5px',
                            whiteSpace: 'nowrap'
                        }}
                    >
                        Move Happy
                    </span>
                </div>

                <div className={styles.navigation}>
                    <button
                        className={`${styles.sectionButton} ${styles.sectionActive}`}
                        onClick={() => setOperationsOpen(prev => !prev)}
                        type="button"
                    >
                        <span className={styles.sectionLeft}>
                            <LayoutDashboard size={19} />
                            <span>Operations Hub</span>
                        </span>

                        {operationsOpen
                            ? <ChevronDown size={17} />
                            : <ChevronRight size={17} />
                        }
                    </button>

                    {operationsOpen && (
                        <div className={styles.submenu}>
                            {operationsItems.map(item => {
                                const Icon = item.icon;
                                const isActive = activeView === item.id;

                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={`${styles.submenuItem} ${isActive ? styles.itemActive : ''}`}
                                        onClick={() => onNavigate(item.id)}
                                    >
                                        <Icon size={17} />
                                        <span>{item.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className={styles.separator} />

                    <button
                        type="button"
                        className={`${styles.sectionButton} ${activeView === 'performance' ? styles.sectionSelected : ''}`}
                        onClick={() => onNavigate('performance')}
                    >
                        <span className={styles.sectionLeft}>
                            <BarChart3 size={19} />
                            <span>Performance</span>
                        </span>
                        <ChevronRight size={17} />
                    </button>

                    <button
                        type="button"
                        className={`${styles.sectionButton} ${activeView === 'customer360' ? styles.sectionSelected : ''}`}
                        onClick={() => onNavigate('customer360')}
                    >
                        <span className={styles.sectionLeft}>
                            <Users size={19} />
                            <span>Customer 360</span>
                        </span>
                        <ChevronRight size={17} />
                    </button>

                    {isAdmin && (
                        <button
                            type="button"
                            className={`${styles.sectionButton} ${activeView === 'administration' ? styles.sectionSelected : ''}`}
                            onClick={() => onNavigate('administration')}
                        >
                            <span className={styles.sectionLeft}>
                                <Settings size={19} />
                                <span>Administration</span>
                            </span>
                            <ChevronRight size={17} />
                        </button>
                    )}
                </div>
            </div>

            <div className={styles.sidebarFooter}>
                <button
                    type="button"
                    className={styles.logoutButton}
                    onClick={logout}
                >
                    <LogOut size={17} />
                    <span>Logout</span>
                </button>
            </div>
        </aside>
    );
};

export default MainSidebar;
