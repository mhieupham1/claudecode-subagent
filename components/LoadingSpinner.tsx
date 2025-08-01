import React from 'react';
import { LoadingState } from '@/types';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  color?: 'primary' | 'white' | 'gray';
  message?: string;
  progress?: number;
  className?: string;
}

/**
 * Reusable loading spinner component with optional progress and message
 */
export default function LoadingSpinner({
  size = 'md',
  color = 'primary',
  message,
  progress,
  className = '',
}: LoadingSpinnerProps) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
  };

  const colorClasses = {
    primary: 'text-primary-600',
    white: 'text-white',
    gray: 'text-gray-600',
  };

  return (
    <div className={`flex flex-col items-center justify-center space-y-4 ${className}`}>
      {/* Spinner */}
      <div className="relative">
        <div
          className={`animate-spin rounded-full border-2 border-t-transparent ${sizeClasses[size]} ${colorClasses[color]} border-current`}
        />
        {progress !== undefined && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs font-medium text-current">
              {Math.round(progress)}%
            </span>
          </div>
        )}
      </div>

      {/* Progress bar */}
      {progress !== undefined && (
        <div className="w-64 bg-gray-200 rounded-full h-2">
          <div
            className="bg-primary-600 h-2 rounded-full transition-all duration-300 ease-in-out"
            style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
          />
        </div>
      )}

      {/* Message */}
      {message && (
        <p className="text-sm text-gray-600 text-center max-w-xs">
          {message}
        </p>
      )}
    </div>
  );
}

/**
 * Inline loading spinner for buttons and small spaces
 */
export function InlineLoadingSpinner({
  size = 'sm',
  color = 'primary',
  className = '',
}: Pick<LoadingSpinnerProps, 'size' | 'color' | 'className'>) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
    xl: 'w-8 h-8',
  };

  const colorClasses = {
    primary: 'text-primary-600',
    white: 'text-white',
    gray: 'text-gray-600',
  };

  return (
    <div
      className={`animate-spin rounded-full border-2 border-t-transparent ${sizeClasses[size]} ${colorClasses[color]} border-current ${className}`}
    />
  );
}

/**
 * Loading overlay for full-screen loading states
 */
export function LoadingOverlay({
  message = 'Loading...',
  progress,
  className = '',
}: Pick<LoadingSpinnerProps, 'message' | 'progress' | 'className'>) {
  return (
    <div className={`fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 ${className}`}>
      <div className="bg-white rounded-lg p-8 max-w-sm w-full mx-4 shadow-xl">
        <LoadingSpinner
          size="lg"
          color="primary"
          message={message}
          progress={progress}
        />
      </div>
    </div>
  );
}

/**
 * Loading skeleton for content placeholders
 */
export function LoadingSkeleton({
  lines = 3,
  className = '',
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={`animate-pulse space-y-3 ${className}`}>
      {Array.from({ length: lines }).map((_, index) => (
        <div key={index} className="flex space-x-4">
          <div className="rounded-full bg-gray-300 h-10 w-10"></div>
          <div className="flex-1 space-y-2 py-1">
            <div className="h-4 bg-gray-300 rounded w-3/4"></div>
            <div className="h-4 bg-gray-300 rounded w-1/2"></div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Loading dots animation
 */
export function LoadingDots({
  color = 'primary',
  size = 'md',
  className = '',
}: Pick<LoadingSpinnerProps, 'color' | 'size' | 'className'>) {
  const sizeClasses = {
    sm: 'w-1 h-1',
    md: 'w-2 h-2',
    lg: 'w-3 h-3',
    xl: 'w-4 h-4',
  };

  const colorClasses = {
    primary: 'bg-primary-600',
    white: 'bg-white',
    gray: 'bg-gray-600',
  };

  return (
    <div className={`flex space-x-1 ${className}`}>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className={`${sizeClasses[size]} ${colorClasses[color]} rounded-full animate-pulse`}
          style={{
            animationDelay: `${index * 0.15}s`,
            animationDuration: '1s',
          }}
        />
      ))}
    </div>
  );
}

/**
 * Hook for managing loading states
 */
export function useLoadingState(initialState: LoadingState = { isLoading: false }) {
  const [loadingState, setLoadingState] = React.useState<LoadingState>(initialState);

  const startLoading = (message?: string, progress?: number) => {
    setLoadingState({
      isLoading: true,
      message,
      progress,
    });
  };

  const updateProgress = (progress: number, message?: string) => {
    setLoadingState(prev => ({
      ...prev,
      progress,
      message: message || prev.message,
    }));
  };

  const stopLoading = () => {
    setLoadingState({
      isLoading: false,
    });
  };

  return {
    loadingState,
    startLoading,
    updateProgress,
    stopLoading,
    isLoading: loadingState.isLoading,
  };
}

/**
 * Loading button component
 */
export function LoadingButton({
  loading = false,
  disabled = false,
  children,
  onClick,
  className = '',
  loadingText = 'Loading...',
  variant = 'primary',
  size = 'md',
  ...props
}: {
  loading?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  loadingText?: string;
  variant?: 'primary' | 'secondary' | 'outline';
  size?: 'sm' | 'md' | 'lg';
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const baseClasses = 'inline-flex items-center justify-center font-medium rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';
  
  const variantClasses = {
    primary: 'bg-primary-600 hover:bg-primary-700 text-white focus:ring-primary-500',
    secondary: 'bg-gray-600 hover:bg-gray-700 text-white focus:ring-gray-500',
    outline: 'border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 focus:ring-primary-500',
  };

  const sizeClasses = {
    sm: 'px-3 py-2 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {loading && (
        <InlineLoadingSpinner
          size="sm"
          color={variant === 'outline' ? 'gray' : 'white'}
          className="mr-2"
        />
      )}
      {loading ? loadingText : children}
    </button>
  );
}