import {
  Atom,
  BookOpen,
  Compass,
  Dna,
  Feather,
  FlaskConical,
  Globe2,
  Landmark,
  Search,
  Sigma,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import type { Material, Subject, UserProgress } from '../types/denken';

interface Bookshelf3DProps {
  subjects: Subject[];
  materials: Material[];
  progress: UserProgress[];
  reviewCount: number;
  onSelectSubject: (subject: Subject) => void;
  onOpenReviewHub: () => void;
  onOpenSemanticSearch: (query: string) => void;
}

function SubjectEmblem({ iconName, className }: { iconName: string; className?: string }) {
  switch (iconName) {
    case 'dna':
      return <Dna className={className} />;
    case 'sigma':
      return <Sigma className={className} />;
    case 'atom':
      return <Atom className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'globe':
      return <Globe2 className={className} />;
    case 'feather':
      return <Feather className={className} />;
    case 'compass':
      return <Compass className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export function Bookshelf3D({
  subjects,
  materials,
  progress,
  reviewCount,
  onSelectSubject,
  onOpenReviewHub,
  onOpenSemanticSearch,
}: Bookshelf3DProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState<string>('Todas');
  const [quickQuery, setQuickQuery] = useState('');

  const areas = useMemo(() => {
    const unique = Array.from(new Set(subjects.map((s) => s.area)));
    return ['Todas', ...unique];
  }, [subjects]);

  const filteredSubjects = useMemo(() => {
    if (areaFilter === 'Todas') return subjects;
    return subjects.filter((s) => s.area === areaFilter);
  }, [subjects, areaFilter]);

  const shelves = useMemo(() => {
    const grouped = new Map<number, Subject[]>();
    for (const subj of filteredSubjects) {
      const row = subj.shelf_row || 1;
      const list = grouped.get(row) || [];
      list.push(subj);
      grouped.set(row, list);
    }
    return Array.from(grouped.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredSubjects]);

  const statsBySubject = useMemo(() => {
    const map = new Map<string, { total: number; done: number; pct: number }>();
    for (const s of subjects) {
      const total = materials.filter((m) => m.subject_id === s.id).length;
      const done = progress.filter((p) => p.subject_id === s.id && p.completed).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      map.set(s.id, { total, done, pct });
    }
    return map;
  }, [subjects, materials, progress]);

  const totalMaterials = materials.length;
  const completedCount = progress.filter((p) => p.completed).length;
  const globalPct =
    totalMaterials > 0 ? Math.round((completedCount / totalMaterials) * 100) : 0;

  const handleBookClick = (subject: Subject) => {
    setSelectedId(subject.id);
    setTimeout(() => {
      onSelectSubject(subject);
      setSelectedId(null);
    }, 220);
  };

  return (
    <div className="space-y-10 bg-[#FFFCF6] pb-16">
      {/* Hero Library Stage (Snow White & Ivory Balance) */}
      <section className="relative overflow-hidden border-b border-[#DCD4C6] bg-[#F3EEE4]">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FFFCF6] via-[#FFFCF6]/85 to-[#F3EEE4]" />

        <div className="relative mx-auto max-w-[1320px] px-4 py-10 sm:px-6 lg:py-12">
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <p className="text-xs font-semibold tracking-wider text-[#74695D]">
                ESTANTE INTERATIVA DE DISCIPLINAS
              </p>
              <h1
                className="font-display text-3xl font-bold leading-tight text-[#2A241E] sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                Escolha um livro para abrir seu ambiente de estudo.
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[#5A5147] sm:text-base">
                Cada disciplina reúne capítulos, PDFs estruturados, videoaulas,
                questionários Quizdown e seu próprio sistema de marcações por cores.
              </p>

              {/* Quick Semantic Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (quickQuery.trim()) onOpenSemanticSearch(quickQuery.trim());
                }}
                className="flex max-w-xl flex-col gap-2 pt-2 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
                  <input
                    type="text"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="Pesquisar conceitos ou dúvidas nos materiais..."
                    className="w-full rounded-lg border border-[#BDB3A3] bg-[#FFFCF6] py-2.5 pl-10 pr-4 text-sm text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#74695D] px-4 py-2.5 text-sm font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A]"
                >
                  <Sparkles className="h-4 w-4" />
                  Busca Semântica
                </button>
              </form>
            </div>

            {/* Clean KPI Summary Strip */}
            <div className="grid grid-cols-3 gap-4 border-t border-[#DCD4C6] pt-6 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <div>
                <p className="text-xs font-medium text-[#74695D]">Disciplinas</p>
                <p className="font-mono mt-1 text-2xl font-bold text-[#2A241E] tabular-nums">
                  {subjects.length}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#74695D]">Progresso Geral</p>
                <p className="font-mono mt-1 text-2xl font-bold text-[#2A241E] tabular-nums">
                  {globalPct}%
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#DCD4C6]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${globalPct}%` }}
                    transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full bg-[#74695D]"
                  />
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[#74695D]">Para Revisar</p>
                <button
                  type="button"
                  onClick={onOpenReviewHub}
                  className="font-mono mt-1 text-left text-2xl font-bold text-[#74695D] tabular-nums transition-colors hover:text-[#2A241E]"
                >
                  {reviewCount}
                </button>
                <p className="mt-1 text-xs text-[#74695D]">trechos marcados</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Area Filter Controls */}
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-1">
            {areas.map((area) => {
              const active = areaFilter === area;
              return (
                <button
                  key={area}
                  type="button"
                  onClick={() => setAreaFilter(area)}
                  className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#74695D] text-[#FFFCF6]'
                      : 'text-[#5A5147] hover:bg-[#DCD4C6]/60 hover:text-[#2A241E]'
                  }`}
                >
                  {area}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[#74695D]">
            Passe o cursor ou toque em um livro para explorar · {totalMaterials} materiais
            disponíveis
          </p>
        </div>
      </div>

      {/* 3D Bookshelf Rows */}
      <div className="mx-auto max-w-[1320px] space-y-14 px-4 sm:px-6">
        {shelves.map(([rowNumber, rowSubjects], shelfIndex) => (
          <section key={rowNumber} className="shelf-stage">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-display text-lg font-semibold text-[#2A241E]">
                Prateleira {String(shelfIndex + 1).padStart(2, '0')}
              </h2>
              <span className="text-xs text-[#74695D]">
                {rowSubjects.map((s) => s.area).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}
              </span>
            </div>

            {/* Horizontal Scroll Shelf on Mobile, Spacious Grid on Desktop */}
            <div className="shelf-scroll flex snap-x snap-mandatory gap-8 overflow-x-auto px-4 pb-8 pt-6 md:grid md:grid-cols-3 md:overflow-visible lg:grid-cols-4">
              {rowSubjects.map((subject, idx) => {
                const stats = statsBySubject.get(subject.id) || { total: 0, done: 0, pct: 0 };
                const isSelected = selectedId === subject.id;

                return (
                  <motion.div
                    key={subject.id}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.35,
                      delay: Math.min(idx * 0.06, 0.3),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="snap-center shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => handleBookClick(subject)}
                      className={`book-3d-wrapper group relative block w-[210px] text-left focus:outline-none sm:w-[228px] md:w-full ${
                        isSelected ? 'book-selected' : ''
                      }`}
                    >
                      {/* Realistic floor shadow below book */}
                      <div
                        className="pointer-events-none absolute -bottom-4 left-4 right-2 h-5 rounded-full opacity-55 blur-md transition-all duration-200 group-hover:opacity-75 group-hover:blur-lg"
                        style={{
                          background: `radial-gradient(ellipse at center, rgba(116,105,93,0.55) 0%, transparent 75%)`,
                        }}
                      />

                      <div className="book-3d h-[300px] w-full sm:h-[316px]">
                        {/* Left 3D Spine (Lombada) */}
                        <div
                          className="book-spine flex flex-col items-center justify-between py-5 shadow-inner"
                          style={{
                            backgroundColor: subject.spine_color,
                            borderRight: '1px solid rgba(0,0,0,0.28)',
                          }}
                        >
                          <span className="h-1.5 w-4 rounded-full bg-white/35" />
                          <span
                            className="font-display text-[11px] font-bold tracking-widest text-white/95 uppercase"
                            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                          >
                            {subject.name}
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-white/80">
                            D+
                          </span>
                        </div>

                        {/* Top Pages Edge */}
                        <div className="book-top-pages" />

                        {/* Right Side Pages Block */}
                        <div className="book-pages" />

                        {/* Front Hardcover (Vibrant subject identity preserved!) */}
                        <div
                          className="book-front flex h-full w-full flex-col justify-between overflow-hidden rounded-r-lg border border-black/15 p-5 shadow-xl"
                          style={{
                            background: `linear-gradient(145deg, ${subject.cover_color} 0%, ${subject.spine_color} 100%)`,
                          }}
                        >
                          {/* Subtle Hardcover Geometric Artwork SVG */}
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 220 300"
                            className="pointer-events-none absolute inset-0 h-full w-full opacity-25 mix-blend-overlay"
                          >
                            <circle cx="190" cy="40" r="85" fill="none" stroke="white" strokeWidth="1.5" />
                            <circle cx="190" cy="40" r="55" fill="none" stroke="white" strokeWidth="1" />
                            <path
                              d="M0 220 Q 110 175 220 240 L 220 300 L 0 300 Z"
                              fill="white"
                              fillOpacity="0.18"
                            />
                          </svg>

                          {/* Spine crease groove on cover */}
                          <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/30 via-white/15 to-transparent" />

                          {/* Book Header: Area & Emblem */}
                          <div className="relative z-10 flex items-start justify-between pl-2">
                            <span className="text-[11px] font-semibold tracking-wide text-white/90">
                              {subject.area}
                            </span>
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 bg-black/20 text-white">
                              <SubjectEmblem iconName={subject.icon_name} className="h-5 w-5" />
                            </div>
                          </div>

                          {/* Book Title & Subtitle */}
                          <div className="relative z-10 space-y-2 pl-2">
                            <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                              {subject.name}
                            </h3>
                            <p className="line-clamp-2 text-xs leading-relaxed text-white/90">
                              {subject.subtitle}
                            </p>
                          </div>

                          {/* Book Footer: Progress Bar */}
                          <div className="relative z-10 space-y-2 border-t border-white/25 pl-2 pt-3">
                            <div className="flex items-center justify-between text-xs font-medium text-white/95">
                              <span>{stats.total} materiais</span>
                              <span className="font-mono tabular-nums">{stats.pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/25">
                              <div
                                className="h-full rounded-full bg-[#FFFCF6] transition-all duration-300"
                                style={{ width: `${stats.pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </button>
                  </motion.div>
                );
              })}
            </div>

            {/* Physical Shelf Ledge */}
            <div className="shelf-ledge relative -mt-2 h-4 w-full rounded-sm border-t border-[#DCD4C6]" />
          </section>
        ))}

        {subjects.length === 0 && (
          <div className="rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-10 text-center">
            <p className="font-display text-lg font-semibold text-[#2A241E]">
              Nenhuma matéria cadastrada ainda
            </p>
            <p className="mt-2 text-sm text-[#74695D]">
              Acesse a aba <strong>Admin</strong> para cadastrar disciplinas ou executar o
              seed curricular inicial.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
