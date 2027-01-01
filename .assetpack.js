import { compress } from '@assetpack/core/image';
import { texturePacker } from '@assetpack/core/texture-packer';

/** @type {import('@assetpack/core').AssetPackConfig} */
export default {
  entry: './assets-src',
  output: './public/assets/atlases',
  cache: false,
  strict: true,
  assetSettings: [{ files: ['symbols'], metaData: { tps: true } }],
  pipes: [
    texturePacker({
      resolutionOptions: { resolutions: { default: 1 } },
      texturePacker: {
        removeFileExtension: true,
        autodetectAnimations: false,
        allowTrim: false,
        allowRotation: false,
        padding: 2,
      },
    }),
    compress({
      png: { palette: false, adaptiveFiltering: true, compressionLevel: 9 },
      webp: false,
    }),
  ],
};
