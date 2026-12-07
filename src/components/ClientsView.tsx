import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Phone,
  MessageCircle,
  MapPin,
  X,
  Pencil,
  Trash2,
  FileText,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import type { AppState, Client } from '../types';
import { getTranslations } from '../i18n';
import {
  calcQuoteTotals,
  formatDate,
  formatDZD,
  formatPhoneForTel,
  formatPhoneForWhatsApp,
  formatTodayISO,
  generateId,
} from '../utils/format';

interface ClientsViewProps {
  state: AppState;
  onSaveClient: (client: Client, isNew: boolean) => void;
  onDeleteClient: (clientId: string) => void;
  onCreateQuoteForClient: (clientId: string) => void;
  onOpenQuote: (quoteId: string) => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  state,
  onSaveClient,
  onDeleteClient,
  onCreateQuoteForClient,
  onOpenQuote,
}) => {
  const t = getTranslations(state.language);
  const isRTL = state.language === 'ar';
  const Chevron = isRTL ? ChevronLeft : ChevronRight;

  const [query, setQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\s+/g, '');
    if (!q) return state.clients;
    return state.clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.replace(/\s+/g, '').includes(digits) ||
        c.city.toLowerCase().includes(q)
    );
  }, [state.clients, query]);

  const clientStats = useMemo(() => {
    const map = new Map<
      string,
      { quoteCount: number; totalConfirmed: number; totalPaid: number }
    >();
    for (const c of state.clients) {
      map.set(c.id, { quoteCount: 0, totalConfirmed: 0, totalPaid: 0 });
    }
    for (const q of state.quotes) {
      const entry = map.get(q.clientId);
      if (!entry) continue;
      entry.quoteCount += 1;
      if (q.status === 'accepted' || q.status === 'invoiced') {
        entry.totalConfirmed += calcQuoteTotals(q).totalTTC;
      }
    }
    for (const p of state.payments) {
      const entry = map.get(p.clientId);
      if (entry) entry.totalPaid += p.amount;
    }
    return map;
  }, [state.clients, state.quotes, state.payments]);

  const selectedClient = useMemo(
    () => state.clients.find((c) => c.id === selectedClientId) || null,
    [state.clients, selectedClientId]
  );

  const selectedClientQuotes = useMemo(() => {
    if (!selectedClient) return [];
    return state.quotes
      .filter((q) => q.clientId === selectedClient.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [state.quotes, selectedClient]);

  const openAddForm = () => {
    setEditingClient(null);
    setName('');
    setPhone('');
    setCity('');
    setNote('');
    setFormOpen(true);
  };

  const openEditForm = (client: Client) => {
    setEditingClient(client);
    setName(client.name);
    setPhone(client.phone);
    setCity(client.city);
    setNote(client.note);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    const isNew = !editingClient;
    const client: Client = {
      id: editingClient ? editingClient.id : generateId('cli'),
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      note: note.trim(),
      createdAt: editingClient ? editingClient.createdAt : formatTodayISO(),
    };
    onSaveClient(client, isNew);
    setFormOpen(false);
    setSelectedClientId(client.id);
  };

  return (
    <div className="space-y-5">
      {/* Header + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            {t.clients.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {state.clients.length}{' '}
            {state.language === 'ar'
              ? 'زبائن مسجلين'
              : state.clients.length > 1
              ? 'clients enregistrés'
              : 'client enregistré'}
          </p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] active:scale-[0.98] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-5 h-5" />
          <span>{t.clients.addClient}</span>
        </button>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-4 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.clients.searchPlaceholder}
          className="w-full min-h-[48px] ps-11 pe-4 py-3 rounded-xl bg-white border border-slate-200 text-sm text-[#1E293B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
        />
      </div>

      {/* Desktop split: Client List + Client Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {filteredClients.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t.clients.emptySearch}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredClients.map((client) => {
                const stats = clientStats.get(client.id) || {
                  quoteCount: 0,
                  totalConfirmed: 0,
                  totalPaid: 0,
                };
                const isSelected = selectedClient?.id === client.id;
                return (
                  <div
                    key={client.id}
                    className={`p-4 transition-colors ${
                      isSelected ? 'bg-orange-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(client.id)}
                        className="flex-1 text-start min-w-0 cursor-pointer"
                      >
                        <p className="text-base font-bold text-[#1E293B] truncate">
                          {client.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="tabular-nums font-medium text-slate-700" dir="ltr">
                            {client.phone}
                          </span>
                          {client.city && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{client.city}</span>
                            </>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                          <span>{t.dashboard.quotesCount(stats.quoteCount)}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-semibold text-[#1E293B]">
                            {formatDZD(stats.totalConfirmed, state.language)}
                          </span>
                        </p>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`tel:${formatPhoneForTel(client.phone)}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#1E293B] flex items-center justify-center transition-colors"
                          aria-label={`${t.common.call} ${client.name}`}
                          title={t.common.call}
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <a
                          href={`https://wa.me/${formatPhoneForWhatsApp(client.phone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-colors"
                          aria-label={`${t.common.whatsapp} ${client.name}`}
                          title={t.common.whatsapp}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Client Detail Pane (inline on lg:, modal sheet on mobile) */}
        {selectedClient ? (
          <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm flex items-end lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:backdrop-blur-none lg:col-span-6">
            <div className="w-full max-h-[88vh] lg:max-h-none overflow-y-auto bg-white rounded-t-3xl lg:rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
              <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto lg:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-[#1E293B] truncate">
                    {selectedClient.name}
                  </h2>
                  <p className="text-sm text-slate-600 mt-1 tabular-nums" dir="ltr">
                    {selectedClient.phone}
                  </p>
                  {selectedClient.city && (
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedClient.city}</span>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditForm(selectedClient)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label={t.common.edit}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedClient.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedClientId(null)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden cursor-pointer"
                    aria-label={t.common.close}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {selectedClient.note && (
                <p className="text-sm text-slate-600 bg-slate-50 rounded-xl px-4 py-3">
                  {selectedClient.note}
                </p>
              )}

              {/* Direct actions */}
              <div className="grid grid-cols-3 gap-2.5">
                <a
                  href={`tel:${formatPhoneForTel(selectedClient.phone)}`}
                  className="min-h-[46px] rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>{t.common.call}</span>
                </a>
                <a
                  href={`https://wa.me/${formatPhoneForWhatsApp(selectedClient.phone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{t.common.whatsapp}</span>
                </a>
                <button
                  type="button"
                  onClick={() => onCreateQuoteForClient(selectedClient.id)}
                  className="min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{t.clients.newQuoteFor}</span>
                </button>
              </div>

              {/* Financial summary row */}
              {(() => {
                const stats = clientStats.get(selectedClient.id) || {
                  quoteCount: 0,
                  totalConfirmed: 0,
                  totalPaid: 0,
                };
                return (
                  <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                    <div>
                      <p className="text-xs text-slate-500">{t.clients.totalSpent}</p>
                      <p className="text-lg font-bold text-[#1E293B] mt-0.5 tabular-nums">
                        {formatDZD(stats.totalConfirmed, state.language)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">{t.clients.paid}</p>
                      <p className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
                        {formatDZD(stats.totalPaid, state.language)}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Quote history */}
              <div className="pt-3 border-t border-slate-100">
                <h3 className="text-sm font-bold text-[#1E293B] mb-2">
                  {t.clients.history}
                </h3>
                {selectedClientQuotes.length === 0 ? (
                  <p className="text-sm text-slate-500 py-2">{t.clients.noQuotes}</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {selectedClientQuotes.map((q) => {
                      const { totalTTC } = calcQuoteTotals(q);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onOpenQuote(q.id)}
                          className="w-full text-start py-3 flex items-center justify-between gap-2 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex items-center gap-2.5">
                            <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#1E293B] truncate">
                                {q.title}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {q.invoiceNumber || q.number} · {formatDate(q.createdAt, state.language)} ·{' '}
                                {t.quotes.statuses[q.status]}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-sm font-bold text-[#1E293B] tabular-nums">
                              {formatDZD(totalTTC, state.language)}
                            </span>
                            <Chevron className="w-4 h-4 text-slate-400" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-10 items-center justify-center text-sm text-slate-400">
            {state.language === 'ar'
              ? 'اختر زبوناً لعرض بطاقته وسجل كشوفاته.'
              : 'Sélectionnez un client pour afficher sa fiche et son historique.'}
          </div>
        )}
      </div>

      {/* Add / Edit Client Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E293B]">
                {editingClient ? t.clients.editClient : t.clients.addClient}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.clients.fullName} *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Reda Mansouri"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.clients.phone} *
                </label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0550 12 34 56"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.clients.city}
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex : Kouba, Alger"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.clients.note}
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex : Rénovation cuisine, villa R+1..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <p className="text-sm text-slate-700 leading-relaxed">
              {t.clients.deleteConfirm}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteClient(confirmDeleteId);
                  if (selectedClientId === confirmDeleteId) setSelectedClientId(null);
                  setConfirmDeleteId(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
