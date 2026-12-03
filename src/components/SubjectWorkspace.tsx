import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  HelpCircle,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAccessToken, supabase } from '../lib/supabaseClient';
import type {
  AnnotationCategory,
  Chapter,
  Material,
  MaterialAnnotation,
  Profile,
  Subject,
  UserProgress,
} from '../types/denken';
import { AnnotationStudio } from './AnnotationStudio';
import { MarkdownAnnotatableReader } from './MarkdownAnnotatableReader';
import { MaterialComposerModal } from './MaterialComposerModal';
import { QuizdownPlayer } from './QuizdownPlayer';

interface SubjectWorkspaceProps {
  subject: Subject;
  profile: Profile;
  chapters: Chapter[];
  materials: Material[];
  categories: AnnotationCategory[];
  annotations: MaterialAnnotation[];
  progress: UserProgress[];
  initialChapterId?: string | null;
  initialMaterialId?: string | null;
  onBackToLibrary: () => void;
  onRefreshData: () => Promise<void>;
  onOpenSemanticSearch: (query: string, subjectId: string) => void;
}

type StreamFilter = 'all' | 'text' | 'video' | 'quiz' | 'links';

export function SubjectWorkspace({
  subject,
  profile,
  chapters,
  materials,
  categories,
  annotations,
  progress,
  initialChapterId,
  initialMaterialId,
  onBackToLibrary,
  onRefreshData,
  onOpenSemanticSearch,
}: SubjectWorkspaceProps) {
  const subjectChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subject_id === subject.id)
        .sort((a, b) => a.chapter_order - b.chapter_order),
    [chapters, subject.id]
  );

  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    initialChapterId || subjectChapters[0]?.id || ''
  );
  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    initialMaterialId || ''
  );
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [subjectSearchQuery, setSubjectSearchQuery] = useState('');
  const [workspaceNotice, setWorkspaceNotice] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);
  const [indexingMaterialId, setIndexingMaterialId] = useState<string | null>(null);

  const prevSubjectIdRef = useRef<string>(subject.id);
  const prevInitialChapterRef = useRef<string | null | undefined>(initialChapterId);
  const userSelectedAllChaptersRef = useRef(false);

  useEffect(() => {
    if (prevSubjectIdRef.current !== subject.id) {
      prevSubjectIdRef.current = subject.id;
      prevInitialChapterRef.current = initialChapterId;
      userSelectedAllChaptersRef.current = false;
      setSelectedChapterId(initialChapterId || subjectChapters[0]?.id || '');
      setActiveCategoryFilter(null);
      setStreamFilter('all');
      setWorkspaceNotice(null);
      return;
    }

    if (initialChapterId && initialChapterId !== prevInitialChapterRef.current) {
      prevInitialChapterRef.current = initialChapterId;
      userSelectedAllChaptersRef.current = false;
      setSelectedChapterId(initialChapterId);
      return;
    }

    if (!userSelectedAllChaptersRef.current && !selectedChapterId && subjectChapters[0]) {
      setSelectedChapterId(subjectChapters[0].id);
    }
  }, [subject.id, initialChapterId, subjectChapters, selectedChapterId]);

  const subjectMaterials = useMemo(
    () => materials.filter((m) => m.subject_id === subject.id),
    [materials, subject.id]
  );

  const chapterMaterials = useMemo(() => {
    let list = selectedChapterId
      ? subjectMaterials.filter((m) => m.chapter_id === selectedChapterId)
      : subjectMaterials;

    if (streamFilter === 'text') {
      list = list.filter((m) => m.material_type === 'markdown' || m.material_type === 'pdf');
    } else if (streamFilter === 'video') {
      list = list.filter((m) => m.material_type === 'youtube');
    } else if (streamFilter === 'quiz') {
      list = list.filter((m) => m.material_type === 'quizdown');
    } else if (streamFilter === 'links') {
      list = list.filter(
        (m) => m.material_type === 'h5p_link' || m.material_type === 'external_link'
      );
    }

    if (activeCategoryFilter) {
      const matIdsWithCategory = new Set(
        annotations
          .filter((a) => a.category_id === activeCategoryFilter)
          .map((a) => a.material_id)
      );
      list = list.filter((m) => matIdsWithCategory.has(m.id));
    }

    return list;
  }, [subjectMaterials, selectedChapterId, streamFilter, activeCategoryFilter, annotations]);

  useEffect(() => {
    if (initialMaterialId) {
      setSelectedMaterialId(initialMaterialId);
      return;
    }
    if (chapterMaterials.length === 0) {
      if (selectedMaterialId) setSelectedMaterialId('');
      return;
    }
    if (!chapterMaterials.some((m) => m.id === selectedMaterialId)) {
      setSelectedMaterialId(chapterMaterials[0].id);
    }
  }, [chapterMaterials, initialMaterialId, selectedMaterialId]);

  const activeMaterial = useMemo(
    () => chapterMaterials.find((m) => m.id === selectedMaterialId) || chapterMaterials[0] || null,
    [chapterMaterials, selectedMaterialId]
  );

  const completedIds = useMemo(
    () => new Set(progress.filter((p) => p.completed).map((p) => p.material_id)),
    [progress]
  );

  const subjectProgressPct = useMemo(() => {
    if (subjectMaterials.length === 0) return 0;
    const done = subjectMaterials.filter((m) => completedIds.has(m.id)).length;
    return Math.round((done / subjectMaterials.length) * 100);
  }, [subjectMaterials, completedIds]);

  const materialAnnotations = useMemo(() => {
    if (!activeMaterial) return [];
    return annotations.filter((a) => a.material_id === activeMaterial.id);
  }, [annotations, activeMaterial]);

  const handleToggleMaterialComplete = async (mat: Material) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const isDone = completedIds.has(mat.id);
    if (isDone) {
      const { error } = await supabase
        .from('user_progress')
        .delete()
        .eq('user_id', profile.id)
        .eq('material_id', mat.id);
      if (error) {
        setWorkspaceNotice({ type: 'error', message: error.message });
        return;
      }
    } else {
      const { error: progressError } = await supabase.from('user_progress').upsert(
        {
          user_id: profile.id,
          subject_id: subject.id,
          chapter_id: mat.chapter_id,
          material_id: mat.id,
          completed: true,
        },
        { onConflict: 'user_id,material_id' }
      );
      if (progressError) {
        setWorkspaceNotice({ type: 'error', message: progressError.message });
        return;
      }
      const { error: xpError } = await supabase
        .from('profiles')
        .update({ xp: profile.xp + (mat.xp_reward || 25) })
        .eq('id', profile.id);
      if (xpError) {
        setWorkspaceNotice({ type: 'error', message: xpError.message });
        return;
      }
    }
    await onRefreshData();
  };

  const handleCompleteQuiz = async (score: number, totalQuestions: number) => {
    if (!supabase || !activeMaterial) {
      throw new Error('Sessão do Supabase indisponível para registrar o questionário.');
    }
    setWorkspaceNotice(null);
    const ratio = totalQuestions > 0 ? score / totalQuestions : 0;
    const earnedXp = Math.max(10, Math.round((activeMaterial.xp_reward || 40) * ratio));

    const { error: quizError } = await supabase.from('quiz_attempts').insert({
      user_id: profile.id,
      subject_id: subject.id,
      material_id: activeMaterial.id,
      score,
      total_questions: totalQuestions,
      xp_earned: earnedXp,
    });
    if (quizError) {
      throw new Error(quizError.message);
    }

    if (!completedIds.has(activeMaterial.id)) {
      const { error: progressError } = await supabase.from('user_progress').upsert(
        {
          user_id: profile.id,
          subject_id: subject.id,
          chapter_id: activeMaterial.chapter_id,
          material_id: activeMaterial.id,
          completed: true,
        },
        { onConflict: 'user_id,material_id' }
      );
      if (progressError) {
        throw new Error(progressError.message);
      }
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ xp: profile.xp + earnedXp })
      .eq('id', profile.id);
    if (profileError) {
      throw new Error(profileError.message);
    }

    await onRefreshData();
  };

  const handleSaveAnnotation = async (payload: {
    categoryId: string;
    excerpt: string;
    note: string;
    locationLabel: string;
  }) => {
    if (!supabase || !activeMaterial) return;
    setWorkspaceNotice(null);
    const { error } = await supabase.from('material_annotations').insert({
      user_id: profile.id,
      subject_id: subject.id,
      chapter_id: activeMaterial.chapter_id,
      material_id: activeMaterial.id,
      category_id: payload.categoryId,
      excerpt: payload.excerpt,
      note: payload.note,
      location_label: payload.locationLabel,
    });
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    await onRefreshData();
  };

  const handleCreateCategory = async (cat: {
    name: string;
    meaning: string;
    color_hex: string;
    needs_review: boolean;
  }) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const nextOrder =
      categories.length > 0 ? Math.max(...categories.map((c) => c.sort_order)) + 1 : 1;
    const { error } = await supabase.from('user_annotation_categories').insert({
      user_id: profile.id,
      name: cat.name,
      meaning: cat.meaning,
      color_hex: cat.color_hex,
      needs_review: cat.needs_review,
      sort_order: nextOrder,
    });
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    await onRefreshData();
  };

  const handleUpdateCategory = async (
    id: string,
    patch: Partial<Pick<AnnotationCategory, 'name' | 'meaning' | 'color_hex' | 'needs_review'>>
  ) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const { error } = await supabase
      .from('user_annotation_categories')
      .update(patch)
      .eq('id', id)
      .eq('user_id', profile.id);
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    await onRefreshData();
  };

  const handleDeleteCategory = async (id: string) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const { error } = await supabase
      .from('user_annotation_categories')
      .delete()
      .eq('id', id)
      .eq('user_id', profile.id);
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    if (activeCategoryFilter === id) setActiveCategoryFilter(null);
    await onRefreshData();
  };

  const handleReorderCategory = async (id: string, direction: 'up' | 'down') => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const idx = categories.findIndex((c) => c.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= categories.length) return;

    const current = categories[idx];
    const target = categories[swapIdx];

    const [res1, res2] = await Promise.all([
      supabase
        .from('user_annotation_categories')
        .update({ sort_order: target.sort_order })
        .eq('id', current.id),
      supabase
        .from('user_annotation_categories')
        .update({ sort_order: current.sort_order })
        .eq('id', target.id),
    ]);
    if (res1.error || res2.error) {
      setWorkspaceNotice({
        type: 'error',
        message: res1.error?.message || res2.error?.message || 'Erro ao reordenar categorias.',
      });
      return;
    }
    await onRefreshData();
  };

  const handleToggleResolved = async (id: string, resolved: boolean) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const { error } = await supabase
      .from('material_annotations')
      .update({ resolved })
      .eq('id', id)
      .eq('user_id', profile.id);
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    await onRefreshData();
  };

  const handleDeleteAnnotation = async (id: string) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const { error } = await supabase
      .from('material_annotations')
      .delete()
      .eq('id', id)
      .eq('user_id', profile.id);
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    await onRefreshData();
  };

  const handleAddChapter = async () => {
    if (!supabase || !newChapterTitle.trim()) return;
    setWorkspaceNotice(null);
    const nextOrder =
      subjectChapters.length > 0
        ? Math.max(...subjectChapters.map((c) => c.chapter_order)) + 1
        : 1;
    const { data, error } = await supabase
      .from('chapters')
      .insert({
        subject_id: subject.id,
        title: newChapterTitle.trim(),
        chapter_order: nextOrder,
      })
      .select('id')
      .single();

    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }

    setNewChapterTitle('');
    setAddingChapter(false);
    userSelectedAllChaptersRef.current = false;
    await onRefreshData();
    if (data?.id) setSelectedChapterId(data.id);
  };

  const handleDeleteMaterial = async (mat: Material) => {
    if (!supabase) return;
    setWorkspaceNotice(null);
    const { error } = await supabase.from('materials').delete().eq('id', mat.id);
    if (error) {
      setWorkspaceNotice({ type: 'error', message: error.message });
      return;
    }
    await onRefreshData();
  };

  const handleIndexMaterial = async (mat: Material) => {
    setWorkspaceNotice(null);
    setIndexingMaterialId(mat.id);
    try {
      const token = await getAccessToken();
      const res = await fetch('/api/materials/index', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          materialId: mat.id,
          subjectId: subject.id,
          chapterId: mat.chapter_id,
          title: mat.title,
          contentMarkdown: mat.content_markdown,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setWorkspaceNotice({
          type: 'error',
          message: 'A indexação semântica requer o servidor Node.js ativo.',
        });
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWorkspaceNotice({
          type: 'error',
          message: data.error || 'Falha ao indexar material para busca semântica.',
        });
        return;
      }
      setWorkspaceNotice({
        type: 'success',
        message: `Material indexado com ${data.indexed ?? data.chunksIndexed ?? 0} trechos para busca semântica.`,
      });
    } catch (err) {
      setWorkspaceNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro de conexão ao indexar material.',
      });
    } finally {
      setIndexingMaterialId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="bg-[#FFFCF6] pb-16"
    >
      {/* Subject Header Banner */}
      <div className="border-b border-[#DCD4C6] bg-[#F3EEE4]">
        <div className="mx-auto max-w-[1320px] px-4 py-7 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <button
                type="button"
                onClick={onBackToLibrary}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#74695D] transition-colors hover:text-[#2A241E]"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar à Biblioteca 3D
              </button>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-display text-3xl font-bold text-[#2A241E] sm:text-4xl">
                  {subject.name}
                </h1>
                <span className="text-xs font-medium text-[#74695D]">
                  {subject.area} · {subjectChapters.length} capítulos
                </span>
              </div>
              <p className="text-sm text-[#5A5147]">{subject.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Subject Progress Bar */}
              <div className="w-44 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#74695D]">Progresso</span>
                  <span className="font-mono font-semibold text-[#2A241E] tabular-nums">
                    {subjectProgressPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCD4C6]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${subjectProgressPct}%` }}
                    transition={{ duration: 0.4 }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: subject.cover_color }}
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={subjectChapters.length === 0}
                onClick={() => setComposerOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-[#FFFCF6] shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40"
                style={{ backgroundColor: subject.cover_color }}
              >
                <Plus className="h-4 w-4" />
                Enviar Material
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Workspace Status Banner */}
      {workspaceNotice && (
        <div className="mx-auto mt-5 max-w-[1320px] px-4 sm:px-6">
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              workspaceNotice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <span>{workspaceNotice.message}</span>
            <button
              type="button"
              onClick={() => setWorkspaceNotice(null)}
              className="text-xs font-semibold underline opacity-80 hover:opacity-100"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Main 3-Column Study Workspace */}
      <div className="mx-auto mt-8 grid max-w-[1320px] gap-6 px-4 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Chapters & Topic Rail */}
        <aside className="space-y-4 lg:col-span-3">
          {/* Subject Semantic Quick Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (subjectSearchQuery.trim()) {
                onOpenSemanticSearch(subjectSearchQuery.trim(), subject.id);
              }
            }}
            className="relative"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
            <input
              type="text"
              value={subjectSearchQuery}
              onChange={(e) => setSubjectSearchQuery(e.target.value)}
              placeholder={`Buscar em ${subject.name}...`}
              className="w-full rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] py-2 pl-9 pr-3 text-xs text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:outline-none"
            />
          </form>

          <div className="rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display flex items-center gap-2 text-sm font-semibold text-[#2A241E]">
                <Layers className="h-4 w-4 text-[#74695D]" />
                Capítulos e Tópicos
              </h2>
              {profile.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setAddingChapter((p) => !p)}
                  className="text-xs font-semibold text-[#74695D] hover:text-[#2A241E] hover:underline"
                >
                  + Capítulo
                </button>
              )}
            </div>

            {addingChapter && (
              <div className="mb-3 space-y-2 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-2.5">
                <input
                  type="text"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  placeholder="Título do capítulo..."
                  className="w-full rounded border border-[#BDB3A3] bg-[#FFFCF6] px-2.5 py-1.5 text-xs text-[#2A241E]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingChapter(false)}
                    className="text-xs text-[#74695D]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleAddChapter}
                    className="rounded bg-[#74695D] px-2.5 py-1 text-xs font-semibold text-[#FFFCF6]"
                  >
                    Criar
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  userSelectedAllChaptersRef.current = true;
                  setSelectedChapterId('');
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  selectedChapterId === ''
                    ? 'bg-[#74695D] text-[#FFFCF6]'
                    : 'text-[#2A241E] hover:bg-[#F3EEE4]'
                }`}
              >
                <span>Todos os capítulos</span>
                <span className="font-mono tabular-nums opacity-80">
                  {subjectMaterials.length}
                </span>
              </button>

              {subjectChapters.map((ch) => {
                const chMats = subjectMaterials.filter((m) => m.chapter_id === ch.id);
                const chDone = chMats.filter((m) => completedIds.has(m.id)).length;
                const active = selectedChapterId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      userSelectedAllChaptersRef.current = false;
                      setSelectedChapterId(ch.id);
                    }}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#74695D] bg-[#F3EEE4] text-[#2A241E]'
                        : 'border-transparent text-[#5A5147] hover:bg-[#F3EEE4]/60 hover:text-[#2A241E]'
                    }`}
                  >
                    <p className="text-xs font-semibold leading-snug">{ch.title}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#74695D]">
                      <span>{chMats.length} itens</span>
                      <span className="font-mono tabular-nums">
                        {chDone}/{chMats.length}
                      </span>
                    </div>
                  </button>
                );
              })}

              {subjectChapters.length === 0 && (
                <p className="py-3 text-xs text-[#74695D]">
                  Nenhum capítulo criado nesta disciplina ainda.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Center Column: Materials & Interactive Content Viewer */}
        <section className="space-y-5 lg:col-span-6">
          {/* Segmented Content Type Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'text', label: 'Textos & PDFs' },
                  { id: 'video', label: 'Vídeos' },
                  { id: 'quiz', label: 'Quizdown' },
                  { id: 'links', label: 'H5P & Links' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStreamFilter(tab.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    streamFilter === tab.id
                      ? 'bg-[#74695D] text-[#FFFCF6]'
                      : 'text-[#5A5147] hover:bg-[#DCD4C6]/60 hover:text-[#2A241E]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Material Selector Strip */}
          {chapterMaterials.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {chapterMaterials.map((mat) => {
                const isSelected = activeMaterial?.id === mat.id;
                const isDone = completedIds.has(mat.id);
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => setSelectedMaterialId(mat.id)}
                    className={`flex shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-[#74695D] bg-[#F3EEE4] text-[#2A241E]'
                        : 'border-[#DCD4C6] bg-[#FFFCF6] text-[#5A5147] hover:border-[#BDB3A3]'
                    }`}
                  >
                    {mat.material_type === 'youtube' ? (
                      <Video className="h-3.5 w-3.5 text-red-600" />
                    ) : mat.material_type === 'quizdown' ? (
                      <HelpCircle className="h-3.5 w-3.5 text-amber-600" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-[#74695D]" />
                    )}
                    <span className="max-w-[180px] truncate">{mat.title}</span>
                    {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Material Stage */}
          {activeMaterial ? (
            <div className="space-y-5 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCD4C6] pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#74695D]">
                    <span className="uppercase">{activeMaterial.material_type}</span>
                    <span>·</span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      +{activeMaterial.xp_reward} XP
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#2A241E] sm:text-2xl">
                    {activeMaterial.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleMaterialComplete(activeMaterial)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      completedIds.has(activeMaterial.id)
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-[#DCD4C6] bg-[#F3EEE4] text-[#2A241E] hover:bg-[#DCD4C6]'
                    }`}
                  >
                    {completedIds.has(activeMaterial.id) ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Concluído
                      </>
                    ) : (
                      <>
                        <Circle className="h-4 w-4" />
                        Marcar Concluído
                      </>
                    )}
                  </button>

                  {activeMaterial.content_markdown && (
                    <button
                      type="button"
                      disabled={indexingMaterialId === activeMaterial.id}
                      onClick={() => handleIndexMaterial(activeMaterial)}
                      title="Indexar no pgvector para busca semântica"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs font-medium text-[#5A5147] hover:bg-[#F3EEE4] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#74695D]" />
                      {indexingMaterialId === activeMaterial.id ? 'Indexando...' : 'Indexar'}
                    </button>
                  )}

                  {(profile.role === 'admin' || activeMaterial.author_id === profile.id) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMaterial(activeMaterial)}
                      title="Excluir material"
                      className="rounded-lg border border-[#DCD4C6] p-2 text-[#74695D] hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Render according to material_type */}
              {activeMaterial.material_type === 'youtube' && (
                <div className="space-y-4">
                  {activeMaterial.youtube_video_id ? (
                    <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#DCD4C6] bg-black">
                      <iframe
                        src={`https://www.youtube.com/embed/${activeMaterial.youtube_video_id}`}
                        title={activeMaterial.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full"
                      />
                    </div>
                  ) : null}
                  {activeMaterial.youtube_channel && (
                    <p className="text-xs text-[#74695D]">
                      Canal: <strong className="text-[#2A241E]">{activeMaterial.youtube_channel}</strong>
                      {activeMaterial.youtube_duration ? ` · Duração ${activeMaterial.youtube_duration}` : ''}
                    </p>
                  )}
                  {activeMaterial.content_markdown && (
                    <MarkdownAnnotatableReader
                      material={activeMaterial}
                      categories={categories}
                      annotations={materialAnnotations}
                      activeCategoryFilter={activeCategoryFilter}
                      onSaveAnnotation={handleSaveAnnotation}
                    />
                  )}
                </div>
              )}

              {activeMaterial.material_type === 'quizdown' && (
                <QuizdownPlayer
                  rawMarkdown={activeMaterial.content_markdown}
                  accentColor={subject.cover_color}
                  xpReward={activeMaterial.xp_reward}
                  onCompleteQuiz={handleCompleteQuiz}
                />
              )}

              {(activeMaterial.material_type === 'markdown' ||
                activeMaterial.material_type === 'pdf') && (
                <MarkdownAnnotatableReader
                  material={activeMaterial}
                  categories={categories}
                  annotations={materialAnnotations}
                  activeCategoryFilter={activeCategoryFilter}
                  onSaveAnnotation={handleSaveAnnotation}
                />
              )}

              {(activeMaterial.material_type === 'h5p_link' ||
                activeMaterial.material_type === 'external_link') && (
                <div className="space-y-4 rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-5">
                  <p className="text-sm text-[#2A241E]">
                    Recurso externo vinculado para atividade interativa:
                  </p>
                  {activeMaterial.external_url && (
                    <a
                      href={activeMaterial.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Abrir Atividade H5P / Link Externo
                    </a>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#2A241E]">
                Nenhum material neste capítulo ainda
              </p>
              <p className="mt-2 text-xs text-[#74695D]">
                Envie um PDF, texto em Markdown, vídeo do YouTube ou questionário Quizdown.
              </p>
              {subjectChapters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A]"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar Primeiro Material
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Personal Color Annotation Studio */}
        <div className="lg:col-span-3">
          <AnnotationStudio
            categories={categories}
            annotations={materialAnnotations}
            activeCategoryFilter={activeCategoryFilter}
            onChangeFilter={setActiveCategoryFilter}
            onCreateCategory={handleCreateCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onReorderCategory={handleReorderCategory}
            onToggleResolved={handleToggleResolved}
            onDeleteAnnotation={handleDeleteAnnotation}
          />
        </div>
      </div>

      {composerOpen && (
        <MaterialComposerModal
          subject={subject}
          chapters={subjectChapters}
          defaultChapterId={selectedChapterId || subjectChapters[0]?.id || ''}
          userId={profile.id}
          onClose={() => setComposerOpen(false)}
          onCreated={onRefreshData}
        />
      )}
    </motion.div>
  );
}
