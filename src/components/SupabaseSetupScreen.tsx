import { Check, Copy, Database, KeyRound, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { IntegrationStatus } from '../types/denken';

export function SupabaseSetupScreen() {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [schemaSql, setSchemaSql] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((data: IntegrationStatus) => setStatus(data))
      .catch(() => undefined);

    fetch('/api/supabase/schema-sql')
      .then((r) => (r.ok ? r.text() : ''))
      .then((sql) => setSchemaSql(sql))
      .catch(() => undefined);
  }, []);

  const handleCopySql = async () => {
    if (!schemaSql) return;
    await navigator.clipboard.writeText(schemaSql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="mx-auto max-w-[1080px] px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-[#DCD4C6] pb-8">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold tracking-wider text-[#74695D]">
              CONFIGURAÇÃO INICIAL DO BACKEND SUPABASE
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#2A241E] sm:text-4xl">
              Conecte seu projeto Supabase ao Denken+
            </h1>
            <p className="text-base leading-relaxed text-[#5A5147]">
              O Supabase é a única fonte central de autenticação, banco de dados, anotações
              isoladas por RLS, armazenamento de PDFs e pesquisa vetorial{' '}
              <code className="rounded bg-[#F3EEE4] px-1.5 py-0.5 text-[#2A241E]">pgvector</code>.
            </p>
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] text-[#74695D]">
            <Database className="h-7 w-7" />
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section className="space-y-4">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[#2A241E]">
              <KeyRound className="h-5 w-5 text-[#74695D]" />
              1. Adicione os Secrets no ambiente
            </h2>
            <p className="text-sm leading-relaxed text-[#5A5147]">
              No painel <strong>Settings &gt; Secrets</strong>, configure as chaves do seu
              projeto Supabase e reinicie o servidor:
            </p>
            <div className="space-y-2 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-4 font-mono text-xs text-[#2A241E]">
              <div className="flex items-center justify-between py-1">
                <span>VITE_SUPABASE_URL</span>
                <span className={status?.supabase.configured ? 'font-semibold text-emerald-700' : 'text-[#74695D]'}>
                  {status?.supabase.configured ? 'Configurada' : 'Pendente'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>VITE_SUPABASE_ANON_KEY</span>
                <span className={status?.supabase.configured ? 'font-semibold text-emerald-700' : 'text-[#74695D]'}>
                  {status?.supabase.configured ? 'Configurada' : 'Pendente'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>SUPABASE_SERVICE_ROLE_KEY</span>
                <span className={status?.supabase.hasServiceRole ? 'font-semibold text-emerald-700' : 'text-[#74695D]'}>
                  {status?.supabase.hasServiceRole ? 'Configurada' : 'Opcional (Indexação pgvector)'}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#DCD4C6] pt-2">
                <span>YOUTUBE_API_KEY</span>
                <span className={status?.youtube.configured ? 'font-semibold text-emerald-700' : 'text-[#74695D]'}>
                  {status?.youtube.configured ? 'Configurada' : 'Opcional (Busca YouTube v3)'}
                </span>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-[#2A241E]">
                <Terminal className="h-5 w-5 text-[#74695D]" />
                2. Execute o Schema SQL no Supabase
              </h2>
              <button
                type="button"
                onClick={handleCopySql}
                disabled={!schemaSql}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#74695D] px-3.5 py-2 text-xs font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A] disabled:opacity-50"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'SQL copiado' : 'Copiar schema.sql'}
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#5A5147]">
              Cole o conteúdo no <strong>SQL Editor</strong> do Supabase. Ele cria todas as
              tabelas, habilita <code className="rounded bg-[#F3EEE4] px-1 text-[#2A241E]">pgvector</code>, ativa RLS
              individual, cria o bucket de PDFs e semeia as 7 matérias vibrantes.
            </p>
            <pre className="max-h-64 overflow-auto rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-4 font-mono text-xs leading-relaxed text-[#2A241E]">
              {schemaSql || 'Carregando schema SQL...'}
            </pre>
          </section>
        </div>
      </div>
    </main>
  );
}
