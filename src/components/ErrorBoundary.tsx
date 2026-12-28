import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unable to initialize 3D view.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#0e0c0a] p-6 text-[#f5efe6]">
          <div className="max-w-md border border-[#f5efe6]/15 bg-[#171310] p-6 text-center">
            <h1 className="font-display text-2xl font-bold tracking-wide text-amber-400">
              Desert Outrun: Last Fuel
            </h1>
            <p className="mt-3 text-sm text-[#c7b9a8]">
              3D rendering encountered an error on this device. {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#120e0a] transition-colors hover:bg-amber-400"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
