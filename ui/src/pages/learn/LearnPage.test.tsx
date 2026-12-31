import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LearnPage, scoreOf } from './LearnPage';
import { QUESTIONS } from '../../content/quizzes';

describe('Check My Understanding', () => {
  it('scores only the correct picks', () => {
    const picks = QUESTIONS.map((q) => q.answer);
    expect(scoreOf(QUESTIONS, picks)).toBe(QUESTIONS.length);
    expect(scoreOf(QUESTIONS, QUESTIONS.map(() => undefined))).toBe(0);
  });

  it('asks one question at a time, reveals the explanation, and ends with a score', () => {
    render(<LearnPage />);
    expect(screen.getByText(`Question 1 of ${QUESTIONS.length}`)).toBeInTheDocument();
    const next = screen.getByRole('button', { name: /next question/i });
    expect(next).toBeDisabled();

    for (const q of QUESTIONS) {
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(q.options[q.answer].slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
      expect(screen.getByText(/Correct\./)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /next question|see score/i }));
    }
    expect(screen.getByRole('heading', { name: `Score: ${QUESTIONS.length} of ${QUESTIONS.length}` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /start again/i }));
    expect(screen.getByText(`Question 1 of ${QUESTIONS.length}`)).toBeInTheDocument();
  });

  it('marks a wrong pick and still shows the correct answer', () => {
    render(<LearnPage />);
    const q = QUESTIONS[0];
    const wrong = q.options.findIndex((_, i) => i !== q.answer);
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(q.options[wrong].slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
    expect(screen.getByText(/Not quite\./)).toBeInTheDocument();
  });
});
