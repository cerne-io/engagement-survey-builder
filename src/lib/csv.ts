import type { ChoiceOption, SurveyQuestion, TriangleConfig, ExportSettings } from '@/types/survey';
import { DEFAULT_EXPORT_SETTINGS } from '@/types/survey';

export interface SurveyResponseRow {
  id: string;
  questions_snapshot: unknown;
  answers: unknown;
}

const LAYOUT_TYPES = new Set([
  'section-heading',
  'description',
  'page-break',
  'separator',
  'spacer',
]);

function escapeCell(value: string): string {
  // Normalize newlines, then wrap in quotes and double internal quotes.
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Neutralize spreadsheet formula triggers (even with leading spaces/tabs) by
  // prefixing with a single quote so Excel/LibreOffice/Sheets treat the cell as literal text.
  // Include pipe (|) as it's a DDE trigger in some spreadsheet programs.
  // \t and \r are excluded from the trigger set: \t is already consumed by the
  // leading whitespace group, and \r can never appear here after normalization.
  const safe = /^[ \t]*[=+\-@|]/.test(normalized) ? `'${normalized}` : normalized;
  return `"${safe.replace(/"/g, '""')}"`;
}

function findOptionLabel(options: ChoiceOption[] | undefined, id: unknown): string {
  if (!options || typeof id !== 'string') return typeof id === 'string' ? id : '';
  const opt = options.find((o) => o.id === id);
  return opt?.label ?? id;
}

/**
 * Normalize a single-select answer to its option id.
 * Single-select inputs in PreviewMode share the multi-select state shape and
 * store picks as 1-element arrays (e.g. `["option-id"]`). Older or future code
 * paths may store a plain string. Accept both.
 */
function normalizeSingleSelectId(answer: unknown): string | null {
  const raw = Array.isArray(answer) ? answer[0] : answer;
  if (raw === undefined || raw === null || raw === '') return null;
  return typeof raw === 'string' ? raw : String(raw);
}

interface QuestionColumn {
  header: string;
  getCell: (answer: unknown, hasKey: boolean) => string;
}

/** Slugified base header for a question, honoring the optional exportName override. */
function headerBase(question: SurveyQuestion): string {
  const raw = question.exportName?.trim() || question.label;
  return slugifyUnderscore(raw);
}

function fmt01(v: number): string {
  // Clamp to [0,1] then format with 3 decimals.
  const c = Math.max(0, Math.min(1, v));
  return c.toFixed(3);
}

/**
 * Convert a TrianglePicker x/y position (each 0..100 in the SVG bounding box)
 * into three barycentric weights (top, bottomLeft, bottomRight) summing to 1.
 *
 * Geometry mirrors TrianglePicker.tsx: top vertex at (50, 0), bottom-left at
 * (0, 100), bottom-right at (100, 100) within the normalized 0..100 box.
 */
function barycentricFromTrianglePosition(x: number, y: number): {
  top: number;
  bottomLeft: number;
  bottomRight: number;
} {
  const TX = 50, TY = 0;
  const LX = 0, LY = 100;
  const RX = 100, RY = 100;

  const denom = (LY - RY) * (TX - RX) + (RX - LX) * (TY - RY);
  let wTop = ((LY - RY) * (x - RX) + (RX - LX) * (y - RY)) / denom;
  let wLeft = ((RY - TY) * (x - RX) + (TX - RX) * (y - RY)) / denom;
  let wRight = 1 - wTop - wLeft;

  // Numerical safety: clamp small negatives, renormalize.
  wTop = Math.max(0, wTop);
  wLeft = Math.max(0, wLeft);
  wRight = Math.max(0, wRight);
  const sum = wTop + wLeft + wRight;
  if (sum > 0) {
    wTop /= sum;
    wLeft /= sum;
    wRight /= sum;
  }
  return { top: wTop, bottomLeft: wLeft, bottomRight: wRight };
}

