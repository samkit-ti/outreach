import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";

const cache = new Map<string, string>();

/** Illustrated, clearly fictional face as a data URI. Generated locally, no network. */
export function avatarUri(seed: string): string {
  let uri = cache.get(seed);
  if (!uri) {
    uri = createAvatar(notionists, {
      seed,
      backgroundColor: ["f6e7d2", "f3d9c4", "e8dcc6", "f0e0cf"],
      radius: 50,
    }).toDataUri();
    cache.set(seed, uri);
  }
  return uri;
}
