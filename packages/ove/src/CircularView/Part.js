import React from "react";
import { partColor } from "../utils/partColor";
import drawDirectedPiePiece from "./drawDirectedPiePiece";

export default function Part({
  radius,
  arrowheadLength = 0.5,
  annotationHeight,
  totalAngle,
  color,
  overlapsSelf,
  type,
  className
}) {
  const path = drawDirectedPiePiece({
    radius,
    overlapsSelf,
    annotationHeight,
    totalAngle,
    arrowheadLength,
    tailThickness: 1 //feature specific
  });
  const colorToUse = partColor(color, type);
  return (
    <path
      className={className}
      strokeWidth="0.5"
      stroke={colorToUse}
      // fill={colorToUse}
      d={path.print()}
    />
  );
}
