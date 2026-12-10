// Vite and Vitest configuration.
//
// loadEnv(mode, root, '') reads every variable in .env, but only here, in
// Node. Vite only ever copies variables starting with "VITE_" into browser
// code, and TIMETABLE_ICS_URL deliberately has no such prefix, so the secret
// stays on the server and is handed only to the /api/timetable plugin.
import { defineConfig, loadEnv } from 'vite';
import { timetableApi } from './server/devApi.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [timetableApi(env.TIMETABLE_ICS_URL)],
    test: {
      include: ['tests/**/*.test.ts'],
    },
  };
});
