declare module 'quizdown' {
  export interface QuizdownAnswer {
    id: number;
    html: string;
    correct: boolean;
    comment: string;
  }

  export interface QuizdownQuestion {
    text: string;
    explanation: string;
    hint: string;
    questionType: 'MultipleChoice' | 'SingleChoice' | 'Sequence';
    answers: QuizdownAnswer[];
  }

  export interface QuizdownParsedQuiz {
    questions: QuizdownQuestion[];
    config: Record<string, unknown>;
  }

  export interface QuizdownApi {
    parseQuizdown: (rawQuizdown: string, config?: Record<string, unknown>) => QuizdownParsedQuiz;
    createApp: (rawQuizdown: string, node: Element, config?: Record<string, unknown>) => unknown;
    init: (config?: Record<string, unknown>) => void;
  }

  const quizdown: QuizdownApi;
  export default quizdown;
}
