import { Check, FileText, Highlighter, Sparkles } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '../lib/supabaseClient';
import type { AnnotationCategory, Material, MaterialAnnotation } from '../types/denken';
import { MathText } from './MathText';

interface MarkdownAnnotatableReaderProps {
  material: Material;
  categories: AnnotationCategory[];
  annotations: MaterialAnnotation[];
  activeCategoryFilter: string | null;
  onSaveAnnotation: (payload: {
    categoryId: string;
    excerpt: string;
    note: string;
    locationLabel: string;
  }) => Promise<void>;
}

function highlightTextWithAnnotations(
  text: string,
  annotations: MaterialAnnotation[],
  categoryMap: Map<string, AnnotationCategory>
): ReactNode {
  if (!text || annotations.length === 0) {
    return <MathText text={text} />;
  }

  for (const ann of annotations) {
    const snippet = ann.excerpt.trim();
    if (snippet.length < 4) continue;
    const idx = text.toLowerCase().indexOf(snippet.toLowerCase());
    if (idx !== -1) {
      const cat = categoryMap.get(ann.category_id);
      const color = cat?.color_hex || '#74695D';
      const before = text.slice(0, idx);
      const matched = text.slice(idx, idx + snippet.length);
      const after = text.slice(idx + snippet.length);

      return (
        <>
          {before && highlightTextWithAnnotations(before, annotations, categoryMap)}
          <mark
            title={`${cat?.name || 'Marcação'}${ann.note ? ` — ${ann.note}` : ''}`}
            className="rounded px-1 py-0.5 text-[#2A241E] transition-colors"
            style={{
              backgroundColor: `${color}30`,
              boxShadow: `inset 0 -2px 0 ${color}`,
            }}
          >
            <MathText text={matched} />
          </mark>
          {after && highlightTextWithAnnotations(after, annotations, categoryMap)}
        </>
      );
    }
  }

  return <MathText text={text} />;
}

