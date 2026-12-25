"use client";

import { useMemo, useState } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { getAdminPaymentColumns } from "@/features/admin-payments/components/admin-payment-columns";
import { ProofScreenshotModal } from "@/features/admin-payments/components/proof-screenshot-modal";
import { ReviewProofModal } from "@/features/admin-payments/components/review-proof-modal";
import {
  useAdminManualProofs,
  useApproveProof,
  useRejectProof,
} from "@/features/admin-payments/hooks/use-admin-payments";
import { toManualProofsQuery } from "@/features/admin-payments/api/admin-payments-api";
import type { AdminManualProof } from "@/features/admin-payments/types";

export function AdminPaymentsTable() {
  // Ordering is fixed by the API (Pending first, oldest first): no sort state.
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 20 });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminManualProofs(queryState);
  const approveMutation = useApproveProof();
  const rejectMutation = useRejectProof();
  const { lang, t } = useI18n();

  const [review, setReview] = useState<{
    mode: "approve" | "reject";
    proof: AdminManualProof;
  } | null>(null);
  const [preview, setPreview] = useState<AdminManualProof | null>(null);

  const isBusy = approveMutation.isPending || rejectMutation.isPending;

  const columns = useMemo(
    () =>
      getAdminPaymentColumns({
        t,
        lang,
        isBusy,
        onApprove: (proof) => setReview({ mode: "approve", proof }),
        onReject: (proof) => setReview({ mode: "reject", proof }),
        onPreview: (proof) => setPreview(proof),
      }),
    [isBusy, lang, t]
  );

  return (
    <>
      <DataTable<AdminManualProof, unknown>
        mode="server"
        columns={columns}
        data={data?.items ?? []}
        totalCount={data?.totalCount ?? 0}
        queryState={queryState}
        onQueryChange={setQueryState}
        isLoading={isLoading}
        isFetching={isFetching}
        isError={isError}
        onRetry={() => refetch()}
        pageSizeOptions={[10, 20, 50]}
        defaultPageSize={20}
        globalSearchPlaceholder={t("adminPayments.searchPlaceholder")}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/payments/manual/export"
            name="payment-proofs"
            query={toManualProofsQuery(queryState)}
          />
        }
      />

      {review ? (
        <ReviewProofModal
          key={`${review.mode}-${review.proof.id}`}
          mode={review.mode}
          proof={review.proof}
          isPending={isBusy}
          onClose={() => setReview(null)}
          onConfirm={async (text) => {
            if (review.mode === "approve") {
              await approveMutation.mutateAsync({
                id: review.proof.id,
                note: text || undefined,
              });
            } else {
              await rejectMutation.mutateAsync({
                id: review.proof.id,
                reason: text,
              });
            }
          }}
        />
      ) : null}

      {preview ? (
        <ProofScreenshotModal
          proof={preview}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </>
  );
}
