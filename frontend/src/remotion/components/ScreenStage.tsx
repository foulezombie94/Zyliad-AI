import type { ReactNode } from "react";
import { Img, staticFile } from "remotion";
import { ZYLIAD_COLORS } from "../theme";

export const ScreenStage = ({
  screenshotPath,
  scale = 1,
  translateX = 0,
  translateY = 0,
  rotateX = 0,
  rotateY = 0,
  borderRadius = 20,
  opacity = 1,
  width = 1680,
  height = 945,
  children,
}: {
  readonly screenshotPath: string;
  readonly scale?: number;
  readonly translateX?: number;
  readonly translateY?: number;
  readonly rotateX?: number;
  readonly rotateY?: number;
  readonly borderRadius?: number;
  readonly opacity?: number;
  readonly width?: number;
  readonly height?: number;
  readonly children?: ReactNode;
}) => {
  return (
    <div
      style={{
        width,
        height,
        position: "relative",
        borderRadius,
        overflow: "hidden",
        opacity,
        scale: `${scale}`,
        translate: `${translateX}px ${translateY}px`,
        transform:
          rotateX !== 0 || rotateY !== 0
            ? `perspective(1600px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`
            : undefined,
        backgroundColor: ZYLIAD_COLORS.canvas,
        boxShadow:
          "0 40px 120px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.12)",
      }}
    >
      <Img
        src={staticFile(screenshotPath)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
        }}
      />
      {children}
    </div>
  );
};
