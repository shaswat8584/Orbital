import React from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { cn } from '../../lib/utils.js';

export function ListProvider({ children, onDragEnd, className }) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor)
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
    >
      <div className={cn('flex flex-col gap-3', className)}>{children}</div>
    </DndContext>
  );
}

export function ListGroup({ id, className, children }) {
  const { isOver, setNodeRef } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      data-list-group={id}
      className={cn(
        'overflow-hidden rounded-lg border bg-surface transition-colors',
        isOver ? 'border-accent' : 'border-border',
        className
      )}
    >
      {children}
    </div>
  );
}

export function ListHeader({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2 text-xs font-medium text-text-secondary select-none',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function ListItems({ className, children, ...props }) {
  return (
    <div className={cn('divide-y divide-border', className)} {...props}>
      {children}
    </div>
  );
}

export function ListItem({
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
        'min-h-[40px] px-4 py-2 transition-colors hover:bg-surface-hover cursor-pointer',
        isDragging && 'opacity-40 bg-surface-active',
        className
      )}
    >
      {children}
    </div>
  );
}
