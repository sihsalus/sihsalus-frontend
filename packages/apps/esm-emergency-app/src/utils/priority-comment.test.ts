import { getVisitReason, maxExplanationLength, maxReasonLength, toPriorityComment } from './priority-comment';

describe('toPriorityComment', () => {
  it('keeps the reason for the visit apart from the explanation of the priority', () => {
    const comment = toPriorityComment(' Dolor abdominal ', 'Menos urgente que Prioridad II: cede con reposo ');
    expect(comment).toBe('Dolor abdominal\nMenos urgente que Prioridad II: cede con reposo');
    expect(getVisitReason(comment)).toBe('Dolor abdominal');
  });

  it('has only the reason when there is nothing to explain', () => {
    expect(toPriorityComment('Dolor abdominal')).toBe('Dolor abdominal');
  });

  it('fits in what the server keeps', () => {
    const explanation = `Menos urgente que Prioridad III: ${'b'.repeat(maxExplanationLength)}`;
    const comment = toPriorityComment('a'.repeat(maxReasonLength), explanation);
    expect(comment.length).toBeLessThanOrEqual(255);
    expect(comment.endsWith(explanation)).toBe(true);
  });
});

describe('getVisitReason', () => {
  it('is empty when nobody wrote it', () => {
    expect(getVisitReason(null)).toBe('');
    expect(getVisitReason(undefined)).toBe('');
  });
});
