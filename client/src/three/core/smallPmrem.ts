import { PMREMGenerator } from 'three';

/** Face sizes the filter's steps can still be divided into. */
const SMALLEST = 32;

/**
 * three.js filters every environment at 256 pixels a side or more, which takes
 * 4 MB each. A sky, or a room seen in satin wood, needs far less, and there can be
 * dozens of them. The method is unchanged; only the size is ours.
 */
export class SmallPMREMGenerator extends PMREMGenerator {
  private readonly size: number;

  constructor(gl: ConstructorParameters<typeof PMREMGenerator>[0], size: number) {
    super(gl);
    this.size = Math.max(SMALLEST, 2 ** Math.floor(Math.log2(size)));
  }

  /** Called by three.js before each environment. If an update renames it, environments are simply 256 again. */
  protected _setSize(): void {
    (this as unknown as { _cubeSize: number })._cubeSize = this.size;
  }

  /** Frees the working copy between uses. It comes back by itself. */
  rest(): void {
    (this as unknown as { _sourceTarget: { dispose(): void } | null })._sourceTarget?.dispose();
  }
}
