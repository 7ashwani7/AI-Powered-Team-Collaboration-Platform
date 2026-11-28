import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, Card } from '../ui/index.js';

export function TaskCalendarView({ tasks = [], onSelectTask }) {
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()));

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const tasksWithDates = useMemo(() => tasks.filter((t) => Boolean(t.dueDate)), [tasks]);

  return (
    <Card
      title={format(currentMonth, 'MMMM yyyy')}
      actions={
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentMonth(startOfMonth(new Date()))}
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous month"
            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Next month"
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-7 border-t border-l border-borderDefault text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayName) => (
          <div
            key={dayName}
            className="py-2 px-2 font-semibold text-textMuted bg-subtle border-r border-b border-borderDefault text-center"
          >
            {dayName}
          </div>
        ))}

        {days.map((day) => {
          const inMonth = isSameMonth(day, currentMonth);
          const dayTasks = tasksWithDates.filter((t) => isSameDay(new Date(t.dueDate), day));
          return (
            <div
              key={day.toISOString()}
              className={[
                'min-h-[104px] p-1.5 border-r border-b border-borderDefault space-y-1',
                inMonth ? 'bg-surface' : 'bg-subtle/40 text-textMuted',
              ].join(' ')}
            >
              <div className="text-[11px] font-medium tabular-nums text-right">
                {format(day, 'd')}
              </div>

              <div className="space-y-1">
                {dayTasks.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTask?.(t.id)}
                    className={[
                      'w-full text-left px-1.5 py-0.5 rounded text-[11px] truncate border',
                      t.status === 'done'
                        ? 'bg-[var(--status-success-bg)] text-[var(--status-success-text)] border-[var(--status-success-border)]'
                        : t.status === 'blocked'
                          ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] border-[var(--status-danger-border)]'
                          : 'bg-accent-soft text-accent-text border-borderDefault',
                    ].join(' ')}
                  >
                    {t.taskKey} {t.title}
                  </button>
                ))}
                {dayTasks.length > 3 ? (
                  <p className="text-[10px] text-textMuted px-1">+{dayTasks.length - 3} more</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
