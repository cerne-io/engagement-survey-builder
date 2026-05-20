import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { buildResponsesCsv, type SurveyResponseRow } from '@/lib/csv';
import type { ExportSettings, SurveyQuestion } from '@/types/survey';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Props {
  settings: ExportSettings;
  questions: SurveyQuestion[];
  fetchSample: (limit: number) => Promise<SurveyResponseRow[]>;
  defaultRowLimit?: number;
}

/** Parse our quote-all CSV (every cell wrapped in "...") into rows. */
function parseCsv(csv: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === delimiter) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const ROW_OPTIONS = [3, 5, 10, 25];

export function CsvPreview({ settings, questions, fetchSample, defaultRowLimit = 3 }: Props) {
  const [rowLimit, setRowLimit] = useState<number>(defaultRowLimit);
  const [sample, setSample] = useState<SurveyResponseRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [usedFallback, setUsedFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSample(rowLimit).then((rows) => {
      if (cancelled) return;
      if (rows.length === 0) {
        // Synthetic fallback row from current questions, with empty answers.
        const synthetic: SurveyResponseRow = {
          id: 'example-id',
          questions_snapshot: questions as unknown,
          answers: {},
        };
        setSample([synthetic]);
        setUsedFallback(true);
      } else {
        setSample(rows);
        setUsedFallback(false);
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [fetchSample, questions, rowLimit]);

  const parsed = useMemo(() => {
    if (!sample) return null;
    const csv = buildResponsesCsv(sample, settings);
    return parseCsv(csv, settings.delimiter);
  }, [sample, settings]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground py-3">
        <Loader2 className="h-3 w-3 animate-spin" /> Loading preview…
      </div>
    );
  }

  if (!parsed || parsed.length === 0) {
    return <div className="text-xs text-muted-foreground py-3">Nothing to preview.</div>;
  }

  const [headers, ...dataRows] = parsed;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold">Preview</p>
        <div className="flex items-center gap-2">
          {usedFallback && (
            <p className="text-[11px] text-muted-foreground italic">
              No responses — column structure only
            </p>
          )}
          <Select value={String(rowLimit)} onValueChange={(v) => setRowLimit(Number(v))}>
            <SelectTrigger className="h-7 w-[88px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROW_OPTIONS.map((n) => (
                <SelectItem key={n} value={String(n)} className="text-xs">
                  {n} rows
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="border rounded-md overflow-auto max-h-48 bg-muted/30">
        <table className="text-[11px] font-mono w-full">
          <thead className="bg-muted sticky top-0">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="text-left px-2 py-1.5 font-semibold whitespace-nowrap border-r last:border-r-0">
                  {h || <span className="text-muted-foreground">∅</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dataRows.map((r, i) => (
              <tr key={i} className="border-t">
                {r.map((c, j) => (
                  <td key={j} className="px-2 py-1 whitespace-nowrap border-r last:border-r-0 max-w-[180px] truncate">
                    {c || <span className="text-muted-foreground">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {headers.length} columns · delimiter shown as visual columns; cells in the actual file are quoted.
      </p>
    </div>
  );
}