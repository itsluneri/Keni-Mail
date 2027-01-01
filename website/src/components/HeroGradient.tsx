// Colours and curve come from the brand banner: pale ice, royal blue band, white highlight.
// The box is 100 x 100 and stretches to fill its parent, so the composition holds on any screen.
const BAND = { cx: 9.24, cy: -10.47, r: 102.89 };
const REACH = BAND.r + 60;

// Evenly spaced colours across the band, from the light headline area outwards.
const START = -100;
const STEP = 5;
const COLORS = [
  "#f8fbff",
  "#f8fbff",
  "#f8fbff",
  "#f8fbff",
  "#f7faff",
  "#f5f9ff",
  "#f3f8ff",
  "#f0f6ff",
  "#ecf4ff",
  "#e8f1ff",
  "#e1edff",
  "#d7e6ff",
  "#cbdfff",
  "#bcd6ff",
  "#aacaff",
  "#95bbff",
  "#7ca9fd",
  "#6093fa",
  "#4479f2",
  "#2d60e4",
  "#2656dd",
  "#3e72ec",
  "#6b9bfa",
  "#99befe",
  "#bfd7ff",
  "#dae9ff",
  "#ecf3ff",
  "#f3f8ff",
  "#f1f6ff",
  "#e8f1ff",
  "#dbe9ff",
  "#d0e2ff",
  "#cbdfff",
];

const DUSK_COLORS = ["#ffffff", "#8fa9ff", "#3f59d6", "#202c7c"];
const DUSK = {
  "hero-dusk": [0.4, 0.62, 0.82, 1],
  "hero-dusk-tall": [0.72, 0.85, 0.94, 1],
};

export function HeroGradient() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10"
    >
      <svg
        className="size-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <defs>
          {/* Dusk: multiplied over the rest, so the hero gets darker towards the dark page.
              It starts lower on tall screens, where the words reach further down. */}
          {Object.entries(DUSK).map(([id, offsets]) => (
            <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
              {offsets.map((offset, i) => (
                <stop key={offset} offset={offset} stopColor={DUSK_COLORS[i]} />
              ))}
            </linearGradient>
          ))}
          {/* The off-centre focal point (fx, fy) makes the band swell towards the left */}
          <radialGradient
            id="hero-gradient"
            gradientUnits="userSpaceOnUse"
            cx={BAND.cx}
            cy={BAND.cy}
            r={REACH}
            fx={BAND.cx + 26}
            fy={BAND.cy - 10}
          >
            {COLORS.map((color, i) => (
              <stop
                key={i}
                offset={((BAND.r + START + i * STEP) / REACH).toFixed(4)}
                stopColor={color}
              />
            ))}
          </radialGradient>
          {/* Lets the band melt into sky blue at its lower left end */}
          <radialGradient
            id="hero-falloff"
            gradientUnits="userSpaceOnUse"
            cx="0"
            cy="96"
            r="58"
          >
            <stop offset="0" stopColor="#7fb0ff" stopOpacity="0.8" />
            <stop offset="0.5" stopColor="#7fb0ff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#7fb0ff" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* On phones the words reach further down, and so does the light part behind them */}
        <g className="max-sm:[transform:scaleY(1.3)]">
          <rect width="100" height="100" fill="url(#hero-gradient)" />
          <rect width="100" height="100" fill="url(#hero-falloff)" />
        </g>
        <rect
          width="100"
          height="100"
          fill="url(#hero-dusk)"
          className="mix-blend-multiply max-lg:hidden"
        />
        <rect
          width="100"
          height="100"
          fill="url(#hero-dusk-tall)"
          className="mix-blend-multiply lg:hidden"
        />
      </svg>
    </div>
  );
}
