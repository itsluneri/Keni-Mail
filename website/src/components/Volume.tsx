import type { CSSProperties } from "react";

// Volume of the video, made of the same glass as the play button. It opens when somebody points at it
// or gets there with the keyboard. Touch screens only get the speaker, because phones have buttons
// for the volume and an iPhone doesn't let a page change it.
export function Volume({
  level,
  onLevel,
  onToggle,
  shown,
}: {
  /** 0 to 1, and 0 when the sound is off */
  level: number;
  onLevel: (level: number) => void;
  onToggle: () => void;
  shown: boolean;
}) {
  return (
    <div
      className={`video-glass group/volume absolute right-2 bottom-2 flex h-8 items-center rounded-full text-white transition-[opacity,background-color] duration-200 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-white sm:top-9 sm:right-9 sm:bottom-auto sm:h-11 ${shown ? "" : "[&:not(:hover,:has(:focus-visible))]:pointer-events-none [&:not(:hover,:has(:focus-visible))]:opacity-0"}`}
    >
      <div className="w-0 overflow-hidden transition-[width] duration-300 ease-glide group-hover/volume:w-33 group-has-focus-visible/volume:w-33 pointer-coarse:hidden">
        {/* Glides to its new place, except while somebody drags it */}
        <div
          className="group/slider relative ml-4.5 h-6 w-26"
          style={{ "--level": level } as CSSProperties}
        >
          <div className="absolute inset-x-0 top-2.5 h-1 overflow-hidden rounded-full bg-white/25">
            <div className="h-full origin-left scale-x-(--level) bg-white transition-[scale] duration-250 ease-glide group-active/slider:transition-none" />
          </div>
          <span className="absolute top-1.5 -left-1.5 size-3 translate-x-[calc(var(--level)*6.5rem)] rounded-full bg-white transition-[translate] duration-250 ease-glide group-active/slider:transition-none" />
          {/* Eight pixels wider on both sides, so its handle sits right on the dot */}
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.02}
            value={level}
            onChange={(event) => onLevel(Number(event.target.value))}
            className="absolute inset-y-0 -left-2 w-30 cursor-pointer opacity-0"
          />
        </div>
      </div>
      <button
        type="button"
        aria-label={level ? "Turn the sound off" : "Turn the sound on"}
        onClick={onToggle}
        className="relative grid size-8 cursor-pointer place-items-center rounded-full after:absolute after:-inset-2 focus-visible:outline-2 focus-visible:outline-white sm:size-11 sm:after:hidden"
      >
        <SpeakerIcon level={level} />
      </button>
    </div>
  );
}

const MOVE = "transition-[opacity,scale] duration-250 ease-glide";

const wave = (out: boolean) =>
  `${MOVE} origin-[13px_12px] ${out ? "" : "scale-50 opacity-0"}`;

