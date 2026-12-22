"use client";

import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { Table, type TableColumn } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import {
  listSellerApplicationsQueue,
  approveSellerApplication,
  rejectSellerApplication,
  type AdminPage,
  type SellerApplicationAdminRow,
} from "@/lib/api/admin";
import { adminErrorText } from "@/lib/admin-error-text";
import { formatDate } from "@/lib/format";

const STATUS_MAP: Record<
  SellerApplicationAdminRow["status"],
  { label: string; tone: BadgeTone }
> = {
  PENDING: { label: "Kutilmoqda", tone: "warning" },
  APPROVED: { label: "Tasdiqlangan", tone: "success" },
  REJECTED: { label: "Rad etilgan", tone: "danger" },
};

export function SellerApplicationsTab() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [page, setPage] = useState<AdminPage<SellerApplicationAdminRow> | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [selected, setSelected] = useState<SellerApplicationAdminRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const load = useCallback(() => {
    setLoadError(null);
    listSellerApplicationsQueue({
      page: 1,
      perPage: 50,
      status: statusFilter === "ALL" ? undefined : statusFilter,
    })
      .then(setPage)
      .catch(setLoadError);
  }, [statusFilter]);

  useEffect(load, [load]);

  async function handleApprove() {
    if (!selected) return;
    setBusy(true);
    setActionError("");
    try {
      await approveSellerApplication(selected.id);
      toast("Mutaxassis arizasi tasdiqlandi");
      setSelected(null);
      load();
    } catch (err) {
      setActionError(adminErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!selected) return;
    const reason = rejectReason.trim();
    if (reason.length < 5) {
      setActionError("Rad etish sababi kamida 5 ta belgidan iborat bo‘lishi shart.");
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      await rejectSellerApplication(selected.id, reason);
      toast("Ariza rad etildi");
      setSelected(null);
      setRejectReason("");
      load();
    } catch (err) {
      setActionError(adminErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  const columns: TableColumn<SellerApplicationAdminRow>[] = [
    {
      key: "name",
      header: "Mutaxassis",
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.displayName || row.legalName}</p>
          <p className="text-2xs text-muted">ID: {row.userId}</p>
        </div>
      ),
    },
    {
      key: "description",
      header: "Tavsif",
      render: (row) => (
        <span className="text-xs text-muted line-clamp-2 max-w-[260px]">
          {row.description || "—"}
        </span>
      ),
    },
    {
      key: "submittedAt",
      header: "Yuborilgan sana",
      render: (row) => <span className="text-xs text-muted">{formatDate(row.submittedAt)}</span>,
    },
    {
      key: "status",
      header: "Holati",
      render: (row) => {
        const info = STATUS_MAP[row.status];
        return <Badge tone={info.tone}>{info.label}</Badge>;
      },
    },
    {
      key: "action",
      header: "Batafsil",
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setSelected(row);
            setRejectReason(row.rejectionReason || "");
            setActionError("");
          }}
        >
          {"Ko'rish"}
        </Button>
      ),
    },
  ];

  if (loadError) return <ErrorState error={loadError} onRetry={load} />;
  if (!page) return <LoadingState message="Mutaxassis arizalari yuklanmoqda..." />;

  return (
    <div className="space-y-4">
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-[180px]">
            <select
              aria-label="Ariza holati"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "PENDING" | "APPROVED" | "REJECTED")
              }
              className="w-full rounded-input border border-line bg-card px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="ALL">Barcha arizalar</option>
              <option value="PENDING">Kutilayotganlar (Pending)</option>
              <option value="APPROVED">Tasdiqlanganlar</option>
              <option value="REJECTED">Rad etilganlar</option>
            </select>
          </div>
          <p className="text-xs text-muted">
            Jami: <strong className="text-ink">{page.total}</strong> ta ariza
          </p>
        </div>
      </Card>

      {page.items.length > 0 ? (
        <Table
          columns={columns}
          rows={page.items}
          rowKey={(row) => row.id}
          renderMobileCard={(row) => {
            const info = STATUS_MAP[row.status];
            return (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{row.displayName || row.legalName}</p>
                  <p className="text-2xs text-muted mt-0.5">{formatDate(row.submittedAt)}</p>
                  <div className="mt-2">
                    <Badge tone={info.tone}>{info.label}</Badge>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSelected(row);
                    setRejectReason(row.rejectionReason || "");
                    setActionError("");
                  }}
                >
                  {"Ko'rish"}
                </Button>
              </div>
            );
          }}
        />
      ) : (
        <Card padding="lg">
          <p className="text-center text-sm text-muted">Ushbu filtr bo‘yicha arizalar topilmadi.</p>
        </Card>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Mutaxassis arizasi"
      >
        {selected && (
          <div className="space-y-4">
            <div className="space-y-1 text-sm">
              <p>
                <span className="text-muted">Ism / Nom:</span>{" "}
                <strong className="text-ink">{selected.displayName}</strong>
              </p>
              <p>
                <span className="text-muted">Rasmiy ism:</span>{" "}
                <span className="text-ink">{selected.legalName}</span>
              </p>
              <p>
                <span className="text-muted">User ID:</span>{" "}
                <span className="font-mono text-xs text-muted">{selected.userId}</span>
              </p>
              <p>
                <span className="text-muted">Holati:</span>{" "}
                <Badge tone={STATUS_MAP[selected.status].tone}>
                  {STATUS_MAP[selected.status].label}
                </Badge>
              </p>
              {selected.description && (
                <div className="pt-2">
                  <p className="text-xs font-semibold text-muted mb-1">Tavsif</p>
                  <p className="rounded-lg border border-line bg-surface p-3 text-sm text-ink whitespace-pre-wrap">
                    {selected.description}
                  </p>
                </div>
              )}
              {selected.rejectionReason && (
                <p className="text-xs text-danger pt-1">
                  Rad etish sababi: {selected.rejectionReason}
                </p>
              )}
            </div>

            {selected.status === "PENDING" && (
              <>
                <Textarea
                  label="Rad etish sababi (faqat rad etish uchun)"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Masalan: Profil ma'lumotlari to'liq emas..."
                />
                {actionError && <p className="text-xs text-danger">{actionError}</p>}
                <div className="flex items-center justify-end gap-2">
                  <Button variant="danger" loading={busy} onClick={handleReject}>
                    Rad etish
                  </Button>
                  <Button loading={busy} onClick={handleApprove}>
                    Tasdiqlash
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
