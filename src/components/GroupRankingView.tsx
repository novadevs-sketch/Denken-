import { Award, Crown, Medal, Trophy, UserPlus, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { getAccessToken, supabase } from '../lib/supabaseClient';
import type {
  GroupMember,
  GroupRankingEntry,
  GroupRankingResponse,
  Material,
  Profile,
  StudyGroup,
  UserProgress,
} from '../types/denken';

interface GroupRankingViewProps {
  profiles: Profile[];
  groups: StudyGroup[];
  memberships: GroupMember[];
  materials: Material[];
  progress: UserProgress[];
  currentUserId: string;
  onRefreshData: () => Promise<void>;
  onOpenGroups: () => void;
}

const ROLE_LABELS: Record<GroupMember['member_role'], string> = {
  owner: 'Líder do grupo',
  moderator: 'Moderador',
  member: 'Participante',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'E';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ParticipantAvatarProps {
  name: string;
  avatarUrl: string | null;
  size: 'lg' | 'md' | 'sm';
  rank?: number;
  ringClassName?: string;
  badgeClassName?: string;
  avatarBgClassName?: string;
}

function ParticipantAvatar({
  name,
  avatarUrl,
  size,
  rank,
  ringClassName = 'ring-1 ring-[#DCD4C6]',
  badgeClassName = 'bg-[#74695D] text-[#FFFCF6]',
  avatarBgClassName = 'bg-[#F3EEE4] text-[#2A241E]',
}: ParticipantAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const dimensions =
    size === 'lg'
      ? 'h-20 w-20 text-xl'
      : size === 'md'
        ? 'h-16 w-16 text-lg'
        : 'h-11 w-11 text-sm';

  const badgeSize =
    size === 'lg'
      ? 'h-7 w-7 text-xs -bottom-1 -right-1'
      : size === 'md'
        ? 'h-6 w-6 text-[11px] -bottom-1 -right-1'
        : 'h-5 w-5 text-[10px] -bottom-0.5 -right-0.5';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`flex items-center justify-center overflow-hidden rounded-full border-2 border-[#FFFCF6] font-display font-bold shadow-xs ${dimensions} ${ringClassName} ${avatarBgClassName}`}
      >
        {avatarUrl && !imgFailed ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span aria-hidden="true">{getInitials(name)}</span>
        )}
      </div>

      {typeof rank === 'number' && (
        <span
          className={`absolute flex items-center justify-center rounded-full border-2 border-[#FFFCF6] font-mono font-bold tabular-nums shadow-xs ${badgeSize} ${badgeClassName}`}
        >
          {rank}
        </span>
      )}
    </div>
  );
}

interface PodiumVisualStyle {
  cardClass: string;
  ringClass: string;
  badgeClass: string;
  avatarBgClass: string;
  accentTextClass: string;
  barFillClass: string;
  rankLabel: string;
  minHeightClass: string;
}

function getPodiumStyle(rank: 1 | 2 | 3): PodiumVisualStyle {
  if (rank === 1) {
    return {
      cardClass:
        'border-[#C59B3E]/70 bg-gradient-to-b from-[#FAF3E0] via-[#FFFCF6] to-[#FFFCF6] shadow-sm',
      ringClass: 'ring-2 ring-[#C59B3E]',
      badgeClass: 'bg-[#A67C23] text-[#FFFCF6]',
      avatarBgClass: 'bg-[#F2E5C6] text-[#5C4411]',
      accentTextClass: 'text-[#8C6416]',
      barFillClass: 'bg-[#A67C23]',
      rankLabel: '1º Lugar',
      minHeightClass: 'md:min-h-[320px]',
    };
  }
  if (rank === 2) {
    return {
      cardClass:
        'border-[#BDB3A3] bg-gradient-to-b from-[#F3EEE4] via-[#FFFCF6] to-[#FFFCF6] shadow-xs',
      ringClass: 'ring-2 ring-[#9E978E]',
      badgeClass: 'bg-[#7B756D] text-[#FFFCF6]',
      avatarBgClass: 'bg-[#E9E4DC] text-[#3B3630]',
      accentTextClass: 'text-[#5A5147]',
      barFillClass: 'bg-[#74695D]',
      rankLabel: '2º Lugar',
      minHeightClass: 'md:min-h-[280px]',
    };
  }
  return {
    cardClass:
      'border-[#C9A98D] bg-gradient-to-b from-[#F5ECE2] via-[#FFFCF6] to-[#FFFCF6] shadow-xs',
    ringClass: 'ring-2 ring-[#A87954]',
    badgeClass: 'bg-[#9B6B43] text-[#FFFCF6]',
    avatarBgClass: 'bg-[#EFE1D3] text-[#5B3D24]',
    accentTextClass: 'text-[#8A5A32]',
    barFillClass: 'bg-[#9B6B43]',
    rankLabel: '3º Lugar',
    minHeightClass: 'md:min-h-[258px]',
  };
}

