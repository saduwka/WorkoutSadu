import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { WorkoutCard } from '../components/WorkoutCard'
import { IconCheckCircle, IconDumbbell, IconFlame, IconImport, IconPlus } from '../components/Icons'
import { applyBackupPayload, readBackupFile } from '../lib/backup'
import { db } from '../lib/db'
import { EMPTY_LIST } from '../lib/hooks'
import { useBodyWeight } from '../lib/profile'
import { createEmptyWorkout, purgeEmptyDrafts } from '../lib/workouts'

export function WorkoutsPage() {
    const navigate = useNavigate()
    const fileRef = useRef<HTMLInputElement>(null)
    const workouts = useLiveQuery(() => db.workouts.orderBy('date').reverse().toArray(), []) ?? EMPTY_LIST
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? EMPTY_LIST
    const weightKg = useBodyWeight()
    const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])

    useEffect(() => {
        void purgeEmptyDrafts()
    }, [])

    const inProgress = workouts.filter((w) => !w.finishedAt)
    const finished = workouts.filter((w) => w.finishedAt)

    async function onCreate() {
        const id = await createEmptyWorkout()
        navigate(`/workout/${id}`)
    }

    async function onImport(file?: File) {
        if (!file) return
        try {
            const payload = await readBackupFile(file)
            const counts = await applyBackupPayload(payload, 'merge')
            alert(`Добавлено: ${counts.workouts} тренировок, ${counts.exercises} упражнений, ${counts.templates} шаблонов`)
        } catch (e) {
            alert(e instanceof Error ? e.message : 'Не удалось импортировать файл')
        } finally {
            if (fileRef.current) fileRef.current.value = ''
        }
    }

    return (
        <div className="screen">
            <div className="nav">
                <button type="button" className="nav-side" onClick={() => fileRef.current?.click()} aria-label="Добавить из файла">
                    <IconImport />
                </button>
                <div className="nav-title">ТРЕНИРОВКИ</div>
                <button type="button" className="nav-side accent" onClick={onCreate} aria-label="Новая">
                    <IconPlus />
                </button>
                <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    onChange={(e) => onImport(e.target.files?.[0])}
                />
            </div>
            <div className="scroll padded-bottom list-gap stagger">
                {inProgress.length > 0 && (
                    <>
                        <div className="section-header" style={{ color: 'var(--accent)' }}>
                            <IconFlame /> В процессе
                        </div>
                        {inProgress.map((w) => (
                            <Link key={w.id} to={`/workout/${w.id}`}>
                                <WorkoutCard workout={w} exerciseMap={exerciseMap} weightKg={weightKg} showFlame />
                            </Link>
                        ))}
                    </>
                )}

                {finished.length > 0 && (
                    <>
                        <div className="section-header" style={{ color: 'var(--accent-green)' }}>
                            <IconCheckCircle /> Тренировки
                        </div>
                        {finished.map((w) => (
                            <Link key={w.id} to={`/workout/${w.id}/detail`}>
                                <WorkoutCard workout={w} exerciseMap={exerciseMap} weightKg={weightKg} />
                            </Link>
                        ))}
                    </>
                )}

                {workouts.length === 0 && (
                    <div className="empty-swift">
                        <IconDumbbell />
                        <h2>Нет тренировок</h2>
                        <p>Нажми + чтобы начать</p>
                    </div>
                )}
            </div>
        </div>
    )
}
