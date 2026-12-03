import {
  FileUp,
  HelpCircle,
  Link2,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { getAccessToken, supabase } from '../lib/supabaseClient';
import type { Chapter, MaterialType, Subject, YouTubeSearchResult } from '../types/denken';

interface MaterialComposerModalProps {
  subject: Subject;
  chapters: Chapter[];
  defaultChapterId: string;
  userId: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
}

export function MaterialComposerModal({
  subject,
  chapters,
  defaultChapterId,
  userId,
  onClose,
  onCreated,
}: MaterialComposerModalProps) {
  const [materialType, setMaterialType] = useState<MaterialType>('markdown');
  const [chapterId, setChapterId] = useState(defaultChapterId || chapters[0]?.id || '');
  const [title, setTitle] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [xpReward, setXpReward] = useState(30);

  const [extracting, setExtracting] = useState(false);
  const [sourceFilename, setSourceFilename] = useState('');
  const [extractionEngine, setExtractionEngine] = useState('');
  const [uploadedStoragePath, setUploadedStoragePath] = useState('');

  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<YouTubeSearchResult | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setExtracting(true);

    try {
      const token = await getAccessToken();
      const form = new FormData();
      form.append('file', file);

      const res = await fetch('/api/materials/process', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: form,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('A extração automática de arquivos requer o servidor Node.js ativo.');
      }

      const data = (await res.json()) as {
        markdown?: string;
        title?: string;
        engine?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Falha na extração do arquivo.');

      setSourceFilename(file.name);
      setExtractionEngine(data.engine || 'node-native-extractor');
      if (!title) setTitle(data.title || file.name.replace(/\.[^.]+$/, ''));
      setContentMarkdown(data.markdown || '');

      if (supabase) {
        const cleanPath = `${subject.id}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: uploadErr } = await supabase.storage
          .from('study-materials')
          .upload(cleanPath, file, { upsert: false });
        if (!uploadErr) {
          setUploadedStoragePath(cleanPath);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar documento.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSearchYouTube = async () => {
    if (!ytQuery.trim()) return;
    setYtLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(ytQuery.trim())}`);
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('A pesquisa no YouTube requer o servidor Node.js ativo (cole a URL abaixo).');
      }
      const data = (await res.json()) as {
        videos?: YouTubeSearchResult[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Erro ao buscar vídeos no YouTube.');
      setYtResults(data.videos || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro na YouTube Data API.');
    } finally {
      setYtLoading(false);
    }
  };

  const extractYouTubeIdFromUrl = (raw: string): string => {
    try {
      const u = new URL(raw);
      if (u.hostname.includes('youtu.be')) {
        return u.pathname.replace('/', '').split('/')[0] || '';
      }
      if (u.hostname.includes('youtube.com')) {
        return u.searchParams.get('v') || u.pathname.split('/embed/')[1]?.split('/')[0] || '';
      }
    } catch {
      return '';
    }
    return '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      let youtubeVideoId = selectedVideo?.videoId || '';
      let finalExternalUrl = externalUrl.trim();

      if (materialType === 'youtube' && !youtubeVideoId && finalExternalUrl) {
        youtubeVideoId = extractYouTubeIdFromUrl(finalExternalUrl);
        if (!youtubeVideoId) {
          throw new Error('Selecione um vídeo da busca ou informe uma URL válida do YouTube.');
        }
      }

      if (materialType === 'h5p_link') {
        const token = await getAccessToken();
        const valRes = await fetch('/api/h5p/validate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ url: finalExternalUrl }),
        });
        const contentType = valRes.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const valData = (await valRes.json()) as {
            valid?: boolean;
            normalizedUrl?: string;
            error?: string;
          };
          if (!valRes.ok || !valData.valid) {
            throw new Error(valData.error || 'URL H5P inválida.');
          }
          finalExternalUrl = valData.normalizedUrl || finalExternalUrl;
        } else {
          const parsedUrl = new URL(finalExternalUrl);
          if (parsedUrl.protocol !== 'https:') {
            throw new Error('Apenas URLs HTTPS são permitidas para atividades H5P.');
          }
          finalExternalUrl = parsedUrl.toString();
        }
      }

      const finalTitle =
        title.trim() ||
        selectedVideo?.title ||
        sourceFilename ||
        'Novo Material de Estudo';

      const payload = {
        subject_id: subject.id,
        chapter_id: chapterId,
        author_id: userId,
        title: finalTitle,
        material_type: materialType,
        content_markdown:
          materialType === 'youtube' && selectedVideo
            ? selectedVideo.description
            : contentMarkdown,
        external_url:
          materialType === 'youtube'
            ? selectedVideo?.watchUrl || finalExternalUrl
            : finalExternalUrl,
        storage_path: uploadedStoragePath,
        youtube_video_id: youtubeVideoId,
        youtube_channel: selectedVideo?.channelTitle || '',
        youtube_duration: selectedVideo?.duration || '',
        source_filename: sourceFilename,
        extraction_engine: extractionEngine,
        xp_reward: xpReward,
      };

      const { data: inserted, error: insertError } = await supabase
        .from('materials')
        .insert(payload)
        .select('id')
        .single();

      if (insertError) throw insertError;

      if (inserted?.id && payload.content_markdown.trim().length > 20) {
        const token = await getAccessToken();
        fetch('/api/materials/index', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            materialId: inserted.id,
            subjectId: subject.id,
            chapterId,
            title: finalTitle,
            contentMarkdown: payload.content_markdown,
          }),
        }).catch(() => undefined);
      }

      await onCreated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar material.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A241E]/55 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCD4C6] bg-[#FFFCF6] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#DCD4C6] pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#2A241E]">
              Enviar Material para {subject.name}
            </h2>
            <p className="text-xs text-[#74695D]">
              PDFs e documentos são convertidos em texto marcável automaticamente
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[#74695D] hover:bg-[#F3EEE4] hover:text-[#2A241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Type Selector */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(
              [
                { id: 'markdown', label: 'Resumo' },
                { id: 'pdf', label: 'PDF / Doc' },
                { id: 'youtube', label: 'YouTube' },
                { id: 'quizdown', label: 'Quizdown' },
                { id: 'h5p_link', label: 'H5P / Link' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMaterialType(t.id);
                  setErrorMsg(null);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  materialType === t.id
                    ? 'border-[#74695D] bg-[#74695D] text-[#FFFCF6]'
                    : 'border-[#DCD4C6] bg-[#F3EEE4] text-[#5A5147] hover:border-[#BDB3A3]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Chapter & Title */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5A5147]">
                Capítulo
              </label>
              <select
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                required
                className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E]"
              >
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5A5147]">
                Título do material
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Apostila de Termodinâmica"
                className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] placeholder-[#BDB3A3]"
              />
            </div>
          </div>

          {/* PDF / DOCX / PPTX Upload */}
          {materialType === 'pdf' && (
            <div className="space-y-3 rounded-xl border border-dashed border-[#BDB3A3] bg-[#F3EEE4] p-4">
              <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                <FileUp className="h-6 w-6 text-[#74695D]" />
                <span className="text-sm font-semibold text-[#2A241E]">
                  {extracting
                    ? 'Extraindo texto estruturado...'
                    : 'Selecionar PDF, DOCX, PPTX, MD ou TXT'}
                </span>
                <span className="text-xs text-[#74695D]">
                  Máximo 15 MB · Processado para leitura, marcações coloridas e busca semântica
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.pptx,.md,.txt,.html"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {extractionEngine && (
                <p className="text-center text-xs text-emerald-700">
                  Arquivo <strong>{sourceFilename}</strong> extraído com {extractionEngine}
                </p>
              )}
            </div>
          )}

          {/* YouTube Data API v3 Search */}
          {materialType === 'youtube' && (
            <div className="space-y-3 rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
                  <input
                    type="text"
                    value={ytQuery}
                    onChange={(e) => setYtQuery(e.target.value)}
                    placeholder="Buscar videoaula via YouTube Data API v3..."
                    className="w-full rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] py-2 pl-9 pr-3 text-sm text-[#2A241E]"
                  />
                </div>
                <button
                  type="button"
                  disabled={ytLoading}
                  onClick={handleSearchYouTube}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                >
                  <Video className="h-3.5 w-3.5" />
                  {ytLoading ? 'Buscando...' : 'Buscar'}
                </button>
              </div>

              {ytResults.length > 0 && (
                <div className="max-h-52 space-y-2 overflow-y-auto">
                  {ytResults.map((v) => {
                    const isPicked = selectedVideo?.videoId === v.videoId;
                    return (
                      <button
                        key={v.videoId}
                        type="button"
                        onClick={() => {
                          setSelectedVideo(v);
                          if (!title) setTitle(v.title);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors ${
                          isPicked
                            ? 'border-red-500 bg-red-50'
                            : 'border-[#DCD4C6] bg-[#FFFCF6] hover:border-[#BDB3A3]'
                        }`}
                      >
                        {v.thumbnailUrl && (
                          <img
                            src={v.thumbnailUrl}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className="h-14 w-24 shrink-0 rounded object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[#2A241E]">
                            {v.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#74695D]">
                            {v.channelTitle} {v.duration ? `· ${v.duration}` : ''}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-[#74695D]">
                  Ou cole diretamente uma URL do YouTube (youtube.com / youtu.be)
                </label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs text-[#2A241E]"
                />
              </div>
            </div>
          )}

          {/* H5P / External URL */}
          {materialType === 'h5p_link' && (
            <div className="space-y-2 rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-4">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#2A241E]">
                <Link2 className="h-3.5 w-3.5 text-[#74695D]" />
                URL HTTPS da atividade H5P hospedada ou recurso externo
              </label>
              <input
                type="url"
                required
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://seu-servidor-h5p.exemplo.com/h5p/play/123"
                className="w-full rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-sm text-[#2A241E]"
              />
              <p className="text-[11px] text-[#74695D]">
                Atividades H5P completas requerem servidor externo configurado (veja os
                requisitos na aba Admin).
              </p>
            </div>
          )}

          {/* Markdown / Quizdown Content Editor */}
          {(materialType === 'markdown' ||
            materialType === 'pdf' ||
            materialType === 'quizdown') && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[#5A5147]">
                  {materialType === 'quizdown'
                    ? 'Código Quizdown (Markdown de questões)'
                    : 'Conteúdo Markdown (aceita fórmulas LaTeX $...$)'}
                </label>
                {materialType === 'quizdown' && (
                  <button
                    type="button"
                    onClick={() =>
                      setContentMarkdown(
                        '### Qual a alternativa correta sobre este tema?\n> Dica: Revise o resumo do capítulo.\n- [x] Alternativa correta\n- [ ] Alternativa incorreta'
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#74695D] hover:underline"
                  >
                    <HelpCircle className="h-3 w-3" />
                    Inserir modelo Quizdown
                  </button>
                )}
              </div>
              <textarea
                rows={7}
                required={materialType === 'markdown' || materialType === 'quizdown'}
                value={contentMarkdown}
                onChange={(e) => setContentMarkdown(e.target.value)}
                placeholder={
                  materialType === 'quizdown'
                    ? '### Pergunta 1\n- [x] Resposta correta\n- [ ] Resposta incorreta'
                    : '# Título do Resumo\n\nEscreva seu resumo ou envie um arquivo acima...'
                }
                className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-3 font-mono text-xs leading-relaxed text-[#2A241E] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
              />
            </div>
          )}

          {errorMsg && (
            <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between border-t border-[#DCD4C6] pt-4">
            <div className="flex items-center gap-2 text-xs text-[#74695D]">
              <Sparkles className="h-3.5 w-3.5 text-[#74695D]" />
              <span>Recompensa:</span>
              <input
                type="number"
                min={5}
                max={200}
                value={xpReward}
                onChange={(e) => setXpReward(Number(e.target.value) || 25)}
                className="w-16 rounded border border-[#DCD4C6] bg-[#F3EEE4] px-2 py-1 font-mono text-xs text-[#2A241E]"
              />
              <span>XP</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-4 py-2 text-xs font-semibold text-[#5A5147] hover:bg-[#F3EEE4]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || !chapterId}
                className="rounded-lg bg-[#74695D] px-5 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A] disabled:opacity-50"
              >
                {submitting ? 'Publicando...' : 'Publicar Material'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
