import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DEFAULT_EXPORT_SETTINGS, type ExportSettings } from '@/types/survey';
import { ExportSettingsForm } from './ExportSettingsForm';
import { CsvPreview } from './CsvPreview';
import type { SurveyResponseRow } from '@/lib/csv';
import type { SurveyQuestion } from '@/types/survey';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: ExportSettings | null;
  onSave: (next: ExportSettings) => Promise<void> | void;
  questions: SurveyQuestion[];
  fetchSample: (limit: number) => Promise<SurveyResponseRow[]>;
}

export function ExportSettingsDialog({ open, onOpenChange, value, onSave, questions, fetchSample }: Props) {
  const [draft, setDraft] = useState<ExportSettings>(value ?? DEFAULT_EXPORT_SETTINGS);

  useEffect(() => {
    if (open) setDraft(value ?? DEFAULT_EXPORT_SETTINGS);
  }, [open, value]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>CSV export defaults</DialogTitle>
          <DialogDescription>
            These settings are used as defaults whenever you download responses for this survey.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ExportSettingsForm value={draft} onChange={setDraft} />
          {open && (
            <CsvPreview settings={draft} questions={questions} fetchSample={fetchSample} />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              await onSave(draft);
              onOpenChange(false);
            }}
          >
            Save defaults
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}