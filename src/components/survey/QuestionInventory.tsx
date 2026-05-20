import { useDraggable } from '@dnd-kit/core';
import { QUESTION_TYPES, QuestionCategory, QuestionTypeInfo } from '@/types/survey';
import {
  Type, AlignLeft, CircleDot, CheckSquare, ChevronDown,
  Star, BarChart3, Mail, Phone, Calendar, Heading, FileText,
  SlidersHorizontal, Triangle, ImageIcon, ArrowUpDown, Crosshair, SeparatorHorizontal,
  Minus, Space
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS: Record<string, React.ElementType> = {
  Type, AlignLeft, CircleDot, CheckSquare, ChevronDown,
  Star, BarChart3, Mail, Phone, Calendar, Heading, FileText,
  SlidersHorizontal, Triangle, ImageIcon, ArrowUpDown, Crosshair, SeparatorHorizontal,
  Minus, Space,
};

function DraggableItem({ info }: { info: QuestionTypeInfo }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `inventory-${info.type}`,
    data: { type: info.type, fromInventory: true },
  });

  const Icon = ICONS[info.icon] || Type;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        'flex items-center gap-2.5 rounded-md border bg-background px-3 py-2.5 text-sm cursor-grab select-none',
        'hover:border-primary/40 hover:shadow-sm transition-all duration-150',
        isDragging && 'opacity-40'
      )}
    >
      <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
      <span className="truncate">{info.label}</span>
    </div>
  );
}

const categories: QuestionCategory[] = ['Text', 'Selection', 'Rating', 'Contact', 'Layout'];

export function QuestionInventory() {
  return (
    <aside className="w-64 border-r bg-background overflow-y-auto shrink-0">
      <div className="p-4 space-y-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Question Types</p>
        {categories.map((cat) => (
          <div key={cat} className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">{cat}</p>
            <div className="space-y-1.5">
              {QUESTION_TYPES.filter((q) => q.category === cat).map((q) => (
                <DraggableItem key={q.type} info={q} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
