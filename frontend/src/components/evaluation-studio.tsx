'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import type { ResearchDocument } from '@/lib/types';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/page-heading';
import { StatusPill } from '@/components/overview';
import { useWorkspace } from '@/components/app-shell';

interface DatasetSummary {
  _id: string;
  name: string;
  description: string;
  items: Array<{ question: string; expectedAnswer: string }>;
  createdAt: string;
}

interface EvaluationMetrics {
  answerTokenF1: number | null;
  retrievalPrecision: number | null;
  retrievalRecall: number | null;
  citationPrecision: number | null;
  faithfulness: number | null;
}

interface EvaluationResult {
  itemIndex: number;
  question: string;
  expectedAnswer: string;
  answer: string;
  citations: Array<{ documentId: string; title: string; page: number; snippet: string }>;
  retrievedDocumentIds: string[];
  metrics: EvaluationMetrics;
  latencyMs: number;
}

interface EvaluationRun {
  _id: string;
  datasetId: string;
  status: string;
  configuration: Record<string, number>;
  retrievalConfig: Record<string, unknown>;
  parserVersion: string;
  chunkerVersion: string;
  embeddingModel: string;
  reranker: string;
  llmProvider: string | null;
  llmModel: string | null;
  metrics: EvaluationMetrics;
  tokenUsage: { inputTokens: number; outputTokens: number };
  latency: { totalMs: number; averageMs: number };
  results: EvaluationResult[];
  humanReviewStatus: string;
  humanReview: { notes: string; scores: Record<string, string | number | boolean> } | null;
  errorMessage?: string | null;
  createdAt: string;
}

interface RunSummary {
  _id: string;
  datasetId: string;
  status: string;
  metrics: EvaluationMetrics;
  humanReviewStatus: string;
  createdAt: string;
  llmProvider: string | null;
  llmModel: string | null;
}

interface DraftQuestion {
  question: string;
  expectedAnswer: string;
  expectedDocumentIds: string[];
}

