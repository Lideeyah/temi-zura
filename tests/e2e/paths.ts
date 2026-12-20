import { join } from "node:path";

const FIXTURES = join(__dirname, "..", "..", "test-results", "fixtures");

/** A camera panning across a scene with depth: near and far layers move at different speeds. */
export const FAKE_CAMERA_PATH = join(FIXTURES, "sweep-depth.y4m");

/** A camera that never moves: the same textured frame, over and over, like a laptop webcam on a desk. */
export const STATIC_CAMERA_PATH = join(FIXTURES, "sweep-static.y4m");
