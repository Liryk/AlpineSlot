import { compress } from '@assetpack/core/image';
import { texturePacker } from '@assetpack/core/texture-packer';

/** @type {import('@assetpack/core').AssetPackConfig} */
export default {
  entry: './assets-src',
  output: './public/assets',
  cache: false,
  strict: true,
  assetSettings: [
    {
      files: ['atlases/symbols', 'atlases/hud'],
      metaData: { tps: true },
      settings: {
        compress: {
          png: { palette: false, adaptiveFiltering: true, compressionLevel: 9 },
        },
      },
    },
    {
      files: ['popups/*.png'],
      settings: {
        compress: { png: 'skip', webp: { quality: 90, alphaQuality: 100 } },
      },
    },
    {
      files: ['popups/paytable.png'],
      settings: { compress: { webp: { lossless: true, effort: 6 } } },
    },
  ],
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
    {
      name: 'hud-panel-metadata',
      defaultOptions: {},
      test: (asset) => asset.filename === 'hud.json',
      async transform(asset) {
        const sheet = JSON.parse(asset.buffer.toString());
        // The panel uses its intrinsic size. Controls have explicit layout sizes.
        sheet.meta.scale = 2.5;
        sheet.frames.panel.borders = {
          left: 56,
          right: 56,
          top: 30,
          bottom: 30,
        };
        asset.buffer = Buffer.from(JSON.stringify(sheet, null, 2));
        return [asset];
      },
    },
    compress({ png: false, jpg: false, webp: false }),
  ],
};