// volume and volume-x from Lunicons, in pieces. The waves come out of the speaker one after the other,
// and a cross takes their place when the sound is off.
function SpeakerIcon({ level }: { level: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 fill-current sm:size-5.5"
    >
      <path d="M5 8H6.46Q6.59 8 6.67 7.91L8.79 5.79Q9.32 5.26 10.05 5.11Q10.79 4.96 11.48 5.25Q12.18 5.54 12.59 6.17Q13.01 6.8 13 7.55V16.46Q13.01 17.2 12.59 17.83Q12.18 18.46 11.48 18.75Q10.79 19.04 10.05 18.89Q9.32 18.74 8.79 18.2L6.67 16.09Q6.59 16 6.46 16H5Q3.76 16 2.88 15.12Q2 14.24 2 13V11Q2 9.76 2.88 8.88Q3.76 8 5 8Z" />
      <path
        d="M16.6 8.15Q18 9.82 18 12Q18 14.18 16.6 15.85Q16.53 15.93 16.46 15.99Q16.38 16.05 16.29 16.1Q16.21 16.14 16.11 16.17Q16.02 16.2 15.92 16.21Q15.82 16.21 15.72 16.2Q15.62 16.19 15.53 16.16Q15.44 16.13 15.35 16.09Q15.26 16.04 15.19 15.98Q15.11 15.91 15.05 15.84Q14.99 15.76 14.94 15.67Q14.9 15.59 14.87 15.49Q14.84 15.4 14.83 15.3Q14.83 15.2 14.84 15.1Q14.85 15 14.88 14.91Q14.91 14.82 14.95 14.73Q15 14.64 15.06 14.57Q16 13.45 16 12Q16 10.55 15.06 9.43Q15 9.36 14.95 9.27Q14.91 9.18 14.88 9.09Q14.85 9 14.84 8.9Q14.83 8.8 14.83 8.7Q14.84 8.6 14.87 8.51Q14.9 8.41 14.94 8.33Q14.99 8.24 15.05 8.16Q15.11 8.09 15.19 8.02Q15.26 7.96 15.35 7.91Q15.44 7.87 15.53 7.84Q15.62 7.81 15.72 7.8Q15.82 7.79 15.92 7.79Q16.02 7.8 16.11 7.83Q16.21 7.86 16.29 7.9Q16.38 7.95 16.46 8.01Q16.53 8.07 16.6 8.15Z"
        className={`${wave(level > 0)} ${level ? "delay-75" : ""}`}
      />
      <path
        d="M19.43 5.31Q20.7 6.71 21.36 8.47Q22 10.17 22 12Q22 13.83 21.36 15.53Q20.7 17.29 19.43 18.69Q19.37 18.76 19.29 18.82Q19.21 18.88 19.12 18.92Q19.03 18.96 18.94 18.99Q18.84 19.01 18.74 19.02Q18.64 19.02 18.55 19.01Q18.45 19 18.36 18.96Q18.26 18.93 18.18 18.88Q18.09 18.83 18.02 18.76Q17.95 18.7 17.89 18.62Q17.83 18.54 17.79 18.45Q17.75 18.36 17.72 18.27Q17.7 18.17 17.69 18.07Q17.69 17.97 17.7 17.88Q17.71 17.78 17.75 17.69Q17.78 17.59 17.83 17.51Q17.88 17.42 17.95 17.35Q18.96 16.23 19.49 14.82Q20 13.46 20 12Q20 10.54 19.49 9.18Q18.96 7.77 17.95 6.65Q17.88 6.58 17.83 6.49Q17.78 6.41 17.75 6.31Q17.71 6.22 17.7 6.12Q17.69 6.03 17.69 5.93Q17.7 5.83 17.72 5.73Q17.75 5.64 17.79 5.55Q17.83 5.46 17.89 5.38Q17.95 5.3 18.02 5.24Q18.09 5.17 18.18 5.12Q18.26 5.07 18.36 5.04Q18.45 5 18.55 4.99Q18.64 4.98 18.74 4.98Q18.84 4.99 18.94 5.01Q19.03 5.04 19.12 5.08Q19.21 5.12 19.29 5.18Q19.37 5.24 19.43 5.31Z"
        className={`${wave(level > 0.5)} ${level > 0.5 ? "delay-150" : ""}`}
      />
      <path
        d="M16.71 9.29L17.79 10.37Q17.83 10.42 17.89 10.44Q17.94 10.46 18 10.46Q18.06 10.46 18.11 10.44Q18.17 10.42 18.21 10.37L19.29 9.29Q19.36 9.22 19.44 9.17Q19.53 9.11 19.62 9.08Q19.71 9.04 19.8 9.02Q19.9 9 20 9Q20.1 9 20.2 9.02Q20.29 9.04 20.38 9.08Q20.47 9.11 20.56 9.17Q20.64 9.22 20.71 9.29Q20.78 9.36 20.83 9.44Q20.89 9.53 20.92 9.62Q20.96 9.71 20.98 9.8Q21 9.9 21 10Q21 10.1 20.98 10.2Q20.96 10.29 20.92 10.38Q20.89 10.47 20.83 10.56Q20.78 10.64 20.71 10.71L19.63 11.79Q19.58 11.83 19.56 11.89Q19.54 11.94 19.54 12Q19.54 12.06 19.56 12.11Q19.58 12.17 19.63 12.21L20.71 13.29Q20.78 13.36 20.83 13.44Q20.89 13.53 20.92 13.62Q20.96 13.71 20.98 13.8Q21 13.9 21 14Q21 14.1 20.98 14.2Q20.96 14.29 20.92 14.38Q20.89 14.47 20.83 14.56Q20.78 14.64 20.71 14.71Q20.64 14.78 20.56 14.83Q20.47 14.89 20.38 14.92Q20.29 14.96 20.2 14.98Q20.1 15 20 15Q19.9 15 19.8 14.98Q19.71 14.96 19.62 14.92Q19.53 14.89 19.44 14.83Q19.36 14.78 19.29 14.71L18.21 13.63Q18.17 13.58 18.11 13.56Q18.06 13.54 18 13.54Q17.94 13.54 17.89 13.56Q17.83 13.58 17.79 13.63L16.71 14.71Q16.64 14.78 16.56 14.83Q16.47 14.89 16.38 14.92Q16.29 14.96 16.2 14.98Q16.1 15 16 15Q15.9 15 15.8 14.98Q15.71 14.96 15.62 14.92Q15.53 14.89 15.44 14.83Q15.36 14.78 15.29 14.71Q15.22 14.64 15.17 14.56Q15.11 14.47 15.08 14.38Q15.04 14.29 15.02 14.2Q15 14.1 15 14Q15 13.9 15.02 13.8Q15.04 13.71 15.08 13.62Q15.11 13.53 15.17 13.44Q15.22 13.36 15.29 13.29L16.37 12.21Q16.42 12.17 16.44 12.11Q16.46 12.06 16.46 12Q16.46 11.94 16.44 11.89Q16.42 11.83 16.37 11.79L15.29 10.71Q15.22 10.64 15.17 10.56Q15.11 10.47 15.08 10.38Q15.04 10.29 15.02 10.2Q15 10.1 15 10Q15 9.9 15.02 9.8Q15.04 9.71 15.08 9.62Q15.11 9.53 15.17 9.44Q15.22 9.36 15.29 9.29Q15.36 9.22 15.44 9.17Q15.53 9.11 15.62 9.08Q15.71 9.04 15.8 9.02Q15.9 9 16 9Q16.1 9 16.2 9.02Q16.29 9.04 16.38 9.08Q16.47 9.11 16.56 9.17Q16.64 9.22 16.71 9.29Z"
        className={`${MOVE} origin-center [transform-box:fill-box] ${level ? "scale-50 opacity-0" : "delay-100"}`}
      />
    </svg>
  );
}
