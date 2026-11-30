import { Composition } from "remotion";
import { ALTURA, FPS, LARGURA, TOTAL_QUADROS } from "./tema";
import { Video } from "./Video";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="SompoSafe"
      component={Video}
      durationInFrames={TOTAL_QUADROS}
      fps={FPS}
      width={LARGURA}
      height={ALTURA}
    />
  );
};
