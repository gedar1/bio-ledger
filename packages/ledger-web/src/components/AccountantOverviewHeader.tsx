import { useTranslation } from "react-i18next";
import { eur } from "../shared";
import type { AccountantOverview } from "../types";
import Stat from "@/shared/components/stat";
import circle_check from "@/assets/icons/circle-check.svg";
import circle_dashed_check from "@/assets/icons/circle-dashed-check.svg";
import sticky_note_x from "@/assets/icons/sticky-note-x.svg";
import user_round_group_white from "@/assets/icons/user-round-group_white.svg";

export function AccountantOverviewHeader({
  overview,
  onPendingClick,
  onWithoutSupportClick,
  onApprovedClick,
}: Readonly<{
  overview: AccountantOverview | null;
  onPendingClick?: () => void;
  onWithoutSupportClick?: () => void;
  onApprovedClick?: () => void;
}>) {
  const { t } = useTranslation();
  if (!overview) return null;

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-t-lg border border-hairline-soft bg-canvas p-3">
      <div className="flex items-center gap-2">
        <h3 className="font-serif text-xl lg:text-lg">{t("statement.title")}</h3>
        <Stat label={t("clients.title")} value={String(overview.clients_count)} tone="primary" iconSrc={user_round_group_white} />
      </div>
      {onApprovedClick ? <button type="button" onClick={onApprovedClick} className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"><Stat label={t("statement.approvedTotal")} value={eur(overview.approved_current_month_cents)} tone="success" iconSrc={circle_check} size="w-5 h-5" /></button> : null}
      {onPendingClick ? <button type="button" onClick={onPendingClick} className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"><Stat label={t("expenses.status.PENDIENTE")} value={`${overview.pending_count} · ${eur(overview.pending_cents)}`} tone="warning" iconSrc={circle_dashed_check} size="w-5 h-5" /></button> : null}
      {onWithoutSupportClick ? <button type="button" onClick={onWithoutSupportClick} className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"><Stat label={t("statement.pendingNoSupport")} value={String(overview.without_support_count)} tone="neutral" showLabel iconSrc={sticky_note_x} /></button> : null}
    </section>
  );
}
