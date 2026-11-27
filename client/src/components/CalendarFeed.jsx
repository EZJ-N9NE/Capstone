import { useState } from 'react';
import { getCalendarFeed, resetCalendarFeed } from '../api/client.js';

// Lets a signed-in user subscribe to their saved events from a calendar app.
// The feed URL contains a secret token, so it can be reset if it's ever shared.
export default function CalendarFeed() {
  const [open, setOpen] = useState(false);
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load(fetcher) {
    setBusy(true);
    setError(null);
    try {
      const { data } = await fetcher();
      setFeed(new URL(data.path, window.location.origin).toString());
      setCopied(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !feed) load(getCalendarFeed);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(feed);
      setCopied(true);
    } catch {
      setError('Could not copy. Select the link and copy it manually.');
    }
  }

  const webcal = feed?.replace(/^https?:/, 'webcal:');
  const google = webcal && `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(feed || '');

  return (
    <div className="calendar-feed">
      <button type="button" className="secondary" onClick={toggle} aria-expanded={open}>
        {open ? 'Hide calendar subscription' : 'Subscribe in your calendar'}
      </button>
      {open && (
        <div className="calendar-feed-body">
          <p className="hint">
            Your saved events show up in your calendar automatically and stay in sync as you save more.
          </p>
          {error && <p className="status error">{error}</p>}
          {busy && !feed && <p className="hint">Loading...</p>}
          {feed && (
            <>
              <div className="feed-url">
                <input readOnly value={feed} aria-label="Calendar feed URL" onFocus={(e) => e.target.select()} />
                <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
              </div>
              <div className="add-to-calendar">
                <a href={google} target="_blank" rel="noreferrer">Add to Google Calendar</a>
                <a href={webcal}>Open in Apple / Outlook</a>
              </div>
              {isLocal && (
                <p className="hint">
                  Google Calendar can only subscribe to public URLs, so use the deployed site for that.
                </p>
              )}
              <p className="hint">
                Anyone with this link can see your saved events.{' '}
                <button type="button" className="link" disabled={busy} onClick={() => load(resetCalendarFeed)}>
                  Reset link
                </button>
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
