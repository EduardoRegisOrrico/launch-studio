import { Config } from "@remotion/cli/config";
import { enableTailwind } from "@remotion/tailwind-v4";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
// HD players assume BT.709. Remotion 4 still defaults to BT.601, which shifts brand colors.
Config.setColorSpace("bt709");
Config.setOverwriteOutput(true);
Config.overrideWebpackConfig(enableTailwind);
