const VIDEO_POSTER_TIMEOUT_MS = 3000;

export async function createVideoPosterFromUrl(
  videoUrl: string,
  seekTimeSeconds = 0.1
): Promise<string | null> {
  if (!videoUrl) {
    return null;
  }

  return new Promise((resolve) => {
    const video = document.createElement("video");
    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
    };
    let settled = false;
    const settle = (value: string | null) => {
      if (settled) {
        return;
      }

      settled = true;
      window.clearTimeout(timeoutId);
      cleanup();
      resolve(value);
    };
    const timeoutId = window.setTimeout(() => settle(null), VIDEO_POSTER_TIMEOUT_MS);

    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = videoUrl;

    video.addEventListener("error", () => settle(null), { once: true });
    video.addEventListener(
      "loadedmetadata",
      () => {
        const duration = Number.isFinite(video.duration) ? video.duration : 0;
        video.currentTime = Math.min(seekTimeSeconds, Math.max(0, duration - 0.05));
      },
      { once: true }
    );
    video.addEventListener(
      "seeked",
      () => {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (width <= 0 || height <= 0) {
          settle(null);
          return;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) {
          settle(null);
          return;
        }

        context.drawImage(video, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            settle(blob ? URL.createObjectURL(blob) : null);
          },
          "image/jpeg",
          0.82
        );
      },
      { once: true }
    );
  });
}
