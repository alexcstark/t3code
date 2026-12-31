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

const pixel = {
  ink: "#101527",
  slate: "#25314b",
  steel: "#475676",
  silver: "#8293b4",
  mist: "#bdcee6",
  snow: "#fffaff",
  amber: "#d88934",
  gold: "#ffbf42",
  lemon: "#ffeb99",
  cream: "#ffdeb5",
  pine: "#247060",
  jade: "#31b393",
  mint: "#68eac2",
  foam: "#b7ffe0",
  rust: "#ac5426",
  orange: "#f28b31",
  apricot: "#ffbf4f",
  butter: "#ffe697",
  navy: "#3658b7",
  blue: "#548ffc",
  sky: "#83c3ff",
  ice: "#beedff",
  water: "#4cb8f8",
  aqua: "#90f9fa",
  plum: "#6942ad",
  violet: "#9664e7",
  lilac: "#c2a1ff",
  lavender: "#ead4ff",
  berry: "#a6366c",
  rose: "#e75d9b",
  pink: "#fd74ab",
  blush: "#ff98c5",
  petal: "#ffd0e7",
} as const;

// Threads and Git definitions store these indices, so new avatars must go at the end.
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
  <g key="bull">
    <path
      fill={pixel.ink}
      d="M5 8h10v1H5ZM5 11h10v1H5ZM5 9h1v2H5ZM8 9h4v2H8ZM14 9h1v2H14ZM7 14h2v1H7ZM11 14h2v1H11Z"
    />
    <path
      fill={pixel.pine}
      d="M3 7h1v1H3ZM3 10h1v2H3ZM16 7h1v1H16ZM16 10h1v2H16ZM2 9h2v1H2ZM16 9h2v1H16ZM4 12h1v2H4ZM15 12h1v2H15ZM5 14h1v2H5ZM14 14h1v2H14ZM6 16h2v1H6ZM12 16h2v1H12Z"
    />
    <path
      fill={pixel.gold}
      d="M1 1h1v3H1ZM18 1h1v3H18ZM3 5h1v1H3ZM16 5h1v1H16ZM8 16h1v2H8ZM11 16h1v2H11Z"
    />
    <path
      fill={pixel.cream}
      d="M2 1h1v2H2ZM17 1h1v2H17ZM2 4h2v1H2ZM16 4h2v1H16ZM4 5h1v1H4ZM15 5h1v1H15Z"
    />
    <path fill={pixel.snow} d="M2 3h1v1H2ZM17 3h1v1H17Z" />
    <path
      fill={pixel.mint}
      d="M7 3h6v1H7ZM7 15h6v1H7ZM5 4h2v2H5ZM8 4h4v1H8ZM13 4h2v2H13ZM0 7h2v1H0ZM7 7h1v1H7ZM12 7h1v1H12ZM18 7h2v1H18ZM2 8h1v1H2ZM17 8h1v1H17ZM6 12h8v1H6ZM6 13h1v2H6ZM8 13h1v1H8ZM11 13h1v1H11ZM13 13h1v2H13ZM9 14h2v1H9Z"
    />
    <path
      fill={pixel.amber}
      d="M1 4h1v1H1ZM18 4h1v1H18ZM2 5h1v1H2ZM17 5h1v1H17ZM3 6h1v1H3ZM16 6h1v1H16Z"
    />
    <path
      fill={pixel.foam}
      d="M7 4h1v1H7ZM7 13h1v1H7ZM12 4h1v1H12ZM12 13h1v1H12ZM6 9h2v2H6ZM12 9h2v2H12ZM9 13h2v1H9Z"
    />
    <path
      fill={pixel.jade}
      d="M7 5h6v1H7ZM4 6h12v1H4ZM4 7h3v1H4ZM8 7h4v1H8ZM13 7h3v1H13ZM1 8h1v1H1ZM3 8h2v1H3ZM15 8h2v1H15ZM18 8h1v1H18ZM4 9h1v3H4ZM15 9h1v3H15ZM5 12h1v2H5ZM14 12h1v2H14ZM6 15h1v1H6ZM13 15h1v1H13ZM9 16h2v1H9Z"
    />
    <path fill={pixel.lemon} d="M9 17h2v1H9Z" />
  </g>,
  <g key="rivet">
    <path fill={pixel.ink} d="M5 11h10v1H5ZM5 12h1v3H5ZM8 12h4v3H8ZM14 12h1v3H14ZM6 15h8v1H6Z" />
    <path
      fill={pixel.steel}
      d="M2 14h2v1H2ZM16 14h2v1H16ZM4 15h1v1H4ZM15 15h1v1H15ZM6 17h2v1H6ZM9 17h2v1H9ZM12 17h2v1H12Z"
    />
    <path
      fill={pixel.apricot}
      d="M8 1h4v1H8ZM5 2h2v1H5ZM13 2h2v1H13ZM5 3h1v1H5ZM7 3h1v4H7ZM12 3h1v4H12ZM14 3h1v1H14ZM4 4h1v1H4ZM9 4h2v3H9ZM15 4h1v1H15ZM3 5h2v1H3ZM15 5h2v1H15ZM2 6h2v1H2ZM16 6h2v1H16ZM2 7h1v1H2ZM17 7h1v1H17ZM3 8h14v1H3Z"
    />
    <path
      fill={pixel.orange}
      d="M8 2h1v5H8ZM11 2h1v5H11ZM6 3h1v1H6ZM13 3h1v1H13ZM5 4h2v2H5ZM13 4h2v2H13ZM4 6h3v1H4ZM13 6h3v1H13ZM3 7h14v1H3ZM1 9h18v1H1Z"
    />
    <path
      fill={pixel.butter}
      d="M9 2h2v2H9ZM4 3h1v1H4ZM15 3h1v1H15ZM3 4h1v1H3ZM16 4h1v1H16ZM1 8h2v1H1ZM17 8h2v1H17Z"
    />
    <path
      fill={pixel.rust}
      d="M3 10h14v1H3ZM4 16h1v1H4ZM15 16h1v1H15ZM5 17h1v1H5ZM14 17h1v1H14ZM7 18h6v1H7Z"
    />
    <path fill={pixel.silver} d="M2 11h1v3H2ZM17 11h1v3H17ZM8 17h1v1H8ZM11 17h1v1H11Z" />
    <path fill={pixel.mist} d="M3 11h1v3H3ZM16 11h1v3H16ZM5 16h10v1H5Z" />
    <path fill={pixel.slate} d="M4 11h1v4H4ZM15 11h1v4H15ZM5 15h1v1H5ZM14 15h1v1H14Z" />
    <path fill={pixel.aqua} d="M6 12h2v3H6ZM12 12h2v3H12Z" />
  </g>,
  <g key="vault">
    <path fill={pixel.ink} d="M4 6h12v1H4ZM4 10h12v1H4ZM4 7h2v3H4ZM8 7h4v3H8ZM14 7h2v3H14Z" />
    <path
      fill={pixel.gold}
      d="M7 1h6v1H7ZM6 2h1v2H6ZM13 2h1v2H13ZM8 11h4v1H8ZM8 13h4v1H8ZM8 12h1v1H8ZM11 12h1v1H11Z"
    />
    <path fill={pixel.lemon} d="M7 2h1v1H7ZM9 2h2v1H9ZM9 12h2v1H9ZM12 2h1v1H12Z" />
    <path fill={pixel.amber} d="M8 2h1v1H8ZM11 2h1v1H11ZM7 3h1v1H7ZM12 3h1v1H12Z" />
    <path
      fill={pixel.ice}
      d="M3 4h4v1H3ZM13 4h4v1H13ZM2 5h1v1H2ZM17 5h1v1H17ZM6 7h2v3H6ZM12 7h2v3H12Z"
    />
    <path
      fill={pixel.sky}
      d="M7 4h6v1H7ZM3 5h1v1H3ZM3 13h1v2H3ZM16 5h1v1H16ZM16 13h1v2H16ZM2 6h1v5H2ZM17 6h1v5H17ZM4 11h4v1H4ZM12 11h4v1H12Z"
    />
    <path
      fill={pixel.blue}
      d="M4 5h12v1H4ZM4 14h12v1H4ZM3 6h1v5H3ZM16 6h1v5H16ZM2 11h2v1H2ZM16 11h2v1H16ZM6 12h2v1H6ZM12 12h2v1H12ZM2 13h1v2H2ZM4 13h4v1H4ZM12 13h4v1H12ZM17 13h1v2H17ZM3 15h14v1H3ZM6 17h1v1H6ZM13 17h1v1H13Z"
    />
    <path
      fill={pixel.navy}
      d="M2 12h4v1H2ZM14 12h4v1H14ZM2 15h1v1H2ZM17 15h1v1H17ZM3 16h14v1H3ZM4 17h2v1H4ZM14 17h2v1H14Z"
    />
  </g>,
  <g key="merlin">
    <path fill={pixel.ink} d="M6 11h8v1H6ZM6 12h1v2H6ZM9 12h2v2H9ZM13 12h1v2H13ZM7 14h6v1H7Z" />
    <path
      fill={pixel.lilac}
      d="M11 0h3v1H11ZM10 1h6v1H10ZM10 2h1v1H10ZM13 2h1v1H13ZM15 2h2v1H15ZM9 3h1v1H9ZM16 3h1v1H16ZM8 4h1v1H8ZM7 5h1v1H7ZM6 6h1v1H6ZM3 9h13v1H3ZM2 10h1v1H2Z"
    />
    <path fill={pixel.lavender} d="M9 2h1v1H9ZM4 12h1v2H4ZM15 12h1v2H15Z" />
    <path
      fill={pixel.violet}
      d="M11 2h2v1H11ZM11 5h2v1H11ZM14 2h1v1H14ZM14 11h1v1H14ZM10 3h4v1H10ZM9 4h4v1H9ZM8 5h2v1H8ZM7 6h2v1H7ZM12 6h2v1H12ZM6 7h4v1H6ZM11 7h3v1H11ZM16 9h1v1H16ZM3 10h3v1H3ZM14 10h4v1H14ZM5 11h1v1H5Z"
    />
    <path
      fill={pixel.gold}
      d="M17 3h1v2H17ZM10 5h1v1H10ZM10 7h1v1H10ZM9 6h1v1H9ZM11 6h1v1H11ZM10 8h2v1H10Z"
    />
    <path fill={pixel.plum} d="M13 4h1v2H13ZM14 6h1v2H14ZM6 10h8v1H6ZM4 11h1v1H4ZM15 11h1v1H15Z" />
    <path fill={pixel.lemon} d="M10 6h1v1H10Z" />
    <path fill={pixel.amber} d="M5 8h5v1H5ZM12 8h3v1H12Z" />
    <path
      fill={pixel.snow}
      d="M5 12h1v2H5ZM14 12h1v2H14ZM5 14h2v1H5ZM13 14h2v1H13ZM6 15h8v1H6ZM8 16h5v1H8ZM9 17h3v1H9Z"
    />
    <path fill={pixel.aqua} d="M7 12h2v2H7ZM11 12h2v2H11Z" />
    <path
      fill={pixel.silver}
      d="M4 14h1v1H4ZM15 14h1v1H15ZM5 15h1v1H5ZM14 15h1v2H14ZM6 16h1v1H6ZM8 17h1v1H8ZM12 17h1v1H12Z"
    />
    <path fill={pixel.mist} d="M7 16h1v1H7ZM13 16h1v1H13ZM9 18h2v1H9Z" />
  </g>,
  <g key="oracle">
    <path fill={pixel.ink} d="M7 9h2v2H7ZM11 9h2v2H11Z" />
    <path
      fill={pixel.gold}
      d="M16 1h1v1H16ZM16 3h1v1H16ZM15 2h1v1H15ZM17 2h1v1H17ZM3 15h6v1H3ZM12 15h4v1H12ZM8 16h1v1H8ZM10 16h1v1H10ZM4 17h1v1H4ZM14 17h1v1H14ZM3 18h3v1H3ZM13 18h3v1H13Z"
    />
    <path
      fill={pixel.blush}
      d="M7 2h5v1H7ZM7 4h5v1H7ZM5 3h1v1H5ZM8 3h5v1H8ZM4 4h1v1H4ZM3 5h1v2H3ZM6 5h3v1H6ZM5 6h2v1H5ZM5 11h2v1H5ZM2 7h1v1H2ZM2 10h1v2H2ZM4 7h2v1H4ZM2 8h3v1H2ZM2 9h2v1H2ZM13 11h2v1H13Z"
    />
    <path fill={pixel.lemon} d="M16 2h1v1H16ZM9 15h3v1H9ZM9 16h1v1H9Z" />
    <path fill={pixel.petal} d="M6 3h2v1H6ZM5 4h1v1H5ZM4 5h1v1H4ZM3 7h1v1H3Z" />
    <path
      fill={pixel.rose}
      d="M13 3h1v1H13ZM12 4h3v1H12ZM9 5h7v1H9ZM7 6h9v1H7ZM6 7h11v1H6ZM5 8h11v1H5ZM4 9h3v1H4ZM9 9h2v2H9ZM13 9h3v2H13ZM3 10h4v1H3ZM3 11h2v1H3ZM7 11h6v1H7ZM15 11h1v1H15ZM3 12h12v1H3ZM4 13h10v1H4ZM5 14h9v1H5Z"
    />
    <path fill={pixel.snow} d="M6 4h1v1H6ZM5 5h1v1H5ZM4 6h1v1H4Z" />
    <path
      fill={pixel.berry}
      d="M16 8h1v4H16ZM15 12h1v1H15ZM3 13h1v1H3ZM14 13h2v1H14ZM4 14h1v1H4ZM14 14h1v1H14Z"
    />
    <path
      fill={pixel.amber}
      d="M4 16h4v1H4ZM11 16h4v1H11ZM3 17h1v1H3ZM5 17h9v1H5ZM15 17h1v1H15ZM2 18h1v1H2ZM6 18h7v1H6ZM16 18h1v1H16Z"
    />
  </g>,
  <g key="whale">
    <path fill={pixel.ink} d="M4 11h2v2H4Z" />
    <path
      fill={pixel.aqua}
      d="M5 1h1v1H5ZM10 1h2v1H10ZM6 2h1v1H6ZM10 2h1v1H10ZM7 3h1v1H7ZM9 3h1v1H9Z"
    />
    <path fill={pixel.water} d="M6 1h2v1H6ZM9 1h1v2H9ZM7 2h1v1H7ZM8 4h1v1H8Z" />
    <path
      fill={pixel.sky}
      d="M5 5h6v1H5ZM3 6h1v1H3ZM6 6h6v1H6ZM2 7h1v1H2ZM2 10h1v1H2ZM4 7h3v1H4ZM16 7h2v1H16ZM19 7h1v1H19ZM2 8h4v1H2ZM16 8h4v1H16ZM2 9h3v1H2ZM18 9h1v1H18ZM9 13h4v1H9ZM9 14h1v1H9Z"
    />
    <path fill={pixel.ice} d="M4 6h2v1H4ZM3 7h1v1H3ZM3 14h6v1H3ZM2 15h2v1H2ZM3 16h9v1H3Z" />
    <path
      fill={pixel.blue}
      d="M12 6h1v1H12ZM7 7h7v1H7ZM6 8h9v1H6ZM1 9h1v2H1ZM5 9h10v1H5ZM17 9h1v1H17ZM19 9h1v1H19ZM3 10h12v1H3ZM18 10h1v1H18ZM1 11h3v2H1ZM6 11h10v1H6ZM17 11h2v1H17ZM6 12h13v1H6ZM1 13h2v2H1ZM5 13h4v1H5ZM13 13h5v1H13ZM10 14h2v1H10ZM13 14h3v1H13ZM9 15h1v1H9ZM13 15h2v1H13Z"
    />
    <path fill={pixel.pink} d="M3 13h2v1H3Z" />
    <path
      fill={pixel.navy}
      d="M18 13h1v1H18ZM12 14h1v1H12ZM16 14h2v1H16ZM10 15h3v1H10ZM15 15h1v1H15ZM12 16h2v1H12Z"
    />
    <path fill={pixel.snow} d="M4 15h5v1H4Z" />
    <path fill={pixel.mist} d="M5 17h6v1H5Z" />
  </g>,
  <g key="sentinel">
    <path fill={pixel.ink} d="M5 5h10v1H5ZM4 6h2v3H4ZM14 6h2v3H14ZM5 9h10v1H5Z" />
    <path
      fill={pixel.mint}
      d="M7 1h6v1H7ZM4 2h3v1H4ZM13 2h3v1H13ZM3 3h1v10H3ZM5 4h10v1H5ZM6 6h1v1H6ZM13 6h1v1H13ZM6 8h1v1H6ZM13 8h1v1H13ZM9 10h2v1H9ZM4 11h1v3H4ZM9 12h2v3H9ZM5 13h1v2H5ZM6 14h1v2H6ZM7 15h1v2H7ZM8 16h1v1H8Z"
    />
    <path
      fill={pixel.foam}
      d="M2 2h2v1H2ZM7 2h6v1H7ZM2 3h1v8H2ZM7 6h2v1H7ZM11 6h2v1H11ZM6 7h2v1H6ZM12 7h2v1H12ZM7 8h2v1H7ZM11 8h2v1H11ZM9 11h2v1H9Z"
    />
    <path
      fill={pixel.jade}
      d="M16 2h2v1H16ZM4 3h13v1H4ZM4 4h1v2H4ZM15 4h2v2H15ZM16 6h1v5H16ZM4 9h1v2H4ZM15 9h1v2H15ZM5 10h4v3H5ZM11 10h4v3H11ZM6 13h3v1H6ZM11 13h3v1H11ZM7 14h2v1H7ZM11 14h2v1H11ZM8 15h4v1H8ZM9 16h2v1H9ZM8 17h2v1H8Z"
    />
    <path
      fill={pixel.pine}
      d="M17 3h1v8H17ZM15 11h2v2H15ZM14 13h2v1H14ZM13 14h2v1H13ZM12 15h2v1H12ZM11 16h2v1H11ZM10 17h2v1H10ZM9 18h2v1H9Z"
    />
    <path fill={pixel.snow} d="M9 6h2v3H9ZM8 7h1v1H8ZM11 7h1v1H11Z" />
  </g>,
  <g key="owl">
    <path fill={pixel.ink} d="M5 6h2v2H5ZM13 6h2v2H13Z" />
    <path
      fill={pixel.lilac}
      d="M3 1h2v1H3ZM15 1h2v2H15ZM2 2h1v10H2ZM3 3h1v1H3ZM7 3h6v1H7ZM8 12h1v1H8ZM11 12h1v1H11ZM8 14h1v1H8ZM11 14h1v1H11Z"
    />
    <path
      fill={pixel.lavender}
      d="M3 2h2v1H3ZM7 11h6v1H7ZM6 12h2v1H6ZM9 12h2v4H9ZM12 12h2v1H12ZM6 13h1v2H6ZM8 13h1v1H8ZM11 13h1v1H11ZM13 13h1v2H13ZM7 14h1v1H7ZM12 14h1v1H12ZM8 15h1v1H8ZM11 15h1v1H11Z"
    />
    <path
      fill={pixel.violet}
      d="M5 2h1v2H5ZM14 2h1v2H14ZM4 3h1v2H4ZM6 3h1v1H6ZM13 3h1v1H13ZM15 3h1v2H15ZM3 4h1v2H3ZM9 4h2v3H9ZM16 4h1v2H16ZM3 9h1v5H3ZM16 9h1v1H16ZM4 10h3v1H4ZM8 10h1v1H8ZM12 10h4v1H12ZM4 11h1v4H4ZM6 11h1v1H6ZM13 11h1v1H13ZM15 11h1v4H15ZM7 13h1v1H7ZM12 13h1v1H12ZM5 15h1v1H5ZM14 15h1v1H14ZM7 16h6v1H7Z"
    />
    <path
      fill={pixel.plum}
      d="M17 2h1v11H17ZM16 3h1v1H16ZM7 10h1v1H7ZM16 10h1v5H16ZM5 11h1v4H5ZM14 11h1v4H14ZM2 12h1v1H2ZM3 14h1v1H3ZM4 15h1v1H4ZM6 15h2v1H6ZM12 15h2v1H12ZM15 15h1v1H15ZM5 16h2v1H5ZM13 16h2v1H13Z"
    />
    <path
      fill={pixel.lemon}
      d="M5 4h2v1H5ZM13 4h2v1H13ZM4 5h1v1H4ZM7 5h1v1H7ZM12 5h1v1H12ZM4 8h4v1H4ZM12 8h4v1H12Z"
    />
    <path
      fill={pixel.gold}
      d="M7 4h2v1H7ZM11 4h2v1H11ZM8 5h1v4H8ZM11 5h1v4H11ZM15 5h1v1H15ZM3 6h1v3H3ZM16 6h1v3H16ZM9 7h2v1H9ZM4 9h4v1H4ZM12 9h4v1H12ZM6 17h2v1H6ZM12 17h2v1H12Z"
    />
    <path
      fill={pixel.snow}
      d="M5 5h2v1H5ZM13 5h2v1H13ZM4 6h1v2H4ZM7 6h1v2H7ZM12 6h1v2H12ZM15 6h1v2H15Z"
    />
    <path fill={pixel.orange} d="M9 8h2v1H9ZM8 9h1v1H8ZM11 9h1v1H11Z" />
    <path
      fill={pixel.amber}
      d="M9 9h2v2H9ZM11 10h1v1H11ZM5 17h1v2H5ZM14 17h1v2H14ZM7 18h1v1H7ZM12 18h1v1H12Z"
    />
  </g>,
  <g key="briefcase">
    <path fill={pixel.ink} d="M9 11h2v1H9Z" />
    <path
      fill={pixel.gold}
      d="M7 2h1v1H7ZM12 2h1v1H12ZM6 4h1v2H6ZM13 4h1v2H13ZM7 5h1v1H7ZM12 5h1v1H12ZM9 9h3v1H9ZM10 10h1v1H10ZM8 11h1v1H8ZM11 11h1v1H11ZM9 12h2v1H9ZM1 15h1v1H1ZM17 15h1v1H17ZM2 16h1v1H2Z"
    />
    <path
      fill={pixel.apricot}
      d="M8 2h4v1H8ZM3 5h3v1H3ZM8 5h4v1H8ZM14 5h3v1H14ZM2 6h1v1H2ZM1 7h1v3H1ZM11 10h1v1H11Z"
    />
    <path
      fill={pixel.rust}
      d="M6 3h1v1H6ZM13 3h1v1H13ZM1 10h7v1H1ZM12 10h7v1H12ZM17 11h2v4H17ZM18 15h1v2H18ZM17 16h1v2H17ZM2 17h15v1H2Z"
    />
    <path
      fill={pixel.amber}
      d="M7 3h1v1H7ZM12 3h1v2H12ZM2 5h1v1H2ZM17 5h1v1H17ZM1 6h1v1H1ZM18 6h1v4H18ZM17 7h1v3H17ZM1 11h1v4H1ZM3 11h5v6H3ZM12 11h5v6H12ZM8 12h1v5H8ZM11 12h1v5H11ZM9 13h2v4H9ZM1 16h1v1H1Z"
    />
    <path fill={pixel.lemon} d="M7 4h1v1H7ZM8 9h1v1H8ZM9 10h1v1H9ZM2 15h1v1H2Z" />
    <path fill={pixel.orange} d="M3 6h15v1H3ZM2 7h15v2H2ZM2 9h6v1H2ZM12 9h5v1H12ZM2 11h1v4H2Z" />
    <path fill={pixel.snow} d="M8 10h1v1H8Z" />
  </g>,
  <g key="anvil">
    <path
      fill={pixel.orange}
      d="M6 1h1v1H6ZM13 1h1v1H13ZM5 2h1v1H5ZM7 2h1v1H7ZM12 2h1v2H12ZM6 3h1v1H6ZM16 3h1v1H16ZM8 4h1v1H8ZM10 4h1v1H10ZM4 5h1v1H4ZM7 5h1v1H7ZM11 5h1v1H11ZM14 5h1v1H14ZM6 6h1v2H6ZM12 6h1v2H12ZM8 9h1v1H8ZM10 9h1v1H10Z"
    />
    <path
      fill={pixel.gold}
      d="M6 2h1v1H6ZM13 2h1v1H13ZM16 2h1v1H16ZM9 3h1v1H9ZM15 3h1v1H15ZM17 3h1v1H17ZM3 4h1v1H3ZM16 4h1v1H16ZM8 5h1v1H8ZM10 5h1v1H10ZM7 6h1v3H7ZM11 6h1v3H11Z"
    />
    <path fill={pixel.lemon} d="M9 4h1v2H9ZM8 6h1v1H8ZM10 6h1v1H10ZM9 8h1v1H9Z" />
    <path fill={pixel.snow} d="M9 6h1v2H9ZM8 7h1v2H8ZM10 7h1v2H10ZM4 8h3v1H4ZM12 8h5v1H12Z" />
    <path
      fill={pixel.mist}
      d="M4 7h2v1H4ZM13 7h4v1H13ZM1 8h3v1H1ZM1 9h1v1H1ZM7 14h1v1H7ZM5 15h1v1H5Z"
    />
    <path
      fill={pixel.silver}
      d="M17 8h1v2H17ZM2 9h6v1H2ZM11 9h6v2H11ZM3 10h8v1H3ZM7 11h8v1H7ZM8 12h6v4H8ZM6 15h2v2H6ZM14 15h2v2H14ZM5 16h1v1H5Z"
    />
    <path fill={pixel.apricot} d="M9 9h1v1H9Z" />
    <path
      fill={pixel.steel}
      d="M18 9h1v3H18ZM2 10h1v1H2ZM17 10h1v2H17ZM4 11h3v1H4ZM15 11h2v1H15ZM6 12h2v1H6ZM14 12h2v1H14ZM7 13h1v1H7ZM14 13h1v2H14ZM6 14h1v1H6ZM15 14h1v1H15ZM16 15h1v3H16ZM3 16h2v1H3ZM8 16h6v1H8ZM17 16h1v1H17ZM2 17h1v2H2ZM4 17h3v1H4ZM14 17h2v1H14Z"
    />
    <path
      fill={pixel.slate}
      d="M6 13h1v1H6ZM15 13h1v1H15ZM5 14h1v1H5ZM16 14h1v1H16ZM4 15h1v1H4ZM17 15h1v1H17ZM18 16h1v3H18ZM3 17h1v2H3ZM7 17h1v1H7ZM13 17h1v1H13ZM17 17h1v2H17ZM4 18h3v1H4ZM14 18h3v1H14Z"
    />
  </g>,
  <g key="prism">
    <path
      fill={pixel.sky}
      d="M9 1h2v1H9ZM8 2h1v1H8ZM11 2h1v1H11ZM7 3h1v1H7ZM12 3h1v1H12ZM6 4h1v1H6ZM13 4h1v1H13ZM5 5h1v1H5ZM4 6h1v1H4ZM3 7h1v4H3ZM4 9h1v2H4ZM5 11h1v2H5ZM6 12h1v2H6ZM7 13h1v2H7ZM8 14h1v2H8ZM9 15h1v1H9Z"
    />
    <path
      fill={pixel.ice}
      d="M9 2h1v4H9ZM8 3h1v1H8ZM7 4h1v1H7ZM6 5h1v1H6ZM5 6h1v1H5ZM8 6h1v1H8ZM4 7h1v2H4ZM7 7h1v1H7ZM6 8h1v4H6ZM5 9h1v2H5Z"
    />
    <path
      fill={pixel.water}
      d="M10 2h1v1H10ZM17 2h1v1H17ZM11 3h1v2H11ZM16 3h1v1H16ZM18 3h1v1H18ZM12 4h1v3H12ZM17 4h1v1H17ZM13 5h1v7H13ZM14 7h1v2H14ZM12 11h1v3H12ZM11 13h1v2H11ZM2 15h1v1H2ZM10 15h1v1H10Z"
    />
    <path
      fill={pixel.aqua}
      d="M10 3h1v12H10ZM17 3h1v1H17ZM11 5h1v8H11ZM9 6h1v2H9ZM8 7h1v1H8ZM12 7h1v4H12ZM7 8h1v5H7ZM8 10h2v4H8ZM9 14h1v1H9Z"
    />
    <path fill={pixel.snow} d="M8 4h1v2H8ZM7 5h1v2H7ZM6 6h1v2H6ZM5 7h1v2H5ZM8 8h2v2H8Z" />
    <path fill={pixel.lavender} d="M14 5h1v2H14ZM15 7h1v2H15ZM14 9h1v1H14ZM14 11h1v1H14Z" />
    <path
      fill={pixel.lilac}
      d="M15 6h1v1H15ZM16 7h1v1H16ZM15 9h1v1H15ZM14 10h1v1H14ZM13 12h1v2H13Z"
    />
    <path
      fill={pixel.violet}
      d="M16 8h1v3H16ZM15 10h1v3H15ZM14 12h1v2H14ZM12 14h2v1H12ZM11 15h1v2H11ZM10 16h1v1H10Z"
    />
    <path fill={pixel.blue} d="M3 11h2v2H3ZM4 13h2v1H4ZM5 14h2v1H5ZM6 15h2v1H6ZM9 16h1v1H9Z" />
    <path
      fill={pixel.plum}
      d="M16 11h1v2H16ZM15 13h1v1H15ZM14 14h1v1H14ZM12 15h2v1H12ZM12 16h1v1H12ZM10 17h2v1H10ZM10 18h1v1H10Z"
    />
    <path fill={pixel.navy} d="M7 16h2v1H7ZM8 17h2v1H8ZM9 18h1v1H9Z" />
  </g>,
  <g key="compass">
    <path
      fill={pixel.ink}
      d="M7 6h6v1H7ZM6 7h6v1H6ZM5 8h6v1H5ZM5 9h5v1H5ZM5 10h4v1H5ZM5 11h2v1H5ZM11 11h4v3H11ZM5 12h1v1H5ZM10 12h1v3H10ZM9 13h1v2H9ZM8 14h1v2H8ZM11 14h3v1H11ZM11 15h1v1H11Z"
    />
    <path
      fill={pixel.gold}
      d="M8 1h1v2H8ZM10 1h2v1H10ZM6 3h2v1H6ZM12 3h2v2H12ZM4 4h2v1H4ZM7 4h1v1H7ZM14 4h1v1H14ZM3 5h2v1H3ZM15 5h1v1H15ZM2 6h1v2H2ZM16 6h1v2H16ZM1 8h1v5H1ZM17 8h1v4H17ZM10 10h1v2H10ZM2 13h1v2H2ZM7 16h6v1H7Z"
    />
    <path
      fill={pixel.lemon}
      d="M9 1h1v1H9ZM8 3h4v1H8ZM6 4h1v1H6ZM5 5h1v1H5ZM9 5h2v1H9ZM3 6h1v2H3ZM2 8h1v4H2ZM9 10h1v2H9Z"
    />
    <path
      fill={pixel.amber}
      d="M11 2h1v1H11ZM8 4h4v1H8ZM15 4h1v1H15ZM6 5h1v1H6ZM13 5h2v1H13ZM16 5h1v1H16ZM4 6h1v1H4ZM15 6h1v1H15ZM17 6h1v2H17ZM3 8h1v1H3ZM16 8h1v2H16ZM18 8h1v4H18ZM2 12h1v1H2ZM17 12h1v1H17ZM3 13h1v3H3ZM16 13h1v2H16ZM4 15h1v2H4ZM15 15h1v1H15ZM5 16h2v1H5ZM13 16h2v1H13ZM6 17h3v1H6Z"
    />
    <path
      fill={pixel.slate}
      d="M7 5h2v1H7ZM11 5h2v1H11ZM5 6h2v1H5ZM13 6h2v1H13ZM4 7h2v1H4ZM14 7h2v1H14ZM4 8h1v2H4ZM15 8h1v2H15ZM3 9h1v4H3ZM14 9h1v2H14ZM13 10h1v1H13ZM16 10h1v3H16ZM4 11h1v4H4ZM15 11h1v4H15ZM5 14h1v2H5ZM14 14h1v2H14ZM6 15h2v1H6ZM12 15h2v1H12Z"
    />
    <path fill={pixel.pink} d="M12 7h1v1H12ZM11 8h1v1H11ZM10 9h1v1H10Z" />
    <path fill={pixel.rose} d="M13 7h1v2H13ZM12 8h1v2H12ZM11 9h1v1H11Z" />
    <path fill={pixel.berry} d="M14 8h1v1H14ZM13 9h1v1H13ZM11 10h2v1H11Z" />
    <path
      fill={pixel.silver}
      d="M4 10h1v1H4ZM15 10h1v1H15ZM9 12h1v1H9ZM7 13h2v1H7ZM6 14h2v1H6ZM9 15h2v1H9Z"
    />
    <path fill={pixel.snow} d="M7 11h2v1H7ZM6 12h2v1H6ZM5 13h2v1H5Z" />
    <path fill={pixel.mist} d="M8 12h1v1H8Z" />
    <path
      fill={pixel.rust}
      d="M18 12h1v1H18ZM17 13h1v2H17ZM16 15h1v1H16ZM15 16h1v1H15ZM9 17h5v1H9Z"
    />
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
      <div className="flex max-w-76 flex-wrap gap-2">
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
