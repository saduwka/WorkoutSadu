import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
    state: State = { error: null }

    static getDerivedStateFromError(error: Error): State {
        return { error }
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('[ErrorBoundary]', error, info.componentStack)
    }

    render() {
        if (!this.state.error) return this.props.children
        return (
            <div className="screen">
                <div className="scroll stack" style={{ paddingTop: 40 }}>
                    <div className="dark-card card-pad stack">
                        <div className="section-label">ЧТО-ТО ПОШЛО НЕ ТАК</div>
                        <div style={{ fontSize: 14 }}>Данные не потеряны — они хранятся в браузере.</div>
                        <pre className="muted" style={{ fontSize: 11, whiteSpace: 'pre-wrap', margin: 0 }}>
                            {this.state.error.message}
                        </pre>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                                this.setState({ error: null })
                                window.location.hash = '#/'
                            }}
                        >
                            На главную
                        </button>
                        <button type="button" className="btn" onClick={() => window.location.reload()}>
                            Перезагрузить
                        </button>
                    </div>
                </div>
            </div>
        )
    }
}
