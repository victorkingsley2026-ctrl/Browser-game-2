# Car Models (`public/assets/models/cars/`)

Place optional optimized CC0 `.glb` vehicles here:
- `buggy_rally.glb` (replaces built-in fallback vehicle if present)
- `ridge_runner.glb` (future vehicle slot)
- `mirage_v8.glb` (future vehicle slot)

Recommended triangle budget for Android 3GB RAM phones: **< 25,000 tris**, compressed 1K textures, Draco/Meshopt optional.
Required child node names for live steering, spinning, and suspension: `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Steering_Wheel`.
