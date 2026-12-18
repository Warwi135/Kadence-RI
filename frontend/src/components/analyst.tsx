'use client';

import { FormEvent, KeyboardEvent, useCallback, useEffect, useState } from 'react';
import { apiBase, apiRequest } from '@/lib/api';
import type { ChatAnswer, Citation, ResearchDocument } from '@/lib/types';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/page-heading';
import { useWorkspace } from '@/components/app-shell';

interface MessageView {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  limitations: string[];
  provider?: string;
  latencyMs?: number;
  messageId?: string;
}

export function Analyst() {
  const { workspace } = useWorkspace();
  const [documents, setDocuments] = useState<ResearchDocument[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [question, setQuestion] = useState('');
  const [responseMode, setResponseMode] = useState<'concise' | 'detailed' | 'evidence_only'>('concise');
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  const loadDocuments = useCallback(async () => {
    if (!workspace) return;
    setLoadingDocs(true);
    try {
      const result = await apiRequest<{ items: ResearchDocument[] }>(`/documents?workspaceId=${workspace.id}&status=READY&limit=100&sort=updatedAt&order=desc`);
      setDocuments(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Daftar dokumen belum dapat dimuat.');
    } finally {
      setLoadingDocs(false);
    }
  }, [workspace]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadDocuments(), 0);
    return () => window.clearTimeout(timer);
  }, [loadDocuments]);

  const toggleDocument = (id: string) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || thinking || !workspace) return;
    setQuestion('');
    setError('');
    setThinking(true);
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'user', content: trimmed, citations: [], limitations: [] }]);
    try {
      const answer = await apiRequest<ChatAnswer>('/chat/ask', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: workspace.id,
          question: trimmed,
          sessionId,
          ...(selected.length ? { documentIds: selected } : {}),
          responseMode,
        }),
      });
      setSessionId(answer.sessionId);
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: answer.answer,
        citations: answer.citations,
        limitations: answer.limitations,
        provider: answer.provider,
        latencyMs: answer.latencyMs,
        messageId: answer.messageId,
      }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Pertanyaan belum dapat dijawab. Periksa provider dan status dokumen.');
    } finally {
      setThinking(false);
    }
  };

  const handleComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  const giveFeedback = async (messageId: string, rating: 'helpful' | 'not_helpful') => {
    try {
      await apiRequest('/chat/feedback', { method: 'POST', body: JSON.stringify({ messageId, rating }) });
      setFeedback((current) => ({ ...current, [messageId]: rating }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Feedback belum dapat disimpan.');
    }
  };

  const suggestions = ['Apa temuan utama tentang perilaku konsumen?', 'Bagaimana hasil berbeda antarperiode?', 'Apa keterbatasan metodologi studi ini?'];

  return (
    <>
      <PageHeading eyebrow="EVIDENCE-BASED Q&A" title="AI Research Analyst" description="Ajukan pertanyaan pada satu atau banyak laporan. Jawaban hanya menggunakan evidence yang terotorisasi." />
      {error && <div className="form-error page-error" role="alert">{error}</div>}
      <div className="chat-layout">
        <section className="surface chat-main" aria-label="Percakapan AI Analyst">
          <div className="chat-head"><span className="ai-mark"><Icon name="analyst" size={19} /></span><span><strong>Research Analyst</strong><small>Evidence-grounded · citation validated</small></span><span className="local-indicator"><i />Provider sesuai policy</span></div>
          <div className="chat-messages" aria-live="polite">
            {messages.length === 0 ? <div className="chat-empty"><div><span className="chat-empty-art"><Icon name="analyst" size={25} /></span><h2>Mulai dengan pertanyaan riset</h2><p>Pilih laporan di panel samping atau cari di seluruh dokumen workspace yang sudah siap.</p><div className="suggestion-list">{suggestions.map((item) => <button className="suggestion-chip" key={item} onClick={() => setQuestion(item)}>{item}</button>)}</div></div></div> : messages.map((message) => <ChatBubble key={message.id} message={message} feedback={feedback} onFeedback={giveFeedback} />)}
            {thinking && <div className="chat-message"><div className="chat-bubble"><span className="inline-thinking"><i /><i /><i /></span>Menelusuri evidence yang diizinkan…</div></div>}
          </div>
          <form className="chat-composer" onSubmit={(event) => void submit(event)}>
            <div className="composer-box"><textarea aria-label="Tulis pertanyaan riset" placeholder="Tanyakan sesuatu tentang laporan riset…" value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={handleComposerKey} maxLength={2000} /><button className="send-button" type="submit" disabled={!question.trim() || thinking} aria-label="Kirim pertanyaan"><Icon name="arrow" size={17} /></button></div>
            <div className="composer-note"><span>Enter untuk mengirim · Shift + Enter untuk baris baru</span><span>{question.length}/2000</span></div>
          </form>
        </section>
        <aside className="chat-side">
          <section className="surface side-filter-card"><h3>Scope pencarian</h3><div className="filter-field"><label htmlFor="response-mode">Gaya jawaban</label><select id="response-mode" className="select-input" value={responseMode} onChange={(event) => setResponseMode(event.target.value as typeof responseMode)}><option value="concise">Ringkas</option><option value="detailed">Analisis rinci</option><option value="evidence_only">Evidence saja</option></select></div><div className="filter-field"><label>Dokumen sumber <span className="field-note">{selected.length ? `${selected.length} dipilih` : 'Semua yang dapat diakses'}</span></label>{loadingDocs ? <div className="loading-state"><span className="spinner" />Memuat sumber…</div> : documents.length === 0 ? <div className="empty-mini">Belum ada PDF berstatus Ready. Unggah dan tunggu proses indexing selesai.</div> : <div className="document-choice-list">{documents.map((document) => <label className="document-choice" key={document._id}><input type="checkbox" checked={selected.includes(document._id)} onChange={() => toggleDocument(document._id)} /><span>{document.title}<small>{document.industry || 'Industri belum diisi'}{document.year ? ` · ${document.year}` : ''} · {document.pageCount} hal.</small></span></label>)}</div>}</div>{selected.length > 0 && <button className="quiet-link clear-scope" onClick={() => setSelected([])}>Hapus pilihan dokumen</button>}</section>
          <div className="policy-note"><Icon name="shield" size={14} /><span>Filter akses diterapkan di backend sebelum evidence masuk ke pencarian. PDF diperlakukan sebagai konten tidak tepercaya.</span></div>
        </aside>
      </div>
    </>
  );
}

function ChatBubble({ message, feedback, onFeedback }: { message: MessageView; feedback: Record<string, string>; onFeedback: (messageId: string, rating: 'helpful' | 'not_helpful') => void }) {
  if (message.role === 'user') return <div className="chat-message user"><div className="chat-bubble">{message.content}</div><div className="chat-meta">Anda</div></div>;
  const pageLabel = (citation: Citation) => citation.pageEnd && citation.pageEnd > citation.page ? `hlm. ${citation.page}–${citation.pageEnd}` : `hlm. ${citation.page}`;
  return (
    <div className="chat-message"><div className="chat-bubble">{message.content}</div>{message.citations.length > 0 && <div className="citation-list">{message.citations.map((citation, index) => <a className="citation-card" href={`${apiBase}/documents/${citation.documentId}/file#page=${citation.page}`} target="_blank" rel="noreferrer" key={`${citation.chunkId}-${index}`}><span className="citation-id">{index + 1}</span><span className="citation-copy"><strong>{citation.title}</strong><small>{citation.snippet}</small></span><span className="citation-page">{pageLabel(citation)} ↗</span></a>)}</div>}{message.limitations.length > 0 && <div className="chat-limitations"><Icon name="shield" size={13} /><span>{message.limitations.join(' ')}</span></div>}<div className="chat-meta"><span>{message.provider ?? 'Research Analyst'}</span>{message.latencyMs ? <span>· {Math.round(message.latencyMs / 100) / 10}s</span> : null}{message.messageId && <span className="feedback-actions"><span>Berguna?</span><button aria-label="Jawaban membantu" className={feedback[message.messageId] === 'helpful' ? 'selected' : ''} onClick={() => onFeedback(message.messageId!, 'helpful')}>✓</button><button aria-label="Jawaban tidak membantu" className={feedback[message.messageId] === 'not_helpful' ? 'selected' : ''} onClick={() => onFeedback(message.messageId!, 'not_helpful')}>×</button></span>}</div></div>
  );
}
