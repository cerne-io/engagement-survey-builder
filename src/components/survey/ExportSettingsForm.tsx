import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { CsvDelimiter, ExportSettings } from '@/types/survey';

interface Props {
  value: ExportSettings;
  onChange: (next: ExportSettings) => void;
}

const DELIMS: { value: CsvDelimiter; label: string }[] = [
  { value: ',', label: 'Comma  ( , )' },
  { value: ';', label: 'Semicolon  ( ; )' },
  { value: '\t', label: 'Tab  ( \\t )' },
  { value: '|', label: 'Pipe  ( | )' },
];

export function ExportSettingsForm({ value, onChange }: Props) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label className="text-sm font-semibold">Response ID column</Label>
        <RadioGroup
          value={value.responseId.mode}
          onValueChange={(v) =>
            onChange({
              ...value,
              responseId: { ...value.responseId, mode: v as 'uuid' | 'sequential' },
            })
          }
          className="space-y-1.5"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="uuid" id="rid-uuid" />
            <Label htmlFor="rid-uuid" className="font-normal cursor-pointer">
              UUID per response (stable across exports)
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="sequential" id="rid-seq" />
            <Label htmlFor="rid-seq" className="font-normal cursor-pointer">
              Sequential 1..N (numbered at export time)
            </Label>
          </div>
        </RadioGroup>
        <div className="pt-2">
          <Label htmlFor="rid-name" className="text-xs text-muted-foreground">
            Column header
          </Label>
          <Input
            id="rid-name"
            value={value.responseId.columnName}
            onChange={(e) =>
              onChange({
                ...value,
                responseId: { ...value.responseId, columnName: e.target.value },
              })
            }
            placeholder="response_id"
            className="h-8 mt-1"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-sm font-semibold">Delimiter</Label>
        <RadioGroup
          value={value.delimiter}
          onValueChange={(v) => onChange({ ...value, delimiter: v as CsvDelimiter })}
          className="space-y-1.5"
        >
          {DELIMS.map((d) => (
            <div key={d.value} className="flex items-center gap-2">
              <RadioGroupItem value={d.value} id={`delim-${d.value}`} />
              <Label htmlFor={`delim-${d.value}`} className="font-normal cursor-pointer">
                {d.label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <p className="text-xs text-muted-foreground border-t pt-3">
        Every cell is wrapped in double quotes. Files are UTF-8 with BOM for Excel compatibility.
      </p>
    </div>
  );
}