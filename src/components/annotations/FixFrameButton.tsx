import { memo } from "react";
import { LockOpen } from "lucide-react";

export interface FixFrameButtonProps {
  onLock: () => void;
  position?: "top-left" | "top-right" | "bottom-right";
}

export const FixFrameButton = memo(function FixFrameButton({
  onLock,
  position = "top-left",
}: FixFrameButtonProps) {
  return (
    <button
      className={`fix-frame-btn fix-frame-${position}`}
      title="Fix frame (lock position and size)"
      onClick={(e) => {
        e.stopPropagation();
        onLock();
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <LockOpen size={12} />
      <span>Fix frame</span>
    </button>
  );
});
