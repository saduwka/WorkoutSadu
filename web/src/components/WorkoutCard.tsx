import type { Exercise, Workout } from '../lib/types'
import { workoutCalories } from '../lib/calories'
import { completedSets, formatDate, formatElapsed, formatVolume, workoutDurationSeconds, workoutVolume } from '../lib/utils'
import { IconFlame, IconHeart, IconRepeat, IconScale } from './Icons'

type Props = {
    workout: Workout
    exerciseMap: Map<string, Exercise>
    showFlame?: boolean
    weightKg?: number
}

export function WorkoutCard({ workout, exerciseMap, showFlame, weightKg }: Props) {
    const exercises = workout.exercises.slice().sort((a, b) => a.order - b.order)
    const names = exercises.map((we) => exerciseMap.get(we.exerciseId)?.name ?? '…')
    const sets = completedSets(workout).length
    const vol = workoutVolume(workout)
    const dur = workoutDurationSeconds(workout)
    const { kcal } = workoutCalories(workout, exerciseMap, weightKg)

    return (
        <div className="dark-card card-pad" style={{ position: 'relative' }}>
            {showFlame && (
                <div style={{ position: 'absolute', top: 12, right: 12, color: 'var(--accent)' }}>
                    <IconFlame />
                </div>
            )}
            <div className="row space-between" style={{ alignItems: 'flex-start' }}>
                <div>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>{workout.name || 'Тренировка'}</div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                        {formatDate(workout.date)}
                    </div>
                </div>
                {dur != null && dur > 0 && <span className="pill">{formatElapsed(dur)}</span>}
            </div>
            {names.length > 0 && (
                <div className="muted" style={{ fontSize: 12, marginTop: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {names.slice(0, 4).join(' · ')}
                </div>
            )}
            {sets > 0 && (
                <div className="row" style={{ marginTop: 12, gap: 14, flexWrap: 'wrap' }}>
                    <span className="stat-pill">
                        <IconRepeat /> {sets} сетов
                    </span>
                    {vol > 0 && (
                        <span className="stat-pill">
                            <IconScale /> {formatVolume(vol)}
                        </span>
                    )}
                    {kcal > 0 && (
                        <span className="stat-pill">
                            <IconFlame /> {kcal} ккал
                        </span>
                    )}
                    {workout.watch?.avgHr != null && (
                        <span className="stat-pill">
                            <IconHeart /> {workout.watch.avgHr}
                        </span>
                    )}
                </div>
            )}
        </div>
    )
}
