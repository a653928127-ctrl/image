import type { CSSProperties, SVGProps } from "react";
import image2WordmarkUrl from "@/assets/figma/image2-wordmark.svg";

export type FigmaIconProps = SVGProps<SVGSVGElement>;

type FigmaImage2LogoProps = {
  variant?: "sidebar" | "home";
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
};

const image2WordmarkMaskStyle: CSSProperties = {
  WebkitMaskImage: `url(${image2WordmarkUrl})`,
  maskImage: `url(${image2WordmarkUrl})`,
  WebkitMaskRepeat: "no-repeat",
  maskRepeat: "no-repeat",
  WebkitMaskSize: "65.03px 26.75px",
  maskSize: "65.03px 26.75px"
};

function joinClasses(...classes: Array<string | false | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function FigmaBrandMarkIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}>
      <circle cx="16" cy="16" r="16" fill="currentColor" />
      <path
        d="M27.33 12.85c-1.75 3.61-4.74 6.86-6.3 8.02-4.15 3.09-8.96 4-10.85 4.07l-1.23-2.28c3.35-.08 6.32-.56 10.21-3.23 3.31-2.27 5.38-6.1 6.1-7.93l2.07 1.35ZM11.7 8.39c.2 1.27.63 4.38.76 6.58l-2.23.2c-.06-1.37-.27-4.61-.68-6.62l2.15-.16ZM18.24 8.75c.26 2.61.4 5.26.44 6.26l-2.15.16c-.04-2.33-.31-5.17-.44-6.3l2.15-.12Z"
        fill="white"
      />
    </svg>
  );
}

export function FigmaImage2AssistantAvatarIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="12" fill="#1E1E1E" />
      <path
        d="M20.5 9.64c-1.31 2.71-3.56 5.14-4.72 6.01-3.11 2.31-6.72 3-8.14 3.05l-.92-1.71c2.51-.06 4.74-.42 7.66-2.42 2.48-1.7 4.04-4.58 4.58-5.95l1.54 1.02ZM8.78 6.3c.15.95.47 3.28.57 4.93l-1.67.15c-.04-1.03-.2-3.46-.5-4.96l1.6-.12ZM13.67 6.58c.2 1.95.3 3.93.33 4.69l-1.61.12c-.03-1.75-.23-3.88-.33-4.73l1.61-.08Z"
        fill="white"
      />
    </svg>
  );
}

export function FigmaHomeBrandMarkIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}>
      <circle cx="16" cy="16" r="16" fill="#BCFE3D" />
      <path
        d="M25.6 12.02c-1.47 3.05-3.99 5.79-5.3 6.77-3.5 2.61-7.55 3.37-9.14 3.43l-1.04-1.92c2.82-.07 5.32-.47 8.6-2.72 2.79-1.91 4.53-5.15 5.14-6.69l1.74 1.13ZM12.43 8.26c.17 1.07.53 3.69.64 5.55l-1.88.17c-.05-1.15-.23-3.89-.57-5.58l1.81-.14ZM17.94 8.57c.22 2.2.33 4.43.37 5.28l-1.81.13c-.03-1.97-.26-4.36-.37-5.31l1.81-.1Z"
        fill="#1A1A1A"
      />
    </svg>
  );
}

export function FigmaImage2Logo({
  variant = "sidebar",
  className,
  markClassName,
  wordmarkClassName
}: FigmaImage2LogoProps) {
  const isHomeVariant = variant === "home";

  return (
    <span
      className={joinClasses(
        "inline-flex h-8 w-[107px] shrink-0 items-center gap-[9.7px]",
        className
      )}
      aria-hidden="true"
    >
      {isHomeVariant ? (
        <FigmaHomeBrandMarkIcon
          className={joinClasses("h-8 w-8 shrink-0", markClassName)}
        />
      ) : (
        <FigmaBrandMarkIcon
          className={joinClasses("h-8 w-8 shrink-0 text-[#1e1e1e]", markClassName)}
        />
      )}
      <span
        className={joinClasses(
          "relative block h-[26.75px] w-[65.03px] shrink-0 overflow-hidden",
          wordmarkClassName
        )}
      >
        <img
          src={image2WordmarkUrl}
          alt=""
          className="block h-[26.75px] w-[65.03px] select-none"
          draggable={false}
        />
        {isHomeVariant ? (
          <span
            className="absolute left-0 top-0 block h-[7px] w-[7px] bg-[#bcfe3d]"
            style={image2WordmarkMaskStyle}
          />
        ) : null}
      </span>
    </span>
  );
}

export function FigmaSidebarCollapseIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 15 15" fill="none" aria-hidden="true" {...props}>
      <rect
        x="0.5"
        y="0.5"
        width="14"
        height="14"
        rx="4"
        stroke="currentColor"
      />
      <path
        d="M5.17.5v14"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaNewProjectIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M17 4.81a2 2 0 0 0-2-2H3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1.6v1.35c0 .3.31.5.58.36l3-1.5c.28-.14.58-.21.89-.21H15a2 2 0 0 0 2-2v-8Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 11V6M6.5 8.5h5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaFolderIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M1.88 3c0-.41.33-.75.75-.75h4.5L9 4.5h6.38c.41 0 .75.34.75.75V15c0 .41-.34.75-.75.75H2.63a.75.75 0 0 1-.75-.75V3Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M16.13 8.25H1.88"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaLayersIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M1.5 4.47 9 7.13l7.5-2.66L9 1.88 1.5 4.47ZM1.5 7.5 9 10.13l7.5-2.63M1.5 10.5 9 13.13l7.5-2.63M1.5 13.5 9 16.13l7.5-2.63"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaTemplateIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M6.75 2.25H3a.75.75 0 0 0-.75.75v3.75c0 .41.34.75.75.75h3.75c.41 0 .75-.34.75-.75V3a.75.75 0 0 0-.75-.75ZM6.75 10.5H3a.75.75 0 0 0-.75.75V15c0 .41.34.75.75.75h3.75c.41 0 .75-.34.75-.75v-3.75a.75.75 0 0 0-.75-.75ZM13.13 7.5a2.63 2.63 0 1 0 0-5.25 2.63 2.63 0 0 0 0 5.25ZM15 10.5h-3.75a.75.75 0 0 0-.75.75V15c0 .41.34.75.75.75H15c.41 0 .75-.34.75-.75v-3.75a.75.75 0 0 0-.75-.75Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaInspirationIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M15 7.5a6 6 0 0 1-3.84 5.6H6.84A6 6 0 1 1 15 7.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m11.16 13.1-.26 3.06a.38.38 0 0 1-.37.34H7.47a.38.38 0 0 1-.37-.34l-.26-3.06M6.75 6.38v2.25L9 7.5l2.25 1.13V6.38"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaTrashIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M4 4v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V3.92M7.5 7.94v4M10.5 7.94v4M2 4h14M6 3.75 7.23 1.5h3.56L12 3.75H6Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaMoreIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8 8.67A.67.67 0 1 0 8 7.33a.67.67 0 0 0 0 1.34ZM12.67 8.67a.67.67 0 1 0 0-1.34.67.67 0 0 0 0 1.34ZM3.33 8.67a.67.67 0 1 0 0-1.34.67.67 0 0 0 0 1.34Z"
        stroke="currentColor"
        strokeWidth="1.33"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaAccountIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 20a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"
        fill="#ECECEC"
      />
      <path
        d="M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM10 10.62c3.31 0 6 1.88 6 4.2 0 .2-.02.39-.06.57-.07.4-.45.64-.85.64H4.91c-.4 0-.78-.24-.85-.64a2.98 2.98 0 0 1-.06-.57c0-2.32 2.69-4.2 6-4.2Z"
        fill="#9A9A9A"
      />
    </svg>
  );
}

