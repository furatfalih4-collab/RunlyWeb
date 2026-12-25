import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { WaitlistFrame } from './waitlist-frame';

/**
 * Open before the site is, so posts must not describe what is behind the
 * waitlist. Add one here and it gets its own page, address and static HTML.
 */
type Post = {
  slug: string;
  title: string;
  intro: string;
  date: string;
  cover: string;
  alt: string;
  body: ReactNode;
};
export const posts: Post[] = [
  {
    slug: 'roller-coaster',
    title: 'We built a roller coaster for a waitlist',
    intro: 'Waiting is dull. A drop through the clouds is not.',
    date: '2026-12-25',
    cover: '/landing/blog-coaster.webp',
    alt: 'The front seat of the coaster, looking down the first drop at the loop.',
    body: (
      <>
        <p>
          Most waitlists are a box for your email and a thank-you. We wanted joining to feel like
          getting on something. So we built a ride.
        </p>
        <h2>It’s a real track</h2>
        <p>
          Nothing in the ride is a video. Your browser draws every frame while you watch. The track
          is one closed circuit with a lift hill, a full loop, a row of hills and a roll. We placed
          each bend by hand and tilted the rails into the turns, the way a real coaster does.
        </p>
        <p>
          The train has a job too. It slows on the way up and picks up speed on the way down, based
          on how high it is. That’s why the bottom of the first drop feels fast without us telling
          it to be.
        </p>
        <h2>Same sky, new angle</h2>
        <p>
          The clouds come from the same sky as the rest of our site. Switch to the dark theme and
          you ride at night, with stars out and the rings lit up. In December there’s snow, and the
          front car wears a hat.
        </p>
        <h2>You can always skip it</h2>
        <p>
          The ride starts once you’ve joined, takes about twenty seconds and has a skip button. If
          your device is set to reduce motion, the ride never starts and you get a quiet sky
          instead. Fun should be an offer.
        </p>
      </>
    ),
  },
  {
    slug: 'how-the-line-works',
    title: 'How the line works',
    intro: 'Your place, your friends and what happens when it’s your turn.',
    date: '2026-12-25',
    cover: '/landing/blog-line.webp',
    alt: 'The whole coaster among the clouds, with a train climbing the hill.',
    body: (
      <>
        <p>We’d rather explain the rules than let you guess. There are only a few.</p>
        <h2>First come, unless you bring friends</h2>
        <p>
          Everyone starts in the order they joined. Your ticket has a link of your own. When a
          friend joins through it and confirms their email, you move ahead of everyone who brought
          fewer friends. If two people brought the same number, whoever joined first goes first.
        </p>
        <p>
          A friend counts once. A second address that ends up in the same inbox doesn’t, and neither
          does inviting yourself. If a friend leaves the waitlist, you lose that step again.
        </p>
        <h2>It’s all live</h2>
        <p>
          Leave your ticket open and watch it. The count goes up as people join, and your place
          changes on the spot when a friend uses your link.
        </p>
        <h2>When it’s your turn</h2>
        <p>
          We let people in from the front. If your ticket is open, it changes in front of you. We
          also send one email. Then you enter with the address you joined with.
        </p>
        <p>
          We won’t promise you a date, because we don’t know it yet. When we open to everyone, we’ll
          email the people still in line.
        </p>
      </>
    ),
  },
  {
    slug: 'every-cookie',
    title: 'Every cookie on this site, explained',
    intro: 'There are so few that they all fit in one short post.',
    date: '2026-12-25',
    cover: '/landing/blog-night.webp',
    alt: 'The coaster at night with glowing rings and lights along the rails.',
    body: (
      <>
        <p>
          Cookie notices often hide a long list of companies. Ours doesn’t, because there isn’t one.
          Here is everything we keep in your browser.
        </p>
        <h2>The ones we need</h2>
        <p>
          One keeps you signed in to the waitlist, so your ticket is still here when you come back.
          One keeps you signed in to your account once you have access. One remembers what you
          answered in the cookie notice, so we don’t ask every time.
        </p>
        <h2>The one you can refuse</h2>
        <p>
          One remembers whether you like the site light or dark. Say no and we don’t store it.
          Change your mind later and we delete it.
        </p>
        <h2>The ones we don’t have</h2>
        <p>
          No ads, no trackers and nothing that follows you to other sites. If that ever changes, the{' '}
          <Link to="/cookies">Cookie Policy</Link> changes first and we ask again.
        </p>
      </>
    ),
  },
];
const written = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));

export function BlogPage() {
  return (
    <WaitlistFrame title="Blog" intro="Something to read while you wait.">
      <ul className="posts">
        {posts.map((post, index) => (
          <li key={post.slug}>
            <img
              src={post.cover}
              width="1200"
              height="675"
              alt=""
              loading={index ? 'lazy' : 'eager'}
            />
            <div>
              <h2>
                <Link to={'/blog/' + post.slug}>{post.title}</Link>
              </h2>
              <p>{post.intro}</p>
              <time dateTime={post.date}>{written(post.date)}</time>
            </div>
          </li>
        ))}
      </ul>
    </WaitlistFrame>
  );
}

export function PostPage({ post }: { post: Post }) {
  const next = posts[(posts.indexOf(post) + 1) % posts.length];
  return (
    <WaitlistFrame title={post.title} intro={post.intro}>
      <article className="post">
        <img src={post.cover} width="1200" height="675" alt={post.alt} />
        <time dateTime={post.date}>{written(post.date)}</time>
        {post.body}
        <Link className="btn btn-secondary" to={'/blog/' + next.slug}>
          Next: {next.title} <ArrowRight size={17} aria-hidden />
        </Link>
      </article>
    </WaitlistFrame>
  );
}
