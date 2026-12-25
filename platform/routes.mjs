// Shared by the browser and Node. Never serve the app shell for assets or API paths.
const pages =
  /^\/(?:create|leaders|trial|free(?:\/[\w-]+)?|player\/[\w-]+|(?:replay|review|archive)\/[1-9]\d*)\/?$/;

export function isPage(pathname) {
  return pathname === '/' || pages.test(pathname);
}
