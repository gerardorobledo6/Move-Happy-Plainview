
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import MainSidebar from '../components/MainSidebar';
import styles from './Home.module.css';

const Home: React.FC = () => {
    const navigate = useNavigate();
    const { isAdmin } = useAuth();

    const handleNavigate = (view: string) => {
        const routes: Record<string, string> = {
            dashboard: '/operations/cs-dashboard',
            planner: '/operations/my-day',
            followUps: '/operations/follow-ups',
            tasks: '/operations/tasks',
            trips: '/operations/trips'
        };

        if (routes[view]) {
            navigate(routes[view]);
        }
    };

    return (
        <div className={styles.homeLayout}>
            <MainSidebar
                activeView="home"
                onNavigate={handleNavigate}
                isAdmin={isAdmin}
            />

            <main className={styles.content}>
                <header className={styles.header}>
                    <div>
                        <div className={styles.eyebrow}>MOVE HAPPY · LEANKIT</div>
                        <h1>Operations Hub</h1>
                        <p>Your Customer Service Operations Workspace</p>
                    </div>
                </header>

                <section className={styles.workspace}>
                    <div className={styles.welcome}>
                        <h2>Welcome to LeanKit</h2>
                        <p>
                            Select a workspace from the navigation menu
                            to get started.
                        </p>
                    </div>
                </section>
            </main>
        </div>
    );
};

export default Home;
