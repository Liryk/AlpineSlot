import {
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Text,
  type Texture,
} from 'pixi.js';

const buttonHeight = 60;

export function uiText(
  text: string,
  size: number,
  color: number,
  bold = false,
): Text {
  return new Text({
    text,
    anchor: 0.5,
    resolution: 2,
    roundPixels: true,
    style: {
      fontFamily: 'system-ui',
      fontSize: size,
      fontWeight: bold ? '700' : '400',
      fill: color,
    },
  });
}

interface ButtonOptions {
  accent?: boolean;
  fontSize?: number;
  texture?: Texture;
}

export class Button extends Container {
  protected readonly caption: Text;

  constructor(
    text: string,
    accessibleTitle: string,
    width: number,
    {
      accent = false,
      fontSize = accent ? 22 : 28,
      texture,
    }: ButtonOptions = {},
  ) {
    super();

    const face = texture
      ? new Sprite({ texture, width, height: buttonHeight })
      : new Graphics()
          .roundRect(0, 0, width, buttonHeight, 10)
          .fill(accent ? 0xffe2a6 : 0x303d57);

    this.caption = uiText(text, fontSize, accent ? 0x212a3c : 0xffffff, true);
    this.caption.position.set(width / 2, buttonHeight / 2);
    this.hitArea = new Rectangle(0, 0, width, buttonHeight);
    this.interactiveChildren = false;
    this.accessibleChildren = false;
    this.accessibleType = 'button';
    this.accessibleTitle = accessibleTitle;
    this.accessibleHint = accessibleTitle;
    this.addChild(face, this.caption);
    this.setEnabled(false);
  }

  setLabel(text: string): void {
    this.caption.text = text;
    this.accessibleTitle = text;
    this.accessibleHint = text;
  }

  setEnabled(enabled: boolean): void {
    this.eventMode = enabled ? 'static' : 'none';
    this.cursor = enabled ? 'pointer' : 'default';
    this.accessible = enabled;
    this.alpha = enabled ? 1 : 0.5;
  }
}
