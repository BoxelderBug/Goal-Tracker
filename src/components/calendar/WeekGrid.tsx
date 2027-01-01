"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { BlockCategory } from "@/types/models";
import {
  BLOCK_CATEGORIES, blockMinutes, endMinutes, minutesToTime, placeDayBlocks, toMinutes, visibleHours,
  wakingHours,
} from "@/lib/domain/idealWeek";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";

const HOUR_PX = 44;
const SNAP_MINUTES = 15;
/** pointer travel before a press counts as a drag instead of a click */
const DRAG_THRESHOLD_PX = 4;

export interface GridColumn {
  key: string;
  /** full name, for screen readers */
  name: string;
  header: ReactNode;
}

export interface GridBlock {
  id: string;
  /** index into the columns */
  day: number;
  startTime: string;
  endTime: string;
  title: string;
  categories: BlockCategory[];
  optional: boolean;
}

interface Drag {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  from: { day: number; start: number };
  to: { day: number; start: number };
  moved: boolean;
}

const categoryOf = (value: BlockCategory) =>
  BLOCK_CATEGORIES.find((c) => c.value === value) ?? BLOCK_CATEGORIES[BLOCK_CATEGORIES.length - 1];

function hourLabel(hour: number): string {
  const h = hour % 24;
  return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
}

export function timeLabel(time: string): string {
  const minutes = toMinutes(time);
  return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60)
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** One equal stripe per category down the left edge. */
function stripes(categories: BlockCategory[]): string {
  const colors = categories.length > 0 ? categories.map((c) => categoryOf(c).color) : ["var(--muted)"];
  const step = 100 / colors.length;
  return `linear-gradient(to bottom, ${colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(", ")})`;
}

/**
 * Seven-day calendar grid. Pass onMove to let blocks be dragged (or nudged with
 * the arrow keys); minutes are from midnight, and an end of 1440 is the
 * midnight closing the day.
 */
