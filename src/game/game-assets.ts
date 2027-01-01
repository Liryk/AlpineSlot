import { Assets, type Spritesheet, type Texture } from 'pixi.js';
import type { HudTextures } from './hud/slot-hud';
import { SymbolTextures } from './symbol-textures';

export interface GameAssets {
  background: Texture;
  symbols: SymbolTextures;
  hud: HudTextures;
  popups: {
    paytable: Texture;
    bigWin: Texture;
    megaWin: Texture;
    freeSpins: Texture;
  };
}

function getHudTextures(sheet: Spritesheet): HudTextures {
  function frame(name: string): Texture {
    const texture = sheet.textures[name];
    if (!texture) throw new Error(`Missing HUD atlas frame: ${name}`);
    return texture;
  }

  return {
    panel: frame('panel'),
    infoButton: frame('button-info'),
    betButton: frame('button-bet'),
    betDisplay: frame('display-bet'),
    winDisplay: frame('display-win-balance'),
    spinButton: frame('button-spin'),
  };
}

export async function loadGameAssets(): Promise<GameAssets> {
  const base = `${import.meta.env.BASE_URL}assets`;
  const [
    symbolSheet,
    hudSheet,
    paytable,
    bigWin,
    megaWin,
    freeSpins,
    background,
  ] = await Promise.all([
    Assets.load<Spritesheet>(`${base}/atlases/symbols.json`),
    Assets.load<Spritesheet>(`${base}/atlases/hud.json`),
    Assets.load<Texture>(`${base}/popups/paytable.webp`),
    Assets.load<Texture>(`${base}/popups/big-win.webp`),
    Assets.load<Texture>(`${base}/popups/mega-win.webp`),
    Assets.load<Texture>(`${base}/popups/free-spins.webp`),
    Assets.load<Texture>(`${base}/backgrounds/alpine-dawn.jpg`),
  ]);

  return {
    background,
    symbols: new SymbolTextures(symbolSheet.textures),
    hud: getHudTextures(hudSheet),
    popups: { paytable, bigWin, megaWin, freeSpins },
  };
}
