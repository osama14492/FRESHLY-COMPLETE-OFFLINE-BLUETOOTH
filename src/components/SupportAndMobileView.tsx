import React, { useState } from 'react';
import { CheckCircle2, Headphones, LifeBuoy, Send } from 'lucide-react';
import { Language, SupportTicket } from '../types/cafe';
import { TRANSLATIONS } from '../i18n/translations';

interface SupportAndMobileViewProps {
  lang: Language;
  tickets: SupportTicket[];
  isAdmin: boolean;
  onSubmitTicket: (payload: {
    subject: string;
    contact: string;
    message: string;
    priority: 'normal' | 'urgent';
  }) => Promise<void>;
  onResolveTicket?: (id: string) => Promise<void>;
}

export const SupportAndMobileView: React.FC<SupportAndMobileViewProps> = ({
  lang,
  tickets,
  isAdmin,
  onSubmitTicket,
  onResolveTicket,
}) => {
  const t = TRANSLATIONS[lang];
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [sending, setSending] = useState(false);
  const [sentDone, setSentDone] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim() || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await onSubmitTicket({
        subject: subject.trim(),
        contact: 'in-app-support',
        message: message.trim(),
        priority,
      });
      setSubject('');
      setMessage('');
      setSentDone(true);
      setTimeout(() => setSentDone(false), 3500);
    } catch {
      setSendError(
        lang === 'ar'
          ? 'تعذر إرسال التذكرة حالياً. تحقق من الاتصال بالإنترنت وأعد المحاولة.'
          : 'Could not send ticket right now. Please check your connection and try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 pb-28 space-y-8">
      {/* Direct Support Desk Form (No Phone / No Contact Details Asked) */}
      <div className="bg-white border border-sky-100 rounded-2xl p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-[#0284C7]">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#06283D]">{t.supportTitle}</h2>
            <p className="text-xs text-slate-500">{t.supportSub}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input
            type="text"
            required
            maxLength={120}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={t.ticketSubject}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-sky-200 text-sm text-[#06283D] focus:outline-none focus:border-[#0284C7]"
          />

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-600">{t.ticketPriority}:</span>
            {(['normal', 'urgent'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  priority === p
                    ? p === 'urgent'
                      ? 'bg-rose-50 border-rose-300 text-rose-700'
                      : 'bg-sky-50 border-[#0284C7] text-[#06283D]'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {p === 'urgent' ? 'Urgent' : 'Normal'}
              </button>
            ))}
          </div>

          <textarea
            required
            rows={4}
            maxLength={900}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t.ticketMessage}
            className="w-full p-3.5 rounded-xl border border-sky-200 text-sm text-[#06283D] focus:outline-none focus:border-[#0284C7]"
          />

          <div className="flex items-center justify-between gap-4">
            <button
              type="submit"
              disabled={sending}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B4F6C] text-white text-sm font-medium flex items-center gap-2 hover:bg-[#06283D] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{t.submitTicket}</span>
            </button>
            {sentDone && (
              <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                OK
              </span>
            )}
          </div>
          {sendError && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {sendError}
            </p>
          )}
        </form>
      </div>

      {/* Admin Ticket Queue */}
      {isAdmin && tickets.length > 0 && (
        <div className="bg-white border border-sky-100 rounded-2xl p-6 shadow-xs">
          <h3 className="text-base font-bold text-[#06283D] flex items-center gap-2 mb-4">
            <LifeBuoy className="w-4 h-4 text-[#0284C7]" />
            <span>Support Queue ({tickets.length})</span>
          </h3>
          <div className="divide-y divide-sky-100">
            {tickets.map((tk) => (
              <div key={tk.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#06283D]">{tk.subject}</div>
                  <p className="text-xs text-slate-600 mt-1">{tk.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-medium ${
                      tk.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {tk.status}
                  </span>
                  {tk.status === 'open' && onResolveTicket && (
                    <button
                      onClick={() => onResolveTicket(tk.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#0B4F6C] text-white text-xs font-medium hover:bg-[#06283D] cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
