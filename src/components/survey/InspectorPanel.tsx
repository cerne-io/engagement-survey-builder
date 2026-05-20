import { useRef } from 'react';
import { SurveyQuestion, QuestionType, ChoiceOption, ImageMarkerConfig, MarkerDefinition, SliderRatingItem, getDefaultMarkerColor } from '@/types/survey';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Plus, Trash2, X, Upload } from 'lucide-react';

interface Props {
  question: SurveyQuestion;
  onUpdate: (updated: SurveyQuestion) => void;
  onClose: () => void;
}

const hasOptions = (type: string) =>
  ['multiple-choice', 'checkboxes', 'dropdown', 'likert-scale'].includes(type);

const isImageChoice = (type: string) => type === 'image-choice';
const isImageRanking = (type: string) => type === 'image-ranking';

const TYPES_WITH_PLACEHOLDER = new Set<QuestionType>([
  'short-answer', 'long-answer', 'email', 'phone', 'description',
]);

const NON_ANSWERABLE_TYPES = new Set<QuestionType>([
  'section-heading', 'description', 'page-break', 'separator', 'spacer',
]);

export function InspectorPanel({ question, onUpdate, onClose }: Props) {
  const update = (patch: Partial<SurveyQuestion>) => onUpdate({ ...question, ...patch });

  const updateOption = (id: string, label: string) => {
    const options = question.options?.map((o) => (o.id === id ? { ...o, label } : o));
    update({ options });
  };

  const addOption = () => {
    const options = [...(question.options || []), { id: crypto.randomUUID(), label: `Option ${(question.options?.length || 0) + 1}` }];
    update({ options });
  };

  const removeOption = (id: string) => {
    update({ options: question.options?.filter((o) => o.id !== id) });
  };

  const handleImageUpload = (optionId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const imageUrl = e.target?.result as string;
      const options = question.options?.map((o) =>
        o.id === optionId ? { ...o, imageUrl } : o
      );
      update({ options });
    };
    reader.readAsDataURL(file);
  };

  const addImageOption = () => {
    const options = [
      ...(question.options || []),
      { id: crypto.randomUUID(), label: `Option ${(question.options?.length || 0) + 1}`, imageUrl: '' },
    ];
    update({ options });
  };

  return (
    <aside className="w-72 border-l bg-background overflow-y-auto shrink-0">
      <div className="p-4 space-y-5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Properties</p>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator />

        <div className="space-y-1.5">
          <Label htmlFor="q-label" className="text-xs">Label</Label>
          <Input
            id="q-label"
            value={question.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </div>

        {!NON_ANSWERABLE_TYPES.has(question.type) && (
          <div className="space-y-1.5">
            <Label htmlFor="q-export-name" className="text-xs">Export name (CSV column)</Label>
            <Input
              id="q-export-name"
              value={question.exportName ?? ''}
              placeholder="auto"
              onChange={(e) => update({ exportName: e.target.value })}
            />
            <p className="text-[10px] text-muted-foreground leading-tight">
              Used as the CSV column header. Lowercase + underscores. Leave blank to auto-generate.
            </p>
          </div>
        )}

        {TYPES_WITH_PLACEHOLDER.has(question.type) && (
          <div className="space-y-1.5">
            <Label htmlFor="q-placeholder" className="text-xs">
              {question.type === 'description' ? 'Description text' : 'Placeholder'}
            </Label>
            <Input
              id="q-placeholder"
              value={question.placeholder}
              onChange={(e) => update({ placeholder: e.target.value })}
            />
          </div>
        )}

        {!NON_ANSWERABLE_TYPES.has(question.type) && (
          <div className="flex items-center justify-between">
            <Label htmlFor="q-required" className="text-xs">Required</Label>
            <Switch
              id="q-required"
              checked={question.required}
              onCheckedChange={(checked) => update({ required: checked })}
            />
          </div>
        )}

        {question.type === 'slider' && question.sliderConfig && (
          <>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Slider Labels</p>
              <div className="space-y-1.5">
                <Label className="text-xs">Left Label</Label>
                <Input value={question.sliderConfig.leftLabel} onChange={(e) => update({ sliderConfig: { ...question.sliderConfig!, leftLabel: e.target.value } })} className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Right Label</Label>
                <Input value={question.sliderConfig.rightLabel} onChange={(e) => update({ sliderConfig: { ...question.sliderConfig!, rightLabel: e.target.value } })} className="h-8 text-xs" />
              </div>
            </div>
          </>
        )}

        {question.type === 'slider-rating' && question.sliderRatingConfig && (
          <>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Scale Labels</p>
              <div className="space-y-1.5">
                <Label className="text-xs">Left Label</Label>
                <Input
                  value={question.sliderRatingConfig.leftLabel}
                  onChange={(e) => update({ sliderRatingConfig: { ...question.sliderRatingConfig!, leftLabel: e.target.value } })}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Right Label</Label>
                <Input
                  value={question.sliderRatingConfig.rightLabel}
                  onChange={(e) => update({ sliderRatingConfig: { ...question.sliderRatingConfig!, rightLabel: e.target.value } })}
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Items</p>
              {question.sliderRatingConfig.items.map((item, idx) => (
                <div key={item.id} className="flex items-center gap-1.5">
                  <Input
                    value={item.label}
                    onChange={(e) => {
                      const items = question.sliderRatingConfig!.items.map((it) =>
                        it.id === item.id ? { ...it, label: e.target.value } : it
                      );
                      update({ sliderRatingConfig: { ...question.sliderRatingConfig!, items } });
                    }}
                    className="h-8 text-xs"
                    placeholder={`Item ${idx + 1}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                    onClick={() => {
                      const items = question.sliderRatingConfig!.items.filter((it) => it.id !== item.id);
                      update({ sliderRatingConfig: { ...question.sliderRatingConfig!, items } });
                    }}
                    disabled={question.sliderRatingConfig!.items.length <= 1}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => {
                  const next = question.sliderRatingConfig!.items.length + 1;
                  const items: SliderRatingItem[] = [
                    ...question.sliderRatingConfig!.items,
                    { id: crypto.randomUUID(), label: `Item ${next}` },
                  ];
                  update({ sliderRatingConfig: { ...question.sliderRatingConfig!, items } });
                }}
              >
                <Plus className="h-3 w-3 mr-1" /> Add Item
              </Button>
            </div>
          </>
        )}

        {question.type === 'spacer' && (
          <>
            <Separator />
            <div className="space-y-1.5">
              <Label htmlFor="q-spacer-height" className="text-xs">Height (pixels)</Label>
              <Input
                id="q-spacer-height"
                type="number"
                min={1}
                max={500}
                value={question.spacerHeight ?? 32}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  update({ spacerHeight: isNaN(n) ? 32 : Math.max(1, Math.min(500, n)) });
                }}
                className="h-8 text-xs"
              />
            </div>
          </>
        )}

        {question.type === 'triangle' && question.triangleConfig && (
          <>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Triangle Labels</p>
              <div className="space-y-1.5">
                <Label className="text-xs">Top Label</Label>
                <Input value={question.triangleConfig.topLabel} onChange={(e) => update({ triangleConfig: { ...question.triangleConfig!, topLabel: e.target.value } })} className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Bottom Left Label</Label>
                <Input value={question.triangleConfig.bottomLeftLabel} onChange={(e) => update({ triangleConfig: { ...question.triangleConfig!, bottomLeftLabel: e.target.value } })} className="h-8 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Bottom Right Label</Label>
                <Input value={question.triangleConfig.bottomRightLabel} onChange={(e) => update({ triangleConfig: { ...question.triangleConfig!, bottomRightLabel: e.target.value } })} className="h-8 text-xs" />
              </div>
            </div>
          </>
        )}

        {hasOptions(question.type) && (
          <>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Options</p>
              {question.options?.map((opt) => (
                <div key={opt.id} className="flex items-center gap-1.5">
                  <Input
                    value={opt.label}
                    onChange={(e) => updateOption(opt.id, e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                    onClick={() => removeOption(opt.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full text-xs" onClick={addOption}>
                <Plus className="h-3 w-3 mr-1" /> Add Option
              </Button>
            </div>
          </>
        )}

        {(isImageChoice(question.type) || isImageRanking(question.type)) && (
          <>
            <Separator />
            {isImageRanking(question.type) && question.rankingConfig && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Ranking Labels</p>
                <div className="space-y-1.5">
                  <Label className="text-xs">Top Label (Most)</Label>
                  <Input value={question.rankingConfig.topLabel} onChange={(e) => update({ rankingConfig: { ...question.rankingConfig!, topLabel: e.target.value } })} className="h-8 text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Bottom Label (Least)</Label>
                  <Input value={question.rankingConfig.bottomLabel} onChange={(e) => update({ rankingConfig: { ...question.rankingConfig!, bottomLabel: e.target.value } })} className="h-8 text-xs" />
                </div>
              </div>
            )}
            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground">Image Options</p>
              {question.options?.map((opt) => (
                <div key={opt.id} className="space-y-1.5 rounded-md border p-2">
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={opt.label}
                      onChange={(e) => updateOption(opt.id, e.target.value)}
                      className="h-8 text-xs"
                      placeholder="Label"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                      onClick={() => removeOption(opt.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                  {opt.imageUrl ? (
                    <div className="relative group/img">
                      <img src={opt.imageUrl} alt={opt.label} className="w-full h-20 object-cover rounded" />
                      <label className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity cursor-pointer rounded">
                        <span className="text-white text-xs">Change</span>
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImageUpload(opt.id, f);
                        }} />
                      </label>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-1.5 h-20 border-2 border-dashed rounded cursor-pointer hover:border-primary/40 transition-colors">
                      <Upload className="h-4 w-4 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Upload image</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageUpload(opt.id, f);
                      }} />
                    </label>
                  )}
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full text-xs" onClick={addImageOption}>
                <Plus className="h-3 w-3 mr-1" /> Add Image Option
              </Button>
            </div>
          </>
        )}

        {question.type === 'image-marker' && question.imageMarkerConfig && (
          <>
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Image Marker Settings</p>
              <div className="space-y-1.5">
                <Label className="text-xs">Instruction Label</Label>
                <Input
                  value={question.imageMarkerConfig.markerLabel}
                  onChange={(e) => update({ imageMarkerConfig: { ...question.imageMarkerConfig!, markerLabel: e.target.value } })}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Image</Label>
                {question.imageMarkerConfig.imageUrl ? (
                  <div className="relative group/img">
                    <img src={question.imageMarkerConfig.imageUrl} alt="Marker" className="w-full h-32 object-cover rounded border" />
                    <label className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity cursor-pointer rounded">
                      <span className="text-white text-xs">Change</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const reader = new FileReader();
                          reader.onload = (ev) => update({ imageMarkerConfig: { ...question.imageMarkerConfig!, imageUrl: ev.target?.result as string } });
                          reader.readAsDataURL(f);
                        }
                      }} />
                    </label>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-1.5 h-24 border-2 border-dashed rounded cursor-pointer hover:border-primary/40 transition-colors">
                    <Upload className="h-4 w-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">Upload image</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const reader = new FileReader();
                        reader.onload = (ev) => update({ imageMarkerConfig: { ...question.imageMarkerConfig!, imageUrl: ev.target?.result as string } });
                        reader.readAsDataURL(f);
                      }
                    }} />
                  </label>
                )}
              </div>

              <Separator />
              <p className="text-xs font-medium text-muted-foreground">Marker Definitions</p>
              <p className="text-[10px] text-muted-foreground">Each marker the participant must place. They will place them in order.</p>
              {(question.imageMarkerConfig.markerDefinitions || []).map((md, idx) => (
                <div key={md.id} className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-muted-foreground w-5 text-center shrink-0">{idx + 1}</span>
                  <Input
                    value={md.label}
                    onChange={(e) => {
                      const defs = [...(question.imageMarkerConfig!.markerDefinitions || [])];
                      defs[idx] = { ...defs[idx], label: e.target.value };
                      update({ imageMarkerConfig: { ...question.imageMarkerConfig!, markerDefinitions: defs } });
                    }}
                    className="h-8 text-xs"
                    placeholder={`Marker ${idx + 1} label`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                    onClick={() => {
                      const defs = (question.imageMarkerConfig!.markerDefinitions || []).filter((d) => d.id !== md.id);
                      update({ imageMarkerConfig: { ...question.imageMarkerConfig!, markerDefinitions: defs } });
                    }}
                    disabled={(question.imageMarkerConfig.markerDefinitions || []).length <= 1}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => {
                  const newIdx = question.imageMarkerConfig!.markerDefinitions?.length || 0;
                  const defs = [
                    ...(question.imageMarkerConfig!.markerDefinitions || []),
                    { id: crypto.randomUUID(), label: `Marker ${newIdx + 1}`, color: getDefaultMarkerColor(newIdx) },
                  ];
                  update({ imageMarkerConfig: { ...question.imageMarkerConfig!, markerDefinitions: defs } });
                }}
              >
                <Plus className="h-3 w-3 mr-1" /> Add Marker
              </Button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
