import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean; error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-shell" style={{ display: "grid", placeItems: "center", minHeight: "100vh", color: "var(--red)", padding: "2rem" }}>
          <div>
            <h1>Ошибка</h1>
            <pre className="pre-box">{this.state.error?.message ?? "Неизвестная ошибка"}</pre>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
