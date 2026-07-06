/**
 * Prefix a public/ asset URL with the deployment base path. GitHub Pages
 * serves the site under /<repo-name>, and Next.js does NOT apply basePath to
 * next/image src or runtime-built URLs — so every public asset reference goes
 * through here. The value is inlined at build time from next.config.ts.
 */
export function withBasePath(path: string): string {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
}
