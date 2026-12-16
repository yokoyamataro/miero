"use client";

import { useState, useTransition, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Search,
  FileText,
  X,
  Trash2,
  Plus,
  Pencil,
  Upload,
} from "lucide-react";
import {
  type InvoiceWithDetails,
  type BusinessEntity,
  type Employee,
} from "@/types/database";
import {
  toggleAccountingRegistered,
  updatePaymentDate,
  getInvoicePdfUrl,
  deleteInvoice,
  uploadInvoicePdf,
} from "./actions";
import { InvoiceCreateDialog } from "./invoice-create-dialog";

interface ProjectForInvoice {
  id: string;
  code: string;
  name: string;
  customer_id: string | null;
}

interface InvoiceListProps {
  invoices: InvoiceWithDetails[];
  businessEntities: BusinessEntity[];
  employees: Employee[];
  projects: ProjectForInvoice[];
}

// 金額フォーマット
function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
  }).format(amount);
}

// 日付フォーマット
function formatDate(dateStr: string | null): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("ja-JP");
}

// 日付から年度を取得（4月はじまり、1-3月は前年度）
function getFiscalYear(date: Date): number {
  const month = date.getMonth(); // 0-indexed
  const year = date.getFullYear();
  return month < 3 ? year - 1 : year;
}

// 年度の選択肢を生成（前々年度～来年度）
function generateFiscalYearOptions(): number[] {
  const currentFY = getFiscalYear(new Date());
  return [currentFY - 2, currentFY - 1, currentFY, currentFY + 1];
}

// 事業主体コードに応じた色を返す
function getEntityBadgeClass(code: string): string {
  if (code === "T" || code === "L") {
    return "bg-blue-100 text-blue-800 border-blue-300";
  }
  if (code === "S") {
    return "bg-green-100 text-green-800 border-green-300";
  }
  return "";
}

