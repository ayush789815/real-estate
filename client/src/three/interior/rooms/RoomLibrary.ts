import type { RoomFileId } from '../../../data/apartments/roomFiles.ts';

export type RoomState =
  | { status: 'waiting' | 'ready' | 'failed' }
  /** Bytes received so far. */
  | { status: 'loading'; bytes: number };

export type RoomStates = Partial<Record<RoomFileId, RoomState>>;

interface Options<T> {
  /** The rooms there are. */
  files: readonly RoomFileId[];
  load: (file: RoomFileId, signal: AbortSignal, onBytes: (bytes: number) => void) => Promise<T>;
  /** A room has arrived and should be shown. */
  add: (file: RoomFileId, room: T) => void;
  /** A room is no longer wanted: take it out of the scene and free its memory. */
  remove: (file: RoomFileId, room: T) => void;
  changed: (states: RoomStates) => void;
  atOnce?: number;
}

/**
 * Holds the rooms that are wanted and nothing else. Knows nothing of three.js,
 * so its rules can be tested without a browser.
 */
export class RoomLibrary<T> {
  private readonly options: Options<T>;
  private wanted: RoomFileId[] = [];
  private readonly rooms = new Map<RoomFileId, T>();
  private readonly loading = new Map<RoomFileId, { stop: AbortController; bytes: number }>();
  private readonly failed = new Set<RoomFileId>();

  constructor(options: Options<T>) {
    this.options = options;
  }

  /** The rooms to hold, most urgent first. Every other room is let go. */
  want(files: readonly RoomFileId[]): void {
    this.wanted = files.filter((f) => this.options.files.includes(f));
    const keep = new Set(this.wanted);
    for (const [file, { stop }] of this.loading) {
      if (keep.has(file)) continue;
      this.loading.delete(file);
      stop.abort();
    }
    for (const [file, room] of this.rooms) {
      if (keep.has(file)) continue;
      this.rooms.delete(file);
      this.options.remove(file, room);
    }
    for (const file of this.failed) if (!keep.has(file)) this.failed.delete(file);
    this.next();
  }

  /** Tries a failed room again. Nothing is retried by itself, so a broken file can't be fetched for ever. */
  retry(file: RoomFileId): void {
    if (this.failed.delete(file)) this.next();
  }

  /** Lets everything go, including rooms still on their way. */
  clear(): void {
    this.want([]);
  }

  private next(): void {
    for (const file of this.wanted) {
      if (this.loading.size >= (this.options.atOnce ?? 2)) break;
      if (!this.rooms.has(file) && !this.loading.has(file) && !this.failed.has(file)) void this.fetch(file);
    }
    this.report();
  }

  private async fetch(file: RoomFileId): Promise<void> {
    const entry = { stop: new AbortController(), bytes: 0 };
    this.loading.set(file, entry);
    // Someone may leave and come back while this is under way; only the latest attempt counts.
    const current = () => this.loading.get(file) === entry;
    try {
      const room = await this.options.load(file, entry.stop.signal, (bytes) => {
        if (!current()) return;
        entry.bytes = bytes;
        this.report();
      });
      if (!current()) {
        this.options.remove(file, room);
        return;
      }
      this.rooms.set(file, room);
      this.loading.delete(file);
      this.options.add(file, room);
    } catch (error) {
      if (!current()) return;
      this.loading.delete(file);
      this.failed.add(file);
      console.warn(`The room file ${file} could not be loaded`, error);
    }
    this.next();
  }

  private report(): void {
    const states: RoomStates = {};
    for (const file of this.wanted) {
      const loading = this.loading.get(file);
      states[file] = loading
        ? { status: 'loading', bytes: loading.bytes }
        : { status: this.rooms.has(file) ? 'ready' : this.failed.has(file) ? 'failed' : 'waiting' };
    }
    this.options.changed(states);
  }
}
