import { NavLink, Route, Routes } from 'react-router-dom'
import { ProgressPage } from './pages/ProgressPage'
import { SettingsPage } from './pages/SettingsPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { WorkoutPage } from './pages/WorkoutPage'
import { WorkoutsPage } from './pages/WorkoutsPage'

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
                    ТРЕН.
                </NavLink>
                <NavLink to="/templates">
                    ШАБЛ.
                </NavLink>
                <NavLink to="/progress">
                    ПРОГР.
                </NavLink>
                <NavLink to="/settings">
                    ЕЩЁ
                </NavLink>
            </nav>
        </div>
    )
}
