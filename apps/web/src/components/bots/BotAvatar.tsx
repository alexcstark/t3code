import { BOT_INSTRUCTIONS_MAX_LENGTH } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { cn } from "~/lib/utils";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

const palettes = [
  ["#ffb58f", "#e47a53", "#98533f", "#ffdaa8"],
  ["#98caff", "#5899f4", "#315fa7", "#a1ecff"],
  ["#6de5c6", "#2eb394", "#237265", "#98ffde"],
  ["#cfb5ff", "#a480ed", "#7454b5", "#e1c9ff"],
] as const;

const antenna = [
  "M9 5V1H11V5 M7 0H13V2H7Z",
  "M9 5V1H11V5 M8 0H12V3H8Z",
  "M3 7V1H5V7 M15 7V1H17V7 M2 1H6V3H2Z M14 1H18V3H14Z",
  "M3 8V4H5V3H7V2H13V3H15V4H17V8H15V5H13V4H7V5H5V8Z",
];

const poseidon = {
  outline: "#144263",
  robe: "#0e9ea6",
  robeTrim: "#62efe0",
  hairShadow: "#60aecb",
  hair: "#c1ecf7",
  skinShadow: "#d37645",
  skin: "#ffba76",
  eyes: "#0e2e50",
  hairLight: "#ffffff",
  goldShadow: "#c57418",
  gold: "#ffbf34",
  goldLight: "#fff292",
  jewel: "#00889e",
} as const;

const avatars = [
  ...palettes.map(([light, fill, shadow, eyes], index) => (
    <g key={light}>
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
    </g>
  )),
  <g key="poseidon">
    <path
      fill={poseidon.outline}
      d="M2 5H12V6H13V8H14V14H13V15H14V16H15V19H10V20H4V19H0V16H1V15H2V14H0V8H1V6H2Z"
    />
    <path fill={poseidon.robe} d="M0 17H1V16H3V15H11V16H13V17H14V19H0Z" />
    <path fill={poseidon.robeTrim} d="M1 16H3V17H1Z M11 16H13V17H11Z" />
    <path
      fill={poseidon.hairShadow}
      d="M2 6H12V7H13V10H14V13H12V15H11V17H10V18H9V19H5V18H4V17H3V15H2V13H0V11H1V7H2Z"
    />
    <path
      fill={poseidon.hair}
      d="M2 6H11V7H12V9H13V12H12V11H11V14H10V16H9V17H8V18H6V17H5V16H4V14H3V11H2V12H0V11H1V8H2Z"
    />
    <path fill={poseidon.hairLight} d="M2 6H4V8H3V9H2V11H1V8H2Z M10 6H12V8H13V10H12V9H11V8H10Z" />
    <path fill={poseidon.skinShadow} d="M3 6H11V12H3Z" />
    <path fill={poseidon.skin} d="M4 6H10V7H11V11H9V12H5V11H3V8H4Z" />
    <path fill={poseidon.eyes} d="M4 9H6V11H4Z M8 9H10V11H8Z M5 12H9V14H5Z" />
    <path
      fill={poseidon.hairLight}
      d="M3 7H5V8H6V9H4V8H3Z M9 7H11V8H10V9H8V8H9Z M5 11H9V12H10V13H11V14H9V13H8V12H6V13H5V14H3V13H4V12H5Z M5 14H6V15H8V14H9V16H8V17H6V16H5Z"
    />
    <path
      fill={poseidon.goldShadow}
      d="M1 1H3V2H4V3H5V2H6V0H8V2H9V3H10V2H11V1H13V4H12V6H2V4H1Z M15 3H16V7H17V1H18V7H19V3H20V9H18V19H17V9H15Z"
    />
    <path
      fill={poseidon.gold}
      d="M1 1H3V2H4V3H5V2H6V0H8V2H9V3H10V2H11V1H13V3H12V5H2V3H1Z M15 2H16V7H17V1H18V7H19V2H20V8H18V18H17V8H15Z"
    />
    <path
      fill={poseidon.goldLight}
      d="M1 1H3V2H1Z M6 0H8V2H6Z M11 1H13V2H11Z M2 3H5V4H2Z M9 3H12V4H9Z M15 2H16V4H15Z M17 0H18V3H17Z M19 2H20V4H19Z"
    />
    <path fill={poseidon.jewel} d="M6 3H8V5H6Z" />
  </g>,
];

export function BotAvatar({ index, size = 24 }: { index: number; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      shapeRendering="crispEdges"
      aria-hidden
      className="shrink-0"
    >
      {avatars[index] ?? avatars[0]}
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
        {avatars.map((icon, i) => (
          <button
            key={icon.key}
            type="button"
            aria-label={gt("Avatar {n}", { n: i + 1 })}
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
        {gt("Name")}
        <Input value={name} onChange={(e) => onName(e.target.value)} maxLength={100} required />
      </label>
      <label className="grid gap-1.5 text-sm">
        {gt("Instructions")}
        <Textarea
          value={instructions}
          rows={4}
          maxLength={BOT_INSTRUCTIONS_MAX_LENGTH}
          onChange={(e) => onInstructions(e.target.value)}
          placeholder={gt("What should this bot take care of?")}
        />
      </label>
    </>
  );
}