export function FigmaAccountActionIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2.25 6.75V3.375C2.25 2.75368 2.75368 2.25 3.375 2.25H14.625C15.2463 2.25 15.75 2.75368 15.75 3.375V6.75"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.875 9.75L12.375 4.875"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.75 7.875L11.25 9.375"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.625 6L13.125 7.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2.25 11.25V14.625C2.25 15.2463 2.75368 15.75 3.375 15.75H14.625C15.2463 15.75 15.75 15.2463 15.75 14.625V11.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.75 13.125C7.78553 13.125 8.625 12.2855 8.625 11.25C8.625 10.2145 7.78553 9.375 6.75 9.375C5.71447 9.375 4.875 10.2145 4.875 11.25C4.875 12.2855 5.71447 13.125 6.75 13.125Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaBackArrowIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 9 9" fill="none" aria-hidden="true" {...props}>
      <path
        d="M4.5 8.5.5 4.5l4-4M8.5 4.5h-8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaHistoryIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M1.94 2.24v2.43h2.42"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M1.33 8a6.67 6.67 0 1 0 .9-3.33"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 4v4l2.83 2.83"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaCheckIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="m3 8.2 3.1 3.1L13 4.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaXIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="m4 4 8 8M12 4l-8 8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaCursorIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9.37 8.5c.13-.01.26.02.39.07l13.17 5.35c.18.07.33.2.43.36.1.17.15.36.14.55-.01.19-.09.37-.21.52-.12.15-.29.25-.47.3l-5.05 1.3c-.2.05-.38.15-.52.3-.15.14-.25.32-.3.52l-1.3 5.05c-.05.18-.16.35-.3.47-.15.12-.33.2-.52.21-.19.01-.38-.04-.55-.14a.95.95 0 0 1-.36-.43L8.57 9.76c-.07-.16-.09-.35-.05-.52.03-.18.12-.35.25-.48.13-.13.3-.21.47-.25l.13-.01Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaMarkerIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9.78 8.5h12.44c.71 0 1.28.57 1.28 1.28v12.44c0 .71-.57 1.28-1.28 1.28H9.78c-.71 0-1.28-.57-1.28-1.28V9.78c0-.71.57-1.28 1.28-1.28Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaToolbarMarkerIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8 .5A7.5 7.5 0 0 1 15.5 8 7.5 7.5 0 0 1 8 15.5H2.4a1.9 1.9 0 0 1-1.9-1.9V8A7.5 7.5 0 0 1 8 .5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaToolbarHandIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M6.4 8.4V4.7a1.18 1.18 0 0 1 2.35 0v3.05-4.9a1.18 1.18 0 0 1 2.35 0v5.02-3.58a1.18 1.18 0 0 1 2.35 0v4.23-1.42a1.18 1.18 0 1 1 2.35 0v3.7c0 3.05-1.98 5.08-5.05 5.08H9.4c-1.95 0-3.25-.78-4.23-2.07L2.8 10.7a1.2 1.2 0 0 1 .25-1.72 1.28 1.28 0 0 1 1.76.23L6.4 11V8.4Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaToolbarFrameIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3.25 2.5h11.5c.42 0 .75.34.75.75v11.5c0 .41-.33.75-.75.75H3.25a.75.75 0 0 1-.75-.75V3.25c0-.41.34-.75.75-.75Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M6 2.5v13M12 2.5v13M2.5 6h13M2.5 12h13"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaToolbarShapeIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <rect
        x="0.5"
        y="0.5"
        width="15"
        height="15"
        stroke="currentColor"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaMagicBrushIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M14.25 1.5a2.25 2.25 0 0 1 1.59 3.84L5.95 15.23c-.26.26-.57.44-.92.54l-2.36.7a.94.94 0 0 1-.9-.24.94.94 0 0 1-.23-.9l.69-2.36c.1-.35.29-.66.54-.92l9.89-9.9c.42-.42.99-.65 1.59-.65ZM13.5 7.5l-2.75-2.88"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.12 1.01a.4.4 0 0 1 .75 0l.51 1.37c.04.11.13.2.24.24l1.37.5a.4.4 0 0 1 0 .76l-1.37.5a.42.42 0 0 0-.24.24l-.5 1.37a.4.4 0 0 1-.76 0l-.5-1.37a.42.42 0 0 0-.24-.24l-1.37-.5a.4.4 0 0 1 0-.76l1.37-.5a.42.42 0 0 0 .24-.24l.5-1.37ZM14.62 13.01a.4.4 0 0 1 .76 0l.37 1c.04.12.13.2.24.25l1 .37a.4.4 0 0 1 0 .75l-1 .37a.42.42 0 0 0-.24.24l-.37 1a.4.4 0 0 1-.76 0l-.37-1a.42.42 0 0 0-.24-.24l-1-.37a.4.4 0 0 1 0-.75l1-.37a.42.42 0 0 0 .24-.24l.37-1Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function FigmaToolbarBrushIcon(props: FigmaIconProps) {
  return <FigmaMagicBrushIcon {...props} />;
}

