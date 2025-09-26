"use client";

import { AlertCircle, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorBannerProps {
  error: Error;
  onRetry: () => void;
  onDismiss: () => void;
  className?: string;
}

function classifyError(error: Error): 'transient' | 'permanent' {
  const msg = error.message.toLowerCase();

  if (
    msg.includes('overload') ||
    msg.includes('timeout') ||
    msg.includes('network') ||
    msg.includes('rate limit') ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('429') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('try again')
  ) {
    return 'transient';
  }

  if (
    msg.includes('context') ||
    msg.includes('413') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('invalid') ||
    msg.includes('forbidden')
  ) {
    return 'permanent';
  }

  return 'transient';
}

function getErrorMessage(error: Error): string {
  const msg = error.message;

  if (msg.toLowerCase().includes('overload')) {
    return 'Service temporarily overloaded';
  }
  if (msg.toLowerCase().includes('timeout')) {
    return 'Request timed out';
  }
  if (msg.toLowerCase().includes('network')) {
    return 'Network error occurred';
  }
  if (msg.toLowerCase().includes('rate limit')) {
    return 'Rate limit reached';
  }

  return msg.length > 80 ? msg.slice(0, 77) + '...' : msg;
}

export function ErrorBanner({ error, onRetry, onDismiss, className }: ErrorBannerProps) {
  const errorType = classifyError(error);
  const isTransient = errorType === 'transient';
  const message = getErrorMessage(error);

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-3xl px-3 pb-2",
        className
      )}
      role="alert"
      aria-live="assertive"
    >
      <div
        className={cn(
          "flex items-start gap-3 rounded-lg border p-4",
          isTransient
            ? "border-yellow-200 bg-yellow-50 text-yellow-900 dark:border-yellow-900/50 dark:bg-yellow-900/20 dark:text-yellow-400"
            : "border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400"
        )}
      >
        <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />

        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm mb-1">
            {isTransient ? 'Message failed to send' : 'Unable to send message'}
          </div>
          <div className="text-sm opacity-90 mb-3">
            {message}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isTransient && (
              <Button
                onClick={onRetry}
                size="sm"
                variant="outline"
                className={cn(
                  "h-8 text-sm font-medium",
                  isTransient
                    ? "border-yellow-300 hover:bg-yellow-100 dark:border-yellow-800 dark:hover:bg-yellow-900/40"
                    : "border-red-300 hover:bg-red-100 dark:border-red-800 dark:hover:bg-red-900/40"
                )}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Retry
              </Button>
            )}

            <Button
              onClick={onDismiss}
              size="sm"
              variant="ghost"
              className={cn(
                "h-8 text-sm",
                isTransient
                  ? "hover:bg-yellow-100 dark:hover:bg-yellow-900/40"
                  : "hover:bg-red-100 dark:hover:bg-red-900/40"
              )}
            >
              Dismiss
            </Button>
          </div>
        </div>

        <Button
          onClick={onDismiss}
          size="icon"
          variant="ghost"
          className={cn(
            "h-6 w-6 flex-shrink-0",
            isTransient
              ? "hover:bg-yellow-100 dark:hover:bg-yellow-900/40"
              : "hover:bg-red-100 dark:hover:bg-red-900/40"
          )}
          aria-label="Dismiss error"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}