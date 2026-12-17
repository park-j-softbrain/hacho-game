import { useId } from "preact/hooks";

// The company mascot, the AI Concierge robot: a sky-blue head with a headset and a pink antenna ball,
// a navy suit and bow tie, a holographic tablet, floating on a glow. Drawn from the team's own SVG
// demo (ai_concierge_ui.html), with a Santa hat added for the Christmas look.
//   normal: waving, round eyes   happy: ^ ^ eyes and cheeks   think: eyes to the side, hand down
export type Mood = "normal" | "happy" | "think";

export function Mascot({ mood = "normal", hat = true, say, class: cls }: { mood?: Mood; hat?: boolean; say?: string; class?: string }) {
  const id = useId().replace(/[^\w-]/g, "");
  return (
    <div class={`mascot mascot-${mood}${cls ? ` ${cls}` : ""}`} aria-hidden="true">
      {say && <span class="mascot-say">{say}</span>}
      <svg class="mascot-svg" viewBox="0 0 120 138">
        <defs>
          <radialGradient id={`${id}-glow`} cx="50%" cy="20%" r="70%">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.9" />
            <stop offset="55%" stop-color="#56CCF2" stop-opacity="0.35" />
            <stop offset="100%" stop-color="#56CCF2" stop-opacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-tab`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#E0F7FA" stop-opacity="0.92" />
            <stop offset="100%" stop-color="#38BDF8" stop-opacity="0.55" />
          </linearGradient>
        </defs>
        <ellipse class="mascot-glow" cx="60" cy="120" rx="22" ry="12" fill={`url(#${id}-glow)`} />
        {/* floating base */}
        <path d="M44 103 L76 103 C74 114, 67 119, 60 119 C53 119, 46 114, 44 103 Z" fill="#56CCF2" stroke="#0D2C54" stroke-width="1.6" />
        <ellipse cx="60" cy="113" rx="8" ry="2.2" fill="#E0F7FA" opacity="0.85" />
        {/* right arm, waving */}
        <g class="mascot-hand">
          <path d="M81 74 C92 78, 99 68, 103 57" fill="none" stroke="#0D2C54" stroke-width="7.5" stroke-linecap="round" />
          <circle cx="104" cy="54" r="6.5" fill="#56CCF2" />
          <path d="M100 51 L97 45 M104 49 L104 42 M108 51 L111 46" stroke="#56CCF2" stroke-width="2.6" stroke-linecap="round" />
        </g>
        {/* left arm, holding the tablet */}
        <path d="M39 74 C28 80, 29 94, 40 97" fill="none" stroke="#0D2C54" stroke-width="7.5" stroke-linecap="round" />
        {/* suit, shirt, lapels, bow tie */}
        <path d="M38 69 L82 69 L77 104 L43 104 Z" fill="#0D2C54" />
        <polygon points="49,69 71,69 60,91" fill="#FFFFFF" />
        <path d="M49 69 L56 85 L44 79 Z" fill="#163E72" />
        <path d="M71 69 L64 85 L76 79 Z" fill="#163E72" />
        <polygon points="60,71 50,66 50,76" fill="#1E88E5" />
        <polygon points="60,71 70,66 70,76" fill="#1E88E5" />
        <circle cx="60" cy="71" r="2.8" fill="#64B5F6" />
        {/* holographic tablet */}
        <g transform="translate(36, 78)">
          <rect x="0" y="0" width="32" height="26" rx="4" fill={`url(#${id}-tab)`} stroke="#38BDF8" stroke-width="1.5" />
          <circle cx="22" cy="9" r="5" fill="#0D2C54" opacity="0.25" />
          <path d="M22 9 L22 4 A5 5 0 0 1 27 9 Z" fill="#0284C7" />
          <line x1="5" y1="7" x2="14" y2="7" stroke="#0D2C54" stroke-width="1.6" stroke-linecap="round" opacity="0.65" />
          <line x1="5" y1="11" x2="12" y2="11" stroke="#0D2C54" stroke-width="1.6" stroke-linecap="round" opacity="0.45" />
          <rect x="6" y="18" width="3" height="5" rx="1" fill="#0284C7" />
          <rect x="11" y="15" width="3" height="8" rx="1" fill="#0D2C54" opacity="0.7" />
          <rect x="16" y="17" width="3" height="6" rx="1" fill="#F06292" />
          <rect x="21" y="14" width="3" height="9" rx="1" fill="#0284C7" />
        </g>
        <ellipse cx="42" cy="96" rx="6.5" ry="4.8" fill="#56CCF2" />
        {/* antenna and its pink ball */}
        <line x1="90" y1="36" x2="90" y2="16" stroke="#56CCF2" stroke-width="2.8" stroke-linecap="round" />
        <g class="mascot-ball">
          <circle cx="90" cy="14" r="5.2" fill="#F06292" />
          <circle cx="88.5" cy="12.5" r="1.5" fill="#FFFFFF" opacity="0.75" />
        </g>
        {/* headset */}
        <rect x="24" y="34" width="8" height="22" rx="4" fill="#0D2C54" />
        <rect x="21" y="38" width="4" height="14" rx="2" fill="#1E88E5" />
        <rect x="88" y="34" width="8" height="22" rx="4" fill="#0D2C54" />
        <rect x="95" y="38" width="4" height="14" rx="2" fill="#1E88E5" />
        {/* head and face screen */}
        <rect x="30" y="20" width="60" height="47" rx="19" fill="#56CCF2" stroke="#0D2C54" stroke-width="1.6" />
        <rect x="36" y="27" width="48" height="34" rx="13" fill="#8BE3FF" stroke="#38BDF8" stroke-width="1.2" />
        {mood === "happy" ? (
          <g>
            <path d="M44 43 Q48.5 36 53 43" fill="none" stroke="#0D2C54" stroke-width="3" stroke-linecap="round" />
            <path d="M67 43 Q71.5 36 76 43" fill="none" stroke="#0D2C54" stroke-width="3" stroke-linecap="round" />
            <path d="M52 50 Q60 58 68 50" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" />
            <ellipse cx="44" cy="49" rx="3.2" ry="1.8" fill="#F06292" opacity="0.6" />
            <ellipse cx="76" cy="49" rx="3.2" ry="1.8" fill="#F06292" opacity="0.6" />
          </g>
        ) : mood === "think" ? (
          <g>
            <rect x="49" y="36" width="5.5" height="11" rx="2.75" fill="#0D2C54" />
            <rect x="71" y="36" width="5.5" height="11" rx="2.75" fill="#0D2C54" />
            <circle cx="52.5" cy="38.5" r="1.4" fill="#FFFFFF" />
            <circle cx="74.5" cy="38.5" r="1.4" fill="#FFFFFF" />
            <path d="M56 53 Q62 51 67 53" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" />
          </g>
        ) : (
          <g>
            <rect x="46" y="36" width="5.5" height="11" rx="2.75" fill="#0D2C54" />
            <circle cx="48" cy="39" r="1.4" fill="#FFFFFF" />
            <rect x="68.5" y="36" width="5.5" height="11" rx="2.75" fill="#0D2C54" />
            <circle cx="70.5" cy="39" r="1.4" fill="#FFFFFF" />
            <path d="M53 51 Q60 56.5 67 51" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" />
          </g>
        )}
        {hat && (
          // a Santa hat over the head, leaning to the left so the antenna still shows
          <g class="mascot-hat">
            <path d="M33 30 C36 12, 58 4, 74 14 C68 10, 52 12, 47 2 C44 -1, 36 6, 33 30 Z" fill="#D7263D" />
            <path d="M34 28 C44 10, 66 6, 80 18 L78 26 C64 16, 46 18, 36 34 Z" fill="#D7263D" />
            <path d="M30 31 C44 20, 66 18, 84 26 C86 30, 84 33, 81 33 C64 26, 46 28, 33 37 C29 37, 28 33, 30 31 Z" fill="#FFFFFF" />
            <circle cx="46" cy="3" r="5.5" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    </div>
  );
}
