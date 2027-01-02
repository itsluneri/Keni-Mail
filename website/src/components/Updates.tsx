import Image from "next/image";
import app from "@/assets/docs/inbox.webp";
import sky from "@/assets/sky.webp";
import { FACTS } from "@/components/facts";
import { FRAME, Rule } from "@/components/GuideLines";
import { COLUMN, PADDING } from "@/components/Section";
import { UpdateTime } from "@/components/UpdateTime";

// Newest first. Each one gets its day on a line of its own.
const UPDATES = [
  {
    day: FACTS.launch,
    title: "Keni is here",
    text: "The very first version, for Windows and Android. Mac and Linux come next.",
    picture: <LaunchPicture />,
  },
];

export function Updates() {
  return (
    <div className="relative pb-20 sm:pb-24">
      <Timeline />
      <h1
        className={`${COLUMN} ${PADDING} pt-24 pb-16 text-center text-4xl leading-10 font-[450] tracking-[-0.02em] text-black sm:pt-32 sm:pb-22 sm:text-5xl sm:leading-14`}
      >
        Changelog
      </h1>
      {UPDATES.map(({ day, title, text, picture }) => (
        <article key={day} id={day} className="scroll-mt-10">
          <div className="relative">
            <Rule />
            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <UpdateTime day={day} />
            </div>
          </div>
          <div
            className={`${COLUMN} ${PADDING} pt-14 pb-12 text-center sm:pt-18 sm:pb-16`}
          >
            <h2 className="text-2xl font-[450] text-black sm:text-3xl">
              {title}
            </h2>
            <p className="mx-auto mt-2.5 max-w-80 text-balance text-[#646b7a] sm:max-w-xl">
              {text}
            </p>
          </div>
          <Rule />
          {picture}
        </article>
      ))}
      <Rule />
    </div>
  );
}

// The month of the latest update as a ruler on the outer side of the right guide line: a mark for
// every day, and a longer one with its name for each day that brought something. It hides as soon as you
// scroll down.
function Timeline() {
  const [year, month] = UPDATES[0].day.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const name = new Date(Date.UTC(year, month - 1)).toLocaleDateString("en-US", {
    month: "short",
    timeZone: "UTC",
  });

  return (
    <nav
      aria-label="Updates by date"
      className={`${FRAME} pointer-events-none inset-y-0 z-20 max-sm:hidden flow-root`}
    >
      {/* Clear of the round markers, and with a ground of its own, so lines pass behind it */}
      <ol className="gone-on-scroll mt-16 ml-auto w-fit translate-x-[calc(100%+5px)] bg-background py-2 pr-1 pl-1">
        {Array.from({ length: days }, (_, i) => {
          const day = `${UPDATES[0].day.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
          return UPDATES.some((update) => update.day === day) ? (
            <li key={day} className="h-1.5">
              <a
                href={`#${day}`}
                className="pointer-events-auto relative flex h-px items-center gap-1.25 text-[0.6875rem] font-medium whitespace-nowrap text-black after:absolute after:-inset-y-3 after:right-0 after:-left-2 focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-brand"
              >
                <span className="h-0.5 w-3.5 rounded-full bg-brand" />
                {/* The month needs more room than small screens have there */}
                <span>
                  <span className="max-[89.99rem]:sr-only">{name} </span>
                  {i + 1}
                </span>
              </a>
            </li>
          ) : (
            <li key={day} aria-hidden="true" className="h-1.5">
              <span className="block h-px w-2 bg-[#c3cad9]" />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// The real app on the blue sky, as it is on the day of the update
function LaunchPicture() {
  return (
    <div
      className={`${COLUMN} relative isolate h-80 overflow-clip bg-[#0f28b8] select-none sm:h-120 lg:h-160`}
    >
      <Image
        src={sky}
        alt=""
        unoptimized
        className="absolute inset-0 -z-10 size-full scale-114 object-cover object-[30%_50%]"
      />
      <div aria-hidden="true" className="grain absolute inset-0 -z-10" />
      <div className="arrive absolute top-10 left-5 w-[44rem] sm:top-14 sm:left-12 sm:w-[60rem] lg:top-20 lg:left-1/2 lg:w-[68rem] lg:max-w-[calc(100%-6rem)] lg:-translate-x-1/2">
        <Image
          src={app}
          alt="Keni with three accounts on top, and the newest mails of all of them in one list"
          className="h-auto w-full rounded-xl shadow-[0_0_0_1px_rgb(10_20_80/0.2),0_30px_80px_rgb(3_10_70/0.4)]"
        />
      </div>
    </div>
  );
}
