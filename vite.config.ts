// Vite and Vitest configuration.
//
// loadEnv(mode, root, '') reads every variable in .env, but only here, in
// Node. Vite only ever copies variables starting with "VITE_" into browser
// code, and TIMETABLE_ICS_URL deliberately has no such prefix, so the secret
// stays on the server and is handed only to the /api/timetable plugin.
import { defineConfig, loadEnv } from 'vite';
import { timetableApi } from './server/devApi.ts';
import { floorplanSources } from './server/sources.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // floorplanSources serves the (uncommitted) floor-plan images to the
    // dev-only viewer at /floorplans.html; it does nothing in `vite build`.
    // The build only includes index.html, so the viewer is not shipped.
    plugins: [timetableApi(env.TIMETABLE_ICS_URL), floorplanSources(env.FLOORPLAN_SOURCES_DIR)],
    test: {
      include: ['tests/**/*.test.ts'],
    },
  };
});
