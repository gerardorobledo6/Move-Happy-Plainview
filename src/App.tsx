
import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login';
import ProtectedRoute from './components/ProtectedRoute';
import Board from './pages/Board';
import Home from './pages/Home';
import { NotificationProvider } from './context/NotificationContext';

function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <NotificationProvider>
                    <Routes>
                        <Route path="/login" element={<Login />} />

                        <Route
                            path="/"
                            element={
                                <ProtectedRoute>
                                    <Home />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/operations/cs-dashboard"
                            element={
                                <ProtectedRoute>
                                    <Board />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/operations/my-day"
                            element={
                                <ProtectedRoute>
                                    <Board />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/operations/follow-ups"
                            element={
                                <ProtectedRoute>
                                    <Board />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/operations/tasks"
                            element={
                                <ProtectedRoute>
                                    <Board />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/operations/trips"
                            element={
                                <ProtectedRoute>
                                    <Board />
                                </ProtectedRoute>
                            }
                        />
                    </Routes>
                </NotificationProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}

export default App;
