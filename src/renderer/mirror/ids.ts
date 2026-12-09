import { computeMirrorContentHash } from './parse.js';

/** Allocate a deterministic, collision-free DOM id for a mirror block body. */
export function allocateMirrorId(body: string, seenIds: Map<string, number>): string {
  const hash = computeMirrorContentHash(body);
  const baseId = `mirror-${hash}`;
  const count = seenIds.get(baseId) || 0;
  seenIds.set(baseId, count + 1);
  return count === 0 ? baseId : `${baseId}-${count + 1}`;
}
