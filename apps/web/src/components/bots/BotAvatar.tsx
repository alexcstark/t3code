import { BOT_INSTRUCTIONS_MAX_LENGTH } from "@t3tools/contracts/orchestrationV2";
import { useGT } from "gt-react";
import { cn } from "~/lib/utils";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

const palettes = [
  ["#ffb58f", "#e47a53", "#98533f", "#ffdaa8"],
  ["#98caff", "#5899f4", "#315fa7", "#a1ecff"],
  ["#6de5c6", "#2eb394", "#237265", "#98ffde"],
  ["#cfb5ff", "#a480ed", "#7454b5", "#e1c9ff"],
  ["#ffdf8a", "#eba94a", "#a16833", "#ffe799"],
] as const;

const antenna = [
  "M9 5V1H11V5 M7 0H13V2H7Z",
  "M9 5V1H11V5 M8 0H12V3H8Z",
  "M3 7V1H5V7 M15 7V1H17V7 M2 1H6V3H2Z M14 1H18V3H14Z",
  "M3 8V4H5V3H7V2H13V3H15V4H17V8H15V5H13V4H7V5H5V8Z",
  "M9 5V1H11V5 M7 2H13V4H7Z",
];

export function BotAvatar({ index, size = 24 }: { index: number; size?: number }) {
  const [light, fill, shadow, eyes] = palettes[index] ?? palettes[0];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      shapeRendering="crispEdges"
      aria-hidden
      className="shrink-0"
    >
      <path fill={light} d={antenna[index]} />
      <path fill={shadow} d="M4 5H16V17H4Z M6 17H14V18H6Z" />
      <path fill={fill} d="M2 7H4V5H16V7H18V15H2Z M0 9H2V14H0Z M18 9H20V14H18Z" />
      <path fill={light} d="M4 5H16V6H6V7H3V10H2V7H3V6H4Z M8 15H12V16H8Z" />
      <path fill="var(--color-slate-950)" d="M4 9H5V8H15V9H16V13H15V14H5V13H4Z" />
      <path
        fill={eyes}
        d={index === 2 ? "M6 10H9V12H6Z M11 10H14V12H11Z" : "M6 9H8V13H6Z M12 9H14V13H12Z"}
      />
      {index === 1 ? <path fill={light} d="M5 17H8V19H5Z M12 17H15V19H12Z" /> : null}
      {index === 3 ? <path fill={light} d="M0 8H3V15H0Z M17 8H20V15H17Z" /> : null}
    </svg>
  );
}

export function BotFields({
  name,
  avatar,
  instructions,
  onName,
  onAvatar,
  onInstructions,
}: {
  name: string;
  avatar: number;
  instructions: string;
  onName: (value: string) => void;
  onAvatar: (value: number) => void;
  onInstructions: (value: string) => void;
}) {
  const gt = useGT();
  return (
    <>
      <div className="flex gap-2">
        {palettes.map(([color], i) => (
          <button
            key={color}
            type="button"
            aria-label={gt`Avatar ${{ n: i + 1 }}`}
            aria-pressed={avatar === i}
            className={cn(
              "grid size-11 place-items-center rounded-xl border hover:bg-accent",
              avatar === i ? "border-primary bg-accent" : "border-transparent",
            )}
            onClick={() => onAvatar(i)}
          >
            <BotAvatar index={i} size={30} />
          </button>
        ))}
      </div>
      <label className="grid gap-1.5 text-sm">
        {gt`Name`}
        <Input value={name} onChange={(e) => onName(e.target.value)} maxLength={100} required />
      </label>
      <label className="grid gap-1.5 text-sm">
        {gt`Instructions`}
        <Textarea
          value={instructions}
          rows={4}
          maxLength={BOT_INSTRUCTIONS_MAX_LENGTH}
          onChange={(e) => onInstructions(e.target.value)}
          placeholder={gt`What should this bot take care of?`}
        />
      </label>
    </>
  );
}
