"use client";

import React from "react";
import * as Sentry from "@sentry/nextjs";

interface ErrorBoundaryState {
  hasError: boolean;
  eventId: string | null;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, eventId: null };
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const eventId = Sentry.captureException(error, {
      extra: { componentStack: errorInfo.componentStack },
    });
    this.setState({ eventId });
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const handleRetry = () => {
        try {
          this.setState({ hasError: false, eventId: null });
        } catch {
          window.location.reload();
        }
      };

      return (
        <div className="devio-error-shell flex min-h-screen items-center justify-center bg-[#02050d] px-4 text-white">
          <div className="max-w-lg rounded-[2rem] border border-cyan-300/25 bg-black/55 p-8 text-center shadow-[0_0_80px_rgba(0,212,255,0.16)] backdrop-blur-xl">
            <p className="mb-3 text-xs font-black uppercase tracking-[0.24em] text-cyan-200">
              Admin shell protected
            </p>
            <h2 className="mb-4 text-2xl font-black">Something went sideways</h2>
            <p className="mb-6 text-sm leading-6 text-cyan-50/72">
              The UI caught this safely and reported it. Retry the shell; if it
              persists, refresh so the latest runtime bundle can reload cleanly.
            </p>
            {this.state.eventId && (
              <p className="mb-6 rounded-xl border border-cyan-300/15 bg-cyan-300/8 px-3 py-2 font-mono text-[11px] text-cyan-100/70">
                Sentry event: {this.state.eventId}
              </p>
            )}
            <button
              onClick={handleRetry}
              className="rounded-full border border-cyan-300/35 bg-cyan-300/12 px-6 py-2 text-sm font-bold text-cyan-50 transition-colors hover:bg-cyan-300/20"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
