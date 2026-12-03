-- ============================================================================
-- Denken+ (Estuda+) — Schema Completo Supabase + pgvector + RLS + Storage
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Extensões necessárias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Tabela de Perfis de Usuários
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT NOT NULL DEFAULT 'Estudante',
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  xp INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Grupos de Estudo e Participantes
CREATE TABLE IF NOT EXISTS public.study_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  invite_code TEXT UNIQUE NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#2563EB',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.study_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'member' CHECK (member_role IN ('owner', 'moderator', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(group_id, user_id)
);

-- 4. Matérias (Livros Digitais 3D), Capítulos e Materiais
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT 'Ciências da Natureza',
  shelf_row INTEGER NOT NULL DEFAULT 1,
  cover_color TEXT NOT NULL DEFAULT '#2563EB',
  spine_color TEXT NOT NULL DEFAULT '#1D4ED8',
  accent_color TEXT NOT NULL DEFAULT '#38BDF8',
  icon_name TEXT NOT NULL DEFAULT 'book',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.chapters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  chapter_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.materials (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.study_groups(id) ON DELETE SET NULL,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  material_type TEXT NOT NULL CHECK (
    material_type IN ('markdown', 'pdf', 'youtube', 'quizdown', 'h5p_link', 'external_link')
  ),
  content_markdown TEXT NOT NULL DEFAULT '',
  external_url TEXT DEFAULT '',
  storage_path TEXT DEFAULT '',
  youtube_video_id TEXT DEFAULT '',
  youtube_channel TEXT DEFAULT '',
  youtube_duration TEXT DEFAULT '',
  source_filename TEXT DEFAULT '',
  extraction_engine TEXT DEFAULT '',
  xp_reward INTEGER NOT NULL DEFAULT 25,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Sistema Individual de Categorias de Cores e Anotações
CREATE TABLE IF NOT EXISTS public.user_annotation_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  meaning TEXT NOT NULL DEFAULT '',
  color_hex TEXT NOT NULL,
  needs_review BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.material_annotations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.user_annotation_categories(id) ON DELETE CASCADE,
  excerpt TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  location_label TEXT DEFAULT '',
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Progresso Individual e Tentativas de Quizdown
CREATE TABLE IF NOT EXISTS public.user_progress (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  completed BOOLEAN NOT NULL DEFAULT TRUE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, material_id)
);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  total_questions INTEGER NOT NULL,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Chunks e Embeddings para Pesquisa Semântica (pgvector)
CREATE TABLE IF NOT EXISTS public.material_chunks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL DEFAULT 0,
  chunk_text TEXT NOT NULL,
  embedding vector(768) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS material_chunks_embedding_idx
  ON public.material_chunks
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 50);

