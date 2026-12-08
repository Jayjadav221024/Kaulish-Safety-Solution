import { Component } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

const RELOAD_FLAG = 'kualish_chunk_reload';

/** True when the error means "this page's JS file is gone" — happens after a new deploy. */
export const isChunkError = (err) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS|text\/html.*MIME/i.test(
    String(err?.message || err)
  );

/** Reload the page once to pick up the new deploy. Returns false if we already tried. */
export function reloadForNewVersion() {
  if (sessionStorage.getItem(RELOAD_FLAG)) return false;
  sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  window.location.reload();
  return true;
}
export const clearReloadFlag = () => sessionStorage.removeItem(RELOAD_FLAG);

/** Catches render errors so the app never turns into a blank white screen. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error(error);
    if (isChunkError(error)) reloadForNewVersion();
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const updated = isChunkError(error);
    return (
      <div className="card mx-auto my-10 max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <TriangleAlert className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-ink">{updated ? 'A new version is available' : 'Something went wrong on this page'}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {updated ? 'Reload to get the latest version of the app.' : 'Try reloading. If it keeps happening, send this message to your developer:'}
        </p>
        {!updated && (
          <pre className="mt-3 max-h-28 overflow-auto rounded-lg bg-slate-50 px-3 py-2 text-left font-mono text-[11px] whitespace-pre-wrap text-slate-600">
            {String(error?.message || error)}
          </pre>
        )}
        <button
          onClick={() => {
            clearReloadFlag();
            window.location.reload();
          }}
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800"
        >
          <RefreshCw className="h-4 w-4" /> Reload
        </button>
      </div>
    );
  }
}
