import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { SurveyQuestion } from '@/types/survey';
import { SortableQuestionCard } from './SortableQuestionCard';
import { GripVertical } from 'lucide-react';

interface SurveyCanvasProps {
  questions: SurveyQuestion[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
}

export function SurveyCanvas({ questions, activeId, onSelect, onDelete, onDuplicate }: SurveyCanvasProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas' });

  return (
    <div
      ref={setNodeRef}
      className="flex-1 overflow-y-auto p-8"
      style={{ backgroundColor: 'hsl(210 40% 98%)' }}
    >
      {questions.length === 0 ? (
        <div
          className={`flex flex-col items-center justify-center h-full border-2 border-dashed rounded-xl transition-colors ${
            isOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25'
          }`}
        >
          <GripVertical className="h-10 w-10 text-muted-foreground/40 mb-3" />
          <p className="text-muted-foreground font-medium">Drag a question here to start</p>
          <p className="text-muted-foreground/60 text-sm mt-1">Choose from the sidebar on the left</p>
        </div>
      ) : (
        <div className="max-w-2xl mx-auto space-y-3">
          <SortableContext items={questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
            {questions.map((q, idx) => (
              <SortableQuestionCard
                key={q.id}
                question={q}
                index={idx}
                isActive={activeId === q.id}
                onSelect={() => onSelect(q.id)}
                onDelete={() => onDelete(q.id)}
                onDuplicate={() => onDuplicate(q.id)}
              />
            ))}
          </SortableContext>
        </div>
      )}
    </div>
  );
}
