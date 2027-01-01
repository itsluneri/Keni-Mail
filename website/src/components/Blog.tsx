import Image from "next/image";
import Link from "next/link";
import { Rule } from "@/components/GuideLines";
import { longDay, type Post, POSTS } from "@/components/posts";
import { COLUMN, PADDING } from "@/components/Section";

// The newest post is big, older ones follow in rows of three
export function Blog() {
  const [newest, ...older] = POSTS;
  return (
    <div className="pb-20 sm:pb-24">
      <h1
        className={`${COLUMN} ${PADDING} pt-24 pb-12 text-4xl leading-10 font-[450] tracking-[-0.02em] text-black sm:pt-32 sm:pb-18 sm:text-5xl sm:leading-14`}
      >
        Blog
      </h1>
      <Rule columns={2} />
      <article className={`${COLUMN} group grid lg:grid-cols-2`}>
        <Banner post={newest} className="aspect-video" first />
        <div className="flex flex-col justify-between gap-6 px-5 py-8 max-lg:flex-col-reverse sm:px-12 sm:py-12 lg:border-l lg:border-sheet-line">
          <Day day={newest.day} />
          <div>
            <h2 className="text-[1.75rem] leading-9 font-[450] tracking-[-0.02em] text-balance text-black sm:text-4xl sm:leading-11">
              <PostLink post={newest} />
            </h2>
            <p className="mt-2.5 text-[#646b7a]">{newest.text}</p>
          </div>
        </div>
      </article>
      <Rule columns={2} />
      {older.length > 0 && (
        <>
          <div
            className={`${COLUMN} grid divide-sheet-line lg:grid-cols-3 lg:divide-x`}
          >
            {older.map((post, i) => (
              <article key={post.title} className="group relative min-w-0">
                {i > 0 && (
                  <div className="-mx-5 sm:-mx-10 lg:hidden">
                    <Rule />
                  </div>
                )}
                <Banner post={post} className="aspect-video" />
                <div className="border-t border-sheet-line px-5 py-7 sm:px-12 lg:px-8">
                  <h2 className="text-lg font-medium text-black">
                    <PostLink post={post} />
                  </h2>
                  <p className="mt-1 mb-5 text-[#646b7a]">{post.text}</p>
                  <Day day={post.day} />
                </div>
              </article>
            ))}
          </div>
          <Rule columns={3} />
        </>
      )}
    </div>
  );
}

// Makes the whole post clickable, not only its title. Only posts with a page of their own are
function PostLink({ post: { slug, title } }: { post: Post }) {
  if (!slug) return title;
  return (
    <Link
      href={`/blog/${slug}`}
      className="outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-brand"
    >
      {title}
    </Link>
  );
}

function Banner({
  post,
  className,
  first,
}: {
  post: Post;
  className: string;
  first?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <Image
        src={post.banner}
        alt=""
        preload={first}
        className={`size-full object-cover ${post.slug ? "transition-[scale] duration-500 ease-glide group-hover:scale-[1.025] motion-reduce:transition-none" : ""}`}
      />
    </div>
  );
}

export function Day({ day }: { day: string }) {
  return (
    <time dateTime={day} className="text-[#646b7a]">
      {longDay(day)}
    </time>
  );
}
