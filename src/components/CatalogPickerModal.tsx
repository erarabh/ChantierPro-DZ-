import React, { useMemo, useState } from 'react';
import { Plus, Search, Star, Trash2, X } from 'lucide-react';
import type { CatalogCategory, CatalogItem, Language } from '../types';
import { getTranslations } from '../i18n';
import { formatDZD } from '../utils/format';

interface CatalogPickerModalProps {
  items: CatalogItem[];
  lang: Language;
  onSelect: (item: CatalogItem) => void;
  onToggleFavorite: (itemId: string) => void;
  onDeleteCustom: (itemId: string) => void;
  onClose: () => void;
}

type CategoryTab = 'favorites' | 'all' | CatalogCategory;

const TABS: CategoryTab[] = [
  'favorites',
  'all',
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
];

export const CatalogPickerModal: React.FC<CatalogPickerModalProps> = ({
  items,
  lang,
  onSelect,
  onToggleFavorite,
  onDeleteCustom,
  onClose,
}) => {
  const t = getTranslations(lang);
  const [tab, setTab] = useState<CategoryTab>('favorites');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (q && !item.description.toLowerCase().includes(q)) return false;
      if (tab === 'favorites') return Boolean(item.isFavorite);
      if (tab === 'all') return true;
      return item.category === tab;
    });
  }, [items, tab, query]);

  const tabLabel = (key: CategoryTab) => {
    if (key === 'favorites') return t.quotes.catalogFavorites;
    if (key === 'all') return t.common.all;
    return t.quotes.categories[key];
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[88vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="text-base sm:text-lg font-bold text-[#1E293B]">
            {t.quotes.catalogTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Specialty tabs */}
        <div className="px-5 pt-3 pb-3 border-b border-slate-100 space-y-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.quotes.catalogSearch}
              className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:bg-white focus:border-[#F97316]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
            {TABS.map((key) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1 ${
                    active
                      ? 'bg-white text-[#1E293B] shadow-sm'
                      : 'text-slate-600 hover:text-[#1E293B]'
                  }`}
                >
                  {key === 'favorites' && (
                    <Star className="w-3.5 h-3.5 text-[#F97316] fill-[#F97316]" />
                  )}
                  <span>{tabLabel(key)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Items list */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {t.quotes.catalogEmpty}
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onToggleFavorite(item.id)}
                  className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
                  aria-label={t.quotes.saveFavorite}
                >
                  <Star
                    className={`w-4 h-4 ${
                      item.isFavorite
                        ? 'text-[#F97316] fill-[#F97316]'
                        : 'text-slate-300'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="flex-1 text-start min-w-0 py-1 cursor-pointer"
                >
                  <p className="text-sm font-semibold text-[#1E293B] leading-snug">
                    {item.description}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    <span>{t.quotes.categories[item.category]}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">
                      {formatDZD(item.unitPrice, lang)}
                    </span>
                    <span> / {t.quotes.units[item.unit]}</span>
                  </p>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {item.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustom(item.id)}
                      className="min-h-[38px] min-w-[38px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      aria-label={t.common.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white flex items-center justify-center cursor-pointer transition-colors"
                    aria-label={t.common.add}
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
