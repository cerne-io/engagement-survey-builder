import { useState, useCallback } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { SurveyQuestion, QuestionType, createQuestion } from '@/types/survey';
import { SurveyHeader } from './SurveyHeader';
import { QuestionInventory } from './QuestionInventory';
import { SurveyCanvas } from './SurveyCanvas';
import { InspectorPanel } from './InspectorPanel';
import { PreviewMode } from './PreviewMode';
import { useSurvey } from '@/hooks/useSurvey';

export function SurveyBuilder() {
  const {
    title,
    setTitle,
    questions,
    setQuestions,
    list,
    status,
    loadSurvey,
    createNew,
    deleteSurvey,
    currentSurveyId,
    isPublished,
    publicSlug,
    publishedAt,
    updatedAt,
    hasUnpublishedChanges,
    publish,
    republish,
    unpublish,
    downloadResponsesCsv,
    responseCount,
    exportSettings,
    saveExportSettings,
    fetchResponseSample,
  } = useSurvey();
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setDraggingId(String(event.active.id));
  }, []);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    setDraggingId(null);
    const { active, over } = event;
    if (!over) return;

    const activeData = active.data.current;

    // Dropping from inventory
    if (activeData?.fromInventory) {
      const type = activeData.type as QuestionType;
      const newQ = createQuestion(type);

      if (over.id === 'canvas') {
        setQuestions((prev) => [...prev, newQ]);
      } else {
        // Drop above/below an existing item
        setQuestions((prev) => {
          const overIndex = prev.findIndex((q) => q.id === over.id);
          if (overIndex === -1) return [...prev, newQ];
          const copy = [...prev];
          copy.splice(overIndex, 0, newQ);
          return copy;
        });
      }
      setActiveQuestionId(newQ.id);
      return;
    }

    // Reordering within canvas
    if (active.id !== over.id) {
      setQuestions((prev) => {
        const oldIndex = prev.findIndex((q) => q.id === active.id);
        const newIndex = prev.findIndex((q) => q.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return prev;
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  }, [setQuestions]);

  const handleDelete = useCallback((id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    if (activeQuestionId === id) setActiveQuestionId(null);
  }, [activeQuestionId, setQuestions]);

  const handleDuplicate = useCallback((id: string) => {
    setQuestions((prev) => {
      const idx = prev.findIndex((q) => q.id === id);
      if (idx === -1) return prev;
      const clone = { ...prev[idx], id: crypto.randomUUID() };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
  }, [setQuestions]);

  const handleUpdate = useCallback((updated: SurveyQuestion) => {
    setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
  }, [setQuestions]);

  const selectedQuestion = questions.find((q) => q.id === activeQuestionId);

  if (showPreview) {
    return <PreviewMode questions={questions} onClose={() => setShowPreview(false)} />;
  }

  return (
    <div className="h-screen flex flex-col">
      <SurveyHeader
        onPreview={() => setShowPreview(true)}
        title={title}
        onTitleChange={setTitle}
        saveStatus={status}
        surveys={list}
        currentSurveyId={currentSurveyId}
        onSelectSurvey={loadSurvey}
        onNewSurvey={createNew}
        onDeleteSurvey={deleteSurvey}
        isPublished={isPublished}
        publicSlug={publicSlug}
        publishedAt={publishedAt}
        updatedAt={updatedAt}
        hasUnpublishedChanges={hasUnpublishedChanges}
        onPublish={publish}
        onRepublish={republish}
        onUnpublish={unpublish}
        onDownloadCsv={downloadResponsesCsv}
        canDownloadCsv={!!currentSurveyId && !!publicSlug}
        responseCount={responseCount}
        exportSettings={exportSettings}
        onSaveExportSettings={saveExportSettings}
        questions={questions}
        fetchResponseSample={fetchResponseSample}
      />
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex-1 flex overflow-hidden">
          <QuestionInventory />
          <SurveyCanvas
            questions={questions}
            activeId={activeQuestionId}
            onSelect={setActiveQuestionId}
            onDelete={handleDelete}
            onDuplicate={handleDuplicate}
          />
          {selectedQuestion && (
            <InspectorPanel
              question={selectedQuestion}
              onUpdate={handleUpdate}
              onClose={() => setActiveQuestionId(null)}
            />
          )}
        </div>
        <DragOverlay>
          {draggingId ? (
            <div className="rounded-lg border bg-background px-4 py-3 shadow-lg text-sm opacity-80">
              Dragging...
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
