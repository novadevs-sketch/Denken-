import { Award, CheckCircle2, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import quizdown from 'quizdown';
import { useMemo, useState } from 'react';
import { decodeBasicHtmlToText, MathText } from './MathText';

interface QuizdownPlayerProps {
  rawMarkdown: string;
  accentColor: string;
  xpReward: number;
  onCompleteQuiz: (score: number, totalQuestions: number) => Promise<void>;
}

export function QuizdownPlayer({
  rawMarkdown,
  accentColor,
  xpReward,
  onCompleteQuiz,
}: QuizdownPlayerProps) {
  const parsed = useMemo(() => {
    try {
      const q = quizdown.parseQuizdown(rawMarkdown, {
        shuffleQuestions: false,
        shuffleAnswers: false,
      });
      return { quiz: q, error: null as string | null };
    } catch (err) {
      return {
        quiz: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [rawMarkdown]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selections, setSelections] = useState<Record<number, number[]>>({});
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [evaluated, setEvaluated] = useState(false);
  const [savingScore, setSavingScore] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (parsed.error || !parsed.quiz || parsed.quiz.questions.length === 0) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900">
        <p className="font-semibold">Não foi possível interpretar este questionário Quizdown.</p>
        <p className="mt-1 text-xs text-amber-800">
          {parsed.error || 'Adicione ao menos uma pergunta com ### e alternativas - [x] / - [ ].'}
        </p>
      </div>
    );
  }

  const questions = parsed.quiz.questions;
  const activeQuestion = questions[currentIndex];
  const currentSelected = selections[currentIndex] || [];

  const toggleAnswer = (answerIdx: number) => {
    if (evaluated) return;
    setSelections((prev) => {
      const existing = prev[currentIndex] || [];
      if (activeQuestion.questionType === 'SingleChoice') {
        return { ...prev, [currentIndex]: [answerIdx] };
      }
      if (existing.includes(answerIdx)) {
        return { ...prev, [currentIndex]: existing.filter((i) => i !== answerIdx) };
      }
      return { ...prev, [currentIndex]: [...existing, answerIdx] };
    });
  };

  const isQuestionCorrect = (qIdx: number): boolean => {
    const q = questions[qIdx];
    const picked = (selections[qIdx] || []).slice().sort((a, b) => a - b);
    const correctIndices = q.answers
      .map((a, idx) => (a.correct ? idx : -1))
      .filter((idx) => idx !== -1)
      .sort((a, b) => a - b);
    return JSON.stringify(picked) === JSON.stringify(correctIndices);
  };

  const totalCorrect = questions.reduce(
    (acc, _q, idx) => acc + (isQuestionCorrect(idx) ? 1 : 0),
    0
  );

  const handleEvaluate = async () => {
    setEvaluated(true);
    setSavingScore(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      await onCompleteQuiz(totalCorrect, questions.length);
      setSavedNotice(true);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar a pontuação no momento.'
      );
    } finally {
      setSavingScore(false);
    }
  };

  const handleReset = () => {
    setSelections({});
    setRevealedHints({});
    setEvaluated(false);
    setSavedNotice(false);
    setSaveError(null);
    setCurrentIndex(0);
  };

  const progressPct = Math.round(((currentIndex + 1) / questions.length) * 100);

  return (
    <div className="space-y-6 rounded-xl border border-[#DCD4C6] bg-[#F3EEE4] p-5 sm:p-7">
      {/* Quizdown Progress Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[#74695D]">
          <span>
            Quizdown · Questão{' '}
            <strong className="font-mono text-[#2A241E] tabular-nums">
              {currentIndex + 1}/{questions.length}
            </strong>
          </span>
          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
            +{xpReward} XP
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCD4C6]">
          <motion.div
            animate={{ width: `${evaluated ? 100 : progressPct}%` }}
            transition={{ duration: 0.25 }}
            className="h-full rounded-full"
            style={{ backgroundColor: accentColor }}
          />
        </div>
      </div>

      {!evaluated ? (
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#74695D]">
              {activeQuestion.questionType === 'MultipleChoice'
                ? 'Múltipla seleção'
                : 'Escolha única'}
            </p>
            <h3 className="font-display text-lg font-semibold leading-snug text-[#2A241E] sm:text-xl">
              <MathText text={decodeBasicHtmlToText(activeQuestion.text)} />
            </h3>
          </div>

          {activeQuestion.hint && (
            <div>
              {!revealedHints[currentIndex] ? (
                <button
                  type="button"
                  onClick={() =>
                    setRevealedHints((prev) => ({ ...prev, [currentIndex]: true }))
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#74695D] hover:text-[#2A241E]"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Ver dica
                </button>
              ) : (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                  <MathText text={decodeBasicHtmlToText(activeQuestion.hint)} />
                </p>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            {activeQuestion.answers.map((ans, idx) => {
              const selected = currentSelected.includes(idx);
              return (
                <button
                  key={ans.id ?? idx}
                  type="button"
                  onClick={() => toggleAnswer(idx)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all active:scale-[0.99] ${
                    selected
                      ? 'border-[#74695D] bg-[#74695D] text-[#FFFCF6]'
                      : 'border-[#DCD4C6] bg-[#FFFCF6] text-[#2A241E] hover:border-[#BDB3A3]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center border text-xs font-bold ${
                      activeQuestion.questionType === 'MultipleChoice'
                        ? 'rounded'
                        : 'rounded-full'
                    } ${
                      selected
                        ? 'border-[#FFFCF6] bg-[#FFFCF6] text-[#74695D]'
                        : 'border-[#BDB3A3] text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                  <span className="flex-1 leading-relaxed">
                    <MathText text={decodeBasicHtmlToText(ans.html)} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCD4C6] pt-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-4 py-2 text-xs font-semibold text-[#2A241E] hover:bg-[#DCD4C6]/40 disabled:opacity-40"
            >
              Anterior
            </button>

            <div className="flex items-center gap-2">
              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="rounded-lg bg-[#74695D] px-5 py-2 text-xs font-semibold text-[#FFFCF6] hover:bg-[#5E544A]"
                >
                  Próxima Questão
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingScore}
                  onClick={handleEvaluate}
                  className="rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                >
                  {savingScore ? 'Registrando...' : 'Finalizar e Corrigir'}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-6"
        >
          {/* Animated Result Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-300 bg-emerald-50 p-5">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-emerald-950">
                  Resultado:{' '}
                  <span className="font-mono tabular-nums">
                    {totalCorrect}/{questions.length}
                  </span>{' '}
                  acertos
                </h3>
                <p className={`text-xs ${saveError ? 'text-red-700' : 'text-emerald-800'}`}>
                  {saveError
                    ? `Erro ao salvar: ${saveError}`
                    : savedNotice
                      ? 'Pontuação salva no Supabase e contabilizada no ranking.'
                      : 'Correção concluída.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DCD4C6] bg-[#FFFCF6] px-4 py-2 text-xs font-semibold text-[#2A241E] hover:bg-[#F3EEE4]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Refazer Quiz
            </button>
          </div>

          {/* Question-by-Question Review */}
          <div className="space-y-3">
            {questions.map((q, qIdx) => {
              const correct = isQuestionCorrect(qIdx);
              const correctTexts = q.answers
                .filter((a) => a.correct)
                .map((a) => decodeBasicHtmlToText(a.html))
                .join(', ');

              return (
                <div
                  key={qIdx}
                  className="space-y-2 rounded-xl border border-[#DCD4C6] bg-[#FFFCF6] p-4"
                >
                  <div className="flex items-start gap-2.5">
                    {correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#2A241E]">
                        <MathText text={decodeBasicHtmlToText(q.text)} />
                      </p>
                      <p className="text-xs text-[#5A5147]">
                        Resposta correta:{' '}
                        <strong className="text-emerald-800">
                          <MathText text={correctTexts} />
                        </strong>
                      </p>
                      {q.explanation && (
                        <p className="text-xs text-[#74695D]">
                          <MathText text={decodeBasicHtmlToText(q.explanation)} />
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
}
