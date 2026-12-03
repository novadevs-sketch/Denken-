import { Check, Copy, Plus, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabaseClient';
import type { GroupMember, Profile, StudyGroup } from '../types/denken';

interface GroupsViewProps {
  profile: Profile;
  groups: StudyGroup[];
  memberships: GroupMember[];
  onRefreshData: () => Promise<void>;
}

export function GroupsView({
  profile,
  groups,
  memberships,
  onRefreshData,
}: GroupsViewProps) {
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const myGroupIds = new Set(
    memberships.filter((m) => m.user_id === profile.id).map((m) => m.group_id)
  );

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !groupName.trim()) return;
    setFeedback(null);

    const code = `DK-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const { data: created, error } = await supabase
      .from('study_groups')
      .insert({
        name: groupName.trim(),
        description: groupDesc.trim(),
        invite_code: code,
        created_by: profile.id,
      })
      .select('id')
      .single();

    if (error) {
      setFeedback(error.message);
      return;
    }

    if (created?.id) {
      const { error: memberError } = await supabase.from('group_members').insert({
        group_id: created.id,
        user_id: profile.id,
        member_role: 'owner',
      });
      if (memberError) {
        setFeedback(`Grupo criado, mas houve erro ao adicionar você: ${memberError.message}`);
        await onRefreshData();
        return;
      }
    }

    setGroupName('');
    setGroupDesc('');
    setFeedback('Grupo criado com sucesso.');
    await onRefreshData();
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !inviteCodeInput.trim()) return;
    setFeedback(null);

    const { data: targetGroup, error: lookupError } = await supabase
      .from('study_groups')
      .select('id, name')
      .eq('invite_code', inviteCodeInput.trim().toUpperCase())
      .maybeSingle();

    if (lookupError) {
      setFeedback(`Erro ao buscar código de convite: ${lookupError.message}`);
      return;
    }

    if (!targetGroup) {
      setFeedback('Código de convite não encontrado.');
      return;
    }

    const { error } = await supabase.from('group_members').insert({
      group_id: targetGroup.id,
      user_id: profile.id,
      member_role: 'member',
    });

    if (error) {
      setFeedback('Você já participa deste grupo ou não foi possível ingressar.');
      return;
    }

    setInviteCodeInput('');
    setFeedback(`Você entrou no grupo ${targetGroup.name}.`);
    await onRefreshData();
  };

  const handleCopyInvite = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="mx-auto max-w-[1320px] space-y-8 px-4 py-10 sm:px-6">
      <div className="border-b border-[#DCD4C6] pb-6">
        <p className="text-xs font-semibold tracking-wider text-[#74695D]">
          ESTUDO COLABORATIVO
        </p>
        <h1 className="font-display mt-2 text-3xl font-bold text-[#2A241E] sm:text-4xl">
          Grupos de Estudo
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#5A5147]">
          Crie grupos por turma ou prova, compartilhe códigos de convite e acompanhe a
          evolução coletiva mantendo suas anotações pessoais privadas.
        </p>
      </div>

      {feedback && (
        <p className="rounded-lg border border-[#BDB3A3] bg-[#F3EEE4] px-4 py-2.5 text-xs font-medium text-[#2A241E]">
          {feedback}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          {/* Join Group */}
          <form
            onSubmit={handleJoinByCode}
            className="space-y-3 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 shadow-xs"
          >
            <h2 className="font-display flex items-center gap-2 text-base font-semibold text-[#2A241E]">
              <UserPlus className="h-4 w-4 text-[#74695D]" />
              Entrar com código de convite
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value)}
                placeholder="Ex: DK-8A4F2"
                className="flex-1 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 font-mono text-xs uppercase text-[#2A241E] placeholder-[#8E8275] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A]"
              >
                Ingressar
              </button>
            </div>
          </form>

          {/* Create Group */}
          <form
            onSubmit={handleCreateGroup}
            className="space-y-3 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 shadow-xs"
          >
            <h2 className="font-display flex items-center gap-2 text-base font-semibold text-[#2A241E]">
              <Plus className="h-4 w-4 text-[#74695D]" />
              Criar novo grupo
            </h2>
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Nome do grupo (ex: Medicina Turma B)"
              className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-sm text-[#2A241E] placeholder-[#8E8275] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
            />
            <textarea
              rows={2}
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Objetivo ou foco do grupo..."
              className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-3 py-2 text-xs text-[#2A241E] placeholder-[#8E8275] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#74695D] py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A]"
            >
              Criar Grupo
            </button>
          </form>
        </div>

        <div className="space-y-4 lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-[#2A241E]">
            Grupos disponíveis ({groups.length})
          </h2>

          {groups.length === 0 ? (
            <div className="rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-8 text-center text-xs text-[#74695D]">
              Nenhum grupo criado ainda. Crie o primeiro grupo ao lado para convidar colegas.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {groups.map((grp) => {
                const membersCount = memberships.filter((m) => m.group_id === grp.id).length;
                const isMember = myGroupIds.has(grp.id);

                return (
                  <div
                    key={grp.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-5 shadow-xs transition-colors hover:border-[#BDB3A3]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs text-[#74695D]">
                          <Users className="h-3.5 w-3.5 text-[#74695D]" />
                          {membersCount} participantes
                        </span>
                        {isMember && (
                          <span className="text-xs font-semibold text-emerald-700">
                            Participando
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#2A241E]">
                        {grp.name}
                      </h3>
                      {grp.description && (
                        <p className="text-xs leading-relaxed text-[#5A5147]">
                          {grp.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-[#DCD4C6] pt-3">
                      <span className="font-mono text-xs text-[#5A5147]">
                        Código: <strong className="text-[#2A241E]">{grp.invite_code}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyInvite(grp.invite_code)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#74695D] hover:text-[#2A241E]"
                      >
                        {copiedCode === grp.invite_code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
