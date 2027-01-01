export const MR_WHITE = {
  setup: '/mr-white',
  play: '/mr-white/play',
  results: '/mr-white/results',
} as const;

export function isMrWhitePlay(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === MR_WHITE.play;
}
