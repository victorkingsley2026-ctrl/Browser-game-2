# ASSET CREDITS & LICENSE TRACKER

This game ships **100% playable offline with zero broken URLs** using optimized procedural Three.js fallbacks whenever external `.glb` / `.jpg` / `.mp3` files are absent.

No ripped, unlicensed, or hotlinked game assets are bundled. To upgrade any fallback to a downloaded free 3D asset, verify its **individual license** permits commercial/browser use, place the file in the folder listed below, and log it in this table.

## Optional Free / CC0 Asset Drop-In Guide

| Category | Expected Local Path | Recommended Source | Typical License | Notes / Required Nodes |
| --- | --- | --- | --- | --- |
| **Vehicles** | `public/assets/models/cars/buggy_rally.glb` | Kenney Car Kit / Sketchfab CC0 Filter / Quaternius Ultimate Vehicles | CC0 1.0 (verify per model) | Keep under 25k tris, 1K textures. Node names: `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Steering_Wheel` |
| **Characters** | `public/assets/models/characters/nomad.glb` | Quaternius Universal Base / Mixamo (free tier) / Sketchfab CC0 | CC0 or Mixamo terms (verify!) | Humanoid GLB with optional `Idle` and `Walk` animations |
| **Characters** | `public/assets/models/characters/ranger.glb` | Quaternius / Sketchfab CC0 | CC0 1.0 (verify per model) | Keep under 12k tris for mobile |
| **Characters** | `public/assets/models/characters/mechanic.glb` | Quaternius / Sketchfab CC0 | CC0 1.0 (verify per model) | Keep under 12k tris for mobile |
| **Environment** | `public/assets/models/environment/rocks_desert.glb` | Poly Haven / Kenney Nature Kit | CC0 1.0 | Instanced rocks, canyon boulders |
| **Environment** | `public/assets/models/environment/buildings_ruin.glb` | Kenney City Kit (Suburban / Commercial / Industrial) | CC0 1.0 | Warehouses, petrol station canopy, ruined blocks |
| **Props** | `public/assets/models/props/fuel_drum.glb` | Poly Haven / Kenney / OpenGameArt | CC0 1.0 | Fuel containers, crates, road barriers |
| **Textures** | `public/assets/textures/sand_1k_*.jpg` | Poly Haven (Textures -> Sand / Rock / Asphalt) | CC0 1.0 | Download 1K Albedo + Normal + Roughness JPGs |
| **Audio** | `public/assets/audio/engine_loop.ogg` | Freesound.org (CC0 filter) | CC0 1.0 | Seamless low-end engine loop |
| **Licenses** | `public/assets/licenses/<asset_name>_LICENSE.txt` | Asset source page | Varies | Archive a copy of every downloaded asset's license |

## Currently Bundled (Built-In)

| Asset | Creator | Source | License | Attribution Required |
| --- | --- | --- | --- | --- |
| Procedural terrain, highways, buildings, bridges, tunnels, ocean, vehicle rig, character rigs, textures & Web Audio synth | Project built-in generator | Local runtime code | Project license | None |
