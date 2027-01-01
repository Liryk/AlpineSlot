import type { Texture } from 'pixi.js';

const symbolIds = [
  'A',
  'HIGH_1',
  'K',
  'WILD',
  'HIGH_2',
  'J',
  'SCATTER',
  'Q',
  'HIGH_3',
  '10',
  'HIGH_4',
];

export class SymbolTextures {
  readonly rollingTextures: readonly Texture[];

  private readonly byId: ReadonlyMap<string, Texture>;

  constructor(textures: Record<string, Texture>) {
    this.byId = new Map(Object.entries(textures));
    this.rollingTextures = this.resolve(symbolIds);
  }

  resolve(ids: readonly string[]): Texture[] {
    return ids.map((id) => {
      const texture = this.byId.get(id);
      if (!texture) {
        throw new Error(`Unknown symbol: ${id}`);
      }
      return texture;
    });
  }
}
