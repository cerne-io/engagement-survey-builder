import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SurveyQuestion, getDefaultMarkerColor } from '@/types/survey';
import { GripVertical, Trash2, Copy, Star, SlidersHorizontal, Triangle, ImageIcon, ArrowUpDown, Crosshair, SeparatorHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';

interface Props {
  question: SurveyQuestion;
  index: number;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

function QuestionPreview({ question }: { question: SurveyQuestion }) {
  const { type, placeholder, options } = question;

  switch (type) {
    case 'short-answer':
    case 'email':
    case 'phone':
      return <Input disabled placeholder={placeholder} className="max-w-md opacity-60" />;
    case 'long-answer':
      return <Textarea disabled placeholder={placeholder} className="max-w-md opacity-60 min-h-[60px]" />;
    case 'multiple-choice':
      return (
        <div className="space-y-1.5">
          {options?.map((o) => (
            <div key={o.id} className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="h-4 w-4 rounded-full border border-muted-foreground/40" />
              {o.label}
            </div>
          ))}
        </div>
      );
    case 'checkboxes':
      return (
        <div className="space-y-1.5">
          {options?.map((o) => (
            <div key={o.id} className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="h-4 w-4 rounded-sm border border-muted-foreground/40" />
              {o.label}
            </div>
          ))}
        </div>
      );
    case 'dropdown':
      return (
        <div className="max-w-md rounded-md border px-3 py-2 text-sm text-muted-foreground opacity-60">
          Select an option...
        </div>
      );
    case 'star-rating':
      return (
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className="h-6 w-6 text-muted-foreground/30" />
          ))}
        </div>
      );
    case 'likert-scale':
      return (
        <div className="flex gap-2 flex-wrap">
          {options?.map((o) => (
            <Badge key={o.id} variant="outline" className="text-xs">{o.label}</Badge>
          ))}
        </div>
      );
    case 'slider':
      return (
        <div className="space-y-1.5 max-w-md">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{question.sliderConfig?.leftLabel || 'Low'}</span>
            <span>{question.sliderConfig?.rightLabel || 'High'}</span>
          </div>
          <Slider value={[50]} max={question.sliderConfig?.max || 100} disabled className="opacity-60" />
        </div>
      );
    case 'slider-rating': {
      const items = question.sliderRatingConfig?.items ?? [];
      // Evenly distributed sample positions for the preview chips.
      const sample = items.map((_, i) =>
        items.length === 1 ? 50 : Math.round((i / (items.length - 1)) * 80 + 10)
      );
      return (
        <div className="space-y-3 max-w-md opacity-80">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{question.sliderRatingConfig?.leftLabel || 'Not at all'}</span>
            <span>{question.sliderRatingConfig?.rightLabel || 'Very much'}</span>
          </div>
          <div className="relative pt-5 pb-1">
            <div className="relative h-2 rounded-full bg-secondary">
              {items.map((it, idx) => (
                <div
                  key={it.id}
                  className="absolute -translate-x-1/2 -top-3 h-6 w-6 rounded-full border-2 border-background text-white text-[10px] font-bold flex items-center justify-center shadow"
                  style={{ left: `${sample[idx]}%`, backgroundColor: getDefaultMarkerColor(idx) }}
                >
                  {idx + 1}
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
            {items.map((it, idx) => (
              <span key={it.id} className="inline-flex items-center gap-1">
                <span
                  className="h-3.5 w-3.5 rounded-full text-white text-[9px] font-bold flex items-center justify-center"
                  style={{ backgroundColor: getDefaultMarkerColor(idx) }}
                >
                  {idx + 1}
                </span>
                {it.label}
              </span>
            ))}
          </div>
        </div>
      );
    }
    case 'triangle':
      return (
        <div className="flex items-center gap-2 text-sm text-muted-foreground opacity-60">
          <Triangle className="h-5 w-5" />
          <span>
            {question.triangleConfig?.topLabel || 'Top'} / {question.triangleConfig?.bottomLeftLabel || 'Bottom Left'} / {question.triangleConfig?.bottomRightLabel || 'Bottom Right'}
          </span>
        </div>
      );
    case 'image-choice':
      return (
        <div className="flex gap-2">
          {question.options?.map((o) => (
            <div key={o.id} className="w-16 h-16 rounded border overflow-hidden bg-muted flex items-center justify-center">
              {o.imageUrl ? (
                <img src={o.imageUrl} alt={o.label} className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="h-5 w-5 text-muted-foreground/40" />
              )}
            </div>
          ))}
        </div>
      );
    case 'image-ranking':
      return (
        <div className="flex items-center gap-2 text-sm text-muted-foreground opacity-60">
          <ArrowUpDown className="h-5 w-5 shrink-0" />
          <div className="flex gap-1.5">
            {question.options?.slice(0, 4).map((o) => (
              <div key={o.id} className="w-10 h-10 rounded border overflow-hidden bg-muted flex items-center justify-center">
                {o.imageUrl ? (
                  <img src={o.imageUrl} alt={o.label} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="h-3 w-3 text-muted-foreground/40" />
                )}
              </div>
            ))}
          </div>
          <span className="text-xs">{question.rankingConfig?.topLabel} → {question.rankingConfig?.bottomLabel}</span>
        </div>
      );
    case 'image-marker':
      return (
        <div className="flex items-center gap-2 text-sm text-muted-foreground opacity-60">
          <Crosshair className="h-5 w-5" />
          <span>{question.imageMarkerConfig?.markerLabel || 'Place marker on image'}</span>
          {question.imageMarkerConfig?.imageUrl && (
            <div className="w-16 h-10 rounded border overflow-hidden bg-muted">
              <img src={question.imageMarkerConfig.imageUrl} alt="marker" className="w-full h-full object-cover" />
            </div>
          )}
        </div>
      );
    case 'date-picker':
      return (
        <div className="max-w-md rounded-md border px-3 py-2 text-sm text-muted-foreground opacity-60">
          Pick a date...
        </div>
      );
    case 'section-heading':
      return null;
    case 'description':
      return <p className="text-sm text-muted-foreground opacity-60">{placeholder || 'Description text...'}</p>;
    case 'page-break':
      return (
        <div className="flex items-center gap-3 text-muted-foreground/50">
          <div className="flex-1 border-t border-dashed border-muted-foreground/30" />
          <SeparatorHorizontal className="h-4 w-4" />
          <div className="flex-1 border-t border-dashed border-muted-foreground/30" />
        </div>
      );
    case 'separator':
      return <hr className="border-border" />;
    case 'spacer':
      return <div style={{ height: `${question.spacerHeight ?? 32}px` }} aria-hidden="true" />;
    default:
      return null;
  }
}

export function SortableQuestionCard({ question, index, isActive, onSelect, onDelete, onDuplicate }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: question.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={cn(
        'group relative rounded-lg border bg-background p-5 shadow-sm transition-all cursor-pointer',
        isActive && 'ring-2 ring-primary border-primary',
        isDragging && 'opacity-50 shadow-lg',
        !isActive && 'hover:border-muted-foreground/30'
      )}
    >
      {/* Drag handle */}
      <div
        {...attributes}
        {...listeners}
        className="absolute left-1.5 top-1/2 -translate-y-1/2 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <GripVertical className="h-4 w-4 text-muted-foreground/50" />
      </div>

      {/* Action buttons */}
      <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); onDuplicate(); }}>
          <Copy className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); onDelete(); }}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="ml-5">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs text-muted-foreground font-medium">{index + 1}.</span>
          <h3 className={cn(
            'font-medium text-sm',
            question.type === 'section-heading' && 'text-lg font-semibold'
          )}>
            {question.label}
          </h3>
          {question.required && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">Required</Badge>
          )}
        </div>
        <QuestionPreview question={question} />
      </div>
    </div>
  );
}