export function FigmaTextIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 15 15" fill="none" aria-hidden="true" {...props}>
      <path
        d="M.5 3.5v-3h14v3M4.5 14.5h6M7.5.5v14"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaToolbarTextIcon(props: FigmaIconProps) {
  return <FigmaTextIcon {...props} />;
}

export function FigmaImageAddIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="m1.5 13.5 4.76-4.05a.75.75 0 0 1 .99-.02L12 13.5M10.5 11.63l1.79-1.8a.75.75 0 0 1 .98-.06l3.23 2.73M13.88 5.75v-4.5M12 3.13l1.88-1.88 1.87 1.88"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M1 15.4V2.6C1 1.72 1.72 1 2.6 1H9a.53.53 0 0 1 0 1.07H2.6a.53.53 0 0 0-.53.53v12.8c0 .29.24.53.53.53h12.8c.29 0 .53-.24.53-.53V9A.53.53 0 0 1 17 9v6.4c0 .88-.72 1.6-1.6 1.6H2.6A1.6 1.6 0 0 1 1 15.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function FigmaToolbarImageIcon(props: FigmaIconProps) {
  return <FigmaImageAddIcon {...props} />;
}

export function FigmaComposerImageIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2 13.0002L6.25991 9.44925C6.53959 9.19286 6.96671 9.18574 7.25479 9.43267L12 13.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 11.625L12.2901 9.83494C12.5539 9.57105 12.9718 9.54135 13.2704 9.7653L16.5 12.5001"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.875 5.75V1.25"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 3.125L13.875 1.25L15.75 3.125"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M1 12.7647V5.23529C1 2.89621 2.89621 1 5.23529 1H9C9.2599 1 9.47059 1.21069 9.47059 1.47059C9.47059 1.73049 9.2599 1.94118 9 1.94118H5.23529C3.416 1.94118 1.94118 3.416 1.94118 5.23529V12.7647C1.94118 14.584 3.416 16.0588 5.23529 16.0588H12.7647C14.584 16.0588 16.0588 14.584 16.0588 12.7647V9C16.0588 8.7401 16.2695 8.52941 16.5294 8.52941C16.7893 8.52941 17 8.7401 17 9V12.7647C17 15.1038 15.1038 17 12.7647 17H5.23529C2.89621 17 1 15.1038 1 12.7647Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function FigmaBrainIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9 3.75C9.00088 3.45002 8.94177 3.1529 8.82615 2.8761C8.71052 2.5993 8.54071 2.34842 8.3267 2.13821C8.1127 1.928 7.85882 1.7627 7.57999 1.65205C7.30117 1.54139 7.00303 1.48761 6.70312 1.49386C6.40321 1.50011 6.10757 1.56627 5.8336 1.68845C5.55963 1.81063 5.31286 1.98636 5.1078 2.2053C4.90274 2.42425 4.74353 2.68199 4.63954 2.96336C4.53555 3.24474 4.48887 3.54407 4.50225 3.84375C4.0614 3.9571 3.65213 4.16929 3.30542 4.46423C2.95872 4.75918 2.68368 5.12916 2.50113 5.54614C2.31859 5.96312 2.23332 6.41617 2.25179 6.87098C2.27026 7.3258 2.39199 7.77045 2.60775 8.17125C2.22839 8.47945 1.93007 8.87567 1.73875 9.32545C1.54744 9.77523 1.46892 10.2649 1.51002 10.752C1.55113 11.239 1.71061 11.7087 1.9746 12.12C2.2386 12.5314 2.5991 12.872 3.02475 13.1123C2.97219 13.5189 3.00356 13.9321 3.11692 14.3261C3.23028 14.7202 3.42322 15.0869 3.68384 15.4035C3.94446 15.7201 4.26721 15.9799 4.63216 16.1668C4.99712 16.3538 5.39653 16.4639 5.80573 16.4905C6.21493 16.5171 6.62523 16.4594 7.01129 16.3212C7.39735 16.183 7.75097 15.9671 8.05032 15.6868C8.34967 15.4066 8.58838 15.0679 8.75172 14.6918C8.91506 14.3157 8.99956 13.9101 9 13.5V3.75Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 3.75C8.99912 3.45002 9.05823 3.1529 9.17385 2.8761C9.28948 2.5993 9.45929 2.34842 9.6733 2.13821C9.8873 1.928 10.1412 1.7627 10.42 1.65205C10.6988 1.54139 10.997 1.48761 11.2969 1.49386C11.5968 1.50011 11.8924 1.56627 12.1664 1.68845C12.4404 1.81063 12.6871 1.98636 12.8922 2.2053C13.0973 2.42425 13.2565 2.68199 13.3605 2.96336C13.4645 3.24474 13.5111 3.54407 13.4977 3.84375C13.9386 3.9571 14.3479 4.16929 14.6946 4.46423C15.0413 4.75918 15.3163 5.12916 15.4989 5.54614C15.6814 5.96312 15.7667 6.41617 15.7482 6.87098C15.7297 7.3258 15.608 7.77045 15.3923 8.17125C15.7716 8.47945 16.0699 8.87567 16.2612 9.32545C16.4526 9.77523 16.5311 10.2649 16.49 10.752C16.4489 11.239 16.2894 11.7087 16.0254 12.12C15.7614 12.5314 15.4009 12.872 14.9752 13.1123C15.0278 13.5189 14.9964 13.9321 14.8831 14.3261C14.7697 14.7202 14.5768 15.0869 14.3162 15.4035C14.0555 15.7201 13.7328 15.9799 13.3678 16.1668C13.0029 16.3538 12.6035 16.4639 12.1943 16.4905C11.7851 16.5171 11.3748 16.4594 10.9887 16.3212C10.6026 16.183 10.249 15.9671 9.94968 15.6868C9.65033 15.4066 9.41162 15.0679 9.24828 14.6918C9.08494 14.3157 9.00044 13.9101 9 13.5V3.75Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.25 9.75C10.6203 9.52849 10.0705 9.12525 9.66999 8.59125C9.2695 8.05726 9.03634 7.4165 9 6.75C8.96366 7.4165 8.7305 8.05726 8.33001 8.59125C7.92951 9.12525 7.37967 9.52849 6.75 9.75"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M13.1993 4.875C13.3808 4.56044 13.4834 4.20661 13.4985 3.84375" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.50225 3.84375C4.51708 4.20655 4.6195 4.56037 4.80075 4.875" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.60775 8.172C2.74495 8.06025 2.89178 7.96087 3.0465 7.875" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.9535 7.875C15.1082 7.96087 15.255 8.06025 15.3923 8.172" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.5 13.5C3.98312 13.5002 3.47495 13.3669 3.02475 13.113" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.9752 13.113C14.525 13.3669 14.0169 13.5002 13.5 13.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FigmaChevronDownIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 9 5" fill="none" aria-hidden="true" {...props}>
      <path
        d="M0.5 0.5 4.5 4.5 8.5 0.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaToolbarTinyChevronIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 14 32" fill="none" aria-hidden="true" {...props}>
      <path
        d="m5 15 2 2 2-2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaModelStarIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="m8.83 1.1 2.18 5.27 5.69-.46-4.33 3.71 1.75 5.43-4.88-2.96-4.88 2.96 1.75-5.43-4.33-3.71 5.69.46L8.83 1.1Z"
        fill="#BCFE3D"
        stroke="#1A1A1A"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaLineIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3 9h12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaArrowLineIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3.5 14.5 14.5 3.5M9.5 3.5h5v5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaEllipseIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <circle
        cx="9"
        cy="9"
        r="6.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaTriangleIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9 2.5 16 15H2L9 2.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaStarIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="m9 2.5 1.85 3.75 4.15.6-3 2.93.71 4.13L9 11.96l-3.71 1.95L6 9.78 3 6.85l4.15-.6L9 2.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaModelIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2.25 6.75V3.38c0-.62.5-1.13 1.13-1.13h11.24c.63 0 1.13.5 1.13 1.13v3.37M7.88 9.75l4.5-4.88M9.75 7.88l1.5 1.5M11.63 6l1.5 1.5M2.25 11.25v3.38c0 .62.5 1.12 1.13 1.12h11.24c.63 0 1.13-.5 1.13-1.12v-3.38M6.75 13.13a1.88 1.88 0 1 0 0-3.76 1.88 1.88 0 0 0 0 3.76Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaSubmitArrowIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8 13V3M4 7l4-4 4 4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaStopIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <rect x="5" y="5" width="10" height="10" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function FigmaLoadingIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M14 8a6 6 0 1 1-2.03-4.5"
        stroke="currentColor"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FigmaErrorIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <circle cx="8" cy="8" r="6" stroke="currentColor" />
      <path
        d="M5.75 5.75 10.25 10.25M10.25 5.75 5.75 10.25"
        stroke="currentColor"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FigmaPaletteIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9 4.66667C9.1841 4.66667 9.33333 4.51743 9.33333 4.33333C9.33333 4.14924 9.1841 4 9 4C8.81591 4 8.66667 4.14924 8.66667 4.33333C8.66667 4.51743 8.81591 4.66667 9 4.66667Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.6667 7.33333C11.8508 7.33333 12 7.18409 12 7C12 6.8159 11.8508 6.66667 11.6667 6.66667C11.4826 6.66667 11.3333 6.8159 11.3333 7C11.3333 7.18409 11.4826 7.33333 11.6667 7.33333Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.66667 5.33333C5.85076 5.33333 6 5.18409 6 5C6 4.8159 5.85076 4.66667 5.66667 4.66667C5.48257 4.66667 5.33333 4.8159 5.33333 5C5.33333 5.18409 5.48257 5.33333 5.66667 5.33333Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.33333 8.66667C4.51743 8.66667 4.66667 8.51743 4.66667 8.33333C4.66667 8.14924 4.51743 8 4.33333 8C4.14924 8 4 8.14924 4 8.33333C4 8.51743 4.14924 8.66667 4.33333 8.66667Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 1.33333C4.33333 1.33333 1.33333 4.33333 1.33333 8C1.33333 11.6667 4.33333 14.6667 8 14.6667C8.61733 14.6667 9.09867 14.1693 9.09867 13.5413C9.09867 13.25 8.97867 12.9847 8.80733 12.7913C8.614 12.5987 8.51533 12.3567 8.51533 12.0413C8.51281 11.8946 8.53984 11.7489 8.59483 11.6128C8.64982 11.4768 8.73163 11.3532 8.8354 11.2494C8.93917 11.1456 9.06276 11.0638 9.19882 11.0088C9.33487 10.9538 9.48061 10.9268 9.62733 10.9293H10.958C12.992 10.9293 14.6613 9.26067 14.6613 7.22667C14.6433 4.008 11.6407 1.33333 8 1.33333Z"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaTagIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M10 3.33333L14.2 7.53333C14.3492 7.68198 14.4675 7.85861 14.5483 8.05309C14.629 8.24757 14.6706 8.45608 14.6706 8.66667C14.6706 8.87725 14.629 9.08576 14.5483 9.28024C14.4675 9.47473 14.3492 9.65135 14.2 9.8L11.3333 12.6667"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.39067 3.724C6.14068 3.47393 5.80159 3.33341 5.448 3.33333H2C1.82319 3.33333 1.65362 3.40357 1.5286 3.5286C1.40357 3.65362 1.33333 3.82319 1.33333 4V7.448C1.33341 7.80159 1.47393 8.14068 1.724 8.39067L5.52667 12.1933C5.82968 12.4944 6.2395 12.6634 6.66667 12.6634C7.09384 12.6634 7.50366 12.4944 7.80667 12.1933L10.1933 9.80667C10.4944 9.50366 10.6634 9.09384 10.6634 8.66667C10.6634 8.2395 10.4944 7.82968 10.1933 7.52667L6.39067 3.724Z"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.33333 6.66667C4.51743 6.66667 4.66667 6.51743 4.66667 6.33333C4.66667 6.14924 4.51743 6 4.33333 6C4.14924 6 4 6.14924 4 6.33333C4 6.51743 4.14924 6.66667 4.33333 6.66667Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaTimeIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8 14.6667C11.6819 14.6667 14.6667 11.6819 14.6667 8C14.6667 4.3181 11.6819 1.33333 8 1.33333C4.3181 1.33333 1.33333 4.3181 1.33333 8C1.33333 11.6819 4.3181 14.6667 8 14.6667Z"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 4V8H11"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FigmaSearchIcon(props: FigmaIconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M7.33 12.67A5.33 5.33 0 1 0 7.33 2a5.33 5.33 0 0 0 0 10.67ZM14 14l-2.9-2.9"
        stroke="currentColor"
        strokeWidth="1.33333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
