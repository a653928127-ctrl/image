type CreateMarkerTargetCropDataUrlOptions = {
  imageUrl: string;
  relativePoint: { x: number; y: number };
  maxSize?: number;
};

type MarkerRecognitionCropSpec = {
  scale: number;
  minSize: number;
  maxSize: number;
};

const MARKER_RECOGNITION_CROPS: MarkerRecognitionCropSpec[] = [
  { scale: 0.22, minSize: 180, maxSize: 420 },
  { scale: 0.42, minSize: 300, maxSize: 640 },
  { scale: 0.72, minSize: 480, maxSize: 900 }
];

export async function createMarkerTargetRecognitionImageDataUrls({
  imageUrl,
  relativePoint
}: CreateMarkerTargetCropDataUrlOptions) {
  const image = await loadImage(imageUrl);
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error("MARKER_TARGET_IMAGE_INVALID");
  }

  const centerX = clamp(relativePoint.x, 0, 1) * naturalWidth;
  const centerY = clamp(relativePoint.y, 0, 1) * naturalHeight;
  const shortestSide = Math.min(naturalWidth, naturalHeight);

  return MARKER_RECOGNITION_CROPS.map((spec) =>
    createMarkedCropDataUrl({
      image,
      naturalWidth,
      naturalHeight,
      centerX,
      centerY,
      cropSize: clamp(
        Math.round(shortestSide * spec.scale),
        spec.minSize,
        spec.maxSize
      )
    })
  );
}

export async function createMarkerTargetCropDataUrl(
  options: CreateMarkerTargetCropDataUrlOptions
) {
  const imageDataUrls = await createMarkerTargetRecognitionImageDataUrls(options);
  return imageDataUrls[1] ?? imageDataUrls[0] ?? "";
}

function createMarkedCropDataUrl({
  image,
  naturalWidth,
  naturalHeight,
  centerX,
  centerY,
  cropSize
}: {
  image: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
  centerX: number;
  centerY: number;
  cropSize: number;
}) {
  const cropWidth = Math.min(cropSize, naturalWidth);
  const cropHeight = Math.min(cropSize, naturalHeight);
  const cropX = clamp(centerX - cropWidth / 2, 0, naturalWidth - cropWidth);
  const cropY = clamp(centerY - cropHeight / 2, 0, naturalHeight - cropHeight);
  const outputScale = Math.min(1, 720 / Math.max(cropWidth, cropHeight));

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(cropWidth * outputScale));
  canvas.height = Math.max(1, Math.round(cropHeight * outputScale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("MARKER_TARGET_CANVAS_UNAVAILABLE");
  }

  context.drawImage(
    image,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    canvas.width,
    canvas.height
  );

  drawTargetMarker(
    context,
    (centerX - cropX) * outputScale,
    (centerY - cropY) * outputScale,
    Math.min(canvas.width, canvas.height)
  );

  return canvas.toDataURL("image/jpeg", 0.86);
}

function drawTargetMarker(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  canvasSize: number
) {
  const radius = clamp(canvasSize * 0.055, 16, 42);
  const gap = radius * 0.34;
  const arm = radius * 0.92;

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.shadowColor = "rgba(0, 0, 0, 0.34)";
  context.shadowBlur = 8;
  context.strokeStyle = "rgba(255, 255, 255, 0.96)";
  context.lineWidth = 10;
  drawMarkerPath(context, x, y, radius, gap, arm);
  context.stroke();

  context.shadowBlur = 0;
  context.strokeStyle = "#ff3b30";
  context.lineWidth = 5;
  drawMarkerPath(context, x, y, radius, gap, arm);
  context.stroke();

  context.fillStyle = "#ff3b30";
  context.beginPath();
  context.arc(x, y, 3.5, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawMarkerPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  gap: number,
  arm: number
) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.moveTo(x - radius - arm, y);
  context.lineTo(x - radius - gap, y);
  context.moveTo(x + radius + gap, y);
  context.lineTo(x + radius + arm, y);
  context.moveTo(x, y - radius - arm);
  context.lineTo(x, y - radius - gap);
  context.moveTo(x, y + radius + gap);
  context.lineTo(x, y + radius + arm);
}

function loadImage(imageUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("MARKER_TARGET_IMAGE_LOAD_FAILED"));
    image.src = imageUrl;
  });
}

function clamp(value: number, min: number, max: number) {
  if (max < min) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}
