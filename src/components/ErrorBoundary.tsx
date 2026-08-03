import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled render error:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-screen gap-4 p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">Something went wrong</h1>
          <p className="text-slate-600">
            This page hit an unexpected error. Try reloading.
          </p>
          <button
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium"
            onClick={() => (window.location.href = "/")}
          >
            Back to Home
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