export function MarkdownAnnotatableReader({
  material,
  categories,
  annotations,
  activeCategoryFilter,
  onSaveAnnotation,
}: MarkdownAnnotatableReaderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedExcerpt, setSelectedExcerpt] = useState('');
  const [chosenCategoryId, setChosenCategoryId] = useState<string>('');
  const [noteInput, setNoteInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [pdfSignedUrl, setPdfSignedUrl] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);

  useEffect(() => {
    if (!chosenCategoryId && categories.length > 0) {
      setChosenCategoryId(categories[0].id);
    }
  }, [categories, chosenCategoryId]);

  useEffect(() => {
    setPdfSignedUrl(null);
    if (material.material_type === 'pdf' && material.storage_path && supabase) {
      supabase.storage
        .from('study-materials')
        .createSignedUrl(material.storage_path, 3600)
        .then(({ data }) => {
          if (data?.signedUrl) setPdfSignedUrl(data.signedUrl);
        })
        .catch(() => undefined);
    }
  }, [material.id, material.material_type, material.storage_path]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, AnnotationCategory>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const visibleAnnotations = useMemo(() => {
    if (!activeCategoryFilter) return annotations;
    return annotations.filter((a) => a.category_id === activeCategoryFilter);
  }, [annotations, activeCategoryFilter]);

  const captureSelection = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    const text = selection.toString().trim();
    if (text.length >= 4 && containerRef.current?.contains(selection.anchorNode)) {
      setSelectedExcerpt(text.slice(0, 400));
      setManualMode(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!selectedExcerpt.trim() || !chosenCategoryId) return;
    setSaving(true);
    try {
      await onSaveAnnotation({
        categoryId: chosenCategoryId,
        excerpt: selectedExcerpt.trim(),
        note: noteInput.trim(),
        locationLabel: material.source_filename || material.title,
      });
      setSelectedExcerpt('');
      setNoteInput('');
      setManualMode(false);
      setSavedFeedback(true);
      window.getSelection()?.removeAllRanges();
      setTimeout(() => setSavedFeedback(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  const renderAnnotatedChildren = (children: ReactNode): ReactNode => {
    if (typeof children === 'string') {
      return highlightTextWithAnnotations(children, visibleAnnotations, categoryMap);
    }
    if (Array.isArray(children)) {
      return children.map((child, idx) => (
        <Fragment key={idx}>{renderAnnotatedChildren(child)}</Fragment>
      ));
    }
    return children;
  };

  return (
    <div className="space-y-5">
      {/* Document Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD4C6] pb-4">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#74695D]">
          {material.source_filename && (
            <span className="inline-flex items-center gap-1.5 text-[#2A241E]">
              <FileText className="h-4 w-4 text-[#74695D]" />
              {material.source_filename}
            </span>
          )}
          {material.extraction_engine && (
            <span>· Extraído via {material.extraction_engine}</span>
          )}
          {visibleAnnotations.length > 0 && (
            <span>· {visibleAnnotations.length} marcações visíveis</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pdfSignedUrl && (
            <a
              href={pdfSignedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-1.5 text-xs font-semibold text-[#2A241E] transition-colors hover:bg-[#DCD4C6]"
            >
              Abrir PDF Original
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setManualMode((prev) => !prev);
              if (!selectedExcerpt) setSelectedExcerpt('');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#74695D] px-3 py-1.5 text-xs font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A]"
          >
            <Highlighter className="h-3.5 w-3.5" />
            Marcar Trecho
          </button>
        </div>
      </div>

      {/* Save Toast Feedback */}
      {savedFeedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <Check className="h-4 w-4" />
          Anotação salva na sua legenda pessoal e sincronizada com a Central de Revisão.
        </div>
      )}

      {/* Selection / Touch Excerpt Annotation Bar */}
      {(selectedExcerpt || manualMode) && (
        <div className="space-y-3 rounded-xl border border-[#BDB3A3] bg-[#F3EEE4] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A241E]">
              <Sparkles className="h-3.5 w-3.5 text-[#74695D]" />
              Classificar trecho com suas cores
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedExcerpt('');
                setManualMode(false);
              }}
              className="text-xs text-[#74695D] hover:text-[#2A241E]"
            >
              Cancelar
            </button>
          </div>

          {manualMode ? (
            <textarea
              rows={2}
              value={selectedExcerpt}
              onChange={(e) => setSelectedExcerpt(e.target.value)}
              placeholder="Cole ou digite o trecho do material que deseja classificar..."
              className="w-full rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-sm text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:outline-none"
            />
          ) : (
            <blockquote className="rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs italic leading-relaxed text-[#2A241E]">
              “{selectedExcerpt}”
            </blockquote>
          )}

          {/* Color Category Buttons */}
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const active = chosenCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setChosenCategoryId(cat.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 ${
                    active
                      ? 'border-[#2A241E] text-white shadow-sm'
                      : 'border-[#DCD4C6] bg-[#FFFCF6] text-[#2A241E] hover:border-[#BDB3A3]'
                  }`}
                  style={active ? { backgroundColor: cat.color_hex } : undefined}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: active ? '#ffffff' : cat.color_hex }}
                  />
                  {cat.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Adicionar observação ou dúvida pessoal (opcional)..."
              className="flex-1 rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:outline-none"
            />
            <button
              type="button"
              disabled={saving || !selectedExcerpt.trim() || !chosenCategoryId}
              onClick={handleConfirmSave}
              className="shrink-0 rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A] disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar Marcação'}
            </button>
          </div>
        </div>
      )}

      {/* Readable & Selectable Markdown Content */}
      <div
        ref={containerRef}
        onMouseUp={captureSelection}
        onTouchEnd={captureSelection}
        className="max-w-[72ch] space-y-4 text-[15px] leading-[1.75] text-[#3A322A] sm:text-base"
      >
        <p className="text-xs text-[#74695D]">
          Dica: selecione qualquer frase no texto abaixo (ou toque em Marcar Trecho) para
          aplicar sua legenda de cores.
        </p>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => (
              <h2 className="font-display pt-2 text-2xl font-bold text-[#2A241E]">
                {renderAnnotatedChildren(children)}
              </h2>
            ),
            h2: ({ children }) => (
              <h3 className="font-display pt-4 text-xl font-semibold text-[#2A241E]">
                {renderAnnotatedChildren(children)}
              </h3>
            ),
            h3: ({ children }) => (
              <h4 className="font-display pt-2 text-lg font-semibold text-[#2A241E]">
                {renderAnnotatedChildren(children)}
              </h4>
            ),
            p: ({ children }) => (
              <p className="text-[#3A322A]">{renderAnnotatedChildren(children)}</p>
            ),
            ul: ({ children }) => (
              <ul className="list-disc space-y-2 pl-6 text-[#3A322A]">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="list-decimal space-y-2 pl-6 text-[#3A322A]">{children}</ol>
            ),
            li: ({ children }) => (
              <li className="leading-relaxed">{renderAnnotatedChildren(children)}</li>
            ),
            strong: ({ children }) => (
              <strong className="font-semibold text-[#2A241E]">
                {renderAnnotatedChildren(children)}
              </strong>
            ),
            code: ({ children }) => (
              <code className="rounded bg-[#F3EEE4] px-1.5 py-0.5 font-mono text-xs text-[#2A241E]">
                {children}
              </code>
            ),
            blockquote: ({ children }) => (
              <blockquote className="rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-4 py-3 text-[#5A5147]">
                {children}
              </blockquote>
            ),
          }}
        >
          {material.content_markdown || 'Material sem conteúdo textual.'}
        </ReactMarkdown>
      </div>
    </div>
  );
}
