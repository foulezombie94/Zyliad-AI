import { Audio } from "@remotion/media";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { AbsoluteFill, Sequence, staticFile } from "remotion";
import { Scene1Intro } from "./scenes/Scene1Intro";
import { Scene2Dashboard } from "./scenes/Scene2Dashboard";
import { Scene3AIGeneration } from "./scenes/Scene3AIGeneration";
import { Scene4Workflow } from "./scenes/Scene4Workflow";
import { Scene5FinalResult } from "./scenes/Scene5FinalResult";
import { Scene6Finale } from "./scenes/Scene6Finale";
import { ZYLIAD_COLORS } from "./theme";

export const TRANSITION_FRAMES = 15;

// Exact 55.0s = 1650 frames at 30 fps:
// 165 + 225 + 375 + 435 + 345 + 180 - 5 * 15 = 1725 - 75 = 1650 frames
export const SCENE_DURATIONS = {
  intro: 165,
  dashboard: 225,
  aiGeneration: 375,
  workflow: 435,
  finalResult: 345,
  finale: 180,
} as const;

export const TOTAL_LAUNCH_FRAMES =
  SCENE_DURATIONS.intro +
  SCENE_DURATIONS.dashboard +
  SCENE_DURATIONS.aiGeneration +
  SCENE_DURATIONS.workflow +
  SCENE_DURATIONS.finalResult +
  SCENE_DURATIONS.finale -
  5 * TRANSITION_FRAMES;

export type ZyliadLaunchProps = {
  readonly musicVolume?: number;
};

export const ZyliadLaunch = ({ musicVolume = 0.72 }: ZyliadLaunchProps) => {
  return (
    <AbsoluteFill style={{ backgroundColor: ZYLIAD_COLORS.void }}>
      {/* Master Sound Bed */}
      <Audio
        src={staticFile("zyliad-video/audio/music-bed.wav")}
        volume={musicVolume}
      />

      {/* Synchronized Studio Sound Design */}
      {/* Scene 1 Logo Riser */}
      <Sequence from={0} durationInFrames={60}>
        <Audio src={staticFile("zyliad-video/audio/sfx-riser-logo.wav")} volume={0.65} />
      </Sequence>

      {/* Transition 1 -> Scene 2 Whoosh */}
      <Sequence from={146} durationInFrames={24}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.55} />
      </Sequence>

      {/* Scene 2 Cursor Click on Video Creation (150 + 132 = 282) */}
      <Sequence from={282} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-click.wav")} volume={0.75} />
      </Sequence>

      {/* Transition 2 -> Scene 3 Whoosh */}
      <Sequence from={356} durationInFrames={24}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.55} />
      </Sequence>

      {/* Scene 3 (starts at 360): Prompt Click (404), Typing Ticks (412..428), Model Pop (480), Quality Select (512), Image Model Pop (544), Theme Pop (584), Ask Menu Pop (675), Ask Send Click (705) */}
      <Sequence from={404} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-click.wav")} volume={0.7} />
      </Sequence>
      <Sequence from={412} durationInFrames={6}>
        <Audio src={staticFile("zyliad-video/audio/sfx-type-key.wav")} volume={0.35} />
      </Sequence>
      <Sequence from={417} durationInFrames={6}>
        <Audio src={staticFile("zyliad-video/audio/sfx-type-key.wav")} volume={0.32} />
      </Sequence>
      <Sequence from={422} durationInFrames={6}>
        <Audio src={staticFile("zyliad-video/audio/sfx-type-key.wav")} volume={0.35} />
      </Sequence>
      <Sequence from={480} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-pop-menu.wav")} volume={0.65} />
      </Sequence>
      <Sequence from={512} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-click.wav")} volume={0.65} />
      </Sequence>
      <Sequence from={544} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-pop-menu.wav")} volume={0.6} />
      </Sequence>
      <Sequence from={584} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-pop-menu.wav")} volume={0.6} />
      </Sequence>
      <Sequence from={628} durationInFrames={24}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.45} />
      </Sequence>
      <Sequence from={675} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-pop-menu.wav")} volume={0.65} />
      </Sequence>
      <Sequence from={705} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-click.wav")} volume={0.8} />
      </Sequence>

      {/* Transition 3 -> Scene 4 Whoosh */}
      <Sequence from={716} durationInFrames={24}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.55} />
      </Sequence>

      {/* Scene 4 (starts at 720): Editor Transition (832), Timeline Click (895), FX Tab Click (985), Content Formats (1052) */}
      <Sequence from={832} durationInFrames={24}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.48} />
      </Sequence>
      <Sequence from={895} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-click.wav")} volume={0.7} />
      </Sequence>
      <Sequence from={985} durationInFrames={12}>
        <Audio src={staticFile("zyliad-video/audio/sfx-pop-menu.wav")} volume={0.6} />
      </Sequence>
      <Sequence from={1052} durationInFrames={24}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.48} />
      </Sequence>

      {/* Transition 4 -> Scene 5 Impact Drop (starts at 1140) */}
      <Sequence from={1138} durationInFrames={45}>
        <Audio src={staticFile("zyliad-video/audio/sfx-impact-drop.wav")} volume={0.82} />
      </Sequence>

      {/* Scene 5 rhythmic shot cut ticks */}
      <Sequence from={1226} durationInFrames={20}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.42} />
      </Sequence>
      <Sequence from={1312} durationInFrames={20}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.42} />
      </Sequence>
      <Sequence from={1398} durationInFrames={20}>
        <Audio src={staticFile("zyliad-video/audio/sfx-whoosh-soft.wav")} volume={0.42} />
      </Sequence>

      {/* Transition 5 -> Scene 6 Finale Impact (starts at 1470) */}
      <Sequence from={1468} durationInFrames={45}>
        <Audio src={staticFile("zyliad-video/audio/sfx-impact-drop.wav")} volume={0.72} />
      </Sequence>

      {/* Visual Scenes */}
      <TransitionSeries>
        <TransitionSeries.Sequence name="Scene 1 - Brand Intro" durationInFrames={SCENE_DURATIONS.intro}>
          <Scene1Intro />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Scene 2 - Studio Dashboard" durationInFrames={SCENE_DURATIONS.dashboard}>
          <Scene2Dashboard />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Scene 3 - AI Generation" durationInFrames={SCENE_DURATIONS.aiGeneration}>
          <Scene3AIGeneration />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Scene 4 - Creative Workflow" durationInFrames={SCENE_DURATIONS.workflow}>
          <Scene4Workflow />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-left" })}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Scene 5 - Final Result" durationInFrames={SCENE_DURATIONS.finalResult}>
          <Scene5FinalResult />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Scene 6 - Brand Finale" durationInFrames={SCENE_DURATIONS.finale}>
          <Scene6Finale />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};
