import { ArrowRight, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import type {
  AnnotationCategory,
  Material,
  MaterialAnnotation,
  Subject,
} from '../types/denken';

interface ReviewHubProps {
  subjects: Subject[];
  materials: Material[];
  categories: AnnotationCategory[];
  annotations: MaterialAnnotation[];
  onJumpToMaterial: (subjectId: string, chapterId: string, materialId: string) => void;
  onRefreshData: () => Promise<void>;
}

export function ReviewHub({
  subjects,
  materials,
  categories,
  annotations,
  onJumpToMaterial,
  onRefreshData,
}: ReviewHubProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'resolved' | 'all'>('pending');

  const reviewCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.needs_review).map((c) => c.id)),
    [categories]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const materialMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const reviewItems = useMemo(() => {
    return annotations.filter((ann) => {
      if (!reviewCategoryIds.has(ann.category_id)) return false;
      if (selectedSubjectId !== 'all' && ann.subject_id !== selectedSubjectId) return false;
      if (selectedCategoryId !== 'all' && ann.category_id !== selectedCategoryId) return false;
      if (statusFilter === 'pending' && ann.resolved) return false;
      if (statusFilter === 'resolved' && !ann.resolved) return false;
      return true;
    });
  }, [annotations, reviewCategoryIds, selectedSubjectId, selectedCategoryId, statusFilter]);

  const reviewCategories = categories.filter((c) => c.needs_review);

  const handleToggleResolved = async (ann: MaterialAnnotation) => {
    if (!supabase) return;
    await supabase
      .from('material_annotations')
      .update({ resolved: !ann.resolved })
      .eq('id', ann.id);
    await onRefreshData();
  };

  return (
    <div className="mx-auto max-w-[1320px] space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#DCD4C6] pb-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wider text-[#74695D]">
            CENTRAL DE REVISÃO INTELIGENTE
          </p>
          <h1 className="font-display text-3xl font-bold text-[#2A241E] sm:text-4xl">
            Trechos marcados para revisão
          </h1>
          <p className="max-w-2xl text-sm text-[#5A5147]">
            Reúne automaticamente todas as suas marcações classificadas em categorias de
            revisão (como <strong className="text-[#2A241E]">Difícil</strong>,{' '}
            <strong className="text-[#2A241E]">Tenho dúvidas</strong> ou{' '}
            <strong className="text-[#2A241E]">Preciso reestudar</strong>) entre todas as
            disciplinas.
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-[#74695D]">Itens nesta visão</p>
          <p className="font-mono text-3xl font-bold text-[#74695D] tabular-nums">
            {reviewItems.length}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs font-medium text-[#2A241E] focus:border-[#74695D] focus:outline-none"
          >
            <option value="all">Todas as matérias</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            className="rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs font-medium text-[#2A241E] focus:border-[#74695D] focus:outline-none"
          >
            <option value="all">Todas as categorias de revisão</option>
            {reviewCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-1">
          {(
            [
              { id: 'pending', label: 'Pendentes' },
              { id: 'resolved', label: 'Já revisados' },
              { id: 'all', label: 'Todos' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === st.id
                  ? 'bg-[#74695D] text-[#FFFCF6] shadow-xs'
                  : 'text-[#5A5147] hover:bg-[#DCD4C6]/60 hover:text-[#2A241E]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Review Cards Grid */}
      {reviewItems.length === 0 ? (
        <div className="rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-10 text-center shadow-xs">
          <Sparkles className="mx-auto h-7 w-7 text-[#74695D]" />
          <h2 className="font-display mt-3 text-lg font-semibold text-[#2A241E]">
            Nenhum trecho pendente nesta seleção
          </h2>
          <p className="mt-1 text-xs text-[#5A5147]">
            Ao marcar trechos em qualquer disciplina usando cores sinalizadas para revisão,
            eles aparecerão automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reviewItems.map((ann) => {
            const subj = subjectMap.get(ann.subject_id);
            const mat = materialMap.get(ann.material_id);
            const cat = categoryMap.get(ann.category_id);
            const tagColor = cat?.color_hex || '#74695D';

            return (
              <article
                key={ann.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 shadow-xs transition-colors hover:border-[#BDB3A3]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#2A241E]">
                      {subj?.name || 'Disciplina'} · {mat?.title || 'Material'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#2A241E]">
                      <span
                        className="h-2.5 w-2.5 rounded-sm border border-[#2A241E]/15"
                        style={{ backgroundColor: tagColor }}
                      />
                      {cat?.name}
                    </span>
                  </div>

                  <blockquote
                    className="rounded-lg bg-[#F3EEE4] p-3.5 text-sm italic leading-relaxed text-[#2A241E]"
                    style={{
                      boxShadow: `inset 0 0 0 1px ${tagColor}55`,
                    }}
                  >
                    “{ann.excerpt}”
                  </blockquote>

                  {ann.note && (
                    <p className="text-xs text-[#5A5147]">
                      <strong className="text-[#2A241E]">Sua nota:</strong> {ann.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[#DCD4C6] pt-3">
                  <button
                    type="button"
                    onClick={() => handleToggleResolved(ann)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      ann.resolved
                        ? 'border border-[#DCD4C6] bg-[#F3EEE4] text-[#5A5147] hover:bg-[#DCD4C6]'
                        : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {ann.resolved ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reabrir revisão
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Concluir revisão
                      </>
                    )}
                  </button>

                  {subj && mat && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToMaterial(ann.subject_id, ann.chapter_id, ann.material_id)
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#74695D] hover:text-[#2A241E]"
                    >
                      Abrir no material
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
