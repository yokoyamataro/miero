"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  addDays,
  subDays,
  getDay,
  parseISO,
} from "date-fns";
import { ja } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Calendar, CalendarDays, CalendarRange, CheckCircle, Plus, LayoutList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type CalendarEventWithParticipants, type EventCategory } from "@/types/database";
import { type CalendarHolidayInfo } from "@/app/calendar/actions";
import { MobileEventSheet } from "./mobile-event-sheet";
import { MobileEventDetailSheet } from "./mobile-event-detail-sheet";
import { MobileEventFormSheet } from "./mobile-event-form-sheet";

interface Employee {
  id: string;
  name: string;
}

interface MobileCalendarViewProps {
  events: CalendarEventWithParticipants[];
  categories: EventCategory[];
  employees: Employee[];
  currentEmployeeId: string | null;
  initialMonth: string;
  holidays?: CalendarHolidayInfo[];
}

type ViewMode = "month" | "fiveDay" | "day" | "cards";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

// 薄い背景色マッピング
const LIGHT_BG_MAP: Record<string, string> = {
  "bg-blue-500": "bg-blue-100",
  "bg-blue-300": "bg-blue-100",
  "bg-indigo-500": "bg-indigo-100",
  "bg-sky-500": "bg-sky-100",
  "bg-green-500": "bg-green-100",
  "bg-green-300": "bg-green-100",
  "bg-teal-500": "bg-teal-100",
  "bg-emerald-500": "bg-emerald-100",
  "bg-yellow-500": "bg-yellow-100",
  "bg-orange-500": "bg-orange-100",
  "bg-red-500": "bg-red-100",
  "bg-pink-500": "bg-pink-100",
  "bg-purple-500": "bg-purple-100",
  "bg-violet-500": "bg-violet-100",
  "bg-fuchsia-500": "bg-fuchsia-100",
  "bg-cyan-500": "bg-cyan-100",
  "bg-rose-500": "bg-rose-100",
  "bg-amber-500": "bg-amber-100",
  "bg-gray-500": "bg-gray-100",
  "bg-gray-400": "bg-gray-100",
  "bg-slate-500": "bg-slate-100",
  "bg-slate-400": "bg-slate-100",
};

// テキスト色マッピング（カテゴリ色→テキスト色）
const TEXT_COLOR_MAP: Record<string, string> = {
  "bg-blue-500": "text-blue-600",
  "bg-blue-300": "text-blue-500",
  "bg-indigo-500": "text-indigo-600",
  "bg-sky-500": "text-sky-600",
  "bg-green-500": "text-green-600",
  "bg-green-300": "text-green-500",
  "bg-teal-500": "text-teal-600",
  "bg-emerald-500": "text-emerald-600",
  "bg-yellow-500": "text-yellow-600",
  "bg-orange-500": "text-orange-600",
  "bg-red-500": "text-red-600",
  "bg-pink-500": "text-pink-600",
  "bg-purple-500": "text-purple-600",
  "bg-violet-500": "text-violet-600",
  "bg-fuchsia-500": "text-fuchsia-600",
  "bg-cyan-500": "text-cyan-600",
  "bg-rose-500": "text-rose-600",
  "bg-amber-500": "text-amber-600",
  "bg-gray-500": "text-gray-600",
  "bg-gray-400": "text-gray-500",
  "bg-slate-500": "text-slate-600",
  "bg-slate-400": "text-slate-500",
};

