import { NavLink, Route, Routes } from 'react-router-dom'
import { ProgressPage } from './pages/ProgressPage'
import { SettingsPage } from './pages/SettingsPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { WorkoutPage } from './pages/WorkoutPage'
import { WorkoutsPage } from './pages/WorkoutsPage'

function IconDumbbell() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M6 8v8M18 8v8M4 10v4M20 10v4M8 12h8M6 8h2M16 8h2M6 16h2M16 16h2" />
        </svg>
    )
}

function IconTemplate() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8" />
            <path d="M6 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h1" />
            <path d="M10 9h6M10 13h6M10 17h3" />
        </svg>
    )
}

function IconChart() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 19V5M4 19h16" />
            <path d="M8 16V10M12 16V7M16 16v-5" />
        </svg>
    )
}

function IconMore() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
    )
}

export default function App() {
    return (
        <div className="app-shell">
            <Routes>
                <Route path="/" element={<WorkoutsPage />} />
                <Route path="/workout/:id" element={<WorkoutPage />} />
                <Route path="/templates" element={<TemplatesPage />} />
                <Route path="/progress" element={<ProgressPage />} />
                <Route path="/settings" element={<SettingsPage />} />
            </Routes>
            <nav className="tabbar">
                <NavLink to="/" end>
                    <IconDumbbell />
                    <span>Трен</span>
                </NavLink>
                <NavLink to="/templates">
                    <IconTemplate />
                    <span>Шабл</span>
                </NavLink>
                <NavLink to="/progress">
                    <IconChart />
                    <span>Прогр</span>
                </NavLink>
                <NavLink to="/settings">
                    <IconMore />
                    <span>Ещё</span>
                </NavLink>
            </nav>
        </div>
    )
}