function columnsForQuestion(question: SurveyQuestion): QuestionColumn[] {
  const base = headerBase(question);

  switch (question.type) {
    // -------- Triad: 3 barycentric apex columns --------
    case 'triangle': {
      const cfg: TriangleConfig | undefined = question.triangleConfig;
      const top = slugifyUnderscore(cfg?.topLabel ?? 'top');
      const left = slugifyUnderscore(cfg?.bottomLeftLabel ?? 'bottom_left');
      const right = slugifyUnderscore(cfg?.bottomRightLabel ?? 'bottom_right');
      const apexCell =
        (which: 'top' | 'bottomLeft' | 'bottomRight') =>
        (answer: unknown): string => {
          if (!answer || answer === 'N/A') return '';
          if (typeof answer !== 'object' || !('x' in (answer as object)) || !('y' in (answer as object))) return '';
          const p = answer as { x: number; y: number };
          if (typeof p.x !== 'number' || typeof p.y !== 'number') return '';
          const w = barycentricFromTrianglePosition(p.x, p.y);
          return fmt01(w[which]);
        };
      return [
        { header: `${base}_${top}`, getCell: apexCell('top') },
        { header: `${base}_${left}`, getCell: apexCell('bottomLeft') },
        { header: `${base}_${right}`, getCell: apexCell('bottomRight') },
      ];
    }

    // -------- Dyad (slider): single right-pole proportion column --------
    case 'slider': {
      const cfg = question.sliderConfig;
      const left = slugifyUnderscore(cfg?.leftLabel ?? 'left');
      const right = slugifyUnderscore(cfg?.rightLabel ?? 'right');
      const min = cfg?.min ?? 0;
      const max = cfg?.max ?? 100;
      const range = max - min || 1;
      const header = question.exportName?.trim()
        ? base
        : `${base}_${left}_vs_${right}`;
      return [
        {
          header,
          getCell: (answer) => {
            if (answer === undefined || answer === null || answer === '' || answer === 'N/A') return '';
            if (typeof answer !== 'number') return '';
            return fmt01((answer - min) / range);
          },
        },
      ];
    }

    // -------- Stones (slider rating): one 0-1 column per item --------
    case 'slider-rating': {
      const items = question.sliderRatingConfig?.items ?? [];
      return items.map((item) => ({
        header: `${base}_${slugifyUnderscore(item.label)}`,
        getCell: (answer) => {
          if (!answer || answer === 'N/A' || typeof answer !== 'object' || Array.isArray(answer)) return '';
          const map = answer as Record<string, unknown>;
          const v = map[item.id];
          if (typeof v !== 'number') return '';
          return fmt01(v / 100);
        },
      }));
    }

    // -------- Star rating: normalized 0-1 (5-star scale) --------
    case 'star-rating': {
      const maxStars = 5;
      return [
        {
          header: base,
          getCell: (answer) => {
            if (answer === undefined || answer === null || answer === '' || answer === 'N/A') return '';
            if (typeof answer !== 'number') return '';
            return fmt01(answer / maxStars);
          },
        },
      ];
    }

    // -------- Multi-select: one binary column per option --------
    case 'checkboxes': {
      const options = question.options ?? [];
      return options.map((opt) => ({
        header: `${base}_${slugifyUnderscore(opt.label)}`,
        getCell: (answer, hasKey) => {
          if (!hasKey) return '';
          if (answer === 'N/A') return '';
          if (!Array.isArray(answer)) return '0';
          return (answer as unknown[]).includes(opt.id) ? '1' : '0';
        },
      }));
    }

    // -------- Image ranking: one column per option, value = 1-based rank --------
    case 'image-ranking': {
      const options = question.options ?? [];
      return options.map((opt) => ({
        header: `${base}_${slugifyUnderscore(opt.label)}`,
        getCell: (answer) => {
          if (!Array.isArray(answer)) return '';
          const idx = (answer as Array<{ id?: string }>).findIndex((o) => o && o.id === opt.id);
          return idx >= 0 ? String(idx + 1) : '';
        },
      }));
    }

    // -------- Single-select: one column with the chosen option label --------
    case 'multiple-choice':
    case 'dropdown':
    case 'image-choice':
    case 'likert-scale':
      return [
        {
          header: base,
          getCell: (answer) => {
            if (answer === undefined || answer === null || answer === '' || answer === 'N/A') return '';
            const id = normalizeSingleSelectId(answer);
            if (id === null) return '';
            return findOptionLabel(question.options, id);
          },
        },
      ];

    // -------- Image marker: kept descriptive (single column) --------
    case 'image-marker':
      return [
        {
          header: base,
          getCell: (answer) => {
            if (!Array.isArray(answer)) return '';
            const defs = question.imageMarkerConfig?.markerDefinitions ?? [];
            return (answer as Array<{ x: number; y: number; definitionId?: string }>)
              .map((m) => {
                const def = defs.find((d) => d.id === m.definitionId);
                const label = def?.label ?? question.imageMarkerConfig?.markerLabel ?? 'marker';
                return `${label}@${m.x.toFixed(3)},${m.y.toFixed(3)}`;
              })
              .join('; ');
          },
        },
      ];

    // -------- Free text / contact / date --------
    case 'short-answer':
    case 'long-answer':
    case 'email':
    case 'phone':
    case 'date-picker':
      return [
        {
          header: base,
          getCell: (answer) => {
            if (answer === undefined || answer === null || answer === '' || answer === 'N/A') return '';
            return typeof answer === 'string' ? answer : String(answer);
          },
        },
      ];

    default:
      return [
        {
          header: base,
          getCell: (answer) => {
            if (answer === undefined || answer === null || answer === '' || answer === 'N/A') return '';
            return typeof answer === 'string' ? answer : JSON.stringify(answer);
          },
        },
      ];
  }
}