export function EvaluationStudio() {
  const { workspace, auth } = useWorkspace();
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [documents, setDocuments] = useState<ResearchDocument[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [selectedRun, setSelectedRun] = useState<EvaluationRun | null>(null);
  const [datasetName, setDatasetName] = useState('Golden set riset pasar');
  const [question, setQuestion] = useState('Apa temuan utama mengenai perilaku konsumen?');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [expectedDocumentIds, setExpectedDocumentIds] = useState<string[]>([]);
  const [draftItems, setDraftItems] = useState<DraftQuestion[]>([]);
  const [topK, setTopK] = useState(8);
  const [minimumRelevanceScore, setMinimumRelevanceScore] = useState(0.12);
  const [maxContextChars, setMaxContextChars] = useState(12000);
  const [reviewNotes, setReviewNotes] = useState('');
  const [answerSupport, setAnswerSupport] = useState('belum_dinilai');
  const [citationAccuracy, setCitationAccuracy] = useState('belum_dinilai');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canWrite = auth?.user.role !== 'VIEWER' && workspace?.role !== 'VIEWER';
  const comparisonRun = selectedRun ? runs.find((run) => run.datasetId === selectedRun.datasetId && run._id !== selectedRun._id) : undefined;

  const load = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    try {
      const [datasetResult, runResult, documentResult] = await Promise.all([
        apiRequest<{ items: DatasetSummary[] }>(`/evaluation/datasets?workspaceId=${workspace.id}`),
        apiRequest<{ items: RunSummary[] }>(`/evaluation/runs?workspaceId=${workspace.id}`),
        apiRequest<{ items: ResearchDocument[] }>(`/documents?workspaceId=${workspace.id}&status=READY&limit=100`),
      ]);
      setDatasets(datasetResult.items);
      setRuns(runResult.items);
      setDocuments(documentResult.items);
      setSelectedDatasetId((current) => datasetResult.items.some((item) => item._id === current) ? current : datasetResult.items[0]?._id ?? '');
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Evaluation Lab belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [workspace]);

  const openRun = useCallback(async (runId: string) => {
    try {
      const result = await apiRequest<{ run: EvaluationRun }>(`/evaluation/runs/${runId}`);
      setSelectedRun(result.run);
      setReviewNotes(result.run.humanReview?.notes ?? '');
      setAnswerSupport(String(result.run.humanReview?.scores.answerSupport ?? 'belum_dinilai'));
      setCitationAccuracy(String(result.run.humanReview?.scores.citationAccuracy ?? 'belum_dinilai'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Detail evaluasi belum dapat dibuka.');
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!selectedRun || !['QUEUED', 'RUNNING'].includes(selectedRun.status)) return;
    const timer = window.setInterval(() => {
      void Promise.all([openRun(selectedRun._id), load()]);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [selectedRun, openRun, load]);

  const addQuestion = () => {
    if (question.trim().length < 3) { setError('Pertanyaan perlu sedikitnya 3 karakter.'); return; }
    setDraftItems((current) => [...current, { question: question.trim(), expectedAnswer: expectedAnswer.trim(), expectedDocumentIds }]);
    setQuestion('');
    setExpectedAnswer('');
    setExpectedDocumentIds([]);
    setError('');
  };

  const createDataset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspace || !canWrite) return;
    const items = [...draftItems];
    if (question.trim()) items.push({ question: question.trim(), expectedAnswer: expectedAnswer.trim(), expectedDocumentIds });
    if (items.length === 0) { setError('Tambahkan minimal satu pertanyaan ke dataset.'); return; }
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ dataset: DatasetSummary }>('/evaluation/datasets', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: workspace.id, name: datasetName, description: 'Golden questions untuk evaluasi retrieval dan jawaban.', items }),
      });
      setDraftItems([]);
      setQuestion('');
      setExpectedAnswer('');
      setSelectedDatasetId(result.dataset._id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Dataset belum dapat disimpan.');
    } finally {
      setBusy(false);
    }
  };

  const startRun = async () => {
    if (!selectedDatasetId || !canWrite) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ runId: string }>('/evaluation/runs', {
        method: 'POST',
        body: JSON.stringify({ datasetId: selectedDatasetId, configuration: { topK, minimumRelevanceScore, maxContextChars } }),
      });
      await openRun(result.runId);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Evaluation run belum dapat dimulai.');
    } finally {
      setBusy(false);
    }
  };

  const saveReview = async () => {
    if (!selectedRun || !reviewNotes.trim() || !canWrite) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ run: EvaluationRun }>(`/evaluation/runs/${selectedRun._id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: reviewNotes, scores: { answerSupport, citationAccuracy } }),
      });
      setSelectedRun(result.run);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Tinjauan manusia belum dapat disimpan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeading eyebrow="CONTROLLED RAG BENCHMARKS" title="Evaluation Lab" description="Simpan golden questions, jalankan retrieval terhadap workspace, lalu tinjau jawaban dan sitasinya." />
      {error && <div className="form-error page-error" role="alert">{error}</div>}
      <div className="evaluation-callout"><Icon name="shield" size={15} /><span>F1 kata adalah proxy kesamaan token; precision dan recall retrieval mengukur dokumen yang cocok dengan label referensi. Faithfulness otomatis belum dihitung. Tinjauan manusia diperlukan sebelum menafsirkan kualitas jawaban.</span></div>
      <div className="evaluation-workbench">
        <div className="evaluation-setup-column">
          {canWrite && <section className="surface evaluation-dataset-card">
            <div className="surface-header"><div><h2>Buat golden dataset</h2><p>Referensi dokumen membantu mengukur recall pada seluruh dokumen siap di workspace.</p></div><span className="feature-card-icon"><Icon name="evaluation" size={16} /></span></div>
            <form className="evaluation-form" onSubmit={createDataset}>
              <label className="form-field"><span className="field-label">Nama dataset</span><input className="text-input" required minLength={2} maxLength={160} value={datasetName} onChange={(event) => setDatasetName(event.target.value)} /></label>
              <label className="form-field"><span className="field-label">Pertanyaan</span><textarea className="textarea-input" minLength={3} maxLength={2000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Apa temuan utama penelitian ini?" /></label>
              <label className="form-field"><span className="field-label">Jawaban referensi <span className="field-note">opsional; untuk F1 token</span></span><textarea className="textarea-input evaluation-answer-input" maxLength={12000} value={expectedAnswer} onChange={(event) => setExpectedAnswer(event.target.value)} placeholder="Ringkasan jawaban yang diharapkan…" /></label>
              <div className="form-field"><span className="field-label">Dokumen referensi <span className="field-note">opsional untuk contoh abstention</span></span><div className="evaluation-reference-list">{documents.length === 0 ? <div className="empty-mini">Belum ada dokumen berstatus READY.</div> : documents.map((document) => <label className="document-choice" key={document._id}><input type="checkbox" checked={expectedDocumentIds.includes(document._id)} onChange={() => setExpectedDocumentIds((current) => current.includes(document._id) ? current.filter((id) => id !== document._id) : [...current, document._id])} /><span>{document.title}<small>{document.industry || '—'}{document.year ? ` · ${document.year}` : ''}</small></span></label>)}</div></div>
              {draftItems.length > 0 && <div className="evaluation-draft-list"><strong>{draftItems.length} pertanyaan siap disimpan</strong>{draftItems.map((item, index) => <div key={`${item.question}-${index}`}><span>{index + 1}. {item.question}</span><button type="button" className="quiet-link" onClick={() => setDraftItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Hapus</button></div>)}</div>}
              <div className="evaluation-form-actions"><button className="button button-secondary" type="button" onClick={addQuestion} disabled={busy}>Tambahkan pertanyaan</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan dataset'} <Icon name="arrow" size={14} /></button></div>
            </form>
          </section>}
          <section className="surface evaluation-runs-card">
            <div className="surface-header"><div><h2>Dataset dan riwayat</h2><p>{datasets.length} dataset · {runs.length} run di workspace</p></div><button className="icon-button" aria-label="Muat ulang evaluasi" onClick={() => void load()}><Icon name="clock" size={15} /></button></div>
            <div className="evaluation-run-controls">
              <label className="form-field"><span className="field-label">Dataset untuk run baru</span><select className="text-input" value={selectedDatasetId} onChange={(event) => setSelectedDatasetId(event.target.value)} disabled={!datasets.length}><option value="">{datasets.length ? 'Pilih dataset' : 'Belum ada dataset'}</option>{datasets.map((dataset) => <option key={dataset._id} value={dataset._id}>{dataset.name} · {dataset.items.length} soal</option>)}</select></label>
              <div className="evaluation-config-grid"><label className="form-field"><span className="field-label">Top K</span><input className="text-input" type="number" min={1} max={20} value={topK} onChange={(event) => setTopK(Number(event.target.value))} /></label><label className="form-field"><span className="field-label">Ambang relevansi</span><input className="text-input" type="number" min={0} max={1} step={0.01} value={minimumRelevanceScore} onChange={(event) => setMinimumRelevanceScore(Number(event.target.value))} /></label><label className="form-field"><span className="field-label">Batas konteks (karakter)</span><input className="text-input" type="number" min={1000} max={24000} step={1000} value={maxContextChars} onChange={(event) => setMaxContextChars(Number(event.target.value))} /></label></div>
              <button className="button button-primary evaluation-run-button" disabled={busy || !selectedDatasetId || !canWrite} onClick={() => void startRun()}>{busy ? 'Memproses…' : 'Jalankan benchmark'} <Icon name="arrow" size={14} /></button>
            </div>
            <div className="evaluation-history-list">{loading && runs.length === 0 ? <div className="loading-state"><span className="spinner" />Memuat evaluasi…</div> : runs.length === 0 ? <div className="empty-mini">Belum ada evaluation run.</div> : runs.map((run) => <button className={`evaluation-history-item${selectedRun?._id === run._id ? ' selected' : ''}`} key={run._id} onClick={() => void openRun(run._id)}><span><strong>{datasets.find((dataset) => dataset._id === run.datasetId)?.name ?? 'Dataset'}</strong><small>{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(run.createdAt))}</small></span><span className="evaluation-history-status"><StatusPill status={run.status} /><small>{run.humanReviewStatus === 'COMPLETE' ? 'Ditinjau' : 'Perlu tinjauan'}</small></span></button>)}</div>
          </section>
        </div>
        <section className="surface evaluation-detail-card">
          {!selectedRun ? <div className="report-editor-empty"><span className="report-editor-empty-icon"><Icon name="evaluation" size={23} /></span><h2>Hasil benchmark</h2><p>Buat dataset dan jalankan evaluasi, atau pilih run terdahulu untuk meninjau konfigurasi, evidence, metrik, dan status tinjauan manusia.</p><div className="editor-step-list"><span><i>01</i> Tambahkan pertanyaan dan referensi</span><span><i>02</i> Jalankan di workspace yang sama</span><span><i>03</i> Verifikasi jawaban dan sitasi</span></div></div> : <>
            <div className="evaluation-detail-header"><div><span className="eyebrow"><i className="eyebrow-dot" />BENCHMARK RUN</span><h2>{datasets.find((dataset) => dataset._id === selectedRun.datasetId)?.name ?? 'Evaluation run'}</h2><div className="report-editor-meta"><StatusPill status={selectedRun.status} /><span>{selectedRun.results.length} pertanyaan</span><span>·</span><span>{selectedRun.llmProvider ?? 'provider'} / {selectedRun.llmModel ?? 'model'}</span></div></div><button className="icon-button" aria-label="Muat ulang run" onClick={() => void openRun(selectedRun._id)}><Icon name="clock" size={15} /></button></div>
            {['QUEUED', 'RUNNING'].includes(selectedRun.status) ? <div className="loading-state"><span className="spinner" />Evaluation sedang memproses pertanyaan satu per satu…</div> : selectedRun.status === 'FAILED' ? <div className="form-error" role="alert">{selectedRun.errorMessage ?? 'Run gagal dijalankan.'}</div> : <>
              <div className="evaluation-metrics-grid">{metricCards(selectedRun.metrics).map((metric) => <div className="evaluation-metric-card" key={metric.key}><span>{metric.label}</span><strong>{formatMetric(metric.value)}</strong><small>{metric.note}</small></div>)}</div>
              {comparisonRun && <div className="evaluation-run-comparison"><div><span>Run terpilih</span><strong>{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(selectedRun.createdAt))}</strong></div><div><span>Run lain terbaru</span><strong>{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(comparisonRun.createdAt))}</strong></div>{metricCards(selectedRun.metrics).filter((metric) => metric.key !== 'faithfulness').map((metric) => { const previous = comparisonRun.metrics?.[metric.key as keyof EvaluationMetrics]; const difference = typeof metric.value === 'number' && typeof previous === 'number' ? metric.value - previous : null; return <div className="evaluation-run-diff" key={metric.key}><span>{metric.label}</span><strong>{formatMetric(previous)}</strong><small>{difference === null ? '—' : `${difference > 0 ? '+' : ''}${Math.round(difference * 100)} pp`}</small></div>; })}</div>}
              <div className="evaluation-config-summary"><div><span>Retrieval</span><strong>Top {String(selectedRun.retrievalConfig.topK ?? selectedRun.configuration.topK ?? 8)} · ambang {String(selectedRun.retrievalConfig.minimumRelevanceScore ?? selectedRun.configuration.minimumRelevanceScore ?? 0.12)}</strong></div><div><span>Model generation</span><strong>{selectedRun.llmProvider} · {selectedRun.llmModel}</strong></div><div><span>Embedding / reranker</span><strong>{selectedRun.embeddingModel} · {selectedRun.reranker}</strong></div><div><span>Versi parser / chunker</span><strong>{selectedRun.parserVersion} · {selectedRun.chunkerVersion}</strong></div><div><span>Token / latency rata-rata</span><strong>{selectedRun.tokenUsage.inputTokens + selectedRun.tokenUsage.outputTokens} token · {selectedRun.latency.averageMs} ms</strong></div></div>
              <div className="evaluation-results-list"><h3>Jawaban per pertanyaan</h3>{selectedRun.results.map((result) => <article className="evaluation-result-item" key={result.itemIndex}><div className="evaluation-question-line"><span>{String(result.itemIndex + 1).padStart(2, '0')}</span><strong>{result.question}</strong><small>{result.latencyMs} ms</small></div>{result.expectedAnswer && <div className="evaluation-answer-block"><span>Jawaban referensi</span><p>{result.expectedAnswer}</p></div>}<div className="evaluation-answer-block actual"><span>Jawaban model</span><p>{result.answer}</p></div><div className="evaluation-result-meta"><span>F1 token {formatMetric(result.metrics.answerTokenF1)}</span><span>Dokumen ditemukan {result.retrievedDocumentIds.length}</span><span>Sitasi {result.citations.length}</span></div>{result.citations.length > 0 && <div className="evaluation-citations">{result.citations.map((citation, index) => <div key={`${citation.documentId}-${citation.page}-${index}`}><strong>{citation.title} · hlm. {citation.page}</strong><small>{citation.snippet}</small></div>)}</div>}</article>)}</div>
              <div className="evaluation-review-section"><div className="evaluation-review-title"><div><h3>Tinjauan manusia</h3><p>Gunakan sampling dan pemeriksaan halaman sumber; skor ini tidak dihitung otomatis.</p></div><StatusPill status={selectedRun.humanReviewStatus} /></div>{selectedRun.humanReviewStatus === 'COMPLETE' ? <div className="evaluation-review-saved"><strong>Catatan reviewer</strong><p>{selectedRun.humanReview?.notes}</p><small>Dukungan jawaban: {String(selectedRun.humanReview?.scores.answerSupport ?? '—')} · Akurasi sitasi: {String(selectedRun.humanReview?.scores.citationAccuracy ?? '—')}</small></div> : canWrite ? <div className="evaluation-review-form"><div className="evaluation-config-grid"><label className="form-field"><span className="field-label">Dukungan jawaban</span><select className="text-input" value={answerSupport} onChange={(event) => setAnswerSupport(event.target.value)}><option value="belum_dinilai">Belum dinilai</option><option value="didukung">Didukung</option><option value="sebagian">Sebagian</option><option value="tidak_didukung">Tidak didukung</option></select></label><label className="form-field"><span className="field-label">Akurasi sitasi</span><select className="text-input" value={citationAccuracy} onChange={(event) => setCitationAccuracy(event.target.value)}><option value="belum_dinilai">Belum dinilai</option><option value="benar">Benar</option><option value="sebagian">Sebagian</option><option value="salah">Salah</option></select></label></div><label className="form-field"><span className="field-label">Catatan reviewer</span><textarea className="textarea-input" required minLength={3} maxLength={3000} value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} placeholder="Catat apakah tiap klaim dan halaman sumber mendukung jawaban…" /></label><button className="button button-primary" disabled={busy || reviewNotes.trim().length < 3} onClick={() => void saveReview()}>{busy ? 'Menyimpan…' : 'Simpan tinjauan manusia'}</button></div> : <div className="empty-mini">Role Viewer tidak dapat menyimpan tinjauan.</div>}</div>
            </>}
          </>}
        </section>
      </div>
    </>
  );
}

const metricCards = (metrics: EvaluationMetrics): Array<{ key: string; label: string; value: number | null; note: string }> => [
  { key: 'answerTokenF1', label: 'F1 token jawaban', value: metrics.answerTokenF1, note: 'Proxy overlap leksikal' },
  { key: 'retrievalPrecision', label: 'Precision dokumen', value: metrics.retrievalPrecision, note: 'Dokumen cocok / ditemukan' },
  { key: 'retrievalRecall', label: 'Recall dokumen', value: metrics.retrievalRecall, note: 'Dokumen cocok / referensi' },
  { key: 'citationPrecision', label: 'Precision sitasi', value: metrics.citationPrecision, note: 'Sitasi cocok / seluruh sitasi' },
  { key: 'faithfulness', label: 'Faithfulness', value: metrics.faithfulness, note: 'Perlu evaluasi manusia' },
];

const formatMetric = (value: number | null | undefined): string => typeof value === 'number' ? `${Math.round(value * 100)}%` : '—';
