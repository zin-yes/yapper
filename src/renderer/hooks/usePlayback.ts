// Playback is owned by PlaybackProvider so a single PcmPlayer serves every route.
// `usePlayback` is kept as the ergonomic hook name used throughout the renderer.
export { usePlaybackContext as usePlayback } from './PlaybackProvider'
