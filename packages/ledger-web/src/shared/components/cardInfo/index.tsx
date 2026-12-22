import { TONE_CLASSES } from "@/shared/utils";
import type { ToneOption } from "@/types";
import { useTranslation } from "react-i18next";

export interface CardInfoProps {
  label: string;
  value: string;
  detail?: string;
  tone?: ToneOption;
}

export function CardInfo({
  label,
  value,
  detail,
  tone = "neutral",
}: Readonly<CardInfoProps>) {
  const { t } = useTranslation();
  return (
    <div className="flex-flex-col" id="card-info-component">
      {label && <label className="text-xs text-steel">{t(`${label}`)}</label>}
      <div
        className={`flex flex-row gap-2 items-center rounded-lg p-2 ${TONE_CLASSES[tone]}`}
      >
        <p className="text-lg tabular-nums">{value}</p>
        {detail !== undefined && <p className="text-xs text-steel">{detail}</p>}
      </div>
    </div>
  );
}

export default CardInfo;
