import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { AnnotationCategory, MaterialAnnotation } from '../types/denken';

interface AnnotationStudioProps {
  categories: AnnotationCategory[];
  annotations: MaterialAnnotation[];
  activeCategoryFilter: string | null;
  onChangeFilter: (categoryId: string | null) => void;
  onCreateCategory: (cat: {
    name: string;
    meaning: string;
    color_hex: string;
    needs_review: boolean;
  }) => Promise<void>;
  onUpdateCategory: (
    id: string,
    patch: Partial<Pick<AnnotationCategory, 'name' | 'meaning' | 'color_hex' | 'needs_review'>>
  ) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onReorderCategory: (id: string, direction: 'up' | 'down') => Promise<void>;
  onToggleResolved: (id: string, resolved: boolean) => Promise<void>;
  onDeleteAnnotation: (id: string) => Promise<void>;
}

const VIBRANT_SWATCHES = [
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#2563EB',
  '#06B6D4',
  '#EC4899',
  '#84CC16',
];

export function AnnotationStudio({
  categories,
  annotations,
  activeCategoryFilter,
  onChangeFilter,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onReorderCategory,
  onToggleResolved,
  onDeleteAnnotation,
}: AnnotationStudioProps) {
  const [editingLegend, setEditingLegend] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newColor, setNewColor] = useState(VIBRANT_SWATCHES[5]);
  const [newNeedsReview, setNewNeedsReview] = useState(true);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [editColor, setEditColor] = useState('#74695D');
  const [editReview, setEditReview] = useState(false);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const filteredAnnotations = activeCategoryFilter
    ? annotations.filter((a) => a.category_id === activeCategoryFilter)
    : annotations;

  const startEdit = (cat: AnnotationCategory) => {
    setEditingCatId(cat.id);
    setEditName(cat.name);
    setEditMeaning(cat.meaning);
    setEditColor(cat.color_hex);
    setEditReview(cat.needs_review);
  };

  const saveEdit = async () => {
    if (!editingCatId || !editName.trim()) return;
    await onUpdateCategory(editingCatId, {
      name: editName.trim(),
      meaning: editMeaning.trim(),
      color_hex: editColor,
      needs_review: editReview,
    });
    setEditingCatId(null);
  };

  const handleAddCategory = async () => {
    if (!newName.trim()) return;
    await onCreateCategory({
      name: newName.trim(),
      meaning: newMeaning.trim(),
      color_hex: newColor,
      needs_review: newNeedsReview,
    });
    setNewName('');
    setNewMeaning('');
  };

  return (
    <aside className="space-y-6 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCD4C6] pb-3">
        <div>
          <h3 className="font-display flex items-center gap-2 text-base font-semibold text-[#2A241E]">
            <Palette className="h-4 w-4 text-[#74695D]" />
            Sua Legenda de Cores
          </h3>
          <p className="text-xs text-[#74695D]">
            Personalização individual salva na sua conta
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingLegend((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-2.5 py-1.5 text-xs font-semibold text-[#2A241E] hover:bg-[#DCD4C6]"
        >
          <Edit3 className="h-3.5 w-3.5" />
          {editingLegend ? 'Concluir' : 'Personalizar'}
        </button>
      </div>

      {/* Category Filter & Legend List */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => onChangeFilter(null)}
          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            activeCategoryFilter === null
              ? 'bg-[#74695D] text-[#FFFCF6]'
              : 'bg-[#F3EEE4] text-[#2A241E] hover:bg-[#DCD4C6]/60'
          }`}
        >
          <span>Todas as marcações</span>
          <span className="font-mono tabular-nums">{annotations.length}</span>
        </button>

        {categories.map((cat, idx) => {
          const count = annotations.filter((a) => a.category_id === cat.id).length;
          const isFiltered = activeCategoryFilter === cat.id;

          if (editingCatId === cat.id) {
            return (
              <div
                key={cat.id}
                className="space-y-2.5 rounded-lg border border-[#74695D] bg-[#F3EEE4] p-3"
              >
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Nome da categoria"
                  className="w-full rounded border border-[#DCD4C6] bg-[#FFFCF6] px-2.5 py-1.5 text-xs text-[#2A241E]"
                />
                <input
                  type="text"
                  value={editMeaning}
                  onChange={(e) => setEditMeaning(e.target.value)}
                  placeholder="Significado desta cor para você"
                  className="w-full rounded border border-[#DCD4C6] bg-[#FFFCF6] px-2.5 py-1.5 text-xs text-[#2A241E]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {VIBRANT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setEditColor(hex)}
                      aria-label={`Cor ${hex}`}
                      className={`h-6 w-6 rounded-md border-2 ${
                        editColor === hex ? 'border-[#2A241E] scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="h-6 w-8 cursor-pointer rounded bg-transparent"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#2A241E]">
                  <input
                    type="checkbox"
                    checked={editReview}
                    onChange={(e) => setEditReview(e.target.checked)}
                    className="rounded border-[#BDB3A3]"
                  />
                  Enviar automaticamente para Central de Revisão
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCatId(null)}
                    className="rounded px-2.5 py-1 text-xs text-[#74695D] hover:text-[#2A241E]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={saveEdit}
                    className="rounded bg-[#74695D] px-3 py-1 text-xs font-semibold text-[#FFFCF6]"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={cat.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                isFiltered
                  ? 'border-[#74695D] bg-[#F3EEE4]'
                  : 'border-[#DCD4C6] bg-[#FFFCF6] hover:border-[#BDB3A3]'
              }`}
            >
              <button
                type="button"
                onClick={() => onChangeFilter(isFiltered ? null : cat.id)}
                className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
              >
                <span
                  className="mt-1 h-3 w-3 shrink-0 rounded-sm"
                  style={{ backgroundColor: cat.color_hex }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#2A241E]">
                    {cat.name}
                    {cat.needs_review && (
                      <span className="ml-1.5 text-[11px] font-normal text-[#74695D]">
                        · Revisão
                      </span>
                    )}
                  </p>
                  {cat.meaning && (
                    <p className="truncate text-[11px] text-[#74695D]">{cat.meaning}</p>
                  )}
                </div>
              </button>

              {editingLegend ? (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderCategory(cat.id, 'up')}
                    aria-label="Mover para cima"
                    className="rounded p-1 text-[#74695D] hover:bg-[#F3EEE4] hover:text-[#2A241E] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === categories.length - 1}
                    onClick={() => onReorderCategory(cat.id, 'down')}
                    aria-label="Mover para baixo"
                    className="rounded p-1 text-[#74695D] hover:bg-[#F3EEE4] hover:text-[#2A241E] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(cat)}
                    aria-label="Editar categoria"
                    className="rounded p-1 text-[#74695D] hover:bg-[#F3EEE4] hover:text-[#2A241E]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat.id)}
                      aria-label="Excluir categoria"
                      className="rounded p-1 text-[#74695D] hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <span className="font-mono shrink-0 text-xs text-[#74695D] tabular-nums">
                  {count}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Add New Custom Category Form */}
      {editingLegend && (
        <div className="space-y-2.5 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-3">
          <p className="text-xs font-semibold text-[#2A241E]">Nova categoria pessoal</p>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ex: Cai na prova"
            className="w-full rounded border border-[#DCD4C6] bg-[#FFFCF6] px-2.5 py-1.5 text-xs text-[#2A241E] placeholder-[#BDB3A3]"
          />
          <input
            type="text"
            value={newMeaning}
            onChange={(e) => setNewMeaning(e.target.value)}
            placeholder="Significado desta cor"
            className="w-full rounded border border-[#DCD4C6] bg-[#FFFCF6] px-2.5 py-1.5 text-xs text-[#2A241E] placeholder-[#BDB3A3]"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {VIBRANT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewColor(hex)}
                aria-label={`Selecionar cor ${hex}`}
                className={`h-5 w-5 rounded border-2 ${
                  newColor === hex ? 'border-[#2A241E] scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              className="h-5 w-7 cursor-pointer rounded bg-transparent"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#2A241E]">
            <input
              type="checkbox"
              checked={newNeedsReview}
              onChange={(e) => setNewNeedsReview(e.target.checked)}
            />
            Incluir na Central de Revisão
          </label>
          <button
            type="button"
            disabled={!newName.trim()}
            onClick={handleAddCategory}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#74695D] py-1.5 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar à Legenda
          </button>
        </div>
      )}

      {/* Annotations in Current Material */}
      <div className="space-y-3 border-t border-[#DCD4C6] pt-4">
        <h4 className="text-xs font-semibold text-[#5A5147]">
          Suas anotações neste material ({filteredAnnotations.length})
        </h4>

        {filteredAnnotations.length === 0 ? (
          <p className="text-xs leading-relaxed text-[#74695D]">
            Nenhuma anotação nesta categoria ainda. Selecione trechos no material para
            começar.
          </p>
        ) : (
          <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
            {filteredAnnotations.map((ann) => {
              const cat = categoryMap.get(ann.category_id);
              return (
                <div
                  key={ann.id}
                  className="space-y-2 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A241E]">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: cat?.color_hex || '#74695D' }}
                      />
                      {cat?.name || 'Marcação'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleResolved(ann.id, !ann.resolved)}
                        title={ann.resolved ? 'Reabrir revisão' : 'Marcar como revisado'}
                        className={`rounded p-1 transition-colors ${
                          ann.resolved
                            ? 'text-emerald-700 hover:bg-emerald-100'
                            : 'text-[#74695D] hover:bg-[#DCD4C6] hover:text-[#2A241E]'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(ann.id)}
                        title="Excluir anotação"
                        className="rounded p-1 text-[#74695D] hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs italic leading-relaxed text-[#2A241E]">
                    “{ann.excerpt}”
                  </p>
                  {ann.note && (
                    <p className="text-xs text-[#5A5147]">Nota: {ann.note}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
