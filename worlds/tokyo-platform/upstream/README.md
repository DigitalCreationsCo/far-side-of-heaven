# Kōenji Station

Walk through Tokyo’s Kōenji Station at sunset in 2026 or in the summer of 2126.

[Play the demo](https://norio.github.io/tokyo-platform/) · [Start in 2126](https://norio.github.io/tokyo-platform/?year=2126)

Mobile devices run in first person without loading VRM avatars to reduce memory usage. Move with the left stick and drag to look around.

On desktop, click to start in first person. Press **V** or click the view button to cycle through **FPS → TPS → Stream → FPS**. Look around with the **mouse** and use the **wheel** to zoom in third-person or stream mode. Use **WASD** to move relative to the camera, hold **Shift** to run or **C** to crouch, and press **T** to switch years.

The initial avatar is `public/AvatarSample_L.vrm`. Press **Esc** to release the mouse, then drop a self-contained `.vrm` file anywhere on the page to replace it. Dropped models stay in the browser. **R** restarts the walk with the current avatar. Reload the page to restore the default.

In 2126, press **F** to switch all water reflections between SSR and planar.

Press **P** or click **Stats & quality** to see the render resolution and effective pixel ratio. Press **Esc** to release the pointer. On desktop, select **PixelRatio** to render at 0.50×–2.00× the viewport dimensions, subject to the GPU texture size limit. **Auto** follows the display up to 1.60× and about 3.5 million pixels. The browser remembers your selection.

## Stream mode

From TPS, press **V** or click **TPS → Stream** and allow camera access on localhost or HTTPS. Face the camera with your shoulders in view. The avatar mirrors head movement, blinking, smiles, lip shapes, arm gestures, wrist rotation and individual finger movements. Expression and finger support depend on the VRM. Keep your fingertips, wrists and elbows in frame for best results. When an elbow is out of frame, its position is estimated.

Look straight ahead and press **N** to set your neutral head angle. **Left-drag** to orbit around the avatar and **double-click** to return to the front view without changing the zoom. Use **WASD** to walk relative to the current camera angle and hold **Shift** to run. Switching modes moves the camera around the avatar while preserving the avatar’s position and facing. Hold the same movement keys through a switch to keep walking or running in the original direction. Changing the WASD combination or releasing and pressing again uses the new camera angle.

The avatar turns its head and eyes toward the camera while following your nods and head tilts. Eye contact fades as the camera moves behind the avatar or far above or below the face. Eye movement uses the VRM's look-at settings.

Use the **wheel** to frame the shot, **T** to change the background year and **H** to hide or restore controls. Capture the browser window with OBS and add your microphone there. Tracking runs in browser workers using local models. The page requests video only and does not broadcast or record it. Press **V** again to stop the webcam and return to FPS where you are.

## Development

Run locally with Node.js 24 and a desktop browser with WebGPU.

```sh
npm ci
npm run dev
```

[MIT License](LICENSE) · [Asset credits](CREDITS.md)
