import { BookPlus, CheckCircle2, Database, Server, ShieldAlert } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { getAccessToken, supabase } from '../lib/supabaseClient';
import type { IntegrationStatus, Profile, Subject } from '../types/denken';

interface AdminPanelProps {
  profile: Profile;
  subjects: Subject[];
  onRefreshData: () => Promise<void>;
}

const VIBRANT_BOOK_PRESETS = [
  { name: 'Esmeralda', cover: '#059669', spine: '#047857', accent: '#34D399' },
  { name: 'Cobalto', cover: '#2563EB', spine: '#1D4ED8', accent: '#60A5FA' },
  { name: 'Violeta', cover: '#7C3AED', spine: '#6D28D9', accent: '#A78BFA' },
  { name: 'Magenta', cover: '#DB2777', spine: '#BE185D', accent: '#F472B6' },
  { name: 'Âmbar', cover: '#D97706', spine: '#B45309', accent: '#FBBF24' },
  { name: 'Ciano', cover: '#0891B2', spine: '#0E7490', accent: '#22D3EE' },
  { name: 'Carmesim', cover: '#DC2626', spine: '#B91C1C', accent: '#F87171' },
];

export function AdminPanel({ profile, subjects, onRefreshData }: AdminPanelProps) {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  // Create Subject Form
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [area, setArea] = useState('Ciências da Natureza');
  const [shelfRow, setShelfRow] = useState(1);
  const [presetIdx, setPresetIdx] = useState(1);
  const [iconName, setIconName] = useState('book');
  const [savingSubject, setSavingSubject] = useState(false);
  const [subjectError, setSubjectError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((data: IntegrationStatus) => setStatus(data))
      .catch(() => undefined);
  }, []);

  const handleSeedCurriculum = async () => {
    setSeeding(true);
    setSeedMessage(null);
    try {
      const token = await getAccessToken();
      const res = await fetch('/api/admin/seed-curriculum', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? ((await res.json()) as { message?: string; error?: string })
        : {};

      if (res.ok && contentType.includes('application/json')) {
        setSeedMessage(data.message || 'Capítulos iniciais populados.');
        await onRefreshData();
        return;
      }

      // Fallback via authenticated admin session (RLS allows admin to insert chapters & materials)
      if ((res.status === 503 || !contentType.includes('application/json')) && supabase && profile.role === 'admin') {
        const { data: existing } = await supabase.from('chapters').select('id').limit(1);
        if (existing && existing.length > 0) {
          setSeedMessage('Capítulos já existem no banco de dados.');
          return;
        }

        for (const subj of subjects) {
          const { data: insertedCh, error: chErr } = await supabase
            .from('chapters')
            .insert({
              subject_id: subj.id,
              title: `Capítulo 1: Fundamentos de ${subj.name}`,
              description: subj.subtitle || `Introdução estruturada a ${subj.name}.`,
              chapter_order: 1,
            })
            .select('id')
            .single();

          if (chErr) throw chErr;
          if (insertedCh?.id) {
            await supabase.from('materials').insert([
              {
                subject_id: subj.id,
                chapter_id: insertedCh.id,
                author_id: profile.id,
                title: `Guia de Estudos: ${subj.name}`,
                material_type: 'markdown',
                content_markdown: `# ${subj.name}\n\nEste é o capítulo introdutório de **${subj.name}**.\n\n## Como estudar este material\n- Selecione trechos importantes para marcar com sua legenda de cores.\n- Adicione notas pessoais e acompanhe suas revisões na Central de Revisão.`,
                xp_reward: 30,
              },
              {
                subject_id: subj.id,
                chapter_id: insertedCh.id,
                author_id: profile.id,
                title: `Quizdown Inicial: ${subj.name}`,
                material_type: 'quizdown',
                content_markdown: `### Você concluiu a leitura inicial de ${subj.name}?\n> Dica: Marque seus pontos de dúvida antes de finalizar.\n- [x] Sim, compreendi os conceitos centrais\n- [ ] Preciso revisar os tópicos principais`,
                xp_reward: 50,
              },
            ]);
          }
        }
        setSeedMessage('Capítulos e atividades iniciais criados via sessão Admin.');
        await onRefreshData();
        return;
      }

      throw new Error(data.error || 'Erro ao executar seed.');
    } catch (err) {
      setSeedMessage(err instanceof Error ? err.message : 'Erro no seed inicial.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !name.trim()) return;
    setSavingSubject(true);
    setSubjectError(null);

    try {
      const preset = VIBRANT_BOOK_PRESETS[presetIdx];
      const slug = name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      const { error } = await supabase.from('subjects').insert({
        slug: `${slug}-${Date.now().toString().slice(-4)}`,
        name: name.trim(),
        subtitle: subtitle.trim(),
        area,
        shelf_row: shelfRow,
        cover_color: preset.cover,
        spine_color: preset.spine,
        accent_color: preset.accent,
        icon_name: iconName,
        sort_order: subjects.length + 1,
        created_by: profile.id,
      });

      if (error) throw error;
      setName('');
      setSubtitle('');
      await onRefreshData();
    } catch (err) {
      setSubjectError(err instanceof Error ? err.message : 'Erro ao criar disciplina.');
    } finally {
      setSavingSubject(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] space-y-8 px-4 py-10 sm:px-6">
      <div className="border-b border-[#DCD4C6] pb-6">
        <p className="text-xs font-semibold tracking-wider text-[#74695D]">
          GESTÃO E DIAGNÓSTICO DE INTEGRAÇÕES
        </p>
        <h1 className="font-display mt-2 text-3xl font-bold text-[#2A241E] sm:text-4xl">
          Painel Administrativo
        </h1>
        <p className="mt-2 text-sm text-[#5A5147]">
          Gerencie livros da biblioteca, inicialize capítulos e verifique o estado real das
          tecnologias integradas.
        </p>
      </div>

      {profile.role !== 'admin' && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            Sua conta atual possui papel <strong>student</strong>. O primeiro usuário
            cadastrado no Supabase recebe automaticamente o papel <strong>admin</strong>; você
            pode promover outros usuários diretamente na tabela <code>profiles</code>.
          </p>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Integration Health & H5P Infrastructure Disclosure */}
        <section className="space-y-4 lg:col-span-6">
          <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[#2A241E]">
            <Server className="h-5 w-5 text-[#74695D]" />
            Estado Real das Integrações
          </h2>

          <div className="space-y-3 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 text-xs shadow-xs">
            <div className="flex items-center justify-between border-b border-[#DCD4C6] pb-2.5">
              <span className="font-semibold text-[#2A241E]">Supabase (Auth, Postgres, RLS)</span>
              <span
                className={`font-semibold ${
                  status?.supabase.configured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {status?.supabase.configured ? 'Conectado' : 'Pendente'}
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#DCD4C6] pb-2.5">
              <span className="font-semibold text-[#2A241E]">
                pgvector + Embeddings (Busca Semântica)
              </span>
              <span
                className={`font-semibold ${
                  status?.pgvector.embeddingsConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {status?.pgvector.embeddingsConfigured
                  ? 'Ativo (gemini-embedding-2)'
                  : 'Requer SUPABASE_SERVICE_ROLE_KEY e GEMINI_API_KEY'}
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#DCD4C6] pb-2.5">
              <span className="font-semibold text-[#2A241E]">YouTube Data API v3</span>
              <span
                className={`font-semibold ${
                  status?.youtube.configured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {status?.youtube.configured ? 'Ativa no servidor' : 'Requer YOUTUBE_API_KEY'}
              </span>
            </div>

            <div className="space-y-1 border-b border-[#DCD4C6] pb-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#2A241E]">
                  MarkItDown (Conversão PDF/DOCX/PPTX)
                </span>
                <span className="font-semibold text-emerald-700">
                  {status?.markitdown.microserviceConfigured ||
                  status?.markitdown.pythonPackageInstalled
                    ? 'Python MarkItDown Ativo'
                    : 'Extrator Node.js Nativo Ativo'}
                </span>
              </div>
              <p className="text-[11px] text-[#74695D]">
                Runtime Python detectado: {status?.markitdown.pythonVersion || 'ausente'} · Pacote{' '}
                <code>markitdown</code>:{' '}
                {status?.markitdown.pythonPackageInstalled
                  ? 'instalado'
                  : 'não instalado neste container (use MARKITDOWN_SERVICE_URL ou extrator nativo Node.js ativo)'}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#2A241E]">
                  H5P (Atividades Interativas)
                </span>
                <span
                  className={`font-semibold ${
                    status?.h5p.serverConfigured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {status?.h5p.serverConfigured
                    ? `Conectado (${status.h5p.serverUrl})`
                    : 'Infraestrutura dedicada não configurada'}
                </span>
              </div>
              <p className="text-[11px] text-[#74695D]">
                Requisitos necessários para hospedar/editar H5P completo sem simulação:
              </p>
              <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#5A5147]">
                {(status?.h5p.requirements || []).map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            </div>
          </div>

          {profile.role === 'admin' && (
            <div className="space-y-3 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 shadow-xs">
              <h3 className="font-display flex items-center gap-2 text-sm font-semibold text-[#2A241E]">
                <Database className="h-4 w-4 text-[#74695D]" />
                Seed Curricular Inicial
              </h3>
              <p className="text-xs text-[#5A5147]">
                Popula capítulos iniciais, resumos com fórmulas LaTeX e questionários Quizdown
                para as 7 disciplinas iniciais caso o banco ainda esteja sem capítulos.
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedCurriculum}
                className="inline-flex items-center gap-2 rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {seeding ? 'Populando...' : 'Popular Capítulos e Quizdown Iniciais'}
              </button>
              {seedMessage && (
                <p className="text-xs font-medium text-[#74695D]">{seedMessage}</p>
              )}
            </div>
          )}
        </section>

        {/* Right: Add Subject Book to 3D Shelf */}
        <section className="lg:col-span-6">
          <form
            onSubmit={handleCreateSubject}
            className="space-y-4 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-6 shadow-xs"
          >
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[#2A241E]">
              <BookPlus className="h-5 w-5 text-[#74695D]" />
              Adicionar Novo Livro 3D à Biblioteca
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A5147]">
                  Nome da matéria
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Filosofia"
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] placeholder-[#8E8275] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A5147]">Área</label>
                <input
                  type="text"
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5A5147]">
                Subtítulo na capa
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ética, Epistemologia e Lógica"
                className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] placeholder-[#8E8275] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A5147]">
                  Prateleira
                </label>
                <select
                  value={shelfRow}
                  onChange={(e) => setShelfRow(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                >
                  <option value={1}>Prateleira 01</option>
                  <option value={2}>Prateleira 02</option>
                  <option value={3}>Prateleira 03</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A5147]">
                  Ícone da capa
                </label>
                <select
                  value={iconName}
                  onChange={(e) => setIconName(e.target.value)}
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                >
                  <option value="book">Livro</option>
                  <option value="dna">Biologia (DNA)</option>
                  <option value="sigma">Matemática (Sigma)</option>
                  <option value="atom">Física (Átomo)</option>
                  <option value="flask">Química (Frasco)</option>
                  <option value="landmark">História</option>
                  <option value="globe">Geografia</option>
                  <option value="feather">Português</option>
                  <option value="compass">Compasso</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-[#5A5147]">
                Paleta vibrante da capa e lombada
              </label>
              <div className="flex flex-wrap gap-2">
                {VIBRANT_BOOK_PRESETS.map((p, idx) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setPresetIdx(idx)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold text-white transition-all ${
                      presetIdx === idx
                        ? 'ring-2 ring-[#2A241E] ring-offset-2 ring-offset-[#FFFCF6] border-transparent'
                        : 'border-transparent opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: p.cover }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {subjectError && (
              <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                {subjectError}
              </p>
            )}

            <button
              type="submit"
              disabled={savingSubject || profile.role !== 'admin'}
              className="w-full rounded-lg bg-[#74695D] py-2.5 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A] disabled:opacity-45"
            >
              {savingSubject ? 'Salvando livro...' : 'Publicar Livro na Biblioteca'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
