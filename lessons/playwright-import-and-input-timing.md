Browser tests: load Playwright with createRequire (a bare ESM import fails here), and wait one frame after a key press before reading state.

- `import { chromium } from 'playwright'` throws ERR_MODULE_NOT_FOUND in .mjs files because the package is installed globally (NODE_PATH); `createRequire(import.meta.url)('playwright')` works.
- `page.keyboard.press()` sends keydown and keyup inside one animation frame. A game that samples held keys per frame misses the tap, so latch presses until the next simulation step, and in tests wait about 100 ms before asserting on state changed by a key.
- `node --test` prints `console.log` from tests as `# ...` diagnostic lines; grep for those to collect measured numbers.
