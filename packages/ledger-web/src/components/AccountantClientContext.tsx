import { useTranslation } from "react-i18next";
import { eur } from "../shared";
import type { AccountantClientOverview } from "../types";
import Stat from "@/shared/components/stat";
import circle_check from "@/assets/icons/circle-check.svg";
import circle_dashed_check from "@/assets/icons/circle-dashed-check.svg";
import sticky_note_x from "@/assets/icons/sticky-note-x.svg";

export function AccountantClientContext({
  overview,
  onPendingClick,
  onWithoutSupportClick,
  onApprovedClick,
  onStatementClick,
}: Readonly<{
  overview: AccountantClientOverview;
  onPendingClick?: () => void;
  onWithoutSupportClick?: () => void;
  onApprovedClick?: () => void;
  onStatementClick?: () => void;
}>) {
  const { t } = useTranslation();

  return (
    <div
      id="account-client-context"
      className="flex flex-col  rounded-t-lg border border-hairline-soft bg-canvas "
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-hairline-soft bg-canvas p-2.5">
        <div className="flex flex-row gap-4 items-center ">
          <span className="font-serif text-xl lg:text-lg">
            {overview.display_name}
          </span>
          <p className="mt-1 font-mono rounded-full p-2 border border-primary text-xs text-steel">
            {overview.tenant_id}
          </p>
        </div>
        {onStatementClick && (
          <button
            type="button"
            onClick={onStatementClick}
            className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
          >
            {t("nav.statement")}
          </button>
        )}
      </div>
      <div
        id="account-client-context-stats"
        className="flex flex-wrap items-center gap-3 p-2.5"
      >
        {onPendingClick ? (
          <button
            type="button"
            onClick={onPendingClick}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label={t("chat.viewPendingTitle")}
          >
            <Stat
              label={t("expenses.status.PENDIENTE")}
              value={`${overview.pending_count} · ${eur(overview.pending_cents)}`}
              tone="warning"
              iconSrc={circle_dashed_check}
              size="w-5 h-5"
            />
          </button>
        ) : (
          <Stat
            label={t("expenses.status.PENDIENTE")}
            value={`${overview.pending_count} · ${eur(overview.pending_cents)}`}
            tone="warning"
            iconSrc={circle_dashed_check}
            size="w-5 h-5"
          />
        )}
        {onApprovedClick ? (
          <button
            type="button"
            onClick={onApprovedClick}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label={t("statement.approvedTotal")}
          >
            <Stat
              label={t("statement.approvedTotal")}
              value={eur(overview.approved_current_month_cents)}
              tone="success"
              iconSrc={circle_check}
              size="w-5 h-5"
            />
          </button>
        ) : (
          <Stat
            label={t("statement.approvedTotal")}
            value={eur(overview.approved_current_month_cents)}
            tone="success"
            iconSrc={circle_check}
            size="w-5 h-5"
          />
        )}
        {onWithoutSupportClick ? (
          <button
            type="button"
            onClick={onWithoutSupportClick}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label={t("statement.pendingNoSupport")}
          >
            <Stat
              label={t("statement.pendingNoSupport")}
              value={String(overview.without_support_count)}
              tone="neutral"
              showLabel
              iconSrc={sticky_note_x}
            />
          </button>
        ) : (
          <Stat
            label={t("statement.pendingNoSupport")}
            value={String(overview.without_support_count)}
            tone="neutral"
            showLabel
            iconSrc={sticky_note_x}
          />
        )}
      </div>
    </div>
  );
}
