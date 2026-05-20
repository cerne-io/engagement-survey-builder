import { useState, useCallback, useRef, useMemo, forwardRef } from 'react';
import { SurveyQuestion, ChoiceOption, SliderRatingItem, getDefaultMarkerColor } from '@/types/survey';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Star, ArrowLeft, ArrowRight, X, ImageIcon, ArrowUp, ArrowDown, GripVertical, Crosshair, CheckCircle2, Loader2, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import TrianglePicker, { DEFAULT_TRIANGLE_POSITION } from './TrianglePicker';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Turnstile } from '@/components/Turnstile';

export interface QuestionTelemetry {
  focusTimeMs: number;
  pastes: number;
  keystrokes: number;
}

interface Props {
  questions: SurveyQuestion[];
  onClose: () => void;
  mode?: 'preview' | 'collect';
  collectContext?: {
    surveyId: string;
    publicSlug: string;
    publishedTitle: string;
  };
}

function ImageRankingPreview({ question, value, onChange }: { question: SurveyQuestion; value?: ChoiceOption[]; onChange?: (v: ChoiceOption[]) => void }) {
  const [localItems, setLocalItems] = useState<ChoiceOption[]>(question.options || []);
  const items = value ?? localItems;
  const setItems = useCallback((updater: (prev: ChoiceOption[]) => ChoiceOption[]) => {
    if (onChange) onChange(updater(items));
    else setLocalItems(updater);
  }, [onChange, items]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const moveItem = useCallback((from: number, to: number) => {
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  }, [setItems]);

  const handleDragStart = (idx: number) => setDragIdx(idx);
  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragIdx !== null && dragIdx !== idx) {
      moveItem(dragIdx, idx);
      setDragIdx(idx);
    }
  };
  const handleDragEnd = () => setDragIdx(null);

  const topLabel = question.rankingConfig?.topLabel || 'Most Preferred';
  const bottomLabel = question.rankingConfig?.bottomLabel || 'Least Preferred';

  return (
    <div className="max-w-md space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-primary">
        <ArrowUp className="h-3 w-3" />
        <span>{topLabel}</span>
      </div>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div
            key={item.id}
            draggable
            onDragStart={() => handleDragStart(idx)}
            onDragOver={(e) => handleDragOver(e, idx)}
            onDragEnd={handleDragEnd}
            className={cn(
              'flex items-center gap-3 rounded-lg border bg-background p-2 cursor-grab transition-all',
              dragIdx === idx && 'opacity-50 ring-2 ring-primary',
              'hover:shadow-sm'
            )}
          >
            <GripVertical className="h-4 w-4 text-muted-foreground/50 shrink-0" />
            <span className="text-xs font-medium text-muted-foreground w-5 text-center shrink-0">{idx + 1}</span>
            <div className="w-14 h-14 rounded overflow-hidden bg-muted flex items-center justify-center shrink-0">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt={item.label} className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="h-5 w-5 text-muted-foreground/30" />
              )}
            </div>
            <span className="text-sm font-medium truncate">{item.label}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <ArrowDown className="h-3 w-3" />
        <span>{bottomLabel}</span>
      </div>
    </div>
  );
}

interface MarkerPoint {
  id: string;
  x: number;
  y: number;
  definitionId?: string;
}

