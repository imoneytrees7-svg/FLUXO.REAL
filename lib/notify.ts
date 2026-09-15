'use client';

import { toast } from '@/hooks/use-toast';

type ToastTone = 'success' | 'error' | 'info';

const TONE_STYLES: Record<ToastTone, { className: string }> = {
  success: { className: 'border-l-4 border-l-emerald-500' },
  error: { className: 'border-l-4 border-l-red-500' },
  info: { className: 'border-l-4 border-l-couro-500' },
};

export function showToast(
  title: string,
  description?: string,
  tone: ToastTone = 'success',
): void {
  toast({
    title,
    description,
    className: TONE_STYLES[tone].className,
    duration: 4000,
  });
}

export const notifySuccess = (title: string, description?: string) =>
  showToast(title, description, 'success');

export const notifyError = (title: string, description?: string) =>
  showToast(title, description, 'error');

export const notifyInfo = (title: string, description?: string) =>
  showToast(title, description, 'info');
