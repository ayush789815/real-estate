import type { Texture } from 'three';

type Source = Texture['source'];
interface Held {
  source: Source;
  users: Set<string>;
}

/** The pipelines end a texture's name with a hash of its contents. */
const HASHED = /#[0-9a-f]{10}$/;
const pool = new Map<string, Held>();

const closeImage = (source: Source) => (source.data as { close?: () => void } | null)?.close?.();

/**
 * Models often carry the same image: the tower and its quay share their
 * concrete. Pointing both at one source means one decoded image and one copy on
 * the GPU, which three.js counts and frees by itself.
 */
export function shareTexture(texture: Texture): void {
  if (!HASHED.test(texture.name)) return;
  const held = pool.get(texture.name);
  if (!held) {
    pool.set(texture.name, { source: texture.source, users: new Set([texture.uuid]) });
    return;
  }
  held.users.add(texture.uuid);
  if (held.source === texture.source) return;
  closeImage(texture.source);
  texture.source = held.source;
}

/** Frees a texture, and its image too once nothing else shows it. */
export function releaseTexture(texture: Texture): void {
  texture.dispose();
  const held = pool.get(texture.name);
  if (held?.source === texture.source) {
    held.users.delete(texture.uuid);
    if (held.users.size > 0) return;
    pool.delete(texture.name);
  }
  closeImage(texture.source);
}
