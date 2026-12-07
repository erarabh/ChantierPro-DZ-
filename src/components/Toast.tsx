import React from 'react';
import { CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string | null;
}

export const Toast: React.FC<ToastProps> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 lg:bottom-6 inset-x-4 sm:inset-x-auto sm:end-6 z-50 flex justify-center sm:justify-end pointer-events-none"
    >
      <div className="bg-[#1E293B] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-sm font-medium">
        <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />
        <span>{message}</span>
      </div>
    </div>
  );
};
