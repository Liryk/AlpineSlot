import { Assets, type Texture } from 'pixi.js';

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

  private constructor(private readonly byId: ReadonlyMap<string, Texture>) {
    this.rollingTextures = [...byId.values()];
  }

  static async load(): Promise<SymbolTextures> {
    const entries = await Promise.all(
      symbolIds.map(async (id) => {
        const texture = await Assets.load<Texture>(
          `${import.meta.env.BASE_URL}assets/symbols/${id}.png`,
        );
        return [id, texture] as const;
      }),
    );

    return new SymbolTextures(new Map(entries));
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
