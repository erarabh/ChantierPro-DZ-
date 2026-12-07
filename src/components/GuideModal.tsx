import React from 'react';
import {
  Settings,
  FileText,
  HardHat,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { getTranslations } from '../i18n';

interface GuideModalProps {
  lang: Language;
  onOpenSettings: () => void;
  onClose: () => void;
}

const STEP_ICONS = [Settings, FileText, HardHat, MessageCircle];

export const GuideModal: React.FC<GuideModalProps> = ({
  lang,
  onOpenSettings,
  onClose,
}) => {
  const t = getTranslations(lang);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#1E293B]">{t.guide.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.guide.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: 4 visual steps + backup reminder */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div className="divide-y divide-slate-100">
            {t.guide.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx] || FileText;
              return (
                <div
                  key={step.num}
                  className="py-4 first:pt-1 last:pb-1 flex items-start gap-4"
                >
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-[#1E293B] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-[#F97316]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm sm:text-base font-bold text-[#1E293B]">
                      <span className="text-[#F97316] font-mono tabular-nums me-1.5">
                        {step.num}.
                      </span>
                      {step.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Backup reminder */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#1E293B]">
                {t.guide.backupTitle}
              </p>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {t.guide.backupDesc}
              </p>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#1E293B] text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            {t.guide.openSettingsCta}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            {t.guide.gotIt}
          </button>
        </div>
      </div>
    </div>
  );
};
