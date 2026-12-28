"use client";

export type MascotState = "idle" | "listening" | "thinking" | "speaking";

interface RobotMascotProps {
  state?: MascotState;
  className?: string;
}

/**
 * Bobo AI robotcha maskoti — holatga qarab ko'z, antenna va og'iz animatsiyasi bilan.
 */
export function RobotMascot({ state = "idle", className = "h-10 w-10" }: RobotMascotProps) {
  const isListening = state === "listening";
  const isThinking = state === "thinking";
  const isSpeaking = state === "speaking";

  const visorGlow = isListening
    ? "#38BDF8"
    : isSpeaking
      ? "#34D399"
      : isThinking
        ? "#FBBF24"
        : "#2DD4BF";

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="boboHead" x1="12" y1="14" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#F3F4F6" />
          <stop offset="100%" stopColor="#D1D5DB" />
        </linearGradient>
        <linearGradient id="boboOrange" x1="8" y1="20" x2="56" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="boboVisor" x1="16" y1="22" x2="48" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
      </defs>

      {/* Antenna */}
      <path
        d="M32 14V8"
        stroke="#EA580C"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="32" cy="7" r="4" fill={visorGlow}>
        {(isListening || isThinking || isSpeaking) && (
          <animate
            attributeName="r"
            values="3.4;4.8;3.4"
            dur="0.9s"
            repeatCount="indefinite"
          />
        )}
      </circle>

      {/* Ear pods / headphones */}
      <rect x="6" y="25" width="7" height="16" rx="3.5" fill="url(#boboOrange)" />
      <rect x="51" y="25" width="7" height="16" rx="3.5" fill="url(#boboOrange)" />

      {/* Main rounded robot head */}
      <rect
        x="11"
        y="14"
        width="42"
        height="38"
        rx="16"
        fill="url(#boboHead)"
        stroke="#E5E7EB"
        strokeWidth="1.5"
      />

      {/* Orange chin accent */}
      <path
        d="M21 50.5C24.5 52 28 52.5 32 52.5C36 52.5 39.5 52 43 50.5"
        stroke="url(#boboOrange)"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Dark glass face visor */}
      <rect
        x="16"
        y="21"
        width="32"
        height="24"
        rx="10"
        fill="url(#boboVisor)"
        stroke="url(#boboOrange)"
        strokeWidth="2"
      />

      {/* Left & Right expressive glowing eyes */}
      {isThinking ? (
        <>
          <circle cx="24" cy="31" r="2.2" fill={visorGlow}>
            <animate attributeName="opacity" values="0.3;1;0.3" dur="0.9s" begin="0s" repeatCount="indefinite" />
          </circle>
          <circle cx="32" cy="31" r="2.2" fill={visorGlow}>
            <animate attributeName="opacity" values="0.3;1;0.3" dur="0.9s" begin="0.2s" repeatCount="indefinite" />
          </circle>
          <circle cx="40" cy="31" r="2.2" fill={visorGlow}>
            <animate attributeName="opacity" values="0.3;1;0.3" dur="0.9s" begin="0.4s" repeatCount="indefinite" />
          </circle>
        </>
      ) : (
        <>
          <ellipse cx="25.5" cy="30.5" rx="2.7" ry="3.4" fill={visorGlow}>
            <animate
              attributeName="ry"
              values="3.4;3.4;0.5;3.4"
              keyTimes="0;0.9;0.95;1"
              dur="4.2s"
              repeatCount="indefinite"
            />
          </ellipse>
          <ellipse cx="38.5" cy="30.5" rx="2.7" ry="3.4" fill={visorGlow}>
            <animate
              attributeName="ry"
              values="3.4;3.4;0.5;3.4"
              keyTimes="0;0.9;0.95;1"
              dur="4.2s"
              repeatCount="indefinite"
            />
          </ellipse>
          {/* Cute eye sparkles */}
          <circle cx="24.6" cy="29.3" r="0.9" fill="#FFFFFF" opacity="0.9" />
          <circle cx="37.6" cy="29.3" r="0.9" fill="#FFFFFF" opacity="0.9" />
        </>
      )}

      {/* Mouth / Voice waveform */}
      {isSpeaking ? (
        <g fill={visorGlow}>
          <rect x="24" y="37" width="2.5" height="3" rx="1.2">
            <animate attributeName="height" values="2;5;2" dur="0.4s" repeatCount="indefinite" />
            <animate attributeName="y" values="38;36.5;38" dur="0.4s" repeatCount="indefinite" />
          </rect>
          <rect x="28.2" y="36" width="2.5" height="5" rx="1.2">
            <animate attributeName="height" values="5;2;5" dur="0.35s" repeatCount="indefinite" />
            <animate attributeName="y" values="36.5;38;36.5" dur="0.35s" repeatCount="indefinite" />
          </rect>
          <rect x="32.4" y="36" width="2.5" height="5" rx="1.2">
            <animate attributeName="height" values="2.5;5.5;2.5" dur="0.45s" repeatCount="indefinite" />
            <animate attributeName="y" values="37.7;36.2;37.7" dur="0.45s" repeatCount="indefinite" />
          </rect>
          <rect x="36.6" y="37" width="2.5" height="3" rx="1.2">
            <animate attributeName="height" values="4.5;2;4.5" dur="0.38s" repeatCount="indefinite" />
            <animate attributeName="y" values="36.7;38;36.7" dur="0.38s" repeatCount="indefinite" />
          </rect>
        </g>
      ) : isListening ? (
        <circle cx="32" cy="38.5" r="2.6" stroke={visorGlow} strokeWidth="2">
          <animate attributeName="r" values="1.8;3.2;1.8" dur="0.8s" repeatCount="indefinite" />
        </circle>
      ) : (
        <path
          d="M27.5 38C28.8 39.8 30.3 40.5 32 40.5C33.7 40.5 35.2 39.8 36.5 38"
          stroke={visorGlow}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}

      {/* Subtle glass highlight */}
      <path
        d="M20 24.5C22 23.4 25 23 28 23"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
