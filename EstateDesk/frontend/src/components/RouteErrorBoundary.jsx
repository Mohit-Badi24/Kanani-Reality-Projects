import { Component } from 'react';
import { Button } from './ui/Button';

export class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('RouteErrorBoundary caught error:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
            Recovery Safeguard
          </p>
          <h1 className="mt-2 font-serif text-3xl text-[#181A1C]">
            Unable to display this view
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#57595D]">
            A temporary page or network interruption prevented this section from loading cleanly.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="primary" size="sm" onClick={this.handleReset}>
              Try Again
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.location.reload()}
            >
              Reload Page
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
