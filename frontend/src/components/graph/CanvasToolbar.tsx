import React from "react";

type CanvasToolbarProps = {
  addArmed: boolean;
  isDetailTier: boolean;
  showDelete: boolean;
  addPrompt: string | null;
  onAddClick: () => void;
  onSearchButtonClick: () => void;
  onDeleteClick: () => void;
  searchOpen: boolean;
  searchQuery: string;
  onSearchInputChange: (value: string) => void;
  onSearchInputKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  searchInputRef: React.RefObject<HTMLInputElement>;
};

export function CanvasToolbar({
  addArmed,
  isDetailTier,
  showDelete,
  addPrompt,
  onAddClick,
  onSearchButtonClick,
  onDeleteClick,
  searchOpen,
  searchQuery,
  onSearchInputChange,
  onSearchInputKeyDown,
  searchInputRef,
}: CanvasToolbarProps) {
  return (
    <>
      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2">
        <button
          className={`w-12 h-12 rounded-md flex items-center justify-center ${addArmed ? "bg-emerald-600" : "bg-sky-700"} hover:bg-sky-600 shadow ${!isDetailTier ? "opacity-50 cursor-not-allowed" : ""}`}
          title="Tap to place node (and link from selection)"
          disabled={!isDetailTier}
          onClick={onAddClick}
        >
          <svg viewBox="0 0 100 100" className="w-9 h-9" aria-hidden="true">
            <rect x="15" y="40" width="70" height="20" rx="4" ry="4" fill="#0f172a" />
            <rect x="40" y="15" width="20" height="70" rx="4" ry="4" fill="#0f172a" />
          </svg>
        </button>
        <button
          className="w-12 h-12 rounded-md flex items-center justify-center bg-indigo-700 hover:bg-indigo-600 shadow"
          title="Search"
          onClick={onSearchButtonClick}
        >
          <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#0f172a" aria-hidden="true">
            <path d="M10 4a6 6 0 104.24 10.24l3.83 3.83 1.41-1.41-3.83-3.83A6 6 0 0010 4zm0 2a4 4 0 110 8 4 4 0 010-8z" />
          </svg>
        </button>
        {showDelete && (
          <button
            className="w-12 h-12 rounded-md flex items-center justify-center bg-rose-700 hover:bg-rose-600 shadow"
            title="Delete selected"
            onClick={onDeleteClick}
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#0f172a" aria-hidden="true">
              <path d="M9 3h6l1 2h4v2H4V5h4l1-2zm-1 6h2v9H8V9zm6 0h2v9h-2V9z" />
            </svg>
          </button>
        )}
        {addPrompt && (
          <div className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-sm">
            {addPrompt}
          </div>
        )}
      </div>
      {searchOpen && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10">
          <input
            ref={searchInputRef}
            className="rounded bg-slate-800 border border-slate-600 px-3 py-1.5 text-slate-100 shadow"
            placeholder="Search pages, titles, labels…"
            value={searchQuery}
            onChange={(e) => onSearchInputChange(e.target.value)}
            onKeyDown={onSearchInputKeyDown}
          />
        </div>
      )}
    </>
  );
}
