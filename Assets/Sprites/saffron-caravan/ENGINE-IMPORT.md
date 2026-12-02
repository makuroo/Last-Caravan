# Importing Saffron Caravan

Use the transparent PNG sequences or PNG spritesheets for engine animation. The APNG files are previews and may require a decoder in a game engine. All frames use a fixed 512 × 512-pixel canvas. The examples below describe the usual import workflow; editor labels may differ by engine version.

## Shared settings

- Timing is specified per clip in pack.json and each atlas JSON. Preserve each clip's frame order, fps and loop flag from pack.json.
- Use smooth/linear texture filtering for the illustrated edges; adjust it only for a deliberate visual treatment.
- Keep alpha enabled and avoid a solid-color matte.
- Use the same pivot on every frame of one sprite. Automatic trimming or inconsistent pivots can cause jitter.
- Choose a pivot once for each sprite and keep it identical across every frame in its animation.
- Spritesheet layout: Grid sizes vary by clip; each atlas JSON records the exact sheet dimensions and frame rectangles. Import only the frames listed in JSON.
- If an engine or target device cannot accept a sheet of this size, use individual PNG frames or re-export smaller frame canvases.

## Godot — AnimatedSprite2D

1. Copy the desired `png/frames/<sprite>/<clip>/` folder into the project.
2. Add an `AnimatedSprite2D` node and create a `SpriteFrames` resource.
3. Create one animation for each delivered clip. Add its numbered PNGs in ascending order, from `000.png` onward.
4. Set the animation speed to the clip's fps and enable looping for clips whose `loop` value is true.
5. Keep the sprite centered consistently and set an offset or parent anchor to position its feet. Add collision shapes and gameplay logic separately.

For a spritesheet workflow, use the SpriteFrames editor's sprite-sheet frame selector. Divide the selected sheet into its documented columns and rows and select the occupied cells in row-major order, left to right and then top to bottom. Leave the unused transparent cell unselected.

## Unity — Sprite Editor and Animation

1. Copy the selected PNG sheet into `Assets`. In its texture import settings, choose a sprite texture type and multiple-sprite mode; retain its alpha and sufficient maximum texture size.
2. Open the Sprite Editor and slice by cell size using the frame width and height from `pack.json` (512 × 512 pixels for this export). Use one consistent pivot. Apply the slices.
3. Exclude unused transparent cells. Build an animation from the occupied slices in the exact order recorded in the atlas JSON. Check the first pose against `000.png`; do not rely on automatically assigned slice names to establish playback order.
4. Set the Animation clip's sample rate to the delivered fps, and enable its loop setting when the manifest's `loop` flag is true.
5. Set a consistent pixels-per-unit value across the pack to choose your game's world scale. Add an Animator/controller, colliders and gameplay behavior as needed.

An alternative is to import the separate numbered PNG frames as single sprites and create the animation from them in numeric order. The TexturePacker-style JSON is reference metadata here; importing it directly requires a compatible importer or your own conversion.

## Phaser — JSON atlas

Each `spritesheets/*.json` is a JSON-hash atlas paired with the same-named PNG. Frame keys include the sprite, clip and three-digit frame number. For example, the first delivered clip can be loaded and animated with:

```js
// In preload():
this.load.atlas(
  'sefu-caravan-master-walk',
  'spritesheets/sefu-caravan-master-walk.png',
  'spritesheets/sefu-caravan-master-walk.json'
);

// In create():
const textureKey = 'sefu-caravan-master-walk';
const orderedFrames = Array.from({ length: 32 }, (_, index) =>
  'sefu-caravan-master-walk-' + String(index).padStart(3, '0') + '.png'
);
this.anims.create({
  key: textureKey,
  frames: orderedFrames.map(frame => ({ key: textureKey, frame })),
  frameRate: 16,
  repeat: -1
});
const sprite = this.add.sprite(400, 300, textureKey);
sprite.play(textureKey);
```

Use the manifest to create one animation per clip. Serve the assets through your game development server so browser image requests can load normally. The atlas records untrimmed source dimensions and top-left frame rectangles; no empty padding cell appears in its frame list.

## Backgrounds and static props

Load `backgrounds/*.png` as ordinary opaque scene images. Preserve their aspect ratio and decide their world scale and camera coverage in your project. They are flat illustrations, so build additional parallax layers or collision geometry separately.

Load the two categories of static image from `png/static/`: poster frames of animated sprites and props with no animation clips. The manifest identifies the true static props through an empty `clips` array; no fabricated animations are included for them.