function ImageMarkerPreview({ question, value, onChange }: { question: SurveyQuestion; value?: MarkerPoint[]; onChange?: (v: MarkerPoint[]) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [localMarkers, setLocalMarkers] = useState<MarkerPoint[]>([]);
  const markers = value ?? localMarkers;
  const setMarkers = (updater: MarkerPoint[] | ((prev: MarkerPoint[]) => MarkerPoint[])) => {
    const next = typeof updater === 'function' ? (updater as (p: MarkerPoint[]) => MarkerPoint[])(markers) : updater;
    if (onChange) onChange(next);
    else setLocalMarkers(next);
  };
  const config = question.imageMarkerConfig;
  const definitions = config?.markerDefinitions || [];
  const hasDefinitions = definitions.length > 0;

  // Next marker to place based on definitions
  const nextDefIndex = hasDefinitions ? markers.length : -1;
  const allPlaced = hasDefinitions && markers.length >= definitions.length;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (allPlaced) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    if (hasDefinitions) {
      const def = definitions[nextDefIndex];
      const newMarker: MarkerPoint = { id: crypto.randomUUID(), x, y, definitionId: def.id };
      setMarkers((prev) => [...prev, newMarker]);
    } else {
      const newMarker: MarkerPoint = { id: crypto.randomUUID(), x, y };
      if (config?.multipleMarkers) {
        setMarkers((prev) => [...prev, newMarker]);
      } else {
        setMarkers([newMarker]);
      }
    }
  };

  const removeMarker = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasDefinitions) {
      // Remove this marker and all after it (must place in order)
      setMarkers((prev) => {
        const idx = prev.findIndex((m) => m.id === id);
        return idx >= 0 ? prev.slice(0, idx) : prev;
      });
    } else {
      setMarkers((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const getMarkerColor = (marker: MarkerPoint, idx: number) => {
    if (hasDefinitions) {
      const defIdx = definitions.findIndex((d) => d.id === marker.definitionId);
      if (defIdx >= 0) return definitions[defIdx].color || getDefaultMarkerColor(defIdx);
    }
    return getDefaultMarkerColor(idx);
  };

  const getMarkerLabel = (marker: MarkerPoint, idx: number) => {
    if (hasDefinitions) {
      const def = definitions.find((d) => d.id === marker.definitionId);
      return def?.label || `Marker ${idx + 1}`;
    }
    return `Marker ${idx + 1}`;
  };

  if (!config?.imageUrl) {
    return (
      <div className="flex items-center justify-center h-48 rounded-lg border-2 border-dashed text-muted-foreground text-sm">
        No image uploaded
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-2">
      <p className="text-sm text-muted-foreground">{config.markerLabel || 'Click on the image to place a marker'}</p>
      {hasDefinitions && !allPlaced && (
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs" style={{ borderColor: definitions[nextDefIndex]?.color, color: definitions[nextDefIndex]?.color }}>
            Next: {definitions[nextDefIndex]?.label}
          </Badge>
          <span className="text-xs text-muted-foreground">({markers.length}/{definitions.length} placed)</span>
        </div>
      )}
      {allPlaced && (
        <Badge className="text-xs bg-primary/10 text-primary border-primary/20">All {definitions.length} markers placed ✓</Badge>
      )}
      <div
        ref={containerRef}
        className={cn(
          "relative rounded-lg overflow-hidden border select-none",
          allPlaced ? "cursor-default" : "cursor-crosshair"
        )}
        onClick={handleClick}
      >
        <img src={config.imageUrl} alt="Marker target" className="w-full h-auto block" draggable={false} />
        {markers.map((m, idx) => (
          <div
            key={m.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 group/marker"
            style={{ left: `${m.x}%`, top: `${m.y}%` }}
          >
            <div className="relative">
              <div
                className="h-6 w-6 rounded-full border-2 border-white shadow-lg flex items-center justify-center"
                style={{ backgroundColor: getMarkerColor(m, idx) }}
              >
                <span className="text-[10px] font-bold text-white">{idx + 1}</span>
              </div>
              <button
                onClick={(e) => removeMarker(m.id, e)}
                className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover/marker:opacity-100 transition-opacity"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
      {markers.length > 0 && (
        <div className="text-xs text-muted-foreground space-y-0.5">
          {markers.map((m, idx) => (
            <p key={m.id}>
              <span className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ backgroundColor: getMarkerColor(m, idx) }} />
              {getMarkerLabel(m, idx)}: ({m.x.toFixed(1)}%, {m.y.toFixed(1)}%)
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

const PreviewQuestion = forwardRef<HTMLDivElement, { question: SurveyQuestion; answer?: unknown; onAnswerChange?: (v: unknown) => void; onTelemetryEvent?: (event: 'focus'|'blur'|'paste'|'keydown') => void }>(function PreviewQuestion({ question, answer, onAnswerChange, onTelemetryEvent }, _ref) {
  return <PreviewQuestionInner question={question} answer={answer} onAnswerChange={onAnswerChange} onTelemetryEvent={onTelemetryEvent} />;
});

function SliderRatingControl({
  items,
  leftLabel,
  rightLabel,
  value,
  onChange,
}: {
  items: SliderRatingItem[];
  leftLabel: string;
  rightLabel: string;
  value?: Record<string, number>;
  onChange?: (v: Record<string, number>) => void;
}) {
  const [local, setLocal] = useState<Record<string, number>>({});
  const controlled = onChange !== undefined;
  const values = controlled ? (value ?? {}) : local;
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const commit = (next: Record<string, number>) => {
    if (controlled) onChange!(next);
    else setLocal(next);
  };

  const setItem = (id: string, v: number) => commit({ ...values, [id]: v });
  const clearItem = (id: string) => {
    const next = { ...values };
    delete next[id];
    commit(next);
  };

  const positionFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 50;
    const rect = el.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  };

  const startDrag = (id: string, e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDragging(id);
    setItem(id, positionFromClientX(e.clientX));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setItem(dragging, positionFromClientX(e.clientX));
  };

  const endDrag = (e: React.PointerEvent) => {
    if (!dragging) return;
    // If released far below the track, clear the item.
    const el = trackRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (e.clientY > rect.bottom + 60 || e.clientY < rect.top - 60) {
        clearItem(dragging);
      }
    }
    setDragging(null);
  };

  // Group placed items by integer percent so overlapping markers stack vertically.
  const placed = items
    .map((it, idx) => ({ it, idx, v: values[it.id] }))
    .filter((p) => typeof p.v === 'number') as { it: SliderRatingItem; idx: number; v: number }[];

  const stackOffsets = new Map<string, number>();
  const seenAt = new Map<number, number>();
  for (const p of placed) {
    const bucket = Math.round(p.v);
    const n = seenAt.get(bucket) ?? 0;
    stackOffsets.set(p.it.id, n);
    seenAt.set(bucket, n + 1);
  }

  const unplaced = items
    .map((it, idx) => ({ it, idx }))
    .filter(({ it }) => typeof values[it.id] !== 'number');

  return (
    <div
      className="max-w-xl space-y-4 select-none"
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="flex justify-between text-xs text-muted-foreground px-1">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>

      {/* Track */}
      <div className="relative pt-8 pb-3">
        <div
          ref={trackRef}
          className="relative h-2 rounded-full bg-secondary cursor-pointer"
          onPointerDown={(e) => {
            // If clicking empty track with one unplaced item, place the next one there.
            if (unplaced.length === 0) return;
            const next = unplaced[0].it;
            startDrag(next.id, e);
          }}
        >
          {placed.map((p) => {
            const offset = stackOffsets.get(p.it.id) ?? 0;
            const color = getDefaultMarkerColor(p.idx);
            return (
              <button
                key={p.it.id}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startDrag(p.it.id, e);
                }}
                onDoubleClick={() => clearItem(p.it.id)}
                title={`${p.it.label} — double-click to remove`}
                className={cn(
                  'absolute -translate-x-1/2 h-7 w-7 rounded-full border-2 border-background text-white text-xs font-bold shadow flex items-center justify-center cursor-grab touch-none',
                  dragging === p.it.id && 'cursor-grabbing ring-2 ring-offset-1 scale-110'
                )}
                style={{
                  left: `${p.v}%`,
                  top: `${-12 - offset * 26}px`,
                  backgroundColor: color,
                  // @ts-expect-error CSS var for ring color
                  '--tw-ring-color': color,
                }}
              >
                {p.idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Legend + tray */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          {unplaced.length > 0 ? 'Drag a number onto the line to place it' : 'All items placed'}
        </p>
        <div className="flex flex-wrap gap-2">
          {items.map((it, idx) => {
            const isPlaced = typeof values[it.id] === 'number';
            const color = getDefaultMarkerColor(idx);
            return (
              <div
                key={it.id}
                className={cn(
                  'flex items-center gap-2 rounded-full border pl-1 pr-3 py-1 text-xs transition-colors',
                  isPlaced ? 'bg-muted/40 text-muted-foreground line-through' : 'bg-background'
                )}
                style={{ borderColor: isPlaced ? undefined : color }}
              >
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (isPlaced) return;
                    e.preventDefault();
                    // Place at midpoint and immediately start drag.
                    setItem(it.id, 50);
                    setDragging(it.id);
                  }}
                  className={cn(
                    'h-6 w-6 rounded-full text-[11px] font-bold flex items-center justify-center touch-none text-white',
                    isPlaced ? 'cursor-default opacity-50' : 'cursor-grab active:cursor-grabbing'
                  )}
                  style={{ backgroundColor: color }}
                >
                  {idx + 1}
                </button>
                <span>{it.label}</span>
                {isPlaced && (
                  <button
                    type="button"
                    onClick={() => clearItem(it.id)}
                    className="text-muted-foreground hover:text-foreground"
                    title="Remove"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const PreviewQuestionInner = function PreviewQuestionInner({ question, answer, onAnswerChange, onTelemetryEvent }: { question: SurveyQuestion; answer?: unknown; onAnswerChange?: (v: unknown) => void; onTelemetryEvent?: (event: 'focus'|'blur'|'paste'|'keydown') => void }) {
  const controlled = onAnswerChange !== undefined;
  const [localSelected, setLocalSelected] = useState<string[]>([]);
  const [localRating, setLocalRating] = useState(0);
  const sliderMin = question.sliderConfig?.min ?? 0;
  const sliderMax = question.sliderConfig?.max ?? 100;
  const sliderMid = Math.round((sliderMin + sliderMax) / 2);
  const [localSlider, setLocalSlider] = useState(sliderMid);
  const [localTriangle, setLocalTriangle] = useState(DEFAULT_TRIANGLE_POSITION);
  const [localText, setLocalText] = useState('');
  const [localSliderNA, setLocalSliderNA] = useState(false);
  const [localTriangleNA, setLocalTriangleNA] = useState(false);

  const selected: string[] = controlled
    ? (Array.isArray(answer) ? (answer as string[]) : (answer ? [answer as string] : []))
    : localSelected;
  const setSelected = (v: string[]) => controlled ? onAnswerChange!(v) : setLocalSelected(v);

  const rating = controlled ? ((answer as number) ?? 0) : localRating;
  const setRating = (v: number) => controlled ? onAnswerChange!(v) : setLocalRating(v);

  const sliderUntouched = controlled ? (answer === undefined) : false;
  const sliderValue = controlled
    ? (typeof answer === 'number' ? answer : sliderMid)
    : localSlider;
  const setSliderValue = (v: number) => controlled ? onAnswerChange!(v) : setLocalSlider(v);

  const triangleUntouched = controlled ? (answer === undefined) : false;
  const trianglePos = controlled
    ? ((answer && typeof answer === 'object' && 'x' in (answer as object))
      ? (answer as { x: number; y: number })
      : DEFAULT_TRIANGLE_POSITION)
    : localTriangle;
  const setTrianglePos = (p: { x: number; y: number }) => controlled ? onAnswerChange!(p) : setLocalTriangle(p);

  const textValue = controlled ? ((answer as string) ?? '') : localText;
  const setTextValue = (v: string) => controlled ? onAnswerChange!(v) : setLocalText(v);

  switch (question.type) {
    case 'short-answer':
    case 'email':
    case 'phone':
      return <Input placeholder={question.placeholder} className="max-w-lg text-base h-12" value={textValue} onChange={(e) => setTextValue(e.target.value)} type={question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : 'text'} onFocus={() => onTelemetryEvent?.('focus')} onBlur={() => onTelemetryEvent?.('blur')} onPaste={() => onTelemetryEvent?.('paste')} onKeyDown={() => onTelemetryEvent?.('keydown')} />;
    case 'long-answer':
      return <Textarea placeholder={question.placeholder} className="max-w-lg text-base min-h-[120px]" value={textValue} onChange={(e) => setTextValue(e.target.value)} onFocus={() => onTelemetryEvent?.('focus')} onBlur={() => onTelemetryEvent?.('blur')} onPaste={() => onTelemetryEvent?.('paste')} onKeyDown={() => onTelemetryEvent?.('keydown')} />;
    case 'multiple-choice':
      return (
        <div className="space-y-2 max-w-lg">
          {question.options?.map((o) => (
            <button
              key={o.id}
              onClick={() => setSelected([o.id])}
              className={cn(
                'w-full text-left px-4 py-3 rounded-lg border text-sm transition-all',
                selected.includes(o.id)
                  ? 'border-primary bg-primary/5 font-medium'
                  : 'hover:border-muted-foreground/40'
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    case 'checkboxes':
      return (
        <div className="space-y-2 max-w-lg">
          {question.options?.map((o) => (
            <button
              key={o.id}
              onClick={() =>
                setSelected(selected.includes(o.id) ? selected.filter((x) => x !== o.id) : [...selected, o.id])
              }
              className={cn(
                'w-full text-left px-4 py-3 rounded-lg border text-sm transition-all',
                selected.includes(o.id)
                  ? 'border-primary bg-primary/5 font-medium'
                  : 'hover:border-muted-foreground/40'
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    case 'dropdown':
      return (
        <select
          className="max-w-lg w-full rounded-lg border px-4 py-3 text-sm bg-background"
          value={selected[0] ?? ''}
          onChange={(e) => setSelected(e.target.value ? [e.target.value] : [])}
        >
          <option value="">Select an option...</option>
          {question.options?.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      );
    case 'star-rating':
      return (
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} onClick={() => setRating(i)}>
              <Star className={cn('h-8 w-8 transition-colors', i <= rating ? 'fill-accent-foreground text-accent-foreground' : 'text-muted-foreground/30')} />
            </button>
          ))}
        </div>
      );
    case 'likert-scale':
      return (
        <div className="flex gap-2 flex-wrap">
          {question.options?.map((o) => (
            <button
              key={o.id}
              onClick={() => setSelected([o.id])}
              className={cn(
                'px-4 py-2 rounded-full border text-sm transition-all',
                selected.includes(o.id) ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-muted-foreground/40'
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    case 'slider': {
      const sliderNA = controlled ? answer === 'N/A' : localSliderNA;
      const toggleSliderNA = () => {
        if (controlled) {
          onAnswerChange!(sliderNA ? (question.sliderConfig?.min ?? 50) : 'N/A');
        } else {
          setLocalSliderNA((v) => !v);
        }
      };
      return (
        <div className="max-w-lg space-y-3">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>{question.sliderConfig?.leftLabel || 'Low'}</span>
            <span className="font-semibold text-foreground">
              {sliderNA ? 'N/A' : sliderUntouched ? '—' : sliderValue}
            </span>
            <span>{question.sliderConfig?.rightLabel || 'High'}</span>
          </div>
          <Slider
            value={[sliderValue]}
            onValueChange={([v]) => setSliderValue(v)}
            max={question.sliderConfig?.max || 100}
            min={question.sliderConfig?.min || 0}
            step={question.sliderConfig?.step || 1}
            disabled={sliderNA}
            className={cn(sliderUntouched && !sliderNA && 'opacity-60')}
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={toggleSliderNA}
              className={cn(
                'text-xs px-2.5 py-1 rounded-md border transition-colors',
                sliderNA
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:text-foreground'
              )}
            >
              N/A
            </button>
          </div>
        </div>
      );
    }
    case 'triangle': {
      const triangleNA = controlled ? answer === 'N/A' : localTriangleNA;
      const toggleTriangleNA = () => {
        if (controlled) {
          onAnswerChange!(triangleNA ? DEFAULT_TRIANGLE_POSITION : 'N/A');
        } else {
          setLocalTriangleNA((v) => !v);
        }
      };
      return (
        <div className="space-y-3">
          <div className={cn(triangleUntouched && !triangleNA && 'opacity-60')}>
            <TrianglePicker
              topLabel={question.triangleConfig?.topLabel || 'Top'}
              bottomLeftLabel={question.triangleConfig?.bottomLeftLabel || 'Bottom Left'}
              bottomRightLabel={question.triangleConfig?.bottomRightLabel || 'Bottom Right'}
              position={trianglePos}
              onChange={(x, y) => setTrianglePos({ x, y })}
              compact
              disabled={triangleNA}
            />
          </div>
          <div className="flex justify-end max-w-xl mx-auto w-full">
            <button
              type="button"
              onClick={toggleTriangleNA}
              className={cn(
                'text-xs px-2.5 py-1 rounded-md border transition-colors',
                triangleNA
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:text-foreground'
              )}
            >
              N/A
            </button>
          </div>
        </div>
      );
    }
    case 'image-choice':
      return (
        <div className="grid grid-cols-2 gap-3 max-w-lg">
          {question.options?.map((o) => (
            <button
              key={o.id}
              onClick={() => setSelected([o.id])}
              className={cn(
                'rounded-lg border-2 overflow-hidden transition-all text-left',
                selected.includes(o.id)
                  ? 'border-primary ring-2 ring-primary/20'
                  : 'border-transparent hover:border-muted-foreground/30'
              )}
            >
              <div className="aspect-video bg-muted flex items-center justify-center">
                {o.imageUrl ? (
                  <img src={o.imageUrl} alt={o.label} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="h-8 w-8 text-muted-foreground/30" />
                )}
              </div>
              <p className="px-3 py-2 text-sm font-medium">{o.label}</p>
            </button>
          ))}
        </div>
      );
    case 'slider-rating': {
      const items = question.sliderRatingConfig?.items ?? [];
      const leftLabel = question.sliderRatingConfig?.leftLabel || 'Not at all';
      const rightLabel = question.sliderRatingConfig?.rightLabel || 'Very much';
      const controlledValue = controlled && answer && typeof answer === 'object' && !Array.isArray(answer)
        ? (answer as Record<string, number>)
        : undefined;
      return (
        <SliderRatingControl
          items={items}
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          value={controlledValue}
          onChange={controlled ? (v) => onAnswerChange!(v) : undefined}
        />
      );
    }
    case 'image-ranking':
      return <ImageRankingPreview question={question} value={controlled ? (answer as ChoiceOption[] | undefined) : undefined} onChange={controlled ? (v) => onAnswerChange!(v) : undefined} />;
    case 'image-marker':
      return <ImageMarkerPreview question={question} value={controlled ? (answer as MarkerPoint[] | undefined) : undefined} onChange={controlled ? (v) => onAnswerChange!(v) : undefined} />;
    case 'date-picker':
      return <Input type="date" className="max-w-lg h-12" value={textValue} onChange={(e) => setTextValue(e.target.value)} />;
    case 'section-heading':
      return null;
    case 'description':
      return <p className="text-muted-foreground">{question.placeholder}</p>;
    case 'page-break':
      return null;
    case 'separator':
      return <hr className="border-border max-w-lg" />;
    case 'spacer':
      return <div style={{ height: `${question.spacerHeight ?? 32}px` }} aria-hidden="true" />;
    default:
      return null;
  }
};

// Split questions into pages by page-break items
function splitPages(questions: SurveyQuestion[]): SurveyQuestion[][] {
  const pages: SurveyQuestion[][] = [[]];
  for (const q of questions) {
    if (q.type === 'page-break') {
      pages.push([]);
    } else {
      pages[pages.length - 1].push(q);
    }
  }
  return pages.filter((p) => p.length > 0);
}

const NON_ANSWERABLE = new Set(['section-heading', 'description', 'page-break', 'separator', 'spacer']);

function isAnswerEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (typeof v === 'number') return false;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.keys(v as object).length === 0;
  return false;
}

function isQuestionAnswered(question: SurveyQuestion, v: unknown): boolean {
  if (question.type === 'slider-rating') {
    const items = question.sliderRatingConfig?.items ?? [];
    if (items.length === 0) return true;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    const map = v as Record<string, unknown>;
    return items.every((it) => typeof map[it.id] === 'number');
  }
  return !isAnswerEmpty(v);
}

export function PreviewMode({ questions, onClose, mode = 'preview', collectContext }: Props) {
  const pages = useMemo(() => splitPages(questions), [questions]);
  const [currentPage, setCurrentPage] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  
  const telemetryRef = useRef<Record<string, QuestionTelemetry>>({});
  const focusStartRef = useRef<Record<string, number>>({});

  const handleTelemetryEvent = (qid: string, event: 'focus'|'blur'|'paste'|'keydown') => {
    if (!telemetryRef.current[qid]) {
      telemetryRef.current[qid] = { focusTimeMs: 0, pastes: 0, keystrokes: 0 };
    }
    const t = telemetryRef.current[qid];
    if (event === 'focus') {
      focusStartRef.current[qid] = Date.now();
    } else if (event === 'blur') {
      if (focusStartRef.current[qid]) {
        t.focusTimeMs += Date.now() - focusStartRef.current[qid];
        focusStartRef.current[qid] = 0;
      }
    } else if (event === 'paste') {
      t.pastes += 1;
    } else if (event === 'keydown') {
      t.keystrokes += 1;
    }
  };

  const collect = mode === 'collect' && !!collectContext;
  const page = pages[currentPage] || [];
  const isLastPage = currentPage === pages.length - 1;

  if (pages.length === 0) return null;

  if (submitted) {
    return (
      <div className="fixed inset-0 z-50 bg-background flex flex-col items-center justify-center px-6 text-center">
        <CheckCircle2 className="h-14 w-14 text-primary mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Thanks — your response was recorded</h2>
        <p className="text-muted-foreground max-w-md mb-6">You can safely close this page.</p>
        <Button
          size="lg"
          onClick={() => {
            setAnswers({});
            setErrors(new Set());
            setCurrentPage(0);
            setSubmitted(false);
          }}
        >
          Submit another response
        </Button>
      </div>
    );
  }

  const validatePage = (pageIdx: number): string[] => {
    const missing: string[] = [];
    for (const q of pages[pageIdx]) {
      if (NON_ANSWERABLE.has(q.type)) continue;
      if (q.required && !isQuestionAnswered(q, answers[q.id])) missing.push(q.id);
    }
    return missing;
  };

  const handleNext = () => {
    if (collect) {
      const missing = validatePage(currentPage);
      if (missing.length) {
        setErrors(new Set(missing));
        const el = document.getElementById(`q-${missing[0]}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      setErrors(new Set());
    }
    setCurrentPage((c) => c + 1);
  };

  const handleSubmit = async () => {
    if (!collect || !collectContext) return;
    // Validate all pages
    const allMissing: string[] = [];
    for (let i = 0; i < pages.length; i++) allMissing.push(...validatePage(i));
    if (allMissing.length) {
      setErrors(new Set(allMissing));
      // jump to first page with a missing answer
      const firstMissingPage = pages.findIndex((p) => p.some((q) => allMissing.includes(q.id)));
      if (firstMissingPage >= 0 && firstMissingPage !== currentPage) setCurrentPage(firstMissingPage);
      toast({ title: 'Missing answers', description: 'Please fill in all required questions.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);

    // Make sure we end any active focus time
    for (const qid of Object.keys(focusStartRef.current)) {
      if (focusStartRef.current[qid]) {
        telemetryRef.current[qid].focusTimeMs += Date.now() - focusStartRef.current[qid];
        focusStartRef.current[qid] = 0;
      }
    }

    // Evaluate heuristic: are any text answers over 500 chars pasted with < 3s focus?
    const isLikelyPasted = Object.entries(telemetryRef.current).some(([qid, t]) => {
      const answerText = typeof answers[qid] === 'string' ? answers[qid] as string : '';
      return answerText.length > 500 && t.focusTimeMs < 3000;
    });

    const { error } = await supabase.functions.invoke('submit-survey', {
      body: {
        survey_id: collectContext.surveyId,
        public_slug: collectContext.publicSlug,
        answers: answers as unknown as never,
        turnstile_token: turnstileToken,
        telemetry_summary: {
          is_likely_pasted: isLikelyPasted,
        }
      }
    });

    setSubmitting(false);
    if (error) {
      console.error('Submission failed', error);
      toast({ title: 'Submission failed', description: 'An unexpected error occurred. Please try again.', variant: 'destructive' });
      return;
    }
    setSubmitted(true);
  };

  const setAnswer = (qid: string, v: unknown) => {
    setAnswers((prev) => ({ ...prev, [qid]: v }));
    if (errors.has(qid)) {
      setErrors((prev) => {
        const n = new Set(prev);
        n.delete(qid);
        return n;
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      <div className={cn(
        "flex items-center justify-between px-6 h-14 shrink-0",
        mode === 'preview' && "border-b"
      )}>
        <span className="text-sm text-muted-foreground">
          {pages.length > 1 ? `Page ${currentPage + 1} of ${pages.length}` : ' '}
        </span>
        {mode === 'preview' && (
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-8">
        <div className="w-full max-w-xl mx-auto space-y-10">
          {page.map((q) => {
            const hasError = errors.has(q.id);
            const hideLabel = q.type === 'separator' || q.type === 'spacer';
            return (
              <div key={q.id} id={`q-${q.id}`} className={cn('space-y-4 scroll-mt-20', hasError && 'rounded-lg ring-2 ring-destructive/40 p-4 -m-4')}>
                {!hideLabel && (
                  <div>
                    <h2 className={cn(
                      'font-semibold mb-1 flex items-center gap-2',
                      q.type === 'section-heading' ? 'text-3xl' : 'text-xl'
                    )}>
                      {q.label}
                      {q.required && <span className="text-destructive ml-1">*</span>}
                      {collect && (q.type === 'short-answer' || q.type === 'long-answer') && (
                        <span
                          title="Warning: Do not enter sensitive personal information (e.g., passwords, financial data)."
                          className="ml-auto cursor-help select-none text-muted-foreground hover:text-foreground transition-colors"
                          aria-label="Warning: Do not enter sensitive personal information"
                        >
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                      )}
                    </h2>
                    {hasError && <p className="text-xs text-destructive">This question is required.</p>}
                    {collect && (q.type === 'short-answer' || q.type === 'long-answer') && (
                      <p className="text-xs text-destructive mt-1 flex items-center gap-1 font-medium">
                        ⚠️ Warning: Do not enter sensitive personal information (e.g., passwords, financial data).
                      </p>
                    )}
                  </div>
                )}
                <PreviewQuestion
                  question={q}
                  answer={collect ? answers[q.id] : undefined}
                  onAnswerChange={collect ? (v) => setAnswer(q.id, v) : undefined}
                  onTelemetryEvent={collect ? (e) => handleTelemetryEvent(q.id, e) : undefined}
                />
              </div>
            );
          })}
          {collect && isLastPage && (
            <div className="flex flex-col items-center gap-4 pt-6">
              <p className="text-xs text-muted-foreground text-center max-w-md leading-normal">
                By submitting this survey, you agree that your responses are processed in accordance with our Privacy Policy. Do not include sensitive personal information (PII) in free-text fields.
              </p>
              <div className="w-full max-w-sm mt-4">
                <Turnstile onVerify={(token) => setTurnstileToken(token)} />
              </div>
              <Button
                size="lg"
                onClick={handleSubmit}
                disabled={submitting || !turnstileToken}
                className="px-12 py-6 text-base w-full sm:w-auto"
              >
                {submitting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Submitting...</> : 'Submit'}
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className={cn(
        "flex items-center justify-between px-6 h-16 shrink-0",
        mode === 'preview' && "border-t"
      )}>
        <Button
          variant="outline"
          disabled={currentPage === 0 || submitting}
          onClick={() => setCurrentPage((c) => c - 1)}
          className={cn(pages.length === 1 && 'invisible')}
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
        </Button>
        {!isLastPage ? (
          <Button onClick={handleNext} disabled={submitting}>
            Next <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
