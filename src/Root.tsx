import "./index.css";
import { Composition, Folder } from "remotion";
import { VIDEO_REGISTRY } from "./registry";

export const RemotionRoot: React.FC = () => {
  const byProject = VIDEO_REGISTRY.reduce<Record<string, typeof VIDEO_REGISTRY>>(
    (acc, entry) => {
      const key = entry.project.replace(/[^a-zA-Z0-9-]/g, "-") || "videos";
      if (!acc[key]) acc[key] = [];
      acc[key].push(entry);
      return acc;
    },
    {},
  );

  return (
    <>
      {Object.entries(byProject).map(([project, entries]) => (
        <Folder key={project} name={project}>
          {entries.map((video) => (
            <Composition
              key={video.id}
              id={video.id}
              component={video.component}
              durationInFrames={video.durationInFrames}
              fps={video.fps}
              width={video.width}
              height={video.height}
              defaultProps={video.defaultProps}
            />
          ))}
        </Folder>
      ))}
    </>
  );
};
