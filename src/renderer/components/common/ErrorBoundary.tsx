/**
 * TaskFlow — ErrorBoundary
 *
 * Catches React rendering errors and displays a fallback UI
 * instead of silently unmounting the entire component tree.
 */
import React from 'react';
import { Result, Button } from 'antd';

interface Props {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[ErrorBoundary] Caught rendering error:', error.message, errorInfo.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <Result
          status="error"
          title={this.props.fallbackTitle || '渲染异常'}
          subTitle={this.props.fallbackMessage || this.state.error?.message || '组件渲染时发生错误，请重试或联系管理员。'}
          extra={[
            <Button key="retry" type="primary" onClick={this.handleRetry}>
              重试
            </Button>,
          ]}
        />
      );
    }

    return this.props.children;
  }
}
