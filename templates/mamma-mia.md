# Mamma Mia!

Open `?page=mamma`. Other pages and Wi-Fi hosting are retained.

- Start the camera. It is a mirrored, full-stage video background.
- Show both open palms and move them apart to stretch the dough; bring them
  together to contract it. The first stable grip calibrates separation without
  resizing the existing dough. The midpoint and hand line control placement/roll.
- Extend thumb and index, curling the other three fingers. Move laterally back
  and forth to add rotational energy. Either hand can drive the spin. Reversing
  a stroke adds energy in the existing spin direction, rather than cancelling it.
- Stop moving or release the gesture: inertia decays continuously. Show two open
  hands to catch the spinning dough. “처음으로” resets the dough explicitly.
- Spinning and inertial rotation use a side view (about 76° disk inclination),
  with small continuous wobble; stretching returns smoothly to a front view.
- Open your mouth while spinning to toss the dough upward. Gravity returns it
  to the continuously tracked hand-relative position in about 1.3 seconds, while
  rotation continues. Holding the mouth open produces a single toss; close and
  reopen to toss again. Stale/missing face data cannot start a toss. The mouth's
  inner lip separation is normalized by its width with image aspect correction.
- Make an OK sign by touching thumb and index fingertips into a ring, with at
  least two of the other three fingers raised. Hold for 320ms after gesture
  stabilization. Either hand works. The dough settles horizontally, sauce and cheese
  spread, and pepperoni, olives, basil and mushrooms fall under gravity and land
  with a small damped bounce. The completed pizza tilts up for a clear view.
  Completion runs once until “처음으로”; camera stop/start preserves the pizza.
- The completed pizza enables a transparent handlebar moustache at the philtrum.
  It follows mouth width, position and face roll in the mirrored cover crop;
  losing the face hides it. Reset removes both toppings and moustache.

## Tracking and physics

MediaPipe Hand Landmarker detects two sets of 21 image-space XYZ landmarks and
21 metric/world landmarks. World-space joint angles and wrist-relative distances
classify poses independently of hand size and camera roll. A short gesture
hysteresis suppresses flicker. Palm, thumb, index and wrist positions are filtered;
velocity, direction, inter-hand distance and gesture state are computed locally.
Nearest-position association tolerates reversed detector ordering/handedness.
Brief occlusions hold the pose for 320ms; longer loss releases elastically without
resetting the mesh, its position or its angular momentum.

Stretch is a damped viscoelastic spring, limited to 2.7 times the reference span.
Relative changes in hand separation have a 1.55 gain for a stronger stretch.
The toss launch speed is 6.8 units/s with 10.5 units/s² gravity (about 2.2 units
of rise). OK completion normalizes the 3D thumb/index fingertip gap by palm size,
checks the bent index ring and the other raised fingers. It has no screen-up
requirement and rejects closed pinches, spread palms, spin poses and the former
thumb-only trigger. A brief hold prevents accidental completion.
A slow retained-strain state gives partial contraction after release. Rotation is
limited to 15 rad/s and has linear/quadratic drag. Centrifugal expansion reaches
17%; center thickness falls approximately with area while rim thickness remains.
Spin drives normal displacement, edge ripples and changing X/Y tilt as well as
rotation around the surface normal. No 2D dough image is rotated as a substitute.

## Rendering and resource handling

The raw-dough references guide the pale flour, irregular outline, soft pores and
thick rim. Native Three.js geometry has connected front, back and side faces.
Procedural colour/height textures are baked once at 768px. The vertex shader
deforms the closed mesh and transforms its normals; geometry is not rebuilt per
frame. Lighting uses a prefiltered environment and soft directional sources.

Tracking prefers a worker with one frame in flight and a 640px inference image.
The camera itself stays at its requested 1280x720 resolution. A cached ESM factory
is explicitly restored on initialization. Worker/bitmap limitations trigger a
main-thread compatibility path; tracking failure leaves a working camera active
with an effects-retry button. Camera/rendering pause when the tab is hidden;
back-forward cache restores the page and normal navigation releases resources.

Face Landmarker loads lazily when spinning or topping begins, restoring the cached WASM
factory separately from Hand Landmarker. Face inference is capped at 10Hz;
hands remain at their existing rate. Face model/inference failure leaves hands
and the camera active and exposes the retry button. Toppings use shared geometry,
instanced batches and textures baked once. Instance matrices stop updating after
landing. The transparent moustache WebP is about 114KB; the full source remains
in the image-generation output directory, outside shipped public assets.

MediaPipe tasks receive an explicit WebGL canvas: OffscreenCanvas in a worker,
HTMLCanvasElement on the main thread. This avoids repeating the failed offscreen
graphics path in embedded browsers whose DOM WebGL works but offscreen WebGL does
not. An unavailable worker canvas triggers the existing main-thread fallback;
graphics/model-load failures give distinct actionable guidance without stopping
the camera. Secure-origin browser QA reproduces the old failure with disabled
offscreen WebGL, then verifies real hand/face inference and cached restart after
the fix. The QA origin is fulfilled by Playwright; no development server is run.

Moustache asset: `public/mamma-moustache.webp`, edited from the supplied reference
with the built-in `image_gen` tool. Exact prompt: `mamma-moustache-prompt.txt`.

## Verification

Run `npm run check:pages`, `node --test tests/*.test.mjs` and `npm run build`.
Tests cover pose classification under scale/3D rotation, tracking identity and
gaps, stretch bounds/elastic memory, alternating spin/inertia, closed-mesh topology
and normals, full 21-landmark payloads and cached MediaPipe initialization.

Windows Edge QA uses a virtual camera for real MediaPipe startup/restart and
compatibility paths. Deterministic synthetic 21-point hand packets separately
exercise the entire UI-to-GPU gesture path (visible stretch, tracking gaps,
spinning, inertia and reset). These checks do not replace checking gesture
recognition with real hands, camera placement and lighting on target devices.

Camera access on another device requires an HTTPS origin and permission; plain
HTTP localhost is an exception. Browsers without WebGL2 receive an explicit 3D
support message. Supporting every embedded WebView or guaranteeing zero heat
is outside browser code's control.

Local HTTPS setup and client trust instructions: `../HTTPS-DEVELOPMENT.md`.
