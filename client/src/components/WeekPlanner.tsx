import { useState } from "react";
import { addDays, formatRange, startOfWeek, toKey, weekDays } from "../dates";
import type { Post } from "../types";
import PostCard from "./PostCard";

interface Props {
  posts: Post[];
  loading?: boolean;
  onMove: (id: string, date: string | null) => void;
  onOpen: (post: Post) => void;
}

// A drop area: highlights while something is dragged over it
function DropArea({
  onDropId,
  className,
  children,
}: {
  onDropId: (id: string) => void;
  className: string;
  children: React.ReactNode;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`${className} ${over ? "is-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData("text/plain");
        if (id) onDropId(id);
      }}
    >
      {children}
    </div>
  );
}

export default function WeekPlanner({ posts, loading, onMove, onOpen }: Props) {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const todayKey = toKey(new Date());
  const unscheduled = posts.filter((p) => !p.date);
  const scheduledThisWeek = posts.filter(
    (p) => p.date && weekDays(weekStart).some((d) => toKey(d) === p.date)
  ).length;

  return (
    <section className="panel planner">
      <div className="panel-head">
        <div>
          <h2>This week</h2>
          <p className="muted small">
            {scheduledThisWeek} post{scheduledThisWeek === 1 ? "" : "s"} planned
          </p>
        </div>
        <div className="week-nav">
          <button onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Previous week">
            ←
          </button>
          <button className="link" onClick={() => setWeekStart(startOfWeek(new Date()))}>
            {formatRange(weekStart)}
          </button>
          <button onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Next week">
            →
          </button>
        </div>
      </div>

      <DropArea className="tray" onDropId={(id) => onMove(id, null)}>
        <span className="label">Ready to schedule · {unscheduled.length}</span>
        <div className="tray-items">
          {loading ? (
            <p className="muted small">Loading your posts…</p>
          ) : unscheduled.length === 0 ? (
            <p className="muted small">Saved posts show up here. Drag them onto a day, or tap one to pick a date.</p>
          ) : (
            unscheduled.map((p) => <PostCard key={p.id} post={p} onOpen={onOpen} />)
          )}
        </div>
      </DropArea>

      <div className="week">
        {weekDays(weekStart).map((day) => {
          const key = toKey(day);
          const dayPosts = posts.filter((p) => p.date === key);
          return (
            <DropArea
              key={key}
              className={`day ${key === todayKey ? "is-today" : ""}`}
              onDropId={(id) => onMove(id, key)}
            >
              <div className="day-head">
                <span>{day.toLocaleDateString(undefined, { weekday: "short" })}</span>
                <strong>{day.getDate()}</strong>
              </div>
              <div className="day-posts">
                {dayPosts.map((p) => (
                  <PostCard key={p.id} post={p} onOpen={onOpen} />
                ))}
              </div>
            </DropArea>
          );
        })}
      </div>
    </section>
  );
}
