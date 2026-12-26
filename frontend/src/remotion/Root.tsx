import { Composition } from "remotion";
import { TOTAL_LAUNCH_FRAMES, ZyliadLaunch } from "./ZyliadLaunch";
import { VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from "./theme";

export const RemotionRoot = () => {
  return (
    <Composition
      id="ZyliadLaunch"
      component={ZyliadLaunch}
      durationInFrames={TOTAL_LAUNCH_FRAMES}
      fps={VIDEO_FPS}
      width={VIDEO_WIDTH}
      height={VIDEO_HEIGHT}
      defaultProps={{
        musicVolume: 0.72,
      }}
    />
  );
};