export function MobileCalendarView({
  events,
  categories,
  employees,
  currentEmployeeId,
  initialMonth,
  holidays = [],
}: MobileCalendarViewProps) {
  const holidayMap = useMemo(() => {
    const m = new Map<string, CalendarHolidayInfo>();
    holidays.forEach((h) => m.set(h.date, h));
    return m;
  }, [holidays]);
  const getHoliday = (date: Date) => holidayMap.get(format(date, "yyyy-MM-dd"));

  const router = useRouter();
  const today = new Date();
  // 月表示は初期月、1日・5日表示は当日を基準にする
  const [monthDate, setMonthDate] = useState(new Date(initialMonth + "-01"));
  const [dayDate, setDayDate] = useState(today);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showEventSheet, setShowEventSheet] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(currentEmployeeId);

  // 個別イベント詳細用
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventWithParticipants | null>(null);
  const [showEventDetailSheet, setShowEventDetailSheet] = useState(false);

  // 新規作成シート
  const [showCreateSheet, setShowCreateSheet] = useState(false);

  // 現在の表示モードに応じた日付を返す
  const currentDate = viewMode === "month" ? monthDate : dayDate;

  // 月の日付を生成
  const monthDays = useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const allDays = eachDayOfInterval({ start: monthStart, end: monthEnd });

    // 月初の曜日分の空セルを追加
    const startDayOfWeek = getDay(monthStart);
    const paddingDays = Array(startDayOfWeek).fill(null);

    return [...paddingDays, ...allDays];
  }, [currentDate]);

  // 5日表示用の日付
  const fiveDays = useMemo(() => {
    return eachDayOfInterval({ start: currentDate, end: addDays(currentDate, 4) });
  }, [currentDate]);

  // 日付ごとのイベントをマップ
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventWithParticipants[]>();
    events.forEach((event) => {
      const dateKey = event.start_date;
      if (!map.has(dateKey)) {
        map.set(dateKey, []);
      }
      map.get(dateKey)!.push(event);
    });
    return map;
  }, [events]);

  // 特定社員のイベントを取得
  const getEventsForDateAndEmployee = (date: Date, employeeId: string | null) => {
    const dateKey = format(date, "yyyy-MM-dd");
    const dayEvents = eventsByDate.get(dateKey) || [];
    if (!employeeId) return dayEvents;
    return dayEvents.filter((event) => {
      return event.created_by === employeeId ||
             event.participants.some((p) => p.id === employeeId);
    });
  };

  // 選択日のイベント
  const selectedDateEvents = useMemo(() => {
    if (!selectedDate) return [];
    const dateKey = format(selectedDate, "yyyy-MM-dd");
    return eventsByDate.get(dateKey) || [];
  }, [selectedDate, eventsByDate]);

  // ナビゲーション
  const navigatePrev = () => {
    switch (viewMode) {
      case "month":
        const prevMonth = subMonths(monthDate, 1);
        setMonthDate(prevMonth);
        router.push(`/m/calendar?month=${format(prevMonth, "yyyy-MM")}`);
        break;
      case "fiveDay":
        setDayDate(subDays(dayDate, 5));
        break;
      case "day":
      case "cards":
        setDayDate(subDays(dayDate, 1));
        break;
    }
  };

  const navigateNext = () => {
    switch (viewMode) {
      case "month":
        const nextMonth = addMonths(monthDate, 1);
        setMonthDate(nextMonth);
        router.push(`/m/calendar?month=${format(nextMonth, "yyyy-MM")}`);
        break;
      case "fiveDay":
        setDayDate(addDays(dayDate, 5));
        break;
      case "day":
      case "cards":
        setDayDate(addDays(dayDate, 1));
        break;
    }
  };

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    setShowEventSheet(true);
  };

  // 個別イベントをタップしたときの処理
  const handleEventClick = (event: CalendarEventWithParticipants, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setSelectedEvent(event);
    setShowEventDetailSheet(true);
  };

  // イベント詳細から更新されたとき
  const handleEventUpdated = (updatedEvent: CalendarEventWithParticipants) => {
    router.refresh();
  };

  // イベント詳細から削除されたとき
  const handleEventDeleted = (eventId: string) => {
    router.refresh();
  };

  // カテゴリー色を取得
  const getCategoryColor = (event: CalendarEventWithParticipants) => {
    if (event.eventCategory) {
      return event.eventCategory.color;
    }
    const category = categories.find((c) => c.id === event.event_category_id);
    return category?.color || "bg-gray-400";
  };

  const getLightBgColor = (categoryColor: string) => {
    return LIGHT_BG_MAP[categoryColor] || "bg-gray-100";
  };

  const getTextColor = (categoryColor: string) => {
    return TEXT_COLOR_MAP[categoryColor] || "text-gray-600";
  };

  // イベント位置計算（5日表示用 - h-10 = 40px）
  const getEventPosition = (event: CalendarEventWithParticipants) => {
    if (!event.start_time) return null;
    const [startHour, startMin] = event.start_time.split(":").map(Number);
    const startMinutes = startHour * 60 + startMin;

    const baseMinutes = 8 * 60;
    const slotHeight = 40;
    let top: number;

    if (startMinutes < baseMinutes) {
      top = 0;
    } else if (startMinutes >= 18 * 60) {
      top = slotHeight + 10 * slotHeight;
    } else {
      top = slotHeight + ((startMinutes - baseMinutes) / 60) * slotHeight;
    }

    let height = slotHeight;
    if (event.end_time) {
      const [endHour, endMin] = event.end_time.split(":").map(Number);
      const endMinutes = endHour * 60 + endMin;
      height = Math.max(20, ((endMinutes - startMinutes) / 60) * slotHeight);
    }

    return { top, height };
  };

  // イベント位置計算（1日表示用 - h-9 = 36px）
  const getDayEventPosition = (event: CalendarEventWithParticipants) => {
    if (!event.start_time) return null;
    const [startHour, startMin] = event.start_time.split(":").map(Number);
    const startMinutes = startHour * 60 + startMin;

    const baseMinutes = 8 * 60;
    const slotHeight = 36;
    let top: number;

    if (startMinutes < baseMinutes) {
      top = 0;
    } else if (startMinutes >= 18 * 60) {
      top = slotHeight + 10 * slotHeight;
    } else {
      top = slotHeight + ((startMinutes - baseMinutes) / 60) * slotHeight;
    }

    let height = slotHeight;
    if (event.end_time) {
      const [endHour, endMin] = event.end_time.split(":").map(Number);
      const endMinutes = endHour * 60 + endMin;
      height = Math.max(18, ((endMinutes - startMinutes) / 60) * slotHeight);
    }

    return { top, height };
  };

  // タイトル
  const getTitle = () => {
    switch (viewMode) {
      case "month":
        return format(currentDate, "yyyy年M月", { locale: ja });
      case "fiveDay":
        const fiveDayEnd = addDays(currentDate, 4);
        return `${format(currentDate, "M/d", { locale: ja })} - ${format(fiveDayEnd, "M/d", { locale: ja })}`;
      case "day":
      case "cards":
        return format(currentDate, "M月d日(E)", { locale: ja });
    }
  };

  // メンバー選択UI（共通）
  const renderMemberSelector = () => (
    <div className="px-2 py-2 border-b bg-muted/50 overflow-x-auto">
      <div className="flex gap-1 min-w-max">
        {employees.map((emp) => (
          <button
            key={emp.id}
            onClick={() => setSelectedEmployeeId(emp.id)}
            className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
              selectedEmployeeId === emp.id
                ? "bg-primary text-primary-foreground"
                : "bg-background border hover:bg-muted"
            }`}
          >
            {emp.name}
            {emp.id === currentEmployeeId && " (自分)"}
          </button>
        ))}
      </div>
    </div>
  );

  // 月表示
  const renderMonthView = () => {
    // 選択されたメンバーのイベントのみフィルタ
    const getFilteredEventsForDate = (date: Date) => {
      return getEventsForDateAndEmployee(date, selectedEmployeeId);
    };

    // 週の数を計算（表示に必要な行数）
    const weeksCount = Math.ceil(monthDays.length / 7);

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* メンバー選択 */}
        {renderMemberSelector()}

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* 曜日ヘッダー */}
          <div className="grid grid-cols-7 border-b flex-shrink-0">
            {WEEKDAYS.map((day, i) => (
              <div
                key={day}
                className={`text-center text-xs font-medium py-1 ${
                  i === 0 ? "text-red-500" : i === 6 ? "text-blue-500" : "text-muted-foreground"
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          {/* 日付グリッド - フルスクリーン表示 */}
          <div
            className="flex-1 grid grid-cols-7 gap-px bg-border"
            style={{ gridTemplateRows: `repeat(${weeksCount}, 1fr)` }}
          >
            {monthDays.map((day, index) => {
              if (!day) {
                return <div key={`empty-${index}`} className="bg-background" />;
              }

              const dayEvents = getFilteredEventsForDate(day);
              const isToday = isSameDay(day, today);
              const dayOfWeek = getDay(day);
              const isSunday = dayOfWeek === 0;
              const isSaturday = dayOfWeek === 6;
              const holiday = getHoliday(day);

              return (
                <button
                  key={format(day, "yyyy-MM-dd")}
                  onClick={() => handleDateClick(day)}
                  className={`bg-background p-0.5 flex flex-col items-start overflow-hidden ${
                    !isSameMonth(day, currentDate) ? "opacity-40" : ""
                  }`}
                >
                  <span
                    className={`text-xs w-5 h-5 flex items-center justify-center rounded-full flex-shrink-0 ${
                      isToday
                        ? "bg-primary text-primary-foreground font-bold"
                        : holiday
                        ? "bg-red-500 text-white font-bold"
                        : isSunday
                        ? "text-red-500"
                        : isSaturday
                        ? "text-blue-500"
                        : ""
                    }`}
                    title={holiday ? holiday.name || "祝日" : undefined}
                  >
                    {format(day, "d")}
                  </span>
                  {/* イベントタイトル表示 */}
                  {dayEvents.length > 0 && (
                    <div className="w-full flex-1 overflow-hidden mt-0.5 space-y-px">
                      {dayEvents.slice(0, 3).map((event) => {
                        const color = getCategoryColor(event);
                        const textColor = getTextColor(color);
                        return (
                          <div
                            key={event.id}
                            className={`text-[10px] leading-tight truncate font-medium ${textColor} flex items-center gap-0.5`}
                            onClick={(e) => handleEventClick(event, e)}
                          >
                            {event.is_completed && (
                              <CheckCircle className="h-2.5 w-2.5 text-green-600 flex-shrink-0" />
                            )}
                            {event.title}
                          </div>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <div className="text-[9px] text-muted-foreground">+{dayEvents.length - 3}</div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // 5日表示
  const renderFiveDayView = () => {
    const hourLabels = [
      { label: "~8:00", hour: -1 },
      ...Array.from({ length: 10 }, (_, i) => ({ label: `${i + 8}:00`, hour: i + 8 })),
      { label: "18:00~", hour: 18 },
    ];

    const getAllDayEvents = (date: Date) => {
      return getEventsForDateAndEmployee(date, selectedEmployeeId).filter((e) => !e.start_time || e.all_day);
    };

    const getTimedEvents = (date: Date) => {
      return getEventsForDateAndEmployee(date, selectedEmployeeId).filter((e) => e.start_time && !e.all_day);
    };

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* メンバー選択 */}
        {renderMemberSelector()}

        <div className="flex-1 overflow-auto">
          {/* ヘッダー */}
          <div className="grid sticky top-0 bg-background z-10 border-b" style={{ gridTemplateColumns: '40px repeat(5, 1fr)' }}>
            <div className="p-1 bg-muted border-r text-center text-[10px] font-medium">時間</div>
            {fiveDays.map((date, idx) => {
              const dayOfWeek = getDay(date);
              const isTodayDate = isSameDay(date, today);
              const holiday = getHoliday(date);
              return (
                <div
                  key={idx}
                  className={`p-1 bg-muted border-r text-center ${
                    dayOfWeek === 0 ? "text-red-500" : dayOfWeek === 6 ? "text-blue-500" : ""
                  }`}
                >
                  <div className="text-[10px] font-medium">{format(date, "M/d")}</div>
                  <div className={`text-xs ${isTodayDate ? "bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center mx-auto" : holiday ? "bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center mx-auto font-bold" : ""}`}>
                    {format(date, "E", { locale: ja })}
                  </div>
                  {holiday && (
                    <div className="text-[9px] text-red-700 font-medium truncate" title={holiday.name || "祝日"}>
                      {holiday.name || "祝日"}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 終日イベント */}
          <div className="grid border-b bg-gray-50" style={{ gridTemplateColumns: '40px repeat(5, 1fr)' }}>
            <div className="p-0.5 border-r text-[9px] text-muted-foreground text-center">終日</div>
            {fiveDays.map((date, idx) => {
              const allDayEvents = getAllDayEvents(date);
              return (
                <div
                  key={idx}
                  className="p-0.5 border-r min-h-[24px] overflow-hidden"
                >
                  {allDayEvents.slice(0, 2).map((event) => {
                    const color = getCategoryColor(event);
                    return (
                      <div
                        key={event.id}
                        className={`text-[9px] truncate px-0.5 rounded ${color} text-white flex items-center gap-0.5`}
                        onClick={(e) => handleEventClick(event, e)}
                      >
                        {event.is_completed && (
                          <CheckCircle className="h-2 w-2 flex-shrink-0" />
                        )}
                        {event.title}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* 時間軸 */}
          <div className="grid" style={{ gridTemplateColumns: '40px repeat(5, 1fr)' }}>
            <div className="border-r">
              {hourLabels.map((slot, idx) => (
                <div key={idx} className={`h-10 border-b text-[9px] text-muted-foreground text-right pr-1 pt-0.5 ${slot.hour === 12 ? "bg-gray-100" : ""}`}>
                  {slot.label}
                </div>
              ))}
            </div>

            {fiveDays.map((date, dayIdx) => {
              const timedEvents = getTimedEvents(date);
              return (
                <div
                  key={dayIdx}
                  className="border-r relative"
                >
                  {hourLabels.map((slot, idx) => (
                    <div key={idx} className={`h-10 border-b ${slot.hour === 12 ? "bg-gray-100" : ""}`} />
                  ))}

                  {timedEvents.map((event) => {
                    const pos = getEventPosition(event);
                    if (!pos) return null;
                    const categoryColor = getCategoryColor(event);
                    const lightBgColor = getLightBgColor(categoryColor);
                    return (
                      <div
                        key={event.id}
                        className={`absolute left-0 right-0 mx-0.5 rounded px-0.5 overflow-hidden border text-[9px] ${lightBgColor} cursor-pointer`}
                        style={{ top: pos.top, height: pos.height }}
                        onClick={(e) => handleEventClick(event, e)}
                      >
                        <div className="truncate text-black font-medium flex items-center gap-0.5">
                          {event.is_completed && (
                            <CheckCircle className="h-2 w-2 text-green-600 flex-shrink-0" />
                          )}
                          {event.start_time?.slice(0, 5)}
                        </div>
                        <div className="truncate text-black">
                          {event.title}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // 1日表示（メンバー選択付き）
  const renderDayView = () => {
    const hourLabels = [
      { label: "~8", hour: -1 },
      ...Array.from({ length: 10 }, (_, i) => ({ label: `${i + 8}`, hour: i + 8 })),
      { label: "18~", hour: 18 },
    ];

    const getAllDayEvents = () => {
      return getEventsForDateAndEmployee(dayDate, selectedEmployeeId).filter((e) => !e.start_time || e.all_day);
    };

    const getTimedEvents = () => {
      return getEventsForDateAndEmployee(dayDate, selectedEmployeeId).filter((e) => e.start_time && !e.all_day);
    };

    const allDayEvents = getAllDayEvents();
    const timedEvents = getTimedEvents();

    const dayHoliday = getHoliday(dayDate);

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* メンバー選択 */}
        {renderMemberSelector()}

        {dayHoliday && (
          <div className="px-2 py-1 bg-red-500 text-white text-xs font-medium text-center">
            休 {dayHoliday.name || "祝日"}
          </div>
        )}

        {/* 終日イベント */}
        {allDayEvents.length > 0 && (
          <div className="px-2 py-1 border-b bg-gray-50">
            <div className="flex gap-1 flex-wrap">
              {allDayEvents.map((event) => {
                const color = getCategoryColor(event);
                return (
                  <div
                    key={event.id}
                    className={`text-[10px] px-2 py-0.5 rounded ${color} text-white flex items-center gap-1 cursor-pointer`}
                    onClick={() => handleEventClick(event)}
                  >
                    {event.is_completed && (
                      <CheckCircle className="h-2.5 w-2.5 flex-shrink-0" />
                    )}
                    {event.title}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 時間軸 */}
        <div className="flex-1 overflow-auto">
          <div className="relative">
            {/* 時間ラベル */}
            {hourLabels.map((slot, idx) => (
              <div key={idx} className={`h-9 border-b flex ${slot.hour === 12 ? "bg-gray-100" : ""}`}>
                <div className="w-8 text-[9px] text-muted-foreground text-right pr-1 pt-0.5 flex-shrink-0">
                  {slot.label}
                </div>
                <div className="flex-1 border-l" />
              </div>
            ))}

            {/* イベント */}
            <div className="absolute top-0 left-8 right-0">
              {timedEvents.map((event) => {
                const pos = getDayEventPosition(event);
                if (!pos) return null;
                const categoryColor = getCategoryColor(event);
                const lightBgColor = getLightBgColor(categoryColor);
                return (
                  <div
                    key={event.id}
                    className={`absolute left-0.5 right-0.5 rounded px-1 py-0.5 overflow-hidden border ${lightBgColor} cursor-pointer`}
                    style={{ top: pos.top, height: pos.height }}
                    onClick={(e) => handleEventClick(event, e)}
                  >
                    <div className="text-[10px] font-medium truncate text-black flex items-center gap-0.5">
                      {event.is_completed && (
                        <CheckCircle className="h-2.5 w-2.5 text-green-600 flex-shrink-0" />
                      )}
                      {event.start_time?.slice(0, 5)} {event.title}
                    </div>
                    {event.location && pos.height >= 32 && (
                      <div className="text-[9px] text-muted-foreground truncate">{event.location}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // カードビュー：時間で区切らず、未完了は上に・完了は横線を引いて下に並べる
  const renderCardsView = () => {
    const todayEvents = getEventsForDateAndEmployee(dayDate, selectedEmployeeId);
    const sortByTime = (a: CalendarEventWithParticipants, b: CalendarEventWithParticipants) => {
      if (!a.start_time && !b.start_time) return 0;
      if (!a.start_time) return -1;
      if (!b.start_time) return 1;
      return a.start_time.localeCompare(b.start_time);
    };
    const uncompleted = todayEvents.filter((e) => !e.is_completed).sort(sortByTime);
    const completed = todayEvents.filter((e) => e.is_completed).sort(sortByTime);
    const dayHoliday = getHoliday(dayDate);

    const renderCard = (event: CalendarEventWithParticipants, isCompleted: boolean) => {
      const color = getCategoryColor(event);
      const lightBg = getLightBgColor(color);
      const timeLabel = event.all_day
        ? "終日"
        : event.start_time
          ? `${event.start_time.slice(0, 5)}${event.end_time ? ` - ${event.end_time.slice(0, 5)}` : ""}`
          : "";
      return (
        <button
          key={event.id}
          onClick={(e) => handleEventClick(event, e)}
          className={`w-full text-left p-3 rounded-lg border ${isCompleted ? "bg-muted/50 opacity-70" : lightBg} hover:opacity-90 active:opacity-80 transition-opacity`}
        >
          <div className="flex items-start gap-2">
            {isCompleted ? (
              <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0 mt-0.5" />
            ) : (
              <span className={`inline-block w-1 h-5 rounded ${color} flex-shrink-0 mt-0.5`} />
            )}
            <div className="flex-1 min-w-0">
              <div className={`font-medium text-sm break-words ${isCompleted ? "line-through text-muted-foreground" : ""}`}>
                {event.title}
              </div>
              {(timeLabel || event.location) && (
                <div className={`text-xs mt-0.5 ${isCompleted ? "text-muted-foreground/80" : "text-muted-foreground"}`}>
                  {timeLabel}
                  {timeLabel && event.location && " / "}
                  {event.location}
                </div>
              )}
              {event.project && (
                <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                  {event.project.code} {event.project.name}
                </div>
              )}
            </div>
          </div>
        </button>
      );
    };

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {renderMemberSelector()}
        {dayHoliday && (
          <div className="px-2 py-1 bg-red-500 text-white text-xs font-medium text-center">
            休 {dayHoliday.name || "祝日"}
          </div>
        )}
        <div className="flex-1 overflow-auto p-3 space-y-4">
          {todayEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <div className="text-muted-foreground text-sm">
                この日の予定はありません
              </div>
              <button
                type="button"
                onClick={() => setShowCreateSheet(true)}
                className="flex flex-col items-center justify-center gap-2 w-40 h-40 rounded-2xl bg-primary text-primary-foreground shadow-lg active:scale-95 transition-transform"
              >
                <Plus className="h-12 w-12" strokeWidth={2.5} />
                <span className="text-base font-semibold">新規予定</span>
              </button>
            </div>
          ) : (
            <>
              {uncompleted.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] text-muted-foreground px-1">未完了 ({uncompleted.length})</div>
                  {uncompleted.map((e) => renderCard(e, false))}
                </div>
              )}
              {completed.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] text-muted-foreground px-1">完了 ({completed.length})</div>
                  {completed.map((e) => renderCard(e, true))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  // オンラインなら10分ごとに自動更新
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        router.refresh();
      }
    }, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [router]);

  return (
    <div className="flex flex-col h-full">
      {/* ヘッダー */}
      <header className="sticky top-0 bg-background border-b z-10 px-2 py-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={navigatePrev}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-base font-bold">
              {getTitle()}
            </h1>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={navigateNext}>
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
          <Button
            size="sm"
            className="h-8 gap-1"
            onClick={() => setShowCreateSheet(true)}
          >
            <Plus className="h-4 w-4" />
            新規
          </Button>
        </div>

        {/* 表示切替 */}
        <div className="flex justify-center gap-1 flex-wrap">
          <Button
            variant={viewMode === "cards" ? "default" : "outline"}
            size="sm"
            className="h-7 text-xs px-2.5"
            onClick={() => setViewMode("cards")}
          >
            <LayoutList className="h-3 w-3 mr-1" />
            カード
          </Button>
          <Button
            variant={viewMode === "day" ? "default" : "outline"}
            size="sm"
            className="h-7 text-xs px-2.5"
            onClick={() => setViewMode("day")}
          >
            <CalendarRange className="h-3 w-3 mr-1" />
            1日
          </Button>
          <Button
            variant={viewMode === "fiveDay" ? "default" : "outline"}
            size="sm"
            className="h-7 text-xs px-2.5"
            onClick={() => setViewMode("fiveDay")}
          >
            <CalendarDays className="h-3 w-3 mr-1" />
            5日
          </Button>
          <Button
            variant={viewMode === "month" ? "default" : "outline"}
            size="sm"
            className="h-7 text-xs px-2.5"
            onClick={() => setViewMode("month")}
          >
            <Calendar className="h-3 w-3 mr-1" />
            月
          </Button>
        </div>
      </header>

      {/* カレンダー本体 */}
      {viewMode === "month" && renderMonthView()}
      {viewMode === "fiveDay" && renderFiveDayView()}
      {viewMode === "day" && renderDayView()}
      {viewMode === "cards" && renderCardsView()}

      {/* 新規作成シート */}
      <MobileEventFormSheet
        open={showCreateSheet}
        onOpenChange={setShowCreateSheet}
        date={viewMode === "month" ? today : currentDate}
        event={null}
        categories={categories}
        employees={employees}
        currentEmployeeId={currentEmployeeId}
      />

      {/* 日付選択時のイベント一覧シート */}
      <MobileEventSheet
        open={showEventSheet}
        onOpenChange={setShowEventSheet}
        date={selectedDate}
        events={selectedDateEvents}
        categories={categories}
        employees={employees}
        currentEmployeeId={currentEmployeeId}
      />

      {/* 個別イベント詳細シート */}
      <MobileEventDetailSheet
        open={showEventDetailSheet}
        onOpenChange={setShowEventDetailSheet}
        event={selectedEvent}
        categories={categories}
        employees={employees}
        currentEmployeeId={currentEmployeeId}
        onUpdated={handleEventUpdated}
        onDeleted={handleEventDeleted}
      />
    </div>
  );
}
