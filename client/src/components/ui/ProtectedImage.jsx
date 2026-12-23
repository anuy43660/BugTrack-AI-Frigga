import { useEffect, useState } from 'react';
import { ImageOff, Maximize2 } from 'lucide-react';
import { bugsApi } from '../../api/endpoints';

export function ProtectedImage({ bugId, screenshot, onPreview }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = null;

    bugsApi
      .fetchScreenshotBlob(bugId, screenshot._id)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bugId, screenshot._id]);

  if (failed) {
    return (
      <div className="flex h-36 flex-col items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-500">
        <ImageOff className="mb-1 h-4 w-4" />
        <span>Failed to load</span>
      </div>
    );
  }

  if (!url) {
    return <div className="h-36 animate-pulse rounded-md border border-slate-200 bg-slate-100" />;
  }

  return (
    <button
      type="button"
      onClick={() => onPreview && onPreview({ url, name: screenshot.originalName })}
      className="group relative block overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-left"
    >
      <img
        src={url}
        alt={screenshot.originalName}
        className="h-36 w-full object-cover transition-transform duration-150 group-hover:scale-[1.02]"
      />
      <div className="flex items-center justify-between border-t border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600">
        <span className="truncate">{screenshot.originalName}</span>
        <Maximize2 className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-slate-700" />
      </div>
    </button>
  );
}
