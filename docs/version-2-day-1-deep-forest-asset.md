# Deep forest overhead terrain

## Connected welcome picture — revision 2

The V2 Player Expedition welcome and Week 1 now use `public/images/vow-v2/deep-forest-welcome-v2.webp`: a generated ground-level deep forest with large rooted trees, ferns, a winding path and sunlight through the canopy. Both screens share the same background, crop position and shading through `.vff .vfl-region,.vff .vfl-week` in `app/bub-v2/day1/player-forest.css`. The top-view Day 1 map, prototype route, V1 and gameplay rules are unchanged.

The generated PNG was encoded to WebP without changing the scene or dimensions: 1672 × 941, 414,608 bytes. Asset loading and welcome composition were checked at 1920 × 1080, 1440 × 900 and 1024 × 600 using the isolated preview with the connected stylesheet. Screenshots and scope are in `tmp/v2-forest-welcome-v2/`. No client runtime errors or page overflow were observed. This asset-only change does not repeat or supersede the F4 workflow regression results.

The Week 1 extension was also checked in the isolated preview with the connected stylesheet at those three PC sizes: matching welcome/Week backgrounds, day cards inside the viewport, no page overflow, unchanged Day 1 terrain asset and no client runtime errors. Evidence: `tmp/v2-forest-week-background/`.

## Overhead trail map

Generated with the built-in image-generation tool. The original PNG remains in the tool's generated-images directory. The project copy retains the original 1536 × 1024 geometry and is encoded as WebP for delivery; no scene elements were changed during encoding.

Asset: `public/images/vow-v2/deep-forest-overhead-v1.webp`.

The isolated F1 forest prototype and the connected V2 Player page consume this asset. V1 is unaffected. The connected flow is documented in [the F2 handover](version-2-day-1-forest-player-f2.md).

Local asset verification passed eight checks: loading, correct map proportions at 1920 × 1080, 1440 × 900, 1280 × 720 and 1024 × 600, research navigation, no runtime errors and no gameplay API requests. Evidence: `tmp/v2-deep-forest-map/results.json`. This asset-only revision was verified against the development server; it does not claim a new production build or repeat of the earlier full F1 acceptance run.

## Final generation prompt

Create a game-ready terrain illustration for the VOW forest expedition UI. Strict straight-down orthographic TOP VIEW, camera 90 degrees above the forest, no horizon, no perspective, no isometric angle. Landscape 3:2 composition. A deep ancient tropical forest with extremely dense overlapping dark emerald and moss-green treetops, giant broadleaf crowns, tangled roots, tiny fern patches, shaded soil, subtly drifting low mist at the edges, soft filtered canopy light. The mood is mysterious, peaceful, immersive deep wilderness, readable rather than pitch black. No open valley, no mountains, no ruins, no large river, no sky, no buildings, no people, no text, no labels, no icons, no UI, no borders. A narrow winding dirt walking trail links 12 small forest clearings, mostly enclosed by dense trees. Keep clearings approximately at these percent positions measured from top-left: (10,76), (21,59), (19,36), (33,20), (45,24), (34,44), (57,39), (69,24), (83,43), (87,66), (70,72), (54,81). Link them in that order with a thin natural woodland path. Clearings are modest patches of shaded moss and earth, not large empty fields. Rich detailed painterly realistic strategy-game terrain seen directly from above. Trees dominate 85 percent of the map. No embedded route dashes or glowing nodes; interactive markers will be added by the app. Fill the complete image edge to edge.
