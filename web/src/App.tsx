import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LaunchWelcome } from './components/LaunchWelcome'
import { UpdatePrompt } from './components/UpdatePrompt'
import { IconChart, IconDumbbell, IconTemplate } from './components/Icons'
import { CreateWorkoutPage } from './pages/CreateWorkoutPage'
import { ExercisePage } from './pages/ExercisePage'
import { ProgressPage } from './pages/ProgressPage'
import { SettingsPage } from './pages/SettingsPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { WorkoutDetailPage } from './pages/WorkoutDetailPage'
import { WorkoutsPage } from './pages/WorkoutsPage'

function SectionPicker() {
    const navigate = useNavigate()
    const { pathname } = useLocation()
    const items = [
        { path: '/', label: 'Трен.', icon: <IconDumbbell />, match: (p: string) => p === '/' },
        { path: '/templates', label: 'Шаблоны', icon: <IconTemplate />, match: (p: string) => p.startsWith('/templates') },
        { path: '/progress', label: 'Прогресс', icon: <IconChart />, match: (p: string) => p.startsWith('/progress') },
    ]

    return (
        <div className="section-picker">
            {items.map((item) => (
                <button
                    key={item.path}
                    type="button"
                    className={item.match(pathname) ? 'active' : ''}
                    onClick={() => navigate(item.path)}
                >
                    {item.icon}
                    {item.label}
                </button>
            ))}
        </div>
    )
}

export default function App() {
    const { pathname } = useLocation()
    const showChrome =
        pathname === '/' ||
        pathname.startsWith('/templates') ||
        pathname.startsWith('/progress')

    return (
        <div className="app-shell">
            <UpdatePrompt />
            <LaunchWelcome />
            {showChrome && <SectionPicker />}
            <ErrorBoundary key={pathname}>
            <Routes>
                <Route path="/" element={<WorkoutsPage />} />
                <Route path="/templates" element={<TemplatesPage />} />
                <Route path="/progress" element={<ProgressPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/workout/:id" element={<CreateWorkoutPage />} />
                <Route path="/workout/:id/detail" element={<WorkoutDetailPage />} />
                <Route path="/workout/:id/exercise/:weId" element={<ExercisePage />} />
            </Routes>
            </ErrorBoundary>
            {showChrome && (
                <div className="more-bar">
                    <NavLink to="/settings" className={({ isActive }) => (isActive ? 'active' : '')}>
                        Ещё · бэкап и настройки
                    </NavLink>
                </div>
            )}
        </div>
    )
}
