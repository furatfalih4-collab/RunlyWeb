import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, Monitor } from 'lucide-react';
import { Mark } from '../components';

export function Wordmark() {
  return (
    <span className="release-wordmark">
      <Mark />
      Runly
    </span>
  );
}

export const isDesktop = document.documentElement.hasAttribute('data-desktop');
const archive = '/downloads/RunlySetup.exe';
export function DownloadDialog() {
  const [bytes, setBytes] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch(archive, { method: 'HEAD', signal: controller.signal, cache: 'no-store' })
      .then((response) =>
        setBytes(
          response.ok && response.headers.get('content-disposition')?.includes('RunlySetup.exe')
            ? Number(response.headers.get('content-length'))
            : 0,
        ),
      )
      .catch(() => {
        if (!controller.signal.aborted) setBytes(0);
      });
    return () => controller.abort();
  }, []);
  return (
    <div className="release-dialog">
      <div>
        <Monitor />
        <strong>Windows 10 or 11</strong>
        <span>x64</span>
      </div>
      <p>
        Open <strong>RunlySetup.exe</strong> and follow the setup wizard. You can add a desktop
        shortcut during installation.
      </p>
      <p>
        This unsigned preview uses Microsoft WebView2. Your local projects stay on this PC. AI tools
        require a connected provider.
      </p>
      {bytes === undefined ? (
        <p role="status">Checking the download…</p>
      ) : bytes > 0 ? (
        <a href={archive} download>
          <ArrowDownToLine />
          Download installer <small>{(bytes / 1048576).toFixed(1)} MB</small>
        </a>
      ) : (
        <p role="alert">
          The Windows download is unavailable on this server. <Link to="/help">Get help</Link>
        </p>
      )}
    </div>
  );
}

export function Announcement({ download }: { download: () => void }) {
  const demo = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = demo.current!;
    const resume = () => {
      if (!document.hidden && video.paused && !video.error) void video.play().catch(() => {});
    };
    video.muted = true;
    resume();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    video.addEventListener('pause', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
      video.removeEventListener('pause', resume);
    };
  }, []);
  return (
    <article className="release-article">
      <header>
        <div className="release-meta">
          <strong>RUNLY</strong>
          <span>Product news</span>
          <span>1 min read</span>
        </div>
        <h1>Introducing Runly for Windows</h1>
        <p>
          Build an app, preview a change, and cut a launch video from the same desktop workspace.
        </p>
        <div className="release-buttons">
          <button onClick={download}>{isDesktop ? 'Open workspace' : 'Get Runly'}</button>
          <Link to="/updates">Read changelog</Link>
        </div>
      </header>
      <div className="release-film">
        <video
          ref={demo}
          muted
          autoPlay
          loop
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          tabIndex={-1}
          aria-label="Runly opens a portfolio template, edits its headline and expands the updated preview"
          width="1440"
          height="810"
          src="/release/workspace.mp4"
          poster="/release/workspace.jpg"
        />
      </div>
      <section>
        <h2>A workspace on your PC</h2>
        <p>
          Start with a brief in chat. Open the preview beside it, point to the element you want to
          change, and leave a comment. When you’re happy with the result, export the source files.
        </p>
        <h2>From the first build to the final cut</h2>
        <p>
          Open the video editor from the sidebar. Add footage to your library, arrange clips on the
          timeline, then adjust titles and audio before exporting your video.
        </p>
        <h2>How the preview works</h2>
        <p>
          Use Link account in Runly to open your account projects and use your subscription.
          Local drafts remain on this PC. AI requests and connected services need configured providers.
        </p>
        <button onClick={download}>
          {isDesktop ? 'Open workspace' : 'Download Runly for Windows'}
        </button>
      </section>
    </article>
  );
}
