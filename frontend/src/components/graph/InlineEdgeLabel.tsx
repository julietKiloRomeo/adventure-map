import React from "react";

type InlineEdgeLabelProps = {
  position: { left: number; top: number } | null;
  visible: boolean;
  value: string;
  inputRef: React.RefObject<HTMLInputElement>;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
};

export function InlineEdgeLabel({
  position,
  visible,
  value,
  inputRef,
  onChange,
  onSubmit,
  onCancel,
}: InlineEdgeLabelProps) {
  if (!visible || !position) return null;
  return (
    <div className="absolute z-10" style={{ left: position.left, top: position.top }}>
      <input
        ref={inputRef}
        className="rounded bg-slate-800 border border-slate-600 px-2 py-1 text-slate-100 shadow w-40"
        placeholder="Edge label…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit();
          if (e.key === "Escape") onCancel();
        }}
        onBlur={onSubmit}
        data-testid="inline-edge-label-input"
      />
    </div>
  );
}
