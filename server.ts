import 'dotenv/config';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { extractDocumentToMarkdown } from './server/documentExtractor.ts';
import {
  getSupabaseAdmin,
  getSupabaseConfigStatus,
  verifySupabaseBearerToken,
} from './server/supabaseAdmin.ts';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 3000);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatIsoDuration(iso: string): string {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return '';
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(mins)}:${pad(secs)}`;
  return `${mins}:${pad(secs)}`;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local')
  ) {
    return true;
  }
  const parts = lower.split('.').map(Number);
  if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
    if (parts[0] === 10) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  return false;
}

function chunkMarkdownText(text: string, maxChars = 750, overlap = 120): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length) {
    let end = Math.min(cursor + maxChars, clean.length);
    if (end < clean.length) {
      const breakIdx = clean.lastIndexOf('\n', end);
      if (breakIdx > cursor + 250) end = breakIdx;
    }
    const piece = clean.slice(cursor, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    cursor = Math.max(end - overlap, cursor + 1);
  }
  return chunks;
}

async function detectPythonMarkItDown(): Promise<{ pythonVersion: string | null; markitdownInstalled: boolean }> {
  try {
    const { stdout } = await execFileAsync('python3', ['--version'], { timeout: 3000 });
    const pythonVersion = stdout.trim();
    try {
      await execFileAsync('python3', ['-c', 'import markitdown'], { timeout: 3000 });
      return { pythonVersion, markitdownInstalled: true };
    } catch {
      return { pythonVersion, markitdownInstalled: false };
    }
  } catch {
    return { pythonVersion: null, markitdownInstalled: false };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // 1. Diagnóstico real das integrações e requisitos
  app.get('/api/integrations/status', async (_req, res) => {
    const supabaseStatus = getSupabaseConfigStatus();
    const pythonStatus = await detectPythonMarkItDown();
    const geminiClient = getGeminiClient();

    res.json({
      supabase: {
        configured: supabaseStatus.configured,
        hasServiceRole: supabaseStatus.hasServiceRole,
      },
      youtube: {
        configured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      },
      markitdown: {
        microserviceConfigured: Boolean(process.env.MARKITDOWN_SERVICE_URL?.trim()),
        pythonVersion: pythonStatus.pythonVersion,
        pythonPackageInstalled: pythonStatus.markitdownInstalled,
        nodeFallbackActive: true,
      },
      pgvector: {
        embeddingsConfigured: Boolean(geminiClient && supabaseStatus.hasServiceRole),
        hasGeminiKey: Boolean(geminiClient),
        hasSupabaseAdmin: supabaseStatus.hasServiceRole,
      },
      h5p: {
        serverConfigured: Boolean(process.env.H5P_SERVER_URL?.trim()),
        serverUrl: process.env.H5P_SERVER_URL?.trim() || null,
        requirements: [
          '@lumieducation/h5p-server e @lumieducation/h5p-express em servidor Node.js dedicado',
          'Download dos assets oficiais do H5P Core & Editor (H5P Hub)',
          'Armazenamento persistente de pacotes .h5p (S3 ou volume + MongoDB)',
          'Redis para locks de concorrência durante instalação de bibliotecas',
        ],
      },
    });
  });

  // 2. Expor schema SQL pronto para configuração no Supabase
  app.get('/api/supabase/schema-sql', async (_req, res) => {
    try {
      const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
      const sql = await fs.readFile(schemaPath, 'utf8');
      res.type('text/plain').send(sql);
    } catch {
      res.status(404).json({ error: 'Arquivo supabase/schema.sql não encontrado.' });
    }
  });

  // 2b. Cadastro imediato sem confirmação de e-mail (quando SUPABASE_SERVICE_ROLE_KEY estiver configurada)
  app.post('/api/auth/instant-signup', async (req, res) => {
    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      res.status(503).json({
        code: 'NO_SERVICE_ROLE',
        error: 'SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';

    if (!email || !email.includes('@') || password.length < 6) {
      res.status(400).json({ error: 'Informe um e-mail válido e senha com pelo menos 6 caracteres.' });
      return;
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName || email.split('@')[0],
      },
    });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ created: true, userId: data.user?.id });
  });

  // 2c. Classificação real exclusiva por grupo (combina group_members, profiles, user_progress e quiz_attempts)
  app.get('/api/groups/:groupId/ranking', async (req, res) => {
    const user = await verifySupabaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária para consultar o ranking do grupo.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      res.status(503).json({
        code: 'NO_SERVICE_ROLE',
        error: 'SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.',
      });
      return;
    }

    const groupId = typeof req.params.groupId === 'string' ? req.params.groupId.trim() : '';
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(groupId)) {
      res.status(400).json({ error: 'Identificador de grupo inválido.' });
      return;
    }

    try {
      const [groupRes, membersRes, materialsRes] = await Promise.all([
        supabaseAdmin.from('study_groups').select('id').eq('id', groupId).maybeSingle(),
        supabaseAdmin
          .from('group_members')
          .select('user_id, member_role, joined_at')
          .eq('group_id', groupId),
        supabaseAdmin.from('materials').select('id, xp_reward').eq('is_published', true),
      ]);

      if (groupRes.error) {
        res.status(500).json({ error: groupRes.error.message });
        return;
      }
      if (!groupRes.data) {
        res.status(404).json({ error: 'Grupo não encontrado.' });
        return;
      }
      if (membersRes.error) {
        res.status(500).json({ error: membersRes.error.message });
        return;
      }
      if (materialsRes.error) {
        res.status(500).json({ error: materialsRes.error.message });
        return;
      }

      const members = membersRes.data || [];
      const publishedMaterials = materialsRes.data || [];
      const totalMaterials = publishedMaterials.length;
      const totalCurriculumXp = publishedMaterials.reduce(
        (sum, mat) => sum + (Number(mat.xp_reward) || 25),
        0
      );

      if (members.length === 0) {
        res.json({
          groupId,
          totalMaterials,
          totalCurriculumXp,
          entries: [],
        });
        return;
      }

      const memberIds = members.map((m) => m.user_id);
      const publishedMaterialIds = new Set(publishedMaterials.map((m) => m.id));

      const [profilesRes, progressRes, quizzesRes] = await Promise.all([
        supabaseAdmin
          .from('profiles')
          .select('id, email, full_name, avatar_url, role, xp, streak_days, created_at')
          .in('id', memberIds),
        supabaseAdmin
          .from('user_progress')
          .select('user_id, material_id, completed')
          .in('user_id', memberIds)
          .eq('completed', true),
        supabaseAdmin
          .from('quiz_attempts')
          .select('user_id, material_id')
          .in('user_id', memberIds),
      ]);

      if (profilesRes.error) {
        res.status(500).json({ error: profilesRes.error.message });
        return;
      }
      if (progressRes.error) {
        res.status(500).json({ error: progressRes.error.message });
        return;
      }
      if (quizzesRes.error) {
        res.status(500).json({ error: quizzesRes.error.message });
        return;
      }

      const profileById = new Map((profilesRes.data || []).map((p) => [p.id, p]));
      const completedByUser = new Map<string, Set<string>>();
      for (const row of progressRes.data || []) {
        if (publishedMaterialIds.size === 0 || publishedMaterialIds.has(row.material_id)) {
          const set = completedByUser.get(row.user_id) || new Set<string>();
          set.add(row.material_id);
          completedByUser.set(row.user_id, set);
        }
      }

      const quizzesByUser = new Map<string, Set<string>>();
      for (const row of quizzesRes.data || []) {
        const set = quizzesByUser.get(row.user_id) || new Set<string>();
        set.add(row.material_id);
        quizzesByUser.set(row.user_id, set);
      }

      const entries = members
        .map((m) => {
          const prof = profileById.get(m.user_id);
          if (!prof) return null;
          const completedMaterials = completedByUser.get(m.user_id)?.size ?? 0;
          const quizzesCompleted = quizzesByUser.get(m.user_id)?.size ?? 0;
          const progressPct =
            totalMaterials > 0
              ? Math.min(100, Math.round((completedMaterials / totalMaterials) * 100))
              : totalCurriculumXp > 0
                ? Math.min(100, Math.round(((prof.xp || 0) / totalCurriculumXp) * 100))
                : 0;

          return {
            userId: prof.id,
            fullName: prof.full_name || 'Estudante',
            avatarUrl: prof.avatar_url || null,
            memberRole: m.member_role as 'owner' | 'moderator' | 'member',
            joinedAt: m.joined_at,
            xp: prof.xp || 0,
            streakDays: prof.streak_days || 1,
            completedMaterials,
            totalMaterials,
            quizzesCompleted,
            progressPct,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => {
          if (b.xp !== a.xp) return b.xp - a.xp;
          if (b.completedMaterials !== a.completedMaterials) {
            return b.completedMaterials - a.completedMaterials;
          }
          if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
          return a.fullName.localeCompare(b.fullName, 'pt-BR');
        });

      res.json({
        groupId,
        totalMaterials,
        totalCurriculumXp,
        entries,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao calcular ranking do grupo.';
      res.status(500).json({ error: message });
    }
  });

  // 3. Processamento de Documentos (MarkItDown + Extrator Node PDF/DOCX/PPTX)
  app.post('/api/materials/process', upload.single('file'), async (req, res) => {
    const supabaseStatus = getSupabaseConfigStatus();
    if (supabaseStatus.configured) {
      const user = await verifySupabaseBearerToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'Autenticação Supabase necessária para processar documentos.' });
        return;
      }
    }

    if (!req.file) {
      res.status(400).json({ error: 'Nenhum arquivo foi enviado.' });
      return;
    }

    try {
      const extracted = await extractDocumentToMarkdown(req.file.buffer, req.file.originalname);
      res.json(extracted);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao processar documento.';
      res.status(400).json({ error: message });
    }
  });

  // 4. YouTube Data API v3 (Proxy oficial no servidor)
  app.get('/api/youtube/search', async (req, res) => {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        code: 'MISSING_YOUTUBE_KEY',
        error: 'YOUTUBE_API_KEY não está configurada nos Secrets do servidor.',
      });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length < 2) {
      res.status(400).json({ error: 'Informe um termo de busca com pelo menos 2 caracteres.' });
      return;
    }

    try {
      const searchParams = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        maxResults: '8',
        relevanceLanguage: 'pt',
        safeSearch: 'strict',
        q,
        key: apiKey,
      });

      const searchRes = await fetch(
        `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`
      );
      if (!searchRes.ok) {
        const errPayload = await searchRes.text();
        res.status(searchRes.status).json({
          error: 'Erro na consulta à YouTube Data API v3.',
          details: errPayload.slice(0, 300),
        });
        return;
      }

      const searchData = (await searchRes.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            description?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
          };
        }>;
      };

      const videoIds = (searchData.items || [])
        .map((item) => item.id?.videoId)
        .filter((id): id is string => Boolean(id));

      const durationsMap = new Map<string, string>();
      if (videoIds.length > 0) {
        const detailsParams = new URLSearchParams({
          part: 'contentDetails',
          id: videoIds.join(','),
          key: apiKey,
        });
        const detailsRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?${detailsParams.toString()}`
        );
        if (detailsRes.ok) {
          const detailsData = (await detailsRes.json()) as {
            items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
          };
          for (const d of detailsData.items || []) {
            if (d.id && d.contentDetails?.duration) {
              durationsMap.set(d.id, formatIsoDuration(d.contentDetails.duration));
            }
          }
        }
      }

      const videos = (searchData.items || [])
        .filter((item) => item.id?.videoId)
        .map((item) => {
          const videoId = item.id!.videoId!;
          return {
            videoId,
            title: item.snippet?.title || 'Vídeo educacional',
            description: item.snippet?.description || '',
            channelTitle: item.snippet?.channelTitle || '',
            publishedAt: item.snippet?.publishedAt || '',
            thumbnailUrl:
              item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '',
            duration: durationsMap.get(videoId) || '',
            embedUrl: `https://www.youtube.com/embed/${videoId}`,
            watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
          };
        });

      res.json({ videos });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao consultar YouTube.';
      res.status(500).json({ error: message });
    }
  });

  // 5. Validação segura de URLs H5P / Externas
  app.post('/api/h5p/validate', async (req, res) => {
    const user = await verifySupabaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') {
        res.status(400).json({ error: 'Apenas URLs HTTPS são permitidas para atividades H5P.' });
        return;
      }
      if (isBlockedPrivateHost(parsed.hostname)) {
        res.status(400).json({ error: 'Host inválido ou privado não permitido.' });
        return;
      }
      res.json({
        valid: true,
        normalizedUrl: parsed.toString(),
        configuredServer: process.env.H5P_SERVER_URL?.trim() || null,
      });
    } catch {
      res.status(400).json({ error: 'URL inválida.' });
    }
  });

  // 6. Indexação Vetorial pgvector no Supabase (Embeddings Gemini)
  app.post('/api/materials/index', async (req, res) => {
    const user = await verifySupabaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária para indexação semântica.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdmin();
    const gemini = getGeminiClient();

    if (!supabaseAdmin) {
      res.status(503).json({
        code: 'MISSING_SUPABASE_SERVICE_ROLE',
        error: 'SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.',
      });
      return;
    }

    if (!gemini) {
      res.status(503).json({
        code: 'MISSING_GEMINI_KEY',
        error: 'GEMINI_API_KEY não configurada para geração de embeddings.',
      });
      return;
    }

    const { materialId, subjectId, chapterId, title, contentMarkdown } = req.body as {
      materialId?: string;
      subjectId?: string;
      chapterId?: string;
      title?: string;
      contentMarkdown?: string;
    };

    if (!materialId || !subjectId || !chapterId || !contentMarkdown) {
      res.status(400).json({ error: 'Dados incompletos para indexação vetorial.' });
      return;
    }

    try {
      const chunks = chunkMarkdownText(`${title ? `# ${title}\n\n` : ''}${contentMarkdown}`);
      if (chunks.length === 0) {
        res.json({ indexed: 0 });
        return;
      }

      const embedResponse = await gemini.models.embedContent({
        model: 'gemini-embedding-2',
        contents: chunks,
        config: {
          outputDimensionality: 768,
        },
      });

      const embeddings = embedResponse.embeddings || [];
      if (embeddings.length !== chunks.length) {
        res.status(500).json({ error: 'Falha ao gerar vetores para todos os trechos.' });
        return;
      }

      await supabaseAdmin.from('material_chunks').delete().eq('material_id', materialId);

      const rows = chunks.map((chunkText, idx) => ({
        material_id: materialId,
        subject_id: subjectId,
        chapter_id: chapterId,
        chunk_index: idx,
        chunk_text: chunkText,
        embedding: JSON.stringify(embeddings[idx].values),
      }));

      const { error: insertError } = await supabaseAdmin.from('material_chunks').insert(rows);
      if (insertError) {
        res.status(500).json({ error: insertError.message });
        return;
      }

      res.json({ indexed: rows.length });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro na indexação vetorial.';
      res.status(500).json({ error: message });
    }
  });

  // 7. Pesquisa Semântica pgvector
  app.post('/api/search/semantic', async (req, res) => {
    const user = await verifySupabaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária para pesquisa semântica.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdmin();
    const gemini = getGeminiClient();

    if (!supabaseAdmin || !gemini) {
      res.status(503).json({
        code: 'SEMANTIC_SEARCH_NOT_CONFIGURED',
        error:
          'Pesquisa semântica pgvector requer SUPABASE_SERVICE_ROLE_KEY e GEMINI_API_KEY configuradas.',
      });
      return;
    }

    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId : null;

    if (!query || query.length < 3) {
      res.status(400).json({ error: 'Digite pelo menos 3 caracteres para pesquisar por significado.' });
      return;
    }

    try {
      const embedResponse = await gemini.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [query],
        config: {
          outputDimensionality: 768,
        },
      });

      const queryVector = embedResponse.embeddings?.[0]?.values;
      if (!queryVector) {
        res.status(500).json({ error: 'Não foi possível gerar o embedding da pergunta.' });
        return;
      }

      const { data: matches, error: rpcError } = await supabaseAdmin.rpc('match_material_chunks', {
        query_embedding: JSON.stringify(queryVector),
        match_threshold: 0.35,
        match_count: 10,
        filter_subject_id: subjectId,
      });

      if (rpcError) {
        res.status(500).json({ error: rpcError.message });
        return;
      }

      const materialIds = Array.from(
        new Set((matches || []).map((m: { material_id: string }) => m.material_id))
      );

      let materialsMap = new Map<string, { title: string; material_type: string }>();
      if (materialIds.length > 0) {
        const { data: matRows } = await supabaseAdmin
          .from('materials')
          .select('id, title, material_type')
          .in('id', materialIds);
        for (const m of matRows || []) {
          materialsMap.set(m.id, { title: m.title, material_type: m.material_type });
        }
      }

      const results = (matches || []).map(
        (m: {
          id: string;
          material_id: string;
          subject_id: string;
          chapter_id: string;
          chunk_text: string;
          similarity: number;
        }) => ({
          ...m,
          material_title: materialsMap.get(m.material_id)?.title || 'Material',
          material_type: materialsMap.get(m.material_id)?.material_type || 'markdown',
        })
      );

      res.json({ results });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro na pesquisa semântica.';
      res.status(500).json({ error: message });
    }
  });

  // 8. Seed inicial de capítulos e materiais curriculares (apenas Admin autenticado)
  app.post('/api/admin/seed-curriculum', async (req, res) => {
    const user = await verifySupabaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY necessária para popular o currículo inicial.',
      });
      return;
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      res.status(403).json({ error: 'Apenas administradores podem executar o seed inicial.' });
      return;
    }

    const { data: subjects } = await supabaseAdmin.from('subjects').select('id, slug, name');
    if (!subjects || subjects.length === 0) {
      res.status(400).json({ error: 'Nenhuma matéria encontrada. Execute supabase/schema.sql primeiro.' });
      return;
    }

    const { data: existingChapters } = await supabaseAdmin.from('chapters').select('id').limit(1);
    if (existingChapters && existingChapters.length > 0) {
      res.json({ seeded: false, message: 'Capítulos já existem no banco de dados.' });
      return;
    }

    const curriculumMap: Record<
      string,
      Array<{
        title: string;
        description: string;
        summaryTitle: string;
        summaryMarkdown: string;
        quizTitle: string;
        quizMarkdown: string;
      }>
    > = {
      biologia: [
        {
          title: 'Capítulo 1: Citologia e Membrana Plasmática',
          description: 'Estrutura celular, modelo mosaico fluido e transporte através da membrana.',
          summaryTitle: 'Resumo Estruturado: Transporte Celular',
          summaryMarkdown:
            '# Citologia e Membrana Plasmática\n\nA **membrana plasmática** é composta por uma bicamada fosfolipídica com proteínas integradas, descrita pelo modelo do **mosaico fluido**.\n\n## Transporte Passivo\nOcorre sem gasto de ATP, a favor do gradiente de concentração:\n- **Difusão simples**: passagem direta de gases e moléculas apolares.\n- **Difusão facilitada**: mediada por proteínas canal ou carreadoras.\n- **Osmose**: movimento da água do meio hipotônico para o meio hipertônico.\n\n## Transporte Ativo\nOcorre contra o gradiente de concentração com consumo de ATP, como na **bomba de sódio e potássio (Na+/K+)**, que bombeia 3 íons Na+ para fora e 2 íons K+ para dentro da célula.',
          quizTitle: 'Questionário: Membrana e Transporte',
          quizMarkdown:
            '---\nshuffleAnswers: true\n---\n\n### Qual processo descreve o movimento da água através de uma membrana semipermeável do meio menos concentrado para o mais concentrado?\n> Dica: Pense na diferença entre soluto e solvente.\n- [x] Osmose\n- [ ] Difusão simples\n- [ ] Fagocitose\n- [ ] Bomba de Na+/K+\n\n### Na bomba de sódio e potássio, quantos íons são transportados por ciclo com gasto de 1 ATP?\n- [x] 3 Na+ para fora e 2 K+ para dentro\n- [ ] 2 Na+ para fora e 3 K+ para dentro\n- [ ] 3 K+ para fora e 2 Na+ para dentro',
        },
        {
          title: 'Capítulo 2: Genética Mendeliana',
          description: 'Primeira e Segunda Leis de Mendel, dominância e heredogramas.',
          summaryTitle: 'Guia de Genética Básica',
          summaryMarkdown:
            '# Leis de Mendel\n\nA **Primeira Lei de Mendel** (Lei da Segregação) estabelece que cada característica é determinada por um par de fatores (alelos) que se separam na formação dos gametas.\n\n## Conceitos Essenciais\n- **Genótipo**: constituição genética do indivíduo (ex.: Aa, AA, aa).\n- **Fenótipo**: expressão observável resultante da interação genótipo + ambiente.\n- **Codominância**: ambos os alelos se expressam simultaneamente no heterozigoto.',
          quizTitle: 'Quiz Rápido: Leis de Mendel',
          quizMarkdown:
            '### Do cruzamento entre dois indivíduos heterozigotos (Aa x Aa), qual a proporção fenotípica esperada com dominância completa?\n- [x] 3:1\n- [ ] 1:1\n- [ ] 1:2:1',
        },
      ],
      matematica: [
        {
          title: 'Capítulo 1: Funções Afim e Quadrática',
          description: 'Taxa de variação, raízes, vértice da parábola e análise gráfica.',
          summaryTitle: 'Teoria e Fórmulas: Função Quadrática',
          summaryMarkdown:
            '# Funções Polinomiais de 1º e 2º Grau\n\nUma função quadrática possui a forma $f(x) = ax^2 + bx + c$ com $a \\neq 0$.\n\n## Discriminante e Raízes\nO discriminante é dado por $\\Delta = b^2 - 4ac$:\n- Se $\\Delta > 0$: duas raízes reais distintas.\n- Se $\\Delta = 0$: uma raiz real dupla.\n- Se $\\Delta < 0$: nenhuma raiz real.\n\n## Coordenadas do Vértice\n$$x_v = -\\frac{b}{2a} \\quad\\text{e}\\quad y_v = -\\frac{\\Delta}{4a}$$',
          quizTitle: 'Atividade Quizdown: Parábola e Vértice',
          quizMarkdown:
            '### Para a função $f(x) = x^2 - 6x + 5$, qual é a abscissa do vértice $x_v$?\n> Dica: Utilize $x_v = -b / (2a)$.\n- [x] $3$\n- [ ] $-3$\n- [ ] $6$\n- [ ] $-4$\n\n### Quando uma função quadrática possui concavidade voltada para cima?\n- [x] Quando $a > 0$\n- [ ] Quando $a < 0$\n- [ ] Quando $\\Delta < 0$',
        },
      ],
      fisica: [
        {
          title: 'Capítulo 1: Leis de Newton e Dinâmica',
          description: 'Inércia, princípio fundamental da dinâmica e ação e reação.',
          summaryTitle: 'Síntese: As Três Leis de Newton',
          summaryMarkdown:
            '# Dinâmica Newtoniana\n\n## 1ª Lei — Inércia\nTodo corpo permanece em repouso ou em movimento retilíneo uniforme (MRU) a menos que uma força resultante não nula atue sobre ele.\n\n## 2ª Lei — Princípio Fundamental\n$$\\vec{F}_R = m \\cdot \\vec{a}$$\nNo Sistema Internacional, força é medida em **Newtons (N)**.\n\n## 3ª Lei — Ação e Reação\nAs forças atuam sempre em pares, com mesma intensidade, mesma direção, sentidos opostos e aplicadas em **corpos distintos**.',
          quizTitle: 'Teste de Dinâmica',
          quizMarkdown:
            '### Um bloco de 4 kg sofre aceleração constante de 3 m/s². Qual é a força resultante?\n- [x] 12 N\n- [ ] 7 N\n- [ ] 1,33 N',
        },
      ],
      quimica: [
        {
          title: 'Capítulo 1: Ligações Químicas e Geometria',
          description: 'Ligações iônicas, covalentes, metálicas e forças intermoleculares.',
          summaryTitle: 'Mapa de Ligações Químicas',
          summaryMarkdown:
            '# Ligações Químicas\n\n## Ligação Iônica\nTransferência definitiva de elétrons entre metal (cátion) e ametal (ânion), formando retículos cristalinos sólidos com elevados pontos de fusão.\n\n## Ligação Covalente\nCompartilhamento de pares de elétrons entre ametais. Pode ser polar (diferença de eletronegatividade) ou apolar.\n\n## Pontes de Hidrogênio\nInteração intermolecular intensa quando H está ligado diretamente a **F, O ou N**.',
          quizTitle: 'Questionário: Interações Moleculares',
          quizMarkdown:
            '### Qual elemento ligado ao hidrogênio forma ligação de hidrogênio?\n- [x] Flúor, Oxigênio ou Nitrogênio (F, O, N)\n- [ ] Carbono ou Enxofre\n- [ ] Sódio ou Potássio',
        },
      ],
      historia: [
        {
          title: 'Capítulo 1: Revolução Industrial e Mundo Contemporâneo',
          description: 'Transformações produtivas, urbanização e movimentos sociais do século XVIII ao XX.',
          summaryTitle: 'Panorama: Fases da Revolução Industrial',
          summaryMarkdown:
            '# A Revolução Industrial\n\nIniciada na Inglaterra em meados do século XVIII, substituiu a manufatura pela maquinofatura.\n\n## Principais Fases\n- **1ª Revolução Industrial**: carvão mineral, máquina a vapor e indústria têxtil.\n- **2ª Revolução Industrial**: eletricidade, petróleo, aço e linha de montagem fordista.\n- **3ª Revolução Industrial**: microeletrônica, robótica e telecomunicações.',
          quizTitle: 'Verificação: Industrialização',
          quizMarkdown:
            '### Qual fonte de energia foi central na Primeira Revolução Industrial?\n- [x] Carvão mineral e vapor\n- [ ] Energia nuclear\n- [ ] Energia solar fotovoltaica',
        },
      ],
      geografia: [
        {
          title: 'Capítulo 1: Geopolítica e Globalização',
          description: 'Redes globais, blocos econômicos e dinâmica territorial contemporânea.',
          summaryTitle: 'Conceitos de Geopolítica Global',
          summaryMarkdown:
            '# Globalização e Redes\n\nA globalização intensificou fluxos de capitais, mercadorias, informações e pessoas, apoiada no meio técnico-científico-informacional.\n\n## Blocos Econômicos\n- **Zona de Livre Comércio**: redução tarifária entre membros.\n- **União Aduaneira**: inclui Tarifa Externa Comum (TEC).\n- **Mercado Comum**: livre circulação de bens, capitais e trabalhadores.',
          quizTitle: 'Quiz: Blocos Econômicos',
          quizMarkdown:
            '### Qual característica define uma União Aduaneira em relação a uma Zona de Livre Comércio?\n- [x] Adoção de Tarifa Externa Comum (TEC)\n- [ ] Moeda única obrigatória\n- [ ] Extinção de fronteiras políticas',
        },
      ],
      portugues: [
        {
          title: 'Capítulo 1: Coesão, Coerência e Redação Dissertativa',
          description: 'Estratégias argumentativas, operadores coesivos e estrutura textual.',
          summaryTitle: 'Manual de Coesão Argumentativa',
          summaryMarkdown:
            '# Estrutura Dissertativo-Argumentativa\n\nUm texto dissertativo sólido articula **tese clara**, **repertório produtivo** e **progressão temática**.\n\n## Operadores Argumentativos\n- **Adição**: ademais, além disso, outrossim.\n- **Oposição**: entretanto, contudo, todavia.\n- **Conclusão**: portanto, logo, dessa maneira.',
          quizTitle: 'Prática: Operadores Coesivos',
          quizMarkdown:
            '### Qual conectivo expressa relação de adversidade ou contraste entre ideias?\n- [x] Todavia\n- [ ] Ademais\n- [ ] Portanto',
        },
      ],
    };

    for (const subject of subjects) {
      const chapters = curriculumMap[subject.slug] || [
        {
          title: `Capítulo 1: Fundamentos de ${subject.name}`,
          description: `Introdução aos conceitos essenciais de ${subject.name}.`,
          summaryTitle: `Guia Inicial de ${subject.name}`,
          summaryMarkdown: `# ${subject.name}\n\nBem-vindo ao ambiente de estudos de **${subject.name}**. Utilize a paleta de cores à direita para marcar trechos importantes deste material.`,
          quizTitle: `Diagnóstico: ${subject.name}`,
          quizMarkdown: `### Você revisou o guia introdutório de ${subject.name}?\n- [x] Sim, conteúdo assimilado\n- [ ] Preciso revisar mais tarde`,
        },
      ];

      for (let i = 0; i < chapters.length; i += 1) {
        const ch = chapters[i];
        const { data: insertedChapter } = await supabaseAdmin
          .from('chapters')
          .insert({
            subject_id: subject.id,
            title: ch.title,
            description: ch.description,
            chapter_order: i + 1,
          })
          .select('id')
          .single();

        if (insertedChapter) {
          await supabaseAdmin.from('materials').insert([
            {
              subject_id: subject.id,
              chapter_id: insertedChapter.id,
              author_id: user.id,
              title: ch.summaryTitle,
              material_type: 'markdown',
              content_markdown: ch.summaryMarkdown,
              xp_reward: 30,
            },
            {
              subject_id: subject.id,
              chapter_id: insertedChapter.id,
              author_id: user.id,
              title: ch.quizTitle,
              material_type: 'quizdown',
              content_markdown: ch.quizMarkdown,
              xp_reward: 50,
            },
          ]);
        }
      }
    }

    res.json({ seeded: true, message: 'Capítulos e atividades iniciais criados com sucesso.' });
  });

  // Vite middlewares (dev) ou dist estático (produção)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Denken+ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Denken+ server:', err);
  process.exit(1);
});
