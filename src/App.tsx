import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthGate } from './components/AuthGate';
import { Bookshelf3D } from './components/Bookshelf3D';
import { GroupRankingView } from './components/GroupRankingView';
import { GroupsView } from './components/GroupsAndRankingView';
import { Navbar } from './components/Navbar';
import { ReviewHub } from './components/ReviewHub';
import { SemanticSearchModal } from './components/SemanticSearchModal';
import { SubjectWorkspace } from './components/SubjectWorkspace';
import { SupabaseSetupScreen } from './components/SupabaseSetupScreen';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient';
import type {
  AnnotationCategory,
  AppView,
  Chapter,
  GroupMember,
  Material,
  MaterialAnnotation,
  Profile,
  StudyGroup,
  Subject,
  UserProgress,
} from './types/denken';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [currentView, setCurrentView] = useState<AppView>('library');
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [jumpChapterId, setJumpChapterId] = useState<string | null>(null);
  const [jumpMaterialId, setJumpMaterialId] = useState<string | null>(null);

  const [semanticModal, setSemanticModal] = useState<{
    open: boolean;
    query: string;
    subjectId: string | null;
  }>({ open: false, query: '', subjectId: null });

  const [profile, setProfile] = useState<Profile | null>(null);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<AnnotationCategory[]>([]);
  const [annotations, setAnnotations] = useState<MaterialAnnotation[]>([]);
  const [progress, setProgress] = useState<UserProgress[]>([]);
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [memberships, setMemberships] = useState<GroupMember[]>([]);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!supabase || !session?.user) return;
    setLoadingData(true);
    setDataError(null);

    try {
      const uid = session.user.id;

      // Ensure profile exists if user signed up before schema trigger
      let { data: myProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .maybeSingle();

      if (!myProfile) {
        const fallbackName =
          (session.user.user_metadata?.full_name as string | undefined) ||
          session.user.email?.split('@')[0] ||
          'Estudante';
        const { data: insertedProfile, error: profErr } = await supabase
          .from('profiles')
          .insert({
            id: uid,
            email: session.user.email,
            full_name: fallbackName,
          })
          .select('*')
          .single();
        if (profErr) throw profErr;
        myProfile = insertedProfile;
      }

      // Ensure user has initial personal color categories if empty
      let { data: myCategories } = await supabase
        .from('user_annotation_categories')
        .select('*')
        .eq('user_id', uid)
        .order('sort_order', { ascending: true });

      if (!myCategories || myCategories.length === 0) {
        const defaults = [
          { user_id: uid, name: 'Entendi', meaning: 'Conteúdo assimilado com clareza', color_hex: '#10B981', needs_review: false, sort_order: 1 },
          { user_id: uid, name: 'Tenho dúvidas', meaning: 'Esclarecer no grupo ou revisar', color_hex: '#F59E0B', needs_review: true, sort_order: 2 },
          { user_id: uid, name: 'Difícil', meaning: 'Tópico complexo para prática extra', color_hex: '#EF4444', needs_review: true, sort_order: 3 },
          { user_id: uid, name: 'Preciso reestudar', meaning: 'Revisar antes da prova', color_hex: '#8B5CF6', needs_review: true, sort_order: 4 },
          { user_id: uid, name: 'Importante', meaning: 'Conceito-chave ou fórmula essencial', color_hex: '#2563EB', needs_review: false, sort_order: 5 },
        ];
        const { data: seededCats } = await supabase
          .from('user_annotation_categories')
          .insert(defaults)
          .select('*');
        myCategories = seededCats || [];
      }

      const [
        profilesRes,
        subjectsRes,
        chaptersRes,
        materialsRes,
        annotationsRes,
        progressRes,
        groupsRes,
        membersRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').order('xp', { ascending: false }),
        supabase.from('subjects').select('*').order('sort_order', { ascending: true }),
        supabase.from('chapters').select('*').order('chapter_order', { ascending: true }),
        supabase.from('materials').select('*').order('created_at', { ascending: true }),
        supabase
          .from('material_annotations')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false }),
        supabase.from('user_progress').select('*').eq('user_id', uid),
        supabase.from('study_groups').select('*').order('created_at', { ascending: false }),
        supabase.from('group_members').select('*'),
      ]);

      const firstQueryError =
        subjectsRes.error ||
        profilesRes.error ||
        chaptersRes.error ||
        materialsRes.error ||
        annotationsRes.error ||
        progressRes.error ||
        groupsRes.error ||
        membersRes.error;
      if (firstQueryError) throw firstQueryError;

      setProfile(myProfile as Profile);
      setAllProfiles((profilesRes.data as Profile[]) || []);
      setSubjects((subjectsRes.data as Subject[]) || []);
      setChapters((chaptersRes.data as Chapter[]) || []);
      setMaterials((materialsRes.data as Material[]) || []);
      setCategories((myCategories as AnnotationCategory[]) || []);
      setAnnotations((annotationsRes.data as MaterialAnnotation[]) || []);
      setProgress((progressRes.data as UserProgress[]) || []);
      setGroups((groupsRes.data as StudyGroup[]) || []);
      setMemberships((membersRes.data as GroupMember[]) || []);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar dados do Supabase. Verifique se o script supabase/schema.sql foi executado.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [session]);

  useEffect(() => {
    if (session?.user) {
      loadWorkspaceData();
    }
  }, [session, loadWorkspaceData]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeSubjectId) || null,
    [subjects, activeSubjectId]
  );

  const pendingReviewCount = useMemo(() => {
    const reviewCatIds = new Set(
      categories.filter((c) => c.needs_review).map((c) => c.id)
    );
    return annotations.filter((a) => !a.resolved && reviewCatIds.has(a.category_id)).length;
  }, [categories, annotations]);

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setCurrentView('library');
  };

  const handleJumpToMaterial = (
    subjectId: string,
    chapterId: string,
    materialId: string
  ) => {
    setActiveSubjectId(subjectId);
    setJumpChapterId(chapterId);
    setJumpMaterialId(materialId);
    setCurrentView('subject');
  };

  return (
    <div className="min-h-screen bg-[#FFFCF6] text-[#2A241E]">
      <Navbar
        currentView={currentView}
        onNavigate={(view) => {
          setCurrentView(view);
          if (view !== 'subject') {
            setJumpChapterId(null);
            setJumpMaterialId(null);
          }
        }}
        profile={profile}
        onSignOut={handleSignOut}
      />

      {!isSupabaseConfigured ? (
        <SupabaseSetupScreen />
      ) : !authReady ? (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#74695D]">
          Carregando sessão...
        </div>
      ) : !session ? (
        <AuthGate onAuthenticated={loadWorkspaceData} />
      ) : dataError ? (
        <main className="mx-auto max-w-3xl px-4 py-12">
          <div className="space-y-4 rounded-xl border border-red-300 bg-red-50 p-6">
            <h2 className="font-display text-lg font-bold text-red-900">
              Erro ao conectar com as tabelas do Supabase
            </h2>
            <p className="text-sm text-red-800">{dataError}</p>
            <p className="text-xs text-[#74695D]">
              Certifique-se de ter executado o arquivo <code>supabase/schema.sql</code> no SQL
              Editor do seu projeto Supabase.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/supabase/schema-sql');
                  if (res.ok) {
                    const sql = await res.text();
                    await navigator.clipboard.writeText(sql);
                  }
                }}
                className="rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-4 py-2 text-xs font-semibold text-[#2A241E] hover:bg-[#F3EEE4]"
              >
                Copiar schema.sql
              </button>
              <button
                type="button"
                onClick={loadWorkspaceData}
                className="rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A]"
              >
                Tentar Novamente
              </button>
            </div>
          </div>
        </main>
      ) : loadingData && !profile ? (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#74695D]">
          Sincronizando biblioteca e anotações pessoais...
        </div>
      ) : profile ? (
        <>
          {currentView === 'library' && (
            <Bookshelf3D
              subjects={subjects}
              materials={materials}
              progress={progress}
              reviewCount={pendingReviewCount}
              onSelectSubject={(subj) => {
                setActiveSubjectId(subj.id);
                setJumpChapterId(null);
                setJumpMaterialId(null);
                setCurrentView('subject');
              }}
              onOpenReviewHub={() => setCurrentView('review')}
              onOpenSemanticSearch={(q) =>
                setSemanticModal({ open: true, query: q, subjectId: null })
              }
            />
          )}

          {currentView === 'subject' &&
            (activeSubject ? (
              <SubjectWorkspace
                subject={activeSubject}
                profile={profile}
                chapters={chapters}
                materials={materials}
                categories={categories}
                annotations={annotations}
                progress={progress}
                initialChapterId={jumpChapterId}
                initialMaterialId={jumpMaterialId}
                onBackToLibrary={() => setCurrentView('library')}
                onRefreshData={loadWorkspaceData}
                onOpenSemanticSearch={(q, subjId) =>
                  setSemanticModal({ open: true, query: q, subjectId: subjId })
                }
              />
            ) : (
              <Bookshelf3D
                subjects={subjects}
                materials={materials}
                progress={progress}
                reviewCount={pendingReviewCount}
                onSelectSubject={(subj) => {
                  setActiveSubjectId(subj.id);
                  setJumpChapterId(null);
                  setJumpMaterialId(null);
                  setCurrentView('subject');
                }}
                onOpenReviewHub={() => setCurrentView('review')}
                onOpenSemanticSearch={(q) =>
                  setSemanticModal({ open: true, query: q, subjectId: null })
                }
              />
            ))}

          {currentView === 'review' && (
            <ReviewHub
              subjects={subjects}
              materials={materials}
              categories={categories}
              annotations={annotations}
              onJumpToMaterial={handleJumpToMaterial}
              onRefreshData={loadWorkspaceData}
            />
          )}

          {currentView === 'groups' && (
            <GroupsView
              profile={profile}
              groups={groups}
              memberships={memberships}
              onRefreshData={loadWorkspaceData}
            />
          )}

          {currentView === 'ranking' && (
            <GroupRankingView
              profiles={allProfiles}
              groups={groups}
              memberships={memberships}
              materials={materials}
              progress={progress}
              currentUserId={profile.id}
              onRefreshData={loadWorkspaceData}
              onOpenGroups={() => setCurrentView('groups')}
            />
          )}

          {currentView === 'admin' && (
            <AdminPanel
              profile={profile}
              subjects={subjects}
              onRefreshData={loadWorkspaceData}
            />
          )}

          {semanticModal.open && (
            <SemanticSearchModal
              initialQuery={semanticModal.query}
              initialSubjectId={semanticModal.subjectId}
              subjects={subjects}
              onClose={() =>
                setSemanticModal({ open: false, query: '', subjectId: null })
              }
              onJumpToMaterial={handleJumpToMaterial}
            />
          )}
        </>
      ) : null}
    </div>
  );
}
