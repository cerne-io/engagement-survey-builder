import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Download } from 'lucide-react';
import { DEFAULT_EXPORT_SETTINGS, type ExportSettings } from '@/types/survey';
import { ExportSettingsForm } from './ExportSettingsForm';
import { CsvPreview } from './CsvPreview';
import type { SurveyResponseRow } from '@/lib/csv';
import type { SurveyQuestion } from '@/types/survey';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaults: ExportSettings | null;
  onDownload: (settings: ExportSettings, saveAsDefault: boolean) => Promise<void> | void;
  questions: SurveyQuestion[];
  fetchSample: (limit: number) => Promise<SurveyResponseRow[]>;
}

export function ExportCsvDialog({ open, onOpenChange, defaults, onDownload, questions, fetchSample }: Props) {
  const [draft, setDraft] = useState<ExportSettings>(defaults ?? DEFAULT_EXPORT_SETTINGS);
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(defaults ?? DEFAULT_EXPORT_SETTINGS);
      setSaveAsDefault(false);
    }
  }, [open, defaults]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Download responses CSV</DialogTitle>
          <DialogDescription>
            Adjust how this export should be formatted. Defaults are loaded from this survey's
            export settings.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ExportSettingsForm value={draft} onChange={setDraft} />
          {open && (
            <CsvPreview settings={draft} questions={questions} fetchSample={fetchSample} />
          )}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Checkbox
            id="save-default"
            checked={saveAsDefault}
            onCheckedChange={(v) => setSaveAsDefault(v === true)}
          />
          <Label htmlFor="save-default" className="text-sm font-normal cursor-pointer">
            Save as default for this survey
          </Label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onDownload(draft, saveAsDefault);
                onOpenChange(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Download
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}