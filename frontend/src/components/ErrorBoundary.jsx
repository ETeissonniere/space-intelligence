import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          background: "#020210",
          color: "#ccc",
          fontFamily: "Inter, -apple-system, sans-serif",
        }}>
          <h2 style={{ color: "#ff6666", marginBottom: 12 }}>Something went wrong</h2>
          {import.meta.env.DEV && this.state.error && (
            <pre style={{
              maxWidth: 600,
              overflow: "auto",
              padding: 12,
              background: "#111",
              borderRadius: 6,
              fontSize: 13,
              marginBottom: 16,
            }}>
              {this.state.error.message}
            </pre>
          )}
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 24px",
              background: "#335588",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              fontSize: 15,
            }}
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
