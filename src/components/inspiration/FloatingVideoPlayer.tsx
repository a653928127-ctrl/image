import {
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X
} from "lucide-react";
import { cloneElement, useEffect, useRef, useState, type ReactElement } from "react";
import { useFloatingVideoWindow } from "@/components/inspiration/useFloatingVideoWindow";
import type { InspirationAsset } from "@/features/inspiration/types";
import { cn } from "@/lib/utils/cn";

type FloatingVideoPlayerProps = {
  asset: InspirationAsset;
  trigger?: ReactElement<{ onClick?: () => void }>;
  children?: (open: () => void) => React.ReactNode;
};

export function FloatingVideoPlayer({
  asset,
  trigger,
  children
}: FloatingVideoPlayerProps) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { rect, resetRect, startDrag, startResize } = useFloatingVideoWindow();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    video.volume = volume;
    video.muted = muted;
  }, [muted, volume]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    if (video.paused) {
      void video.play();
      setPlaying(true);
      return;
    }

    video.pause();
    setPlaying(false);
  }

  function handleProgressChange(value: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) {
      return;
    }

    video.currentTime = value * video.duration;
    setProgress(value);
  }

  return (
    <>
      {trigger
        ? cloneElement(trigger, {
            onClick: () => setOpen(true)
          })
        : null}
      {children?.(() => setOpen(true))}
      {open ? (
        <div
          className="fixed z-[70] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-white shadow-[0_24px_80px_rgba(15,23,42,0.38)]"
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height
          }}
        >
          <div
            className="flex h-10 cursor-move items-center justify-between gap-3 bg-zinc-950/95 px-3"
            onPointerDown={startDrag}
          >
            <div className="min-w-0 truncate text-sm font-medium">{asset.title}</div>
            <div className="flex shrink-0 items-center gap-1">
              <WindowButton label="恢复默认大小" onClick={resetRect}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </WindowButton>
              <WindowButton label="放大提示" onClick={resetRect}>
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              </WindowButton>
              <WindowButton label="关闭视频小窗" onClick={() => setOpen(false)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </WindowButton>
            </div>
          </div>
          <video
            ref={videoRef}
            src={asset.imageUrl}
            className="h-[calc(100%-86px)] w-full bg-black object-contain"
            playsInline
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              setProgress(video.duration ? video.currentTime / video.duration : 0);
            }}
          />
          <div className="flex h-[46px] items-center gap-3 bg-zinc-950 px-3">
            <WindowButton label={playing ? "暂停" : "播放"} onClick={togglePlayback}>
              {playing ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
            </WindowButton>
            <input
              type="range"
              min={0}
              max={1}
              step={0.001}
              value={progress}
              className="h-1 min-w-0 flex-1 accent-white"
              aria-label="视频播放进度"
              onChange={(event) => handleProgressChange(Number(event.target.value))}
            />
            <WindowButton label={muted ? "取消静音" : "静音"} onClick={() => setMuted((value) => !value)}>
              {muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </WindowButton>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              className="h-1 w-20 accent-white"
              aria-label="视频音量"
              onChange={(event) => setVolume(Number(event.target.value))}
            />
          </div>
          <div
            className={cn(
              "absolute bottom-1 right-1 h-5 w-5 cursor-nwse-resize",
              "after:absolute after:bottom-1 after:right-1 after:h-3 after:w-3 after:border-b after:border-r after:border-white/70"
            )}
            onPointerDown={startResize}
            aria-label="调整视频小窗大小"
            role="separator"
          />
        </div>
      ) : null}
    </>
  );
}

type WindowButtonProps = {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
};

function WindowButton({ label, children, onClick }: WindowButtonProps) {
  return (
    <button
      type="button"
      className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
