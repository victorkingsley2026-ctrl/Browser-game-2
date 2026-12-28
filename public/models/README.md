# 3D Models Directory (`/public/models`)

No external `.glb` files are bundled yet (no external URLs are fetched automatically). The game currently runs with a high-detail sculpted procedural off-road vehicle (`src/vehicles/buggyModel.ts`) that includes an animated cockpit, suspension arms, coil springs, beadlock wheels, and live Garage upgrades.

To swap in a real CC0 / legally reusable GLB vehicle later, place the file here and load it with `loadOptionalGltfModel('/models/offroad_buggy.glb')` from `src/assets/assetLoader.ts`:

Recommended free legally reusable assets to download manually:
- `offroad_buggy.glb` — Search Poly Pizza, Sketchfab (CC-BY / CC0), or Kenney/Quaternius off-road rally vehicle kits (keep under 35k triangles for Android).
  Required node names for wheel/suspension rig binding: `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, optional `Steering_Wheel`.
- `desert_rock_pack.glb` — CC0 sandstone boulders (Poly Haven / Quaternius Desert Pack).
- `petrol_station.glb` — CC0 weathered roadside gas station building.
- `fuel_jerrycan.glb` — CC0 military 20L steel jerry can.
