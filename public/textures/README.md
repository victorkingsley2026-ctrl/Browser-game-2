# Textures Directory (`/public/textures`)

All active albedo, normal, roughness, asphalt, rock, concrete, tire tread, and weather maps are procedurally synthesized at runtime in `src/assets/proceduralTextures.ts` so the game runs reliably offline with zero broken links.

Optional manual CC0 PBR texture replacements (1K JPEG/PNG recommended for Android RAM limits):
- Poly Haven `aerial_sand` / `desert_sand` (`sand_albedo.jpg`, `sand_normal.jpg`, `sand_roughness.jpg`)
- Poly Haven `worn_asphalt` / `asphalt_04` (`asphalt_albedo.jpg`, `asphalt_normal.jpg`)
- Poly Haven `red_sandstone` (`rock_albedo.jpg`, `rock_normal.jpg`)
- Poly Haven `weathered_concrete` (`concrete_albedo.jpg`)
