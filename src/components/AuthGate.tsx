import { BookOpen, Lock, Mail, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabaseClient';

interface AuthGateProps {
  onAuthenticated: () => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onAuthenticated();
      } else {
        const cleanName = fullName.trim() || email.split('@')[0];

        try {
          const instantRes = await fetch('/api/auth/instant-signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, fullName: cleanName }),
          });

          const contentType = instantRes.headers.get('content-type') || '';

          if (instantRes.ok && contentType.includes('application/json')) {
            const { error: loginErr } = await supabase.auth.signInWithPassword({ email, password });
            if (loginErr) throw loginErr;
            onAuthenticated();
            return;
          }

          if (
            contentType.includes('application/json') &&
            instantRes.status !== 503 &&
            instantRes.status !== 404 &&
            instantRes.status !== 405
          ) {
            const errBody = (await instantRes.json()) as { error?: string };
            throw new Error(errBody.error || 'Não foi possível criar a conta.');
          }
        } catch (err) {
          if (err instanceof Error && err.message && !err.message.includes('fetch')) {
            // Only rethrow explicit API validation errors; network/static errors fall through to Supabase signUp
            if (
              !err.message.includes('Unexpected token') &&
              !err.message.includes('JSON')
            ) {
              throw err;
            }
          }
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: cleanName },
          },
        });
        if (error) throw error;

        if (data.session) {
          onAuthenticated();
          return;
        }

        const { data: loginData, error: loginAfterSignUpErr } =
          await supabase.auth.signInWithPassword({ email, password });

        if (!loginAfterSignUpErr && loginData.session) {
          onAuthenticated();
          return;
        }

        setInfoMsg(
          'Conta criada, mas o Supabase está exigindo confirmação por e-mail. Para liberar entrada direta sem verificar no Gmail, desative "Confirm email" em Authentication > Providers > Email no painel do Supabase (ou adicione SUPABASE_SERVICE_ROLE_KEY nos Secrets).'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-[calc(100vh-68px)] items-center justify-center overflow-hidden bg-[#FFFCF6] px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FFFCF6] via-[#F3EEE4]/65 to-[#FFFCF6]" />

      <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#DCD4C6] bg-[#FFFCF6] shadow-xl md:grid-cols-2">
        <div className="flex flex-col justify-between bg-[#74695D] p-8 text-[#FFFCF6]">
          <div className="space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFFCF6]/15">
              <BookOpen className="h-6 w-6 text-[#FFFCF6]" />
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight">
              Sua biblioteca digital de estudos em branco e cáqui.
            </h1>
            <p className="text-sm leading-relaxed text-[#F3EEE4]">
              Explore livros interativos em 3D, personalize o significado de cada cor nas
              suas marcações e revise automaticamente conteúdos difíceis com seu grupo.
            </p>
          </div>
          <div className="mt-8 space-y-1 border-t border-[#FFFCF6]/20 pt-4 text-xs text-[#F3EEE4]">
            <p>Anotações individuais protegidas por conta</p>
            <p>Questionários Quizdown · Vídeos YouTube · Busca Semântica</p>
          </div>
        </div>

        <div className="bg-[#FFFCF6] p-8">
          <div className="mb-6 flex gap-1.5 rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[#74695D] text-[#FFFCF6]'
                  : 'text-[#74695D] hover:text-[#2A241E]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-[#74695D] text-[#FFFCF6]'
                  : 'text-[#74695D] hover:text-[#2A241E]'
              }`}
            >
              Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A5147]">
                  Nome completo
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4]/60 py-2.5 pl-10 pr-3 text-sm text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5A5147]">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4]/60 py-2.5 pl-10 pr-3 text-sm text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5A5147]">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74695D]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-lg border border-[#DCD4C6] bg-[#F3EEE4]/60 py-2.5 pl-10 pr-3 text-sm text-[#2A241E] placeholder-[#BDB3A3] focus:border-[#74695D] focus:bg-[#FFFCF6] focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                {errorMsg}
              </p>
            )}

            {infoMsg && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#74695D] py-2.5 text-sm font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A] disabled:opacity-60"
            >
              {loading
                ? 'Conectando...'
                : mode === 'login'
                ? 'Acessar Biblioteca'
                : 'Criar Minha Conta'}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