-- Função RPC para busca semântica com pgvector
CREATE OR REPLACE FUNCTION public.match_material_chunks (
  query_embedding vector(768),
  match_threshold float DEFAULT 0.45,
  match_count int DEFAULT 8,
  filter_subject_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  material_id uuid,
  subject_id uuid,
  chapter_id uuid,
  chunk_text text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    mc.id,
    mc.material_id,
    mc.subject_id,
    mc.chapter_id,
    mc.chunk_text,
    1 - (mc.embedding <=> query_embedding) AS similarity
  FROM public.material_chunks mc
  WHERE (filter_subject_id IS NULL OR mc.subject_id = filter_subject_id)
    AND 1 - (mc.embedding <=> query_embedding) > match_threshold
  ORDER BY mc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- 8. Função helper para checar se o usuário é admin
CREATE OR REPLACE FUNCTION public.is_admin(uid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = uid AND role = 'admin'
  );
$$;

-- 9. Trigger para criar perfil e legenda inicial de cores ao cadastrar usuário
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    CASE WHEN (SELECT COUNT(*) FROM public.profiles) = 0 THEN 'admin' ELSE 'student' END
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_annotation_categories (user_id, name, meaning, color_hex, needs_review, sort_order)
  VALUES
    (NEW.id, 'Entendi', 'Conteúdo dominado e compreendido com clareza', '#10B981', FALSE, 1),
    (NEW.id, 'Tenho dúvidas', 'Ponto que exige esclarecimento no grupo ou revisão', '#F59E0B', TRUE, 2),
    (NEW.id, 'Difícil', 'Tópico complexo que demanda prática extra', '#EF4444', TRUE, 3),
    (NEW.id, 'Preciso reestudar', 'Revisar antes da próxima avaliação', '#8B5CF6', TRUE, 4),
    (NEW.id, 'Importante', 'Conceito-chave ou fórmula essencial', '#2563EB', FALSE, 5);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 10. Habilitar Row Level Security (RLS) em todas as tabelas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_annotation_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_chunks ENABLE ROW LEVEL SECURITY;

-- Políticas de Profiles
CREATE POLICY "Perfis visíveis para usuários autenticados"
  ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Usuário atualiza o próprio perfil"
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Admin gerencia perfis"
  ON public.profiles FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

-- Políticas de Grupos
CREATE POLICY "Grupos visíveis para autenticados"
  ON public.study_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "Autenticados criam grupos"
  ON public.study_groups FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Dono ou admin edita grupo"
  ON public.study_groups FOR UPDATE TO authenticated USING (auth.uid() = created_by OR public.is_admin(auth.uid()));

CREATE POLICY "Membros visíveis para autenticados"
  ON public.group_members FOR SELECT TO authenticated USING (true);
CREATE POLICY "Usuário entra em grupo"
  ON public.group_members FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuário sai do grupo"
  ON public.group_members FOR DELETE TO authenticated USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

-- Políticas de Matérias e Capítulos
CREATE POLICY "Matérias visíveis para todos autenticados"
  ON public.subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin gerencia matérias"
  ON public.subjects FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY "Capítulos visíveis para todos autenticados"
  ON public.chapters FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin gerencia capítulos"
  ON public.chapters FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

-- Políticas de Materiais
CREATE POLICY "Materiais visíveis para todos autenticados"
  ON public.materials FOR SELECT TO authenticated USING (is_published = true OR author_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Participantes autenticados enviam materiais"
  ON public.materials FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Autor ou admin edita/remove material"
  ON public.materials FOR UPDATE TO authenticated USING (auth.uid() = author_id OR public.is_admin(auth.uid()));
CREATE POLICY "Autor ou admin deleta material"
  ON public.materials FOR DELETE TO authenticated USING (auth.uid() = author_id OR public.is_admin(auth.uid()));

-- Políticas ESTRITAS de Isolamento Individual para Categorias e Anotações
CREATE POLICY "Categorias visíveis apenas para o dono"
  ON public.user_annotation_categories FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Usuário cria suas próprias categorias"
  ON public.user_annotation_categories FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuário edita suas próprias categorias"
  ON public.user_annotation_categories FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Usuário exclui suas próprias categorias"
  ON public.user_annotation_categories FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Anotações visíveis apenas para o dono"
  ON public.material_annotations FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Usuário cria suas próprias anotações"
  ON public.material_annotations FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuário edita suas próprias anotações"
  ON public.material_annotations FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Usuário exclui suas próprias anotações"
  ON public.material_annotations FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Políticas de Progresso e Quizdown
CREATE POLICY "Progresso individual isolado"
  ON public.user_progress FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Usuário registra progresso"
  ON public.user_progress FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuário remove progresso"
  ON public.user_progress FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Tentativas de quiz visíveis ao próprio usuário ou ranking agregado"
  ON public.quiz_attempts FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE POLICY "Usuário registra tentativa de quiz"
  ON public.quiz_attempts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Chunks semânticos visíveis a autenticados"
  ON public.material_chunks FOR SELECT TO authenticated USING (true);

-- 11. Storage Bucket para PDFs e Materiais
INSERT INTO storage.buckets (id, name, public)
VALUES ('study-materials', 'study-materials', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Autenticados fazem upload de materiais"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'study-materials');

CREATE POLICY "Autenticados baixam materiais do bucket"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'study-materials');

-- 12. Seed Inicial das 7 Disciplinas Vibrantes na Biblioteca 3D
INSERT INTO public.subjects (slug, name, subtitle, area, shelf_row, cover_color, spine_color, accent_color, icon_name, sort_order)
VALUES
  ('biologia', 'Biologia', 'Citologia, Genética e Ecologia', 'Ciências da Natureza', 1, '#059669', '#047857', '#34D399', 'dna', 1),
  ('matematica', 'Matemática', 'Funções, Geometria e Cálculo', 'Exatas e Lógica', 1, '#2563EB', '#1D4ED8', '#60A5FA', 'sigma', 2),
  ('fisica', 'Física', 'Mecânica, Eletromagnetismo e Óptica', 'Ciências da Natureza', 1, '#7C3AED', '#6D28D9', '#A78BFA', 'atom', 3),
  ('quimica', 'Química', 'Ligações, Estequiometria e Orgânica', 'Ciências da Natureza', 1, '#DB2777', '#BE185D', '#F472B6', 'flask', 4),
  ('historia', 'História', 'Brasil, Mundo Contemporâneo e Sociedade', 'Ciências Humanas', 2, '#D97706', '#B45309', '#FBBF24', 'landmark', 5),
  ('geografia', 'Geografia', 'Geopolítica, Clima e Cartografia', 'Ciências Humanas', 2, '#0891B2', '#0E7490', '#22D3EE', 'globe', 6),
  ('portugues', 'Português', 'Linguística, Literatura e Redação', 'Linguagens', 2, '#DC2626', '#B91C1C', '#F87171', 'feather', 7)
ON CONFLICT (slug) DO NOTHING;
