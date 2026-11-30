# Model credits

All four figures are Ready Player Me (RPM) full-body avatars (`asset.generator = "Ready Player Me"`,
`asset.copyright = "Ready Player Me"` in each file), downloaded from public GitHub repositories.

| File | Source | Size |
| --- | --- | --- |
| `m1.glb` | `wass08/r3f-lipsync-tutorial` `public/models/646d9dcdc8a5f5bddbfac913.glb` | 0.71 MB |
| `m2.glb` | `asanchezyali/talking-avatar-with-ai` `apps/frontend/public/models/avatar.glb` | 0.85 MB |
| `f1.glb` | `wass08/r3f-virtual-girlfriend-frontend` `public/models/64f1a714fe61576b46f27ca2.glb` | 0.75 MB |
| `f2.glb` | `met4citizen/TalkingHead` `avatars/brunette.glb` | 0.71 MB |

## Licence

Ready Player Me avatars are distributed under RPM's avatar terms, which correspond to
**CC BY-NC 4.0** (attribution, non-commercial). The host repositories license their code (MIT) but
do not grant a separate licence for the avatar files. Treat these as **demo / non-commercial only**:
replace them with commissioned or CC0 models before any commercial release.

Attribution: avatars by Ready Player Me (https://readyplayer.me).

## Changes made

Processed with glTF-Transform: morph targets and the teeth mesh removed (plus the sunglasses on
`m2`), textures resized to 512 px WebP, and the top / bottom outfit base-colour textures converted
to neutral light grey so the app can tint clothing per person through `material.color`.