export function buildResponsesCsv(
  responses: SurveyResponseRow[],
  settings: ExportSettings = DEFAULT_EXPORT_SETTINGS,
): string {
  const delimiter = settings.delimiter;
  const idHeader = settings.responseId.columnName?.trim() || 'response_id';
  const idMode = settings.responseId.mode;
  // 1. Build union of questions across snapshots (preserving first-seen order).
  const questionMap = new Map<string, SurveyQuestion>();
  const order: string[] = [];
  for (const r of responses) {
    const snapshot = (r.questions_snapshot as SurveyQuestion[] | null) ?? [];
    for (const q of snapshot) {
      if (!q || !q.id || LAYOUT_TYPES.has(q.type)) continue;
      if (!questionMap.has(q.id)) {
        questionMap.set(q.id, q);
        order.push(q.id);
      }
    }
  }

  // 2. Expand each question into one or more columns.
  const perQuestionColumns: { qid: string; columns: QuestionColumn[] }[] = order.map((qid) => ({
    qid,
    columns: columnsForQuestion(questionMap.get(qid)!),
  }));

  // 3. Disambiguate duplicate column headers by appending _2, _3, ... in order.
  const seen = new Map<string, number>();
  const flatColumns: { qid: string; header: string; getCell: QuestionColumn['getCell'] }[] = [];
  for (const { qid, columns } of perQuestionColumns) {
    for (const c of columns) {
      const count = seen.get(c.header) ?? 0;
      const header = count === 0 ? c.header : `${c.header}_${count + 1}`;
      seen.set(c.header, count + 1);
      flatColumns.push({ qid, header, getCell: c.getCell });
    }
  }

  // 4. Compose rows.
  const headers = [idHeader, ...flatColumns.map((c) => c.header)];
  const lines = [headers.map(escapeCell).join(delimiter)];

  responses.forEach((r, i) => {
    const answers = (r.answers as Record<string, unknown>) ?? {};
    const cells = [idMode === 'sequential' ? String(i + 1) : r.id];
    for (const c of flatColumns) {
      cells.push(
        c.getCell(answers[c.qid], Object.prototype.hasOwnProperty.call(answers, c.qid))
      );
    }
    lines.push(cells.map(escapeCell).join(delimiter));
  });

  return lines.join('\n');
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'survey'
  );
}

export function slugifyUnderscore(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'q'
  );
}

export function downloadCsv(filename: string, csv: string): void {
  // Prepend BOM so Excel detects UTF-8.
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
