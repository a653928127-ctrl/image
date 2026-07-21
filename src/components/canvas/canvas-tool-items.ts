import type { ComponentType, SVGProps } from "react";
import {
  FigmaArrowLineIcon,
  FigmaEllipseIcon,
  FigmaLineIcon,
  FigmaMarkerIcon,
  FigmaStarIcon,
  FigmaTriangleIcon
} from "@/components/icons/figma";
import type { CanvasShapeKind } from "@/features/generation/types";

type CanvasShapeIcon = ComponentType<SVGProps<SVGSVGElement>>;

export const shapeToolItems = [
  { shape: "rectangle", label: "Rectangle", shortcut: "R", icon: FigmaMarkerIcon },
  { shape: "line", label: "Line", shortcut: "L", icon: FigmaLineIcon },
  { shape: "arrow", label: "Arrow", shortcut: "⇧L", icon: FigmaArrowLineIcon },
  { shape: "ellipse", label: "Ellipse", shortcut: "O", icon: FigmaEllipseIcon },
  { shape: "polygon", label: "Polygon", shortcut: "", icon: FigmaTriangleIcon },
  { shape: "star", label: "Star", shortcut: "", icon: FigmaStarIcon }
] satisfies Array<{
  shape: CanvasShapeKind;
  label: string;
  shortcut: string;
  icon: CanvasShapeIcon;
}>;

export const shapeLabels = Object.fromEntries(
  shapeToolItems.map((item) => [item.shape, item.label])
) as Record<CanvasShapeKind, string>;

export const shapeIconMap = Object.fromEntries(
  shapeToolItems.map((item) => [item.shape, item.icon])
) as Record<CanvasShapeKind, CanvasShapeIcon>;
