import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getAccessToken } from '../lib/supabaseClient';
import type { SemanticSearchResult, Subject } from '../types/denken';

interface SemanticSearchModalProps {
  initialQuery: string;
  initialSubjectId?: string | null;
  subjects: Subject[];
  onClose: () => void;
  onJumpToMaterial: (subjectId: string, chapterId: string, materialId: string) => void;
}

export function SemanticSearchModal({
  initialQuery,
  initialSubjectId = null,
  subjects,
  onClose,
  onJumpToMaterial,
}: SemanticSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [subjectId, setSubjectId] = useState<string>(initialSubjectId || '');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SemanticSearchResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const runSearch = async (searchText: string, filterSubjId: string) => {
    if (searchText.trim().length < 3) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getAccessToken();
      const res = await fetch('/api/search/semantic', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          query: searchText.trim(),
          subjectId: filterSubjId || null,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'A busca semântica vetorial requer o servidor Node.js ativo.'
        );
      }
      const data = (await res.json()) as {
        results?: SemanticSearchResult[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Erro na busca semântica.');
      setResults(data.results || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha na busca vetorial.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim().length >= 3) {
      runSearch(initialQuery, initialSubjectId || '');
    }
  }, [initialQuery, initialSubjectId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A241E]/55 p-4 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCD4C6] bg-[#FFFCF6] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#DCD4C6] pb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#74695D]" />
            <h2 className="font-display text-lg font-bold text-[#2A241E]">
              Pesquisa Semântica (pgvector)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#74695D] hover:bg-[#F3EEE4] hover:text-[#2A241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query, subjectId);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pergunte por conceito ou dúvida..."
              className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] py-2 pl-9 pr-3 text-sm text-[#2A241E] placeholder-[#8E8275] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
            />
          </div>
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-xs text-[#2A241E] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
          >
            <option value="">Todas matérias</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A] disabled:opacity-50"
          >
            {loading ? 'Buscando...' : 'Pesquisar'}
          </button>
        </form>

        <div className="mt-5 space-y-3">
          {errorMsg && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
              {errorMsg}
            </div>
          )}

          {!loading && !errorMsg && results.length === 0 && (
            <p className="py-6 text-center text-xs text-[#74695D]">
              Nenhum trecho indexado correspondeu com alta similaridade. Certifique-se de
              clicar em <strong className="text-[#2A241E]">Indexar</strong> nos materiais
              desejados.
            </p>
          )}

          {results.map((r) => {
            const subj = subjectMap.get(r.subject_id);
            return (
              <div
                key={r.id}
                className="space-y-2 rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#2A241E]">
                    {subj?.name || 'Disciplina'} · {r.material_title}
                  </span>
                  <span className="font-mono font-semibold text-[#74695D] tabular-nums">
                    {Math.round(r.similarity * 100)}% similar
                  </span>
                </div>
                <p className="line-clamp-3 text-xs leading-relaxed text-[#5A5147]">
                  {r.chunk_text}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onJumpToMaterial(r.subject_id, r.chapter_id, r.material_id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#74695D] hover:text-[#2A241E]"
                >
                  Ir para o trecho
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
