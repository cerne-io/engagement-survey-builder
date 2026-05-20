import { describe, it, expect } from 'vitest';
import { buildResponsesCsv, type SurveyResponseRow } from '@/lib/csv';
import type { SurveyQuestion } from '@/types/survey';

describe('buildResponsesCsv single-select normalization', () => {
  const question: SurveyQuestion = {
    id: 'q1',
    type: 'multiple-choice',
    label: 'Gender',
    required: false,
    placeholder: '',
    options: [
      { id: 'f', label: 'Female' },
      { id: 'm', label: 'Male' },
    ],
  };

  it('exports multiple-choice answers saved as a 1-element array', () => {
    const rows: SurveyResponseRow[] = [
      { id: 'r1', questions_snapshot: [question], answers: { q1: ['f'] } },
    ];
    const csv = buildResponsesCsv(rows);
    expect(csv).toContain('"Female"');
  });

  it('also exports multiple-choice answers saved as a plain string', () => {
    const rows: SurveyResponseRow[] = [
      { id: 'r1', questions_snapshot: [question], answers: { q1: 'm' } },
    ];
    const csv = buildResponsesCsv(rows);
    expect(csv).toContain('"Male"');
  });

  it('emits an empty cell when the answer is missing', () => {
    const rows: SurveyResponseRow[] = [
      { id: 'r1', questions_snapshot: [question], answers: {} },
    ];
    const csv = buildResponsesCsv(rows);
    const lines = csv.split('\n');
    expect(lines[1]).toBe('"r1",""');
  });

  it('escapes cells starting with formula trigger characters, even with leading spaces/tabs', () => {
    const formulaQuestion: SurveyQuestion = {
      id: 'q_formula',
      type: 'short-answer',
      label: 'Formula',
      required: false,
      placeholder: '',
    };
    const rows: SurveyResponseRow[] = [
      { id: 'r1', questions_snapshot: [formulaQuestion], answers: { q_formula: ' =cmd|' } },
      { id: 'r2', questions_snapshot: [formulaQuestion], answers: { q_formula: '\t-1+2' } },
      { id: 'r3', questions_snapshot: [formulaQuestion], answers: { q_formula: '@sum(A1:A2)' } },
      { id: 'r4', questions_snapshot: [formulaQuestion], answers: { q_formula: ' +123' } },
    ];
    const csv = buildResponsesCsv(rows);
    const lines = csv.split('\n');
    expect(lines[1]).toContain('"\' =cmd|"');
    expect(lines[2]).toContain('"\'\t-1+2"');
    expect(lines[3]).toContain('"\'@sum(A1:A2)"');
    expect(lines[4]).toContain('"\' +123"');
  });
});