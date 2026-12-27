export function setMediaSessionAction(
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null
): void {
    if (!('mediaSession' in navigator)) return;
    try {
        navigator.mediaSession.setActionHandler(action, handler);
    } catch {
        // Action not supported in this browser
    }
}

export function clearMediaSessionActions(actions: readonly MediaSessionAction[]): void {
    for (const action of actions) {
        setMediaSessionAction(action, null);
    }
}

export function setMediaSessionMetadata(init: MediaMetadataInit): void {
    if (!('mediaSession' in navigator) || !('MediaMetadata' in window)) return;
    navigator.mediaSession.metadata = new MediaMetadata(init);
}

export function setMediaSessionPlaybackState(state: MediaSessionPlaybackState): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = state;
}

export function setMediaSessionPosition(
    duration: number,
    position: number,
    playbackRate = 1
): void {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (typeof ms.setPositionState !== 'function') return;
    if (!Number.isFinite(duration) || duration <= 0) return;

    const safePosition = Number.isFinite(position)
        ? Math.max(0, Math.min(position, duration))
        : 0;

    try {
        ms.setPositionState({
            duration,
            playbackRate,
            position: safePosition,
        });
    } catch {
        // Ignore transient invalid position state
    }
}
