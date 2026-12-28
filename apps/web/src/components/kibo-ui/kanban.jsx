import React, { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { cn } from '../../lib/utils.js';

export function KanbanProvider({
  children,
  onDragEnd,
  onDragStart,
  className,
  renderDragOverlay,
}) {
  const [activeItem, setActiveItem] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = (event) => {
    setActiveItem(event.active);
    onDragStart?.(event);
  };

  const handleDragEnd = (event) => {
    setActiveItem(null);
    onDragEnd?.(event);
  };

  const handleDragCancel = () => {
    setActiveItem(null);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div
        className={cn(
          'flex items-start gap-4 overflow-x-auto pb-4 pt-1 min-h-[500px]',
          className
        )}
      >
        {children}
      </div>
      <DragOverlay>
        {activeItem && renderDragOverlay ? renderDragOverlay(activeItem) : null}
      </DragOverlay>
    </DndContext>
  );
}

export function KanbanBoard({ id, className, children }) {
  const { isOver, setNodeRef } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      data-column-id={id}
      className={cn(
        'kanban-column flex w-72 shrink-0 flex-col overflow-hidden rounded-lg border bg-surface transition-colors max-h-[calc(100vh-220px)]',
        isOver ? 'border-accent' : 'border-border',
        className
      )}
    >
      {children}
    </div>
  );
}

export function KanbanHeader({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2.5 select-none',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function KanbanCards({ className, children, ...props }) {
  return (
    <div
      className={cn('flex flex-1 flex-col gap-2 overflow-y-auto p-2', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function KanbanCard({
  id,
  data,
  className,
  children,
  onClick,
  disabled = false,
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id,
    data,
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={cn(
        'kanban-card group rounded-md border border-border bg-background p-3 transition-colors hover:border-border hover:bg-surface-hover cursor-pointer',
        isDragging && 'opacity-40 border-accent',
        className
      )}
    >
      {children}
    </div>
  );
}
