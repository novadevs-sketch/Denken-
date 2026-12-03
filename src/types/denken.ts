export type AppView = 'library' | 'subject' | 'review' | 'groups' | 'ranking' | 'admin';

export type MaterialType =
  | 'markdown'
  | 'pdf'
  | 'youtube'
  | 'quizdown'
  | 'h5p_link'
  | 'external_link';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  role: 'student' | 'admin';
  xp: number;
  streak_days: number;
  created_at: string;
}

export interface Subject {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  area: string;
  shelf_row: number;
  cover_color: string;
  spine_color: string;
  accent_color: string;
  icon_name: string;
  sort_order: number;
}

export interface Chapter {
  id: string;
  subject_id: string;
  title: string;
  description: string;
  chapter_order: number;
}

export interface Material {
  id: string;
  subject_id: string;
  chapter_id: string;
  group_id: string | null;
  author_id: string | null;
  title: string;
  material_type: MaterialType;
  content_markdown: string;
  external_url: string;
  storage_path: string;
  youtube_video_id: string;
  youtube_channel: string;
  youtube_duration: string;
  source_filename: string;
  extraction_engine: string;
  xp_reward: number;
  is_published: boolean;
  created_at: string;
  author_name?: string;
}

export interface AnnotationCategory {
  id: string;
  user_id: string;
  name: string;
  meaning: string;
  color_hex: string;
  needs_review: boolean;
  sort_order: number;
}

export interface MaterialAnnotation {
  id: string;
  user_id: string;
  subject_id: string;
  chapter_id: string;
  material_id: string;
  category_id: string;
  excerpt: string;
  note: string;
  location_label: string;
  resolved: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserProgress {
  id: string;
  user_id: string;
  subject_id: string;
  chapter_id: string;
  material_id: string;
  completed: boolean;
  completed_at: string;
}

export interface QuizAttempt {
  id: string;
  user_id: string;
  subject_id: string;
  material_id: string;
  score: number;
  total_questions: number;
  xp_earned: number;
  created_at: string;
}

export interface StudyGroup {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  accent_color: string;
  created_by: string | null;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  member_role: 'owner' | 'moderator' | 'member';
  joined_at: string;
  profile?: Profile;
}

export interface GroupRankingEntry {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  memberRole: 'owner' | 'moderator' | 'member';
  joinedAt: string;
  xp: number;
  streakDays: number;
  completedMaterials: number | null;
  totalMaterials: number;
  quizzesCompleted: number | null;
  progressPct: number;
}

export interface GroupRankingResponse {
  groupId: string;
  totalMaterials: number;
  totalCurriculumXp: number;
  entries: GroupRankingEntry[];
}

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  duration: string;
  embedUrl: string;
  watchUrl: string;
}

export interface SemanticSearchResult {
  id: string;
  material_id: string;
  subject_id: string;
  chapter_id: string;
  chunk_text: string;
  similarity: number;
  material_title: string;
  material_type: MaterialType;
}

export interface IntegrationStatus {
  supabase: {
    configured: boolean;
    hasServiceRole: boolean;
  };
  youtube: {
    configured: boolean;
  };
  markitdown: {
    microserviceConfigured: boolean;
    pythonVersion: string | null;
    pythonPackageInstalled: boolean;
    nodeFallbackActive: boolean;
  };
  pgvector: {
    embeddingsConfigured: boolean;
    hasGeminiKey: boolean;
    hasSupabaseAdmin: boolean;
  };
  h5p: {
    serverConfigured: boolean;
    serverUrl: string | null;
    requirements: string[];
  };
}