export function InvoiceList({
  invoices,
  businessEntities,
  employees,
  projects,
}: InvoiceListProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // フィルタ状態
  const [searchQuery, setSearchQuery] = useState("");
  const [filterEntity, setFilterEntity] = useState<string>("all");
  const [filterAccounting, setFilterAccounting] = useState<string>("all");
  const [filterPayment, setFilterPayment] = useState<string>("all");
  // 年度は4月はじまり。デフォルトは当年度。
  const [filterFiscalYear, setFilterFiscalYear] = useState<string>(
    String(getFiscalYear(new Date()))
  );
  const [filterMonth, setFilterMonth] = useState<number | null>(null);

  // 削除確認ダイアログ
  const [deleteTarget, setDeleteTarget] = useState<InvoiceWithDetails | null>(null);

  // 請求書追加モーダル
  const [showAddModal, setShowAddModal] = useState(false);

  // 編集モーダル
  const [editingInvoice, setEditingInvoice] = useState<InvoiceWithDetails | null>(null);

  // PDFアップロード用
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);

  // 年度の選択肢（4月はじまり）
  const fiscalYearOptions = useMemo(() => generateFiscalYearOptions(), []);

  // フィルタリング
  const filteredInvoices = useMemo(() => {
    return invoices.filter((invoice) => {
      // 検索クエリ
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesNumber = invoice.invoice_number.toLowerCase().includes(query);
        const matchesProject = invoice.project?.name?.toLowerCase().includes(query);
        const matchesCustomer = invoice.recipientCustomer
          ? [
              invoice.recipientCustomer.display_name,
              invoice.recipientCustomer.display_name_kana,
              invoice.recipientCustomer.contact_last_name,
              invoice.recipientCustomer.contact_first_name,
            ]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
              .includes(query)
          : false;
        if (!matchesNumber && !matchesProject && !matchesCustomer) {
          return false;
        }
      }

      // 事業主体フィルタ
      if (filterEntity !== "all" && invoice.business_entity_id !== filterEntity) {
        return false;
      }

      // 会計登録フィルタ
      if (filterAccounting === "registered" && !invoice.is_accounting_registered) {
        return false;
      }
      if (filterAccounting === "unregistered" && invoice.is_accounting_registered) {
        return false;
      }

      // 入金フィルタ（入金日があれば入金済み）
      const isPaid = !!invoice.payment_received_date;
      if (filterPayment === "received" && !isPaid) {
        return false;
      }
      if (filterPayment === "unreceived" && isPaid) {
        return false;
      }

      // 年度・月フィルタ (年度は4月はじまり)
      if (filterFiscalYear !== "all" || filterMonth !== null) {
        const invoiceDate = new Date(invoice.invoice_date);
        const invoiceFY = getFiscalYear(invoiceDate);
        const invoiceMonth = invoiceDate.getMonth() + 1;

        if (filterFiscalYear !== "all" && invoiceFY !== parseInt(filterFiscalYear)) {
          return false;
        }
        if (filterMonth !== null && invoiceMonth !== filterMonth) {
          return false;
        }
      }

      return true;
    });
  }, [invoices, searchQuery, filterEntity, filterAccounting, filterPayment, filterFiscalYear, filterMonth]);

  // 集計
  const totals = useMemo(() => {
    const paid = filteredInvoices.filter((i) => !!i.payment_received_date);
    return {
      feeTaxExcluded: filteredInvoices.reduce((sum, i) => sum + i.fee_tax_excluded, 0),
      expenses: filteredInvoices.reduce((sum, i) => sum + i.expenses, 0),
      totalAmount: filteredInvoices.reduce((sum, i) => sum + i.total_amount, 0),
      accountingRegistered: filteredInvoices.filter((i) => i.is_accounting_registered).length,
      paymentReceived: paid.length,
    };
  }, [filteredInvoices]);

  const handleToggleAccounting = async (invoiceId: string, current: boolean) => {
    startTransition(async () => {
      await toggleAccountingRegistered(invoiceId, !current);
      router.refresh();
    });
  };

  const handlePaymentDateChange = async (invoiceId: string, date: string) => {
    startTransition(async () => {
      await updatePaymentDate(invoiceId, date || null);
      router.refresh();
    });
  };

  // PDFプレビューダイアログ
  const [pdfViewerUrl, setPdfViewerUrl] = useState<string | null>(null);
  const [pdfViewerTitle, setPdfViewerTitle] = useState<string>("");

  const handleOpenPdf = async (pdfPath: string, invoiceNumber?: string) => {
    const { url, error } = await getInvoicePdfUrl(pdfPath);
    if (error || !url) {
      alert("PDFを開けませんでした");
      return;
    }
    setPdfViewerTitle(invoiceNumber || "PDF");
    setPdfViewerUrl(url);
  };

  const handleUploadClick = (invoiceId: string) => {
    setUploadTargetId(invoiceId);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadTargetId) return;

    if (file.type !== "application/pdf") {
      alert("PDFファイルを選択してください");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    startTransition(async () => {
      const { error } = await uploadInvoicePdf(uploadTargetId, formData);
      if (error) {
        alert(error);
      }
      setUploadTargetId(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      router.refresh();
    });
  };

  const handleDeleteClick = (invoice: InvoiceWithDetails) => {
    setDeleteTarget(invoice);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const { error } = await deleteInvoice(deleteTarget.id);
      if (error) {
        alert(error);
      }
      setDeleteTarget(null);
      router.refresh();
    });
  };

  const clearFilters = () => {
    setSearchQuery("");
    setFilterEntity("all");
    setFilterAccounting("all");
    setFilterPayment("all");
    // 当年度に戻す
    setFilterFiscalYear(String(getFiscalYear(new Date())));
    setFilterMonth(null);
  };

  const currentFY = getFiscalYear(new Date());
  const hasActiveFilters =
    searchQuery ||
    filterEntity !== "all" ||
    filterAccounting !== "all" ||
    filterPayment !== "all" ||
    filterFiscalYear !== String(currentFY) ||
    filterMonth !== null;

  // 4月はじまりの年度順
  const months = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

  return (
    <div className="space-y-6">
      {/* フィルタ */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          {/* クイックフィルタ (よく使う絞込) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">クイック:</span>
            <Button
              type="button"
              size="sm"
              variant={filterAccounting === "unregistered" ? "default" : "outline"}
              onClick={() =>
                setFilterAccounting(filterAccounting === "unregistered" ? "all" : "unregistered")
              }
            >
              未処理のみ
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filterPayment === "unreceived" ? "default" : "outline"}
              onClick={() =>
                setFilterPayment(filterPayment === "unreceived" ? "all" : "unreceived")
              }
            >
              未入金のみ
            </Button>
            <Button
              type="button"
              size="sm"
              variant={
                filterAccounting === "unregistered" && filterPayment === "unreceived"
                  ? "default"
                  : "outline"
              }
              onClick={() => {
                const alreadyBoth =
                  filterAccounting === "unregistered" && filterPayment === "unreceived";
                setFilterAccounting(alreadyBoth ? "all" : "unregistered");
                setFilterPayment(alreadyBoth ? "all" : "unreceived");
              }}
            >
              未処理 かつ 未入金
            </Button>
          </div>

          {/* 1行目: 検索と基本フィルタ */}
          <div className="flex flex-wrap gap-4">
            {/* 検索 */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="請求書番号、業務名、相手先で検索..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* 追加ボタン */}
            <Button onClick={() => setShowAddModal(true)} disabled={isPending}>
              <Plus className="h-4 w-4 mr-1" />
              請求書を追加
            </Button>

            {/* 事業主体フィルタ */}
            <Select value={filterEntity} onValueChange={setFilterEntity}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="事業主体" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての事業主体</SelectItem>
                {businessEntities.map((entity) => (
                  <SelectItem key={entity.id} value={entity.id}>
                    {entity.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* 入金フィルタ */}
            <Select value={filterPayment} onValueChange={setFilterPayment}>
              <SelectTrigger className="w-[130px]">
                <SelectValue placeholder="入金状況" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべて</SelectItem>
                <SelectItem value="received">入金済</SelectItem>
                <SelectItem value="unreceived">未入金</SelectItem>
              </SelectContent>
            </Select>

            {/* 会計登録フィルタ */}
            <Select value={filterAccounting} onValueChange={setFilterAccounting}>
              <SelectTrigger className="w-[130px]">
                <SelectValue placeholder="会計登録" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべて</SelectItem>
                <SelectItem value="registered">登録済</SelectItem>
                <SelectItem value="unregistered">未登録</SelectItem>
              </SelectContent>
            </Select>

            {/* フィルタクリア */}
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-4 w-4 mr-1" />
                クリア
              </Button>
            )}
          </div>

          {/* 2行目: 年度フィルタ（年度プルダウン + 月ボタン） */}
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">請求年度:</span>
            <Select
              value={filterFiscalYear}
              onValueChange={(v) => {
                setFilterFiscalYear(v);
                // 年度を切替えたら月は解除 (年度集計を見やすく)
                setFilterMonth(null);
              }}
            >
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="年度" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべて</SelectItem>
                {fiscalYearOptions.map((year) => (
                  <SelectItem key={year} value={String(year)}>
                    {year}年度
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground hidden md:inline">
              (4月〜翌3月)
            </span>
            <div className="flex gap-1 flex-wrap">
              {months.map((month) => (
                <Button
                  key={month}
                  variant={filterMonth === month ? "default" : "outline"}
                  size="sm"
                  className="w-10 h-8"
                  onClick={() => setFilterMonth(filterMonth === month ? null : month)}
                >
                  {month}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 集計サマリ */}
      <div className="text-sm text-muted-foreground">
        集計対象:{" "}
        <span className="font-medium text-foreground">
          {filterFiscalYear === "all"
            ? "全期間"
            : `${filterFiscalYear}年度`}
          {filterMonth !== null && ` ${filterMonth}月`}
        </span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="text-sm text-muted-foreground">件数</div>
            <div className="text-2xl font-bold">{filteredInvoices.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="text-sm text-muted-foreground">税抜報酬計</div>
            <div className="text-lg font-bold">{formatCurrency(totals.feeTaxExcluded)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="text-sm text-muted-foreground">立替金計</div>
            <div className="text-lg font-bold">{formatCurrency(totals.expenses)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="text-sm text-muted-foreground">請求金額計</div>
            <div className="text-xl font-bold">{formatCurrency(totals.totalAmount)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="text-sm text-muted-foreground">入金済 / 会計登録済</div>
            <div className="text-lg font-bold">
              {totals.paymentReceived} / {totals.accountingRegistered}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 一覧テーブル */}
      <Card>
        <CardContent className="pt-6">
          {filteredInvoices.length === 0 ? (
            <div className="text-center text-muted-foreground py-12">
              {hasActiveFilters
                ? "条件に一致する請求書がありません"
                : "請求書がありません"}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[180px]">請求書番号</TableHead>
                    <TableHead className="w-[100px]">請求日</TableHead>
                    <TableHead className="w-[150px]">入金日</TableHead>
                    <TableHead>相手先</TableHead>
                    <TableHead>業務名</TableHead>
                    <TableHead className="text-right">請求金額</TableHead>
                    <TableHead className="w-[80px]">事業主体</TableHead>
                    <TableHead className="text-center w-[60px]">会計</TableHead>
                    <TableHead className="w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((invoice) => {
                    const expectedTotal =
                      Math.floor(Number(invoice.fee_tax_excluded || 0) * 1.1) +
                      Number(invoice.expenses || 0);
                    const amountMismatch = Number(invoice.total_amount) !== expectedTotal;
                    const rowBgClass = amountMismatch
                      ? "bg-red-100"
                      : invoice.payment_received_date
                        ? "bg-green-50"
                        : "";
                    return (
                    <TableRow
                      key={invoice.id}
                      className={rowBgClass}
                      title={amountMismatch ? `税抜報酬×1.1+立替金=${expectedTotal.toLocaleString()}円 と一致しません` : undefined}
                    >
                      <TableCell className="font-mono text-sm">
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          {invoice.pdf_path && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 w-6 p-0 flex-shrink-0"
                              title="PDFを開く"
                              onClick={() => handleOpenPdf(invoice.pdf_path!, invoice.invoice_number)}
                            >
                              <FileText className="h-4 w-4 text-primary" />
                            </Button>
                          )}
                          <span>{invoice.invoice_number}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {formatDate(invoice.invoice_date)}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="date"
                          value={invoice.payment_received_date || ""}
                          onChange={(e) => handlePaymentDateChange(invoice.id, e.target.value)}
                          disabled={isPending}
                          className="h-8 w-[150px] text-sm font-mono"
                        />
                      </TableCell>
                      <TableCell className="text-sm">
                        {invoice.recipientCustomer ? (
                          <Link
                            href={`/customers/${invoice.recipientCustomer.id}`}
                            className={`${
                              invoice.recipientCustomer.type === "corporate"
                                ? "font-medium"
                                : ""
                            } text-primary hover:underline`}
                            title="顧客詳細"
                          >
                            {invoice.recipientCustomer.display_name}
                          </Link>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/projects/${invoice.project_id}`}
                          className="hover:underline text-primary"
                        >
                          {invoice.project?.name || "-"}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {invoice.project?.code}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(invoice.total_amount)}
                      </TableCell>
                      <TableCell className="text-sm">
                        <Badge
                          variant="outline"
                          className={`font-normal ${getEntityBadgeClass(invoice.businessEntity?.code || "")}`}
                        >
                          {invoice.businessEntity?.code}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={invoice.is_accounting_registered}
                          onCheckedChange={() =>
                            handleToggleAccounting(invoice.id, invoice.is_accounting_registered)
                          }
                          disabled={isPending}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-primary"
                            title="PDF添付"
                            onClick={() => handleUploadClick(invoice.id)}
                            disabled={isPending}
                          >
                            <Upload className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-primary"
                            title="編集"
                            onClick={() => setEditingInvoice(invoice)}
                            disabled={isPending}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                            title="削除"
                            onClick={() => handleDeleteClick(invoice)}
                            disabled={isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 削除確認ダイアログ */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>請求書を削除しますか？</AlertDialogTitle>
            <AlertDialogDescription>
              請求書「{deleteTarget?.invoice_number}」を削除します。この操作は取り消せません。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              削除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 請求書追加モーダル */}
      <InvoiceCreateDialog
        open={showAddModal}
        onOpenChange={setShowAddModal}
        businessEntities={businessEntities}
        employees={employees}
        projects={projects}
      />

      {/* 請求書編集モーダル */}
      <InvoiceCreateDialog
        open={!!editingInvoice}
        onOpenChange={(open) => !open && setEditingInvoice(null)}
        businessEntities={businessEntities}
        employees={employees}
        projects={projects}
        editingInvoice={editingInvoice}
      />

      {/* 隠しファイル入力（PDFアップロード用） */}
      <input
        type="file"
        ref={fileInputRef}
        accept="application/pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* PDFプレビューダイアログ */}
      <Dialog
        open={!!pdfViewerUrl}
        onOpenChange={(open) => {
          if (!open) setPdfViewerUrl(null);
        }}
      >
        <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-4 flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>{pdfViewerTitle}</span>
              {pdfViewerUrl && (
                <a
                  href={pdfViewerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-primary underline mr-8"
                >
                  別タブで開く
                </a>
              )}
            </DialogTitle>
          </DialogHeader>
          {pdfViewerUrl && (
            <iframe
              src={pdfViewerUrl}
              title={pdfViewerTitle}
              className="flex-1 w-full border rounded bg-muted"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