export function GroupRankingView({
  profiles,
  groups,
  memberships,
  materials,
  progress,
  currentUserId,
  onRefreshData,
  onOpenGroups,
}: GroupRankingViewProps) {
  const myGroupIds = useMemo(
    () => new Set(memberships.filter((m) => m.user_id === currentUserId).map((m) => m.group_id)),
    [memberships, currentUserId]
  );

  const myGroups = useMemo(
    () => groups.filter((g) => myGroupIds.has(g.id)),
    [groups, myGroupIds]
  );

  const otherGroups = useMemo(
    () => groups.filter((g) => !myGroupIds.has(g.id)),
    [groups, myGroupIds]
  );

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    const firstMine = groups.find((g) => myGroupIds.has(g.id));
    return firstMine?.id || groups[0]?.id || '';
  });

  useEffect(() => {
    if (groups.length === 0) {
      setSelectedGroupId('');
      return;
    }
    const stillExists = groups.some((g) => g.id === selectedGroupId);
    if (!stillExists) {
      const firstMine = groups.find((g) => myGroupIds.has(g.id));
      setSelectedGroupId(firstMine?.id || groups[0].id);
    }
  }, [groups, myGroupIds, selectedGroupId]);

  const [serverRanking, setServerRanking] = useState<GroupRankingResponse | null>(null);
  const [loadingGroupRanking, setLoadingGroupRanking] = useState(false);
  const [joiningGroup, setJoiningGroup] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  useEffect(() => {
    setJoinError(null);
  }, [selectedGroupId]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedGroupId) {
      setServerRanking(null);
      return;
    }

    const fetchGroupRanking = async () => {
      setLoadingGroupRanking(true);
      try {
        const token = await getAccessToken();
        if (!token) {
          if (!cancelled) setServerRanking(null);
          return;
        }
        const res = await fetch(`/api/groups/${encodeURIComponent(selectedGroupId)}/ranking`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (!cancelled) setServerRanking(null);
          return;
        }
        const data = (await res.json()) as GroupRankingResponse;
        if (!cancelled && data.groupId === selectedGroupId) {
          setServerRanking(data);
        }
      } catch {
        if (!cancelled) setServerRanking(null);
      } finally {
        if (!cancelled) setLoadingGroupRanking(false);
      }
    };

    fetchGroupRanking();
    return () => {
      cancelled = true;
    };
  }, [selectedGroupId, memberships, progress]);

  const fallbackEntries = useMemo<GroupRankingEntry[]>(() => {
    if (!selectedGroupId) return [];

    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const publishedMaterials = materials.filter((m) => m.is_published !== false);
    const totalMaterials = publishedMaterials.length;
    const totalCurriculumXp = publishedMaterials.reduce(
      (sum, mat) => sum + (mat.xp_reward || 25),
      0
    );
    const myCompletedCount = progress.filter((p) => p.completed).length;

    const groupMembers = memberships.filter((m) => m.group_id === selectedGroupId);

    return groupMembers
      .map((m): GroupRankingEntry | null => {
        const prof = profileMap.get(m.user_id);
        if (!prof) return null;

        const isMe = prof.id === currentUserId;
        const completedMaterials = isMe ? myCompletedCount : null;
        const progressPct =
          isMe && totalMaterials > 0
            ? Math.min(100, Math.round((myCompletedCount / totalMaterials) * 100))
            : totalCurriculumXp > 0
              ? Math.min(100, Math.round(((prof.xp || 0) / totalCurriculumXp) * 100))
              : 0;

        return {
          userId: prof.id,
          fullName: prof.full_name || 'Estudante',
          avatarUrl: prof.avatar_url || null,
          memberRole: m.member_role,
          joinedAt: m.joined_at,
          xp: prof.xp || 0,
          streakDays: prof.streak_days || 1,
          completedMaterials,
          totalMaterials,
          quizzesCompleted: null,
          progressPct,
        };
      })
      .filter((entry): entry is GroupRankingEntry => entry !== null)
      .sort((a, b) => {
        if (b.xp !== a.xp) return b.xp - a.xp;
        const aComp = a.completedMaterials ?? -1;
        const bComp = b.completedMaterials ?? -1;
        if (bComp !== aComp) return bComp - aComp;
        if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
        return a.fullName.localeCompare(b.fullName, 'pt-BR');
      });
  }, [selectedGroupId, memberships, profiles, materials, progress, currentUserId]);

  const entries = useMemo(() => {
    if (serverRanking && serverRanking.groupId === selectedGroupId) {
      return serverRanking.entries;
    }
    return fallbackEntries;
  }, [serverRanking, selectedGroupId, fallbackEntries]);

  const topThree = entries.slice(0, 3);
  const restEntries = entries.slice(3);

  const myPositionIndex = entries.findIndex((e) => e.userId === currentUserId);
  const myEntry = myPositionIndex >= 0 ? entries[myPositionIndex] : null;
  const isMemberOfSelected = selectedGroup ? myGroupIds.has(selectedGroup.id) : false;

  const handleJoinSelectedGroup = async () => {
    if (!supabase || !selectedGroup) return;
    setJoiningGroup(true);
    setJoinError(null);
    try {
      const { error } = await supabase.from('group_members').insert({
        group_id: selectedGroup.id,
        user_id: currentUserId,
        member_role: 'member',
      });
      if (error) {
        setJoinError('Não foi possível ingressar neste grupo agora.');
        return;
      }
      await onRefreshData();
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Erro inesperado ao ingressar no grupo.'
      );
    } finally {
      setJoiningGroup(false);
    }
  };

  // Podium display order on desktop: 2nd (left), 1st (center), 3rd (right)
  const podiumSlots: Array<{ entry: GroupRankingEntry; rank: 1 | 2 | 3; orderClass: string }> =
    useMemo(() => {
      if (topThree.length === 1) {
        return [{ entry: topThree[0], rank: 1, orderClass: 'order-1' }];
      }
      if (topThree.length === 2) {
        return [
          { entry: topThree[0], rank: 1, orderClass: 'order-1 md:order-2' },
          { entry: topThree[1], rank: 2, orderClass: 'order-2 md:order-1' },
        ];
      }
      if (topThree.length >= 3) {
        return [
          { entry: topThree[0], rank: 1, orderClass: 'order-1 md:order-2' },
          { entry: topThree[1], rank: 2, orderClass: 'order-2 md:order-1' },
          { entry: topThree[2], rank: 3, orderClass: 'order-3 md:order-3' },
        ];
      }
      return [];
    }, [topThree]);

  const tabGroups = myGroups.length > 0 ? myGroups.slice(0, 4) : groups.slice(0, 4);

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#DCD4C6] pb-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold tracking-wider text-[#74695D]">
            CLASSIFICAÇÃO EXCLUSIVA POR GRUPO
          </p>
          <h1 className="font-display text-3xl font-bold text-[#2A241E] sm:text-4xl [text-wrap:balance]">
            Ranking dos Grupos de Estudo
          </h1>
          <p className="text-sm leading-relaxed text-[#5A5147]">
            Cada grupo possui sua própria classificação, calculada a partir das leituras
            concluídas e questionários Quizdown dos seus participantes.
          </p>
        </div>

        {myEntry ? (
          <div className="flex items-center gap-4 rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] px-4 py-3">
            <Trophy className="h-6 w-6 shrink-0 text-[#8C6416]" />
            <div>
              <p className="text-xs text-[#74695D]">Sua posição neste grupo</p>
              <p className="font-mono text-base font-bold text-[#2A241E] tabular-nums">
                {myPositionIndex + 1}º de {entries.length} · {myEntry.xp} XP ·{' '}
                {myEntry.progressPct}%
              </p>
            </div>
          </div>
        ) : (
          <Trophy className="hidden h-9 w-9 text-[#74695D] sm:block" />
        )}
      </div>

      {/* Empty state if no study groups exist at all */}
      {groups.length === 0 ? (
        <div className="rounded-2xl border border-[#DCD4C6] bg-[#F3EEE4] p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-[#74695D]" />
          <h2 className="font-display mt-3 text-xl font-bold text-[#2A241E]">
            Nenhum grupo de estudo cadastrado
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5A5147]">
            O ranking do Denken+ funciona exclusivamente dentro dos grupos. Crie um grupo ou
            entre com um código de convite para acompanhar sua classificação com os colegas.
          </p>
          <button
            type="button"
            onClick={onOpenGroups}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#74695D] px-5 py-2.5 text-xs font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A]"
          >
            <UserPlus className="h-4 w-4" />
            Ir para Grupos de Estudo
          </button>
        </div>
      ) : (
        <>
          {/* Group Selector Bar */}
          <section
            aria-label="Selecionar grupo de estudo"
            className="flex flex-col gap-4 rounded-2xl border border-[#DCD4C6] bg-[#F3EEE4] p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Quick Group Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {tabGroups.map((grp) => {
                  const active = grp.id === selectedGroupId;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setSelectedGroupId(grp.id)}
                      className={`whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#74695D] text-[#FFFCF6] shadow-xs'
                          : 'bg-[#FFFCF6] text-[#5A5147] hover:bg-[#DCD4C6]/60 hover:text-[#2A241E]'
                      }`}
                    >
                      {grp.name}
                    </button>
                  );
                })}
              </div>

              {/* Full Group Selector Dropdown */}
              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="group-ranking-select"
                  className="whitespace-nowrap text-xs font-medium text-[#74695D]"
                >
                  Selecionar grupo:
                </label>
                <select
                  id="group-ranking-select"
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="max-w-[240px] rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-3 py-2 text-xs font-semibold text-[#2A241E] focus:border-[#74695D] focus:outline-none"
                >
                  {myGroups.length > 0 && (
                    <optgroup label="Meus grupos">
                      {myGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherGroups.length > 0 && (
                    <optgroup label="Outros grupos disponíveis">
                      {otherGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </div>

            {selectedGroup && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCD4C6] pt-3 text-xs text-[#5A5147]">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="font-semibold text-[#2A241E]">
                    {selectedGroup.name}
                  </strong>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {entries.length}{' '}
                    {entries.length === 1 ? 'participante' : 'participantes'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Código {selectedGroup.invite_code}</span>
                  {selectedGroup.description && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#74695D]">{selectedGroup.description}</span>
                    </>
                  )}
                </div>

                {!isMemberOfSelected && (
                  <button
                    type="button"
                    disabled={joiningGroup}
                    onClick={handleJoinSelectedGroup}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#74695D] bg-[#FFFCF6] px-3 py-1.5 text-xs font-semibold text-[#74695D] transition-colors hover:bg-[#74695D] hover:text-[#FFFCF6] disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {joiningGroup ? 'Ingressando...' : 'Participar deste grupo'}
                  </button>
                )}
              </div>
            )}

            {joinError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {joinError}
              </p>
            )}
          </section>

          {/* Ranking Content */}
          {loadingGroupRanking && entries.length === 0 ? (
            <div className="rounded-2xl border border-[#DCD4C6] bg-[#FFFCF6] p-12 text-center text-sm text-[#74695D]">
              Carregando classificação do grupo...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-[#DCD4C6] bg-[#FFFCF6] p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-[#74695D]" />
              <h2 className="font-display mt-3 text-lg font-bold text-[#2A241E]">
                Este grupo ainda não possui participantes
              </h2>
              <p className="mt-1 text-xs text-[#5A5147]">
                Compartilhe o código do grupo ou ingresse para iniciar a classificação.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Podium for Top 3 */}
              <section aria-label="Pódio dos 3 primeiros colocados" className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#2A241E]">
                    Pódio do Grupo
                  </h2>
                  <span className="text-xs text-[#74695D]">
                    Critério: pontuação acumulada em atividades e Quizdown
                  </span>
                </div>

                <div
                  className={`grid grid-cols-1 gap-5 ${
                    podiumSlots.length === 1
                      ? 'mx-auto max-w-md'
                      : podiumSlots.length === 2
                        ? 'mx-auto max-w-3xl md:grid-cols-2 md:items-end'
                        : 'md:grid-cols-3 md:items-end'
                  }`}
                >
                  {podiumSlots.map(({ entry, rank, orderClass }) => {
                    const style = getPodiumStyle(rank);
                    const isMe = entry.userId === currentUserId;

                    return (
                      <motion.article
                        key={entry.userId}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.25,
                          delay: (rank - 1) * 0.06,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`relative flex flex-col justify-between gap-5 rounded-2xl border p-5 transition-colors ${orderClass} ${style.cardClass} ${style.minHeightClass} ${
                          isMe ? 'ring-1 ring-[#74695D]' : ''
                        }`}
                      >
                        {/* Top rank header */}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${style.accentTextClass}`}
                          >
                            {rank === 1 ? (
                              <Crown className="h-4 w-4" />
                            ) : rank === 2 ? (
                              <Medal className="h-4 w-4" />
                            ) : (
                              <Award className="h-4 w-4" />
                            )}
                            {style.rankLabel}
                          </span>

                          <span className="text-[#74695D]">
                            {ROLE_LABELS[entry.memberRole]}
                            {isMe ? ' · Você' : ''}
                          </span>
                        </div>

                        {/* Avatar + Name + Score */}
                        <div className="flex flex-col items-center gap-3 text-center">
                          <ParticipantAvatar
                            name={entry.fullName}
                            avatarUrl={entry.avatarUrl}
                            size={rank === 1 ? 'lg' : 'md'}
                            rank={rank}
                            ringClassName={style.ringClass}
                            badgeClassName={style.badgeClass}
                            avatarBgClassName={style.avatarBgClass}
                          />

                          <div className="w-full space-y-1">
                            <h3 className="font-display truncate text-lg font-bold text-[#2A241E]">
                              {entry.fullName}
                            </h3>
                            <p
                              className={`font-mono text-2xl font-bold tabular-nums ${style.accentTextClass}`}
                            >
                              {entry.xp} XP
                            </p>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-2 rounded-xl border border-[#DCD4C6]/80 bg-[#FFFCF6]/90 p-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#5A5147]">Progresso</span>
                            <span className="font-mono font-bold text-[#2A241E] tabular-nums">
                              {entry.progressPct}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCD4C6]">
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: Math.max(0, Math.min(1, entry.progressPct / 100)) }}
                              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                              className={`h-full w-full origin-left rounded-full ${style.barFillClass}`}
                            />
                          </div>
                          <p className="text-[11px] text-[#74695D] tabular-nums">
                            {entry.completedMaterials !== null
                              ? `${entry.completedMaterials} de ${entry.totalMaterials} atividades concluídas`
                              : 'Progresso proporcional às atividades'}
                          </p>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              </section>

              {/* Organized Ranked List for 4th Place Onward */}
              {restEntries.length > 0 && (
                <section aria-label="Demais colocações do grupo" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold text-[#2A241E]">
                      Demais participantes
                    </h2>
                    <span className="font-mono text-xs text-[#74695D] tabular-nums">
                      {restEntries.length}{' '}
                      {restEntries.length === 1 ? 'participante' : 'participantes'}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {restEntries.map((entry, idx) => {
                      const position = idx + 4;
                      const isMe = entry.userId === currentUserId;

                      return (
                        <div
                          key={entry.userId}
                          className={`grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-4 py-3.5 transition-colors sm:grid-cols-[52px_minmax(0,1.4fr)_minmax(170px,1fr)_110px] sm:gap-4 ${
                            isMe
                              ? 'border-[#74695D] bg-[#F3EEE4]'
                              : 'border-[#DCD4C6] bg-[#FFFCF6] hover:border-[#BDB3A3]'
                          }`}
                        >
                          {/* Rank Number */}
                          <span className="font-mono text-sm font-bold text-[#74695D] tabular-nums">
                            #{String(position).padStart(2, '0')}
                          </span>

                          {/* Avatar + Identity */}
                          <div className="flex min-w-0 items-center gap-3">
                            <ParticipantAvatar
                              name={entry.fullName}
                              avatarUrl={entry.avatarUrl}
                              size="sm"
                              ringClassName={isMe ? 'ring-2 ring-[#74695D]' : 'ring-1 ring-[#DCD4C6]'}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#2A241E]">
                                {entry.fullName}
                                {isMe && (
                                  <span className="ml-1.5 text-xs font-semibold text-[#74695D]">
                                    (Você)
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-xs text-[#74695D]">
                                {ROLE_LABELS[entry.memberRole]}
                                {entry.completedMaterials !== null
                                  ? ` · ${entry.completedMaterials}/${entry.totalMaterials} atividades`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          {/* Progress Bar (visible sm+) */}
                          <div className="hidden space-y-1.5 sm:block">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#74695D]">Progresso</span>
                              <span className="font-mono font-semibold text-[#2A241E] tabular-nums">
                                {entry.progressPct}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCD4C6]">
                              <div
                                className="h-full rounded-full bg-[#74695D] transition-transform duration-300 origin-left"
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, entry.progressPct / 100))})`,
                                }}
                              />
                            </div>
                          </div>

                          {/* Points */}
                          <div className="text-right">
                            <p className="font-mono text-base font-bold text-[#2A241E] tabular-nums">
                              {entry.xp} XP
                            </p>
                            <p className="font-mono text-[11px] text-[#74695D] tabular-nums sm:hidden">
                              {entry.progressPct}%
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
