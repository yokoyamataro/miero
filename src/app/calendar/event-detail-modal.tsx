"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Edit,
  Trash2,
  Copy,
  ExternalLink,
  FileText,
  Briefcase,
  Repeat,
  CheckCircle,
  Loader2,
  AlertTriangle,
  Bell,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ja } from "date-fns/locale";
import {
  type CalendarEventWithParticipants,
  EVENT_CATEGORY_COLORS,
  type EventCategoryLegacy,
  RECURRENCE_TYPE_LABELS,
  DAY_OF_WEEK_LABELS,
  NOTIFY_MINUTES_OPTIONS,
} from "@/types/database";
import { deleteEvent, deleteRecurringEventsAll, deleteRecurringEventsFromDate, updateEvent, type ProjectForLink } from "./actions";
import { ProjectSearch } from "./project-search";

// 時間オプション (0-23)
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
// 分オプション (5分単位)
const MINUTE_OPTIONS = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

interface EventDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: CalendarEventWithParticipants | null;
  onEdit: (event: CalendarEventWithParticipants) => void;
  onDuplicate?: (event: CalendarEventWithParticipants) => void;
  onDeleted: (eventId: string) => void;
  onUpdated?: (event: CalendarEventWithParticipants) => void;
}

export function EventDetailModal({
  open,
  onOpenChange,
  event,
  onEdit,
  onDuplicate,
  onDeleted,
  onUpdated,
}: EventDetailModalProps) {
  const [loading, setLoading] = useState(false);
  const [showDeleteOptions, setShowDeleteOptions] = useState(false);

  // 完了チェック用の状態
  const [showCompletionForm, setShowCompletionForm] = useState(false);
  const [completionStartHour, setCompletionStartHour] = useState("");
  const [completionStartMinute, setCompletionStartMinute] = useState("");
  const [completionEndHour, setCompletionEndHour] = useState("");
  const [completionEndMinute, setCompletionEndMinute] = useState("");
  const [savingCompletion, setSavingCompletion] = useState(false);

  // 業務リンク確認用の状態
  const [showNoProjectWarning, setShowNoProjectWarning] = useState(false);
  const [pendingProjectId, setPendingProjectId] = useState<string | null>(null);
  const [pendingProjectCode, setPendingProjectCode] = useState<string | null>(null);
  const [pendingProjectName, setPendingProjectName] = useState<string | null>(null);

  if (!event) return null;

  const isRecurring = event.recurrence_group_id && event.recurrence_type && event.recurrence_type !== "none";

  // 業務リンクがあるかどうか（保留中の業務IDも考慮）
  const hasProjectLink = !!event.project_id || !!pendingProjectId;

  // 完了チェックを押した時の処理
  const handleCompletionCheck = () => {
    // 業務リンクがない場合は警告を表示
    if (!hasProjectLink) {
      setShowNoProjectWarning(true);
      return;
    }
    showCompletionTimeForm();
  };

  // 業務リンクなしで続行
  const handleContinueWithoutProject = () => {
    setShowNoProjectWarning(false);
    showCompletionTimeForm();
  };

  // 完了時刻入力フォームを表示
  const showCompletionTimeForm = () => {
    if (event.all_day) {
      // 終日イベントの場合は現在時刻をデフォルトに
      const now = new Date();
      const hour = String(now.getHours()).padStart(2, "0");
      const minute = now.getMinutes() < 30 ? "00" : "30";
      setCompletionStartHour(hour);
      setCompletionStartMinute(minute);
      // 終了時刻を1時間後に
      const endHourNum = (now.getHours() + 1) % 24;
      setCompletionEndHour(String(endHourNum).padStart(2, "0"));
      setCompletionEndMinute(minute);
    } else {
      // 時刻指定済みの場合は既存の時刻をデフォルトに
      const startTimeParts = event.start_time?.slice(0, 5).split(":") || [];
      const endTimeParts = event.end_time?.slice(0, 5).split(":") || [];
      setCompletionStartHour(startTimeParts[0] || "");
      setCompletionStartMinute(startTimeParts[1] || "00");
      setCompletionEndHour(endTimeParts[0] || "");
      setCompletionEndMinute(endTimeParts[1] || "00");
    }
    setShowNoProjectWarning(false);
    setShowCompletionForm(true);
  };

  // 業務選択時のハンドラー
  const handleProjectSelect = (project: ProjectForLink) => {
    setPendingProjectId(project.id);
    setPendingProjectCode(project.code);
    setPendingProjectName(project.name);
  };

  // 業務リンク解除
  const handleProjectClear = () => {
    setPendingProjectId(null);
    setPendingProjectCode(null);
    setPendingProjectName(null);
  };

  // 完了を保存
  const saveCompletion = async (
    startTime: string | null,
    endTime: string | null,
    convertFromAllDay: boolean
  ) => {
    setSavingCompletion(true);

    const updateData: Record<string, unknown> = {
      is_completed: true,
      all_day: convertFromAllDay ? false : event.all_day,
      start_time: startTime,
      end_time: endTime,
    };

    // 保留中の業務リンクがあれば追加
    if (pendingProjectId) {
      updateData.project_id = pendingProjectId;
    }

    const result = await updateEvent(
      event.id,
      updateData,
      event.participants.map((p) => p.id)
    );

    setSavingCompletion(false);
    setShowCompletionForm(false);

    if (result.error) {
      alert(result.error);
      return;
    }

    // デバッグ: 更新されたイベントを確認
    console.log("Completion saved, result.event:", result.event);

    if (result.event && onUpdated) {
      console.log("Calling onUpdated with is_completed:", result.event.is_completed);
      onUpdated(result.event);
    }
    onOpenChange(false);
  };

  // 時刻入力フォームから完了を保存
  const handleSaveCompletionWithTime = () => {
    console.log("handleSaveCompletionWithTime called", { completionStartHour, completionEndHour, completionStartMinute, completionEndMinute });
    if (!completionStartHour || !completionEndHour) {
      alert("開始時刻と終了時刻を入力してください");
      return;
    }
    const startTime = `${completionStartHour}:${completionStartMinute || "00"}:00`;
    const endTime = `${completionEndHour}:${completionEndMinute || "00"}:00`;
    // 終日イベントの場合のみフラグを変更
    saveCompletion(startTime, endTime, event.all_day);
  };

  const handleDelete = async () => {
    if (isRecurring) {
      setShowDeleteOptions(true);
      return;
    }

    if (!confirm("この予定を削除しますか？")) return;

    setLoading(true);
    const result = await deleteEvent(event.id);
    setLoading(false);

    if (result.error) {
      alert(result.error);
      return;
    }

    onDeleted(event.id);
  };

  // この予定だけを削除
  const handleDeleteSingle = async () => {
    setLoading(true);
    const result = await deleteEvent(event.id);
    setLoading(false);
    setShowDeleteOptions(false);

    if (result.error) {
      alert(result.error);
      return;
    }

    onDeleted(event.id);
  };

  // すべての繰り返し予定を削除
  const handleDeleteAll = async () => {
    if (!event.recurrence_group_id) return;

    if (!confirm("この繰り返し予定のすべてを削除しますか？")) return;

    setLoading(true);
    const result = await deleteRecurringEventsAll(event.recurrence_group_id);
    setLoading(false);
    setShowDeleteOptions(false);

    if (result.error) {
      alert(result.error);
      return;
    }

    alert(`${result.count}件の予定を削除しました`);
    onDeleted(event.id);
  };

  // この日以降の繰り返し予定を削除
  const handleDeleteFromDate = async () => {
    if (!event.recurrence_group_id) return;

    if (!confirm(`${format(parseISO(event.start_date), "M月d日")}以降の繰り返し予定を削除しますか？`)) return;

    setLoading(true);
    const result = await deleteRecurringEventsFromDate(event.recurrence_group_id, event.start_date);
    setLoading(false);
    setShowDeleteOptions(false);

    if (result.error) {
      alert(result.error);
      return;
    }

    alert(`${result.count}件の予定を削除しました`);
    onDeleted(event.id);
  };

  // 繰り返し情報の表示
  const getRecurrenceInfo = () => {
    if (!event.recurrence_type || event.recurrence_type === "none") return null;

    const type = RECURRENCE_TYPE_LABELS[event.recurrence_type];
    if (event.recurrence_type === "weekly" && event.recurrence_day_of_week !== null) {
      return `${type}${DAY_OF_WEEK_LABELS[event.recurrence_day_of_week]}曜日`;
    }
    if (event.recurrence_type === "monthly" && event.recurrence_day_of_month !== null) {
      return `${type}${event.recurrence_day_of_month}日`;
    }
    if (event.recurrence_type === "yearly" && event.recurrence_month !== null && event.recurrence_day_of_month !== null) {
      return `${type}${event.recurrence_month}月${event.recurrence_day_of_month}日`;
    }
    return type;
  };

  const formatDateRange = () => {
    const startDate = parseISO(event.start_date);
    const endDate = event.end_date ? parseISO(event.end_date) : null;

    if (event.all_day) {
      if (endDate && event.end_date !== event.start_date) {
        return `${format(startDate, "M月d日(E)", { locale: ja })} - ${format(endDate, "M月d日(E)", { locale: ja })}（終日）`;
      }
      return `${format(startDate, "M月d日(E)", { locale: ja })}（終日）`;
    }

    const startTimeStr = event.start_time ? event.start_time.slice(0, 5) : "";
    const endTimeStr = event.end_time ? event.end_time.slice(0, 5) : "";

    if (endDate && event.end_date !== event.start_date) {
      return `${format(startDate, "M月d日(E)", { locale: ja })} ${startTimeStr} - ${format(endDate, "M月d日(E)", { locale: ja })} ${endTimeStr}`;
    }

    if (startTimeStr && endTimeStr) {
      return `${format(startDate, "M月d日(E)", { locale: ja })} ${startTimeStr} - ${endTimeStr}`;
    }

    if (startTimeStr) {
      return `${format(startDate, "M月d日(E)", { locale: ja })} ${startTimeStr}`;
    }

    return format(startDate, "M月d日(E)", { locale: ja });
  };

  // 区分の色と名前を取得
  const getCategoryInfo = () => {
    if (event.eventCategory) {
      return {
        color: event.eventCategory.color,
        name: event.eventCategory.name,
      };
    }
    // 旧カテゴリーから取得（後方互換）
    if (event.category && EVENT_CATEGORY_COLORS[event.category as EventCategoryLegacy]) {
      return {
        color: EVENT_CATEGORY_COLORS[event.category as EventCategoryLegacy],
        name: event.category,
      };
    }
    return { color: "bg-gray-500", name: "未設定" };
  };

  const categoryInfo = getCategoryInfo();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className={`w-4 h-4 rounded mt-1 ${categoryInfo.color}`} />
            <div className="flex-1">
              <DialogTitle className="text-xl">{event.title}</DialogTitle>
              <Badge variant="secondary" className="mt-1">
                {categoryInfo.name}
              </Badge>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* 日時 */}
          <div className="flex items-start gap-3">
            <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div>{formatDateRange()}</div>
          </div>

          {/* 繰り返し情報 */}
          {isRecurring && (
            <div className="flex items-start gap-3">
              <Repeat className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>{getRecurrenceInfo()}</div>
            </div>
          )}

          {/* 通知設定 */}
          {event.notify_minutes_before !== null && event.notify_minutes_before !== undefined && (
            <div className="flex items-start gap-3">
              <Bell className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                {NOTIFY_MINUTES_OPTIONS.find(
                  (opt) => opt.value === event.notify_minutes_before
                )?.label || `${event.notify_minutes_before}分前`}
                に通知
              </div>
            </div>
          )}

          {/* 参加者 */}
          {event.participants.length > 0 && (
            <div className="flex items-start gap-3">
              <Users className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                {event.participants.map((p) => p.name).join("、")}
              </div>
            </div>
          )}

          {/* 業務リンク */}
          {event.project && (
            <div className="flex items-start gap-3">
              <Briefcase className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <Link
                  href={`/projects/${event.project.id}`}
                  className="text-blue-600 hover:underline flex items-center gap-1"
                  onClick={() => onOpenChange(false)}
                >
                  【{event.project.code}】{event.project.name}
                  <ExternalLink className="h-3 w-3" />
                </Link>
                {event.task && (
                  <div className="text-sm text-muted-foreground mt-1">
                    タスク: {event.task.title}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 詳細 */}
          {event.description && (
            <div className="flex items-start gap-3">
              <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="whitespace-pre-wrap">{event.description}</div>
            </div>
          )}

          {/* 作成者 */}
          {event.creator && (
            <div className="text-sm text-muted-foreground border-t pt-3">
              作成者: {event.creator.name}
            </div>
          )}
        </div>

        {/* 業務リンク入力（未完了かつ業務リンクがない場合のみ表示） */}
        {!event.is_completed && !event.project && !showCompletionForm && (
          <div className="border-t pt-3 space-y-2">
            <ProjectSearch
              linkedProjectId={pendingProjectId}
              linkedProjectCode={pendingProjectCode}
              linkedProjectName={pendingProjectName}
              onSelect={handleProjectSelect}
              onClear={handleProjectClear}
            />
          </div>
        )}

        {/* 業務リンクなし警告 */}
        {showNoProjectWarning && (
          <div className="border rounded-md p-3 bg-amber-50 space-y-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-800">
                  業務リンクが設定されていません
                </p>
                <p className="text-xs text-amber-700 mt-1">
                  このまま完了にしますか？
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowNoProjectWarning(false)}
              >
                キャンセル
              </Button>
              <Button
                size="sm"
                variant="default"
                className="bg-amber-600 hover:bg-amber-700"
                onClick={handleContinueWithoutProject}
              >
                このまま続行
              </Button>
            </div>
          </div>
        )}

        {/* 完了チェック（未完了の場合のみ表示） */}
        {!event.is_completed && !showCompletionForm && !showNoProjectWarning && (
          <div className="border-t pt-3">
            <Button
              variant="outline"
              size="sm"
              className="w-full text-green-700 border-green-300 hover:bg-green-50"
              onClick={handleCompletionCheck}
              disabled={savingCompletion}
            >
              {savingCompletion ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4 mr-2" />
              )}
              完了にする
            </Button>
          </div>
        )}

        {/* 完了済み表示 */}
        {event.is_completed && (
          <div className="border-t pt-3">
            <div className="flex items-center gap-2 text-green-700">
              <CheckCircle className="h-5 w-5" />
              <span className="font-medium">完了済み</span>
            </div>
          </div>
        )}

        {/* 場所・Google Map リンク（完了ボタンの下に表示） */}
        {(event.location || event.map_url) && (
          <div className="border-t pt-3 space-y-2">
            {event.location && (
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>{event.location}</div>
              </div>
            )}
            {event.map_url && (
              <div className="flex items-start gap-3">
                <ExternalLink className="h-5 w-5 text-muted-foreground mt-0.5" />
                <a
                  href={event.map_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  Google Map で開く
                </a>
              </div>
            )}
          </div>
        )}

        {/* 終日イベントの完了時刻入力フォーム */}
        {showCompletionForm && (
          <div className="border rounded-md p-3 bg-green-50 space-y-3">
            <p className="text-sm font-medium text-green-800">
              実際の作業時間を入力してください
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">開始時刻</Label>
                <div className="flex items-center gap-1">
                  <select
                    className="w-16 h-8 px-2 rounded-md border border-input bg-background text-sm"
                    value={completionStartHour}
                    onChange={(e) => setCompletionStartHour(e.target.value)}
                  >
                    <option value="">--</option>
                    {HOUR_OPTIONS.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                  <span>:</span>
                  <select
                    className="w-16 h-8 px-2 rounded-md border border-input bg-background text-sm"
                    value={completionStartMinute}
                    onChange={(e) => setCompletionStartMinute(e.target.value)}
                  >
                    {MINUTE_OPTIONS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">終了時刻</Label>
                <div className="flex items-center gap-1">
                  <select
                    className="w-16 h-8 px-2 rounded-md border border-input bg-background text-sm"
                    value={completionEndHour}
                    onChange={(e) => setCompletionEndHour(e.target.value)}
                  >
                    <option value="">--</option>
                    {HOUR_OPTIONS.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                  <span>:</span>
                  <select
                    className="w-16 h-8 px-2 rounded-md border border-input bg-background text-sm"
                    value={completionEndMinute}
                    onChange={(e) => setCompletionEndMinute(e.target.value)}
                  >
                    {MINUTE_OPTIONS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowCompletionForm(false)}
                disabled={savingCompletion}
              >
                キャンセル
              </Button>
              <Button
                size="sm"
                className="bg-green-600 hover:bg-green-700"
                onClick={handleSaveCompletionWithTime}
                disabled={savingCompletion}
              >
                {savingCompletion && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                完了を保存
              </Button>
            </div>
          </div>
        )}

        {/* 繰り返し予定の削除オプション */}
        {showDeleteOptions && isRecurring && (
          <div className="border rounded-md p-3 bg-muted/30 space-y-2">
            <p className="text-sm font-medium">削除オプション</p>
            <div className="space-y-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleDeleteSingle}
                disabled={loading}
              >
                この予定だけを削除
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleDeleteFromDate}
                disabled={loading}
              >
                この日以降の繰り返しを削除
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="w-full justify-start"
                onClick={handleDeleteAll}
                disabled={loading}
              >
                すべての繰り返しを削除
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => setShowDeleteOptions(false)}
              >
                キャンセル
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="flex justify-between">
          <Button
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            disabled={loading}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            削除
          </Button>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              閉じる
            </Button>
            {onDuplicate && (
              <Button variant="outline" onClick={() => onDuplicate(event)}>
                <Copy className="h-4 w-4 mr-1" />
                複製
              </Button>
            )}
            <Button onClick={() => onEdit(event)}>
              <Edit className="h-4 w-4 mr-1" />
              編集
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