export function WeekGrid({
  columns,
  blocks,
  hideSleep,
  onPickTime,
  onOpen,
  onMove,
}: {
  columns: GridColumn[];
  blocks: GridBlock[];
  hideSleep: boolean;
  onPickTime: (day: number, startTime: string, endTime: string) => void;
  onOpen: (id: string) => void;
  onMove?: (id: string, day: number, startMinutes: number, endMinutes: number) => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const justDragged = useRef(false);

  const { from, to } = hideSleep ? wakingHours(blocks) : visibleHours(blocks);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);

  /** Keep a move on the grid, without forcing a block that already runs off it. */
  function clampStart(block: GridBlock, start: number): number {
    const original = toMinutes(block.startTime);
    const lowest = Math.min(from * 60, original);
    const highest = Math.max(to * 60 - blockMinutes(block), original);
    return Math.min(Math.max(start, lowest), highest);
  }

  function pointerDown(event: PointerEvent<HTMLButtonElement>, block: GridBlock) {
    justDragged.current = false;
    if (!onMove || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = { day: block.day, start: toMinutes(block.startTime) };
    setDrag({ id: block.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, from: at, to: at, moved: false });
  }

  function pointerMove(event: PointerEvent<HTMLButtonElement>, block: GridBlock) {
    if (!drag || drag.pointerId !== event.pointerId || !area.current) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    const columnWidth = area.current.getBoundingClientRect().width / columns.length;
    const minutes = Math.round(((dy / HOUR_PX) * 60) / SNAP_MINUTES) * SNAP_MINUTES;
    setDrag({
      ...drag,
      moved: true,
      to: {
        day: Math.min(Math.max(drag.from.day + Math.round(dx / columnWidth), 0), columns.length - 1),
        start: clampStart(block, drag.from.start + minutes),
      },
    });
  }

  function pointerUp(block: GridBlock) {
    if (!drag) return;
    justDragged.current = drag.moved;
    setDrag(null);
    if (drag.to.day !== drag.from.day || drag.to.start !== drag.from.start) {
      onMove?.(block.id, drag.to.day, drag.to.start, drag.to.start + blockMinutes(block));
    }
  }

  function keyDown(event: KeyboardEvent, block: GridBlock) {
    if (!onMove) return;
    const steps: Record<string, [number, number]> = {
      ArrowUp: [0, -SNAP_MINUTES], ArrowDown: [0, SNAP_MINUTES], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const day = Math.min(Math.max(block.day + step[0], 0), columns.length - 1);
    const start = clampStart(block, toMinutes(block.startTime) + step[1]);
    if (day === block.day && start === toMinutes(block.startTime)) return;
    onMove(block.id, day, start, start + blockMinutes(block));
  }

  // Escape puts a dragged block back
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const cancel = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      justDragged.current = true;
      setDrag(null);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [dragging]);

  const shown = blocks.map((b) =>
    drag?.moved && b.id === drag.id
      ? { ...b, day: drag.to.day, startTime: minutesToTime(drag.to.start), endTime: minutesToTime(drag.to.start + blockMinutes(b)) }
      : b,
  );
  const placed = columns.flatMap((_, day) => placeDayBlocks(shown.filter((b) => b.day === day)));
  // A fixed order while blocks can move: reordering the elements would drop
  // the pointer capture or the keyboard focus mid-move.
  if (onMove) placed.sort((a, b) => a.block.id.localeCompare(b.block.id));

  return (
    <Card className="overflow-x-auto p-0!">
      <div className="min-w-[46rem]">
        <div className="flex border-b border-border">
          <div className="sticky left-0 z-20 w-14 shrink-0 bg-surface" />
          {columns.map((column) => (
            <div key={column.key} className="min-w-0 flex-1 basis-0 border-l border-border px-1 py-2 text-center text-sm font-medium">
              {column.header}
            </div>
          ))}
        </div>
        <div className="flex">
          <div className="sticky left-0 z-20 w-14 shrink-0 bg-surface text-right text-xs text-muted">
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_PX }} className="pr-2 pt-0.5">{hourLabel(h)}</div>
            ))}
          </div>
          <div ref={area} className="relative flex min-w-0 flex-1 overflow-hidden">
            {columns.map((column, day) => (
              <div key={column.key} className="min-w-0 flex-1 basis-0 border-l border-border">
                {/* mouse shortcut only; keyboards use the Add block button */}
                {hours.map((h) => (
                  <button
                    key={h}
                    type="button"
                    tabIndex={-1}
                    aria-hidden
                    style={{ height: HOUR_PX }}
                    className="block w-full cursor-pointer border-b border-border/50 hover:bg-accent-soft"
                    onClick={() => onPickTime(day, minutesToTime(h * 60), minutesToTime((h + 1) * 60))}
                  />
                ))}
              </div>
            ))}
            {placed.map(({ block, lane, lanes }) => {
              const top = Math.max(toMinutes(block.startTime), from * 60);
              const bottom = Math.min(endMinutes(block.endTime), to * 60);
              if (bottom <= top) return null;
              const height = Math.max(((bottom - top) / 60) * HOUR_PX - 2, 16);
              const original = blocks.find((b) => b.id === block.id) ?? block;
              const time = `${timeLabel(block.startTime)} – ${timeLabel(block.endTime)}`;
              const about = [...block.categories.map((c) => categoryOf(c).label), ...(block.optional ? ["Optional"] : [])].join(", ");
              const tint = block.categories.length > 0 ? categoryOf(block.categories[0]).color : "var(--muted)";
              const held = drag?.moved && drag.id === block.id;
              return (
                <button
                  key={block.id}
                  type="button"
                  title={`${block.title}, ${time}${about ? ` (${about})` : ""}`}
                  aria-label={`Edit ${block.title}, ${columns[block.day].name} ${time}${about ? `, ${about}` : ""}`}
                  onPointerDown={(e) => pointerDown(e, original)}
                  onPointerMove={(e) => pointerMove(e, original)}
                  onPointerUp={() => pointerUp(original)}
                  onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => keyDown(e, original)}
                  onClick={() => {
                    if (justDragged.current) justDragged.current = false;
                    else onOpen(block.id);
                  }}
                  className={cn(
                    "absolute z-10 flex flex-col overflow-hidden rounded-md pl-2 pr-1 text-left text-xs leading-4 text-text hover:brightness-95",
                    onMove ? "touch-none select-none cursor-grab" : "cursor-pointer",
                    block.optional && "outline-1 -outline-offset-1 outline-dashed outline-muted",
                    held && "z-20 cursor-grabbing shadow-card",
                  )}
                  style={{
                    top: ((top - from * 60) / 60) * HOUR_PX + 1,
                    height,
                    left: `calc(${((block.day + lane / lanes) / columns.length) * 100}% + 2px)`,
                    width: `calc(${100 / lanes / columns.length}% - 3px)`,
                    background: `color-mix(in oklab, ${tint} ${block.optional ? 8 : 22}%, var(--surface))`,
                  }}
                >
                  <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: stripes(block.categories) }} />
                  <span className="w-full shrink-0 truncate font-medium">{block.title}</span>
                  {height >= 34 ? <span className="w-full shrink-0 truncate">{time}</span> : null}
                  {block.optional && height >= 50 ? <span className="w-full shrink-0 truncate text-muted">Optional</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}
