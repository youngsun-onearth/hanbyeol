# Snow: runtime and verification

Open `?page=snow`. Existing camera visuals, five cloud sprites, hand/face tracking,
gravity, friction, accumulated snow, mouth fog, finger erasure, fading fog and
red winter clothes are retained. The cloud source is `public/snow-cloud.png`;
`public/snow-cloud.webp` is a lossless alternative with PNG fallback.

## Initialization correction

MediaPipe 1.2.3 consumes and clears `globalThis.ModuleFactory` after each task.
Importing the same ESM loader again returns its cached module without running
its side effects. `snow-tracker.ts` imports the factory once, restores it before
each of the three sequential task initializations, and suppresses the library's
second loader injection. The same runtime supports both worker and main-thread
execution; initializations on the main thread are serialized across restarts.

If workers, worker WebGL/OffscreenCanvas or ImageBitmap are unavailable, the app
tries cooperative main-thread inference. Each task yields before the next one.
No inference requests are queued behind a busy frame. Tracking errors leave the
camera active and display an explicit effects retry button. Camera permission,
missing hardware and insecure-origin errors remain separate camera errors.

## Optimizations that preserve content

- Model sizes, capture dimensions (640px), tracking intervals, 192-column
  collider, particle cap (1,600), 60Hz physics and drawing resolution are unchanged.
- HumanSeg distance-field construction runs in the tracking worker and transfers
  the completed Float32 field. Old viewport fields are rejected after resizing.
- Unchanged binary silhouettes reuse the exact field. Collision bucket arrays
  are pooled and a frame's identical drag coefficient is computed once.
- Empty overlays no longer clear/repaint the full screen. Cloud sizes are written
  only on resize. Camera/animation processing pauses while the tab is hidden.
- Fog decay accumulates in floating point instead of repeatedly quantizing tiny
  8-bit alpha changes, so fading cannot stall at a half-opaque canvas value.
- Native canvas blur stays unchanged. Canvas engines without `context.filter`
  use a three-box Gaussian approximation for the camera fog; this fallback is
  necessarily approximate. Old engines without roundRect use a capsule path.
- WebP reduces this cloud from 1,553,649 to 974,886 bytes, with identical alpha and
  visible RGB pixels. The original PNG remains available for older engines.

## Lossless HTTP compression

`vite build` emits `.br` and `.gz` alternatives for JS, CSS, SVG, WASM and model
files. Vite dev serves compressed MediaPipe files; Vite preview negotiates the
generated compressed files and sets correct MIME, Content-Encoding, Vary and ETag
headers. The module WASM is 14,665,738 bytes uncompressed, 3,463,278 bytes Brotli,
or 4,168,800 bytes gzip. The decoded bytes are identical.

For a different production host/CDN, enable Brotli/gzip static negotiation there;
uploading `.br` files alone does not enable compression. Never serve these files
without the matching Content-Encoding header. Keep the original uncompressed
files for clients that do not negotiate compression. Serve `.wasm` as
`application/wasm`, and do not give mutable model URLs an immutable cache policy.

## Verification and limits

Run `node --test tests/*.test.mjs` and `npm run build`.
Tests cover all three consumed ESM factories, cached restarts, partial cleanup,
cancelled compatibility inference, mask ownership, human-boundary support,
friction, sliding, snow piles, released support, mirroring/cropping, transferred
collider equality, stale resize rejection, gestures, blur and HTTP negotiation.
The optimized physics also matched every particle value of the previous version
for 1,000 particles across 240 frames with changing HumanSeg masks.

Browser QA uses Windows Edge with a synthetic camera: desktop/mobile viewports,
worker failure, missing ImageBitmap, model-download failure/retry, background
suspension, start/stop/restart, and the production build. Mobile emulation is
not physical Android/iOS or an actual host application's WebView.

An application that blocks camera permission, a device without camera/WebGL,
HTTP origins other than localhost, or host applications that forbid browser
camera access cannot be made universally compatible by website code. Actual
thermal behavior, host OS scheduling and low-end-device frame rates require
hardware measurement; zero heat and uninterrupted frames are not guaranteed.

API compatibility references:
- https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter/web_js
- https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/filter
