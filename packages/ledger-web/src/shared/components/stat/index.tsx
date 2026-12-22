import { TONE_CLASSES } from "@/shared/utils";
import type { ToneOption } from "@/types";

interface StatProps {
  label?: string;
  value?: string;
  iconSrc?: string;
  size?: string;
  tone?: ToneOption;
  showLabel?: boolean;
}

const Stat = ({
  label,
  value,
  iconSrc,
  size = "w-4 h-4",
  tone = "neutral",
  showLabel,
}: Readonly<StatProps>) => {
  return (
    <div
      title={label}
      className={`flex ${TONE_CLASSES[tone]} flex-row items-center border-2 gap-4 lg:gap-2.5 w-fit rounded-full border-amber-500 px-3 py-1`}
    >
      {iconSrc ? (
        <img src={iconSrc} alt={`icon-${iconSrc}`} className={size} />
      ) : null}
      {showLabel ? <p className="text-xs lg:text-xxs">{label}</p> : null}
      {value ?? (
        <p className=" text-xl lg:text-xs font-medium tabular-nums bo">
          {value}
        </p>
      )}
    </div>
  );
};

export default Stat;
