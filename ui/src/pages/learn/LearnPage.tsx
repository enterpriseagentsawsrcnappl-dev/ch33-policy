import { useMemo, useState } from 'react';
import { Icon } from '../../components/icons';
import { PageHeader, Pill } from '../../components/ui';
import { QUESTIONS, type Question } from '../../content/quizzes';

/** Score for a set of picked answers (index per question). Exported for tests. */
export function scoreOf(questions: Question[], picks: (number | undefined)[]): number {
  return questions.reduce((n, q, i) => (picks[i] === q.answer ? n + 1 : n), 0);
}

export function LearnPage() {
  const questions = QUESTIONS;
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<(number | undefined)[]>(() => questions.map(() => undefined));
  const [revealed, setRevealed] = useState(false);
  const done = index >= questions.length;
  const q = questions[Math.min(index, questions.length - 1)];
  const picked = picks[index];
  const score = useMemo(() => scoreOf(questions, picks), [questions, picks]);

  function choose(option: number) {
    if (revealed) return;
    setPicks((prev) => prev.map((p, i) => (i === index ? option : p)));
    setRevealed(true);
  }

  function next() {
    setIndex((i) => i + 1);
    setRevealed(false);
  }

  function restart() {
    setPicks(questions.map(() => undefined));
    setIndex(0);
    setRevealed(false);
  }

  const progress = Math.round((Math.min(index, questions.length) / questions.length) * 100);

  return (
    <>
      <PageHeader
        title="Check My Understanding"
        subtitle={`${questions.length} questions from this project's code, README and tests. One correct answer each.`}
      />

      <div className="quiz-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <div className="quiz-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {done ? (
        <section className="card quiz-done" aria-live="polite">
          <h2>Score: {score} of {questions.length}</h2>
          <p className="muted">Each explanation names the file that decides the answer.</p>
          <button type="button" className="btn btn-primary" onClick={restart}>
            <Icon name="refresh" size={16} /> Start again
          </button>
        </section>
      ) : (
        <section className="card" aria-labelledby="quiz-q">
          <div className="card-head">
            <span className="small muted">Question {index + 1} of {questions.length}</span>
            <Pill tone="info">Score so far {score}</Pill>
          </div>
          <h2 id="quiz-q" className="quiz-question">{q.question}</h2>
          <div role="radiogroup" aria-labelledby="quiz-q">
            {q.options.map((opt, i) => {
              const isCorrect = i === q.answer;
              const cls = revealed ? (isCorrect ? 'option option-correct' : i === picked ? 'option option-wrong' : 'option') : 'option';
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={picked === i}
                  className={`${cls} reveal-option`}
                  onClick={() => choose(i)}
                  disabled={revealed && picked !== i && !isCorrect}
                >
                  <span className="option-letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span> {opt}
                </button>
              );
            })}
          </div>
          {revealed && (
            <div className="explain-box" role="status">
              <strong>{picked === q.answer ? 'Correct.' : 'Not quite.'}</strong> {q.explanation}
            </div>
          )}
          <div className="page-actions" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-primary" onClick={next} disabled={!revealed}>
              {index === questions.length - 1 ? 'See score' : 'Next question'}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
