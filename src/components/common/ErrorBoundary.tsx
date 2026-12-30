import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Local STL Studio] Caught UI error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.title ?? 'Something went wrong';
    const description =
      this.props.description ??
      'Your saved projects remain safely stored locally in IndexedDB. Try recovering the view or reloading the page.';

    if (this.props.compact) {
      return (
        <div className="flex flex-1 min-w-0 min-h-0 items-center justify-center bg-[var(--viewport-bg)] p-6">
          <div className="max-w-sm rounded-xl border border-[var(--status-error)]/40 bg-[var(--bg-panel)] p-5 text-center shadow-xl">
            <AlertTriangle className="w-7 h-7 text-[var(--status-warning)] mx-auto" />
            <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">{title}</h3>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              {description}
            </p>
            {this.state.message && (
              <p className="mt-2 rounded-md bg-[var(--bg-input)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--status-error)] break-words">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry Viewport
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="h-screen h-[100dvh] w-full flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6">
        <div className="max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl">
          <AlertTriangle className="w-9 h-9 text-[var(--status-warning)] mx-auto" />
          <h1 className="mt-3 text-lg font-semibold">{title}</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
          {this.state.message && (
            <p className="mt-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs text-[var(--status-error)] break-words">
              {this.state.message}
            </p>
          )}
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
