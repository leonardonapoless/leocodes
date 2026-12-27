import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { loadYouTubeApi, YT } from '../../utils/loadYouTubeApi';
import {
    clearMediaSessionActions,
    setMediaSessionAction,
    setMediaSessionMetadata,
    setMediaSessionPlaybackState,
    setMediaSessionPosition,
} from '../../utils/mediaSession';

interface VideoPlayerProps {
    videoId: string;
    aspectRatio?: number;
    isMobile?: boolean;
    isActive?: boolean;
    onPlay?: () => void;
    onPause?: () => void;
    shouldPause?: boolean;
    hasMediaSession?: boolean;
}

const CHROME_CROP_PX = 300;
const DEFAULT_ASPECT_RATIO = 16 / 9;
const ARROW_SEEK_SECONDS = 5;

const VideoPlayer = ({
    videoId,
    aspectRatio = DEFAULT_ASPECT_RATIO,
    isMobile = false,
    isActive = true,
    onPlay,
    onPause,
    shouldPause = false,
    hasMediaSession,
}: VideoPlayerProps) => {
    const playerRef = useRef<YT.Player | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [hasStarted, setHasStarted] = useState(false);
    const [isEnded, setIsEnded] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(false);
    const ownsMediaSession = hasMediaSession ?? (!shouldPause && isPlaying);
    const [volume, setVolume] = useState(50);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [isReady, setIsReady] = useState(false);
    const animationFrameRef = useRef<number | null>(null);
    const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const onPlayRef = useRef(onPlay);
    const onPauseRef = useRef(onPause);

    useEffect(() => {
        onPlayRef.current = onPlay;
    }, [onPlay]);

    useEffect(() => {
        onPauseRef.current = onPause;
    }, [onPause]);

    useEffect(() => {
        if (shouldPause && isPlaying && playerRef.current) {
            playerRef.current.pauseVideo();
            setIsPlaying(false);
        }
    }, [shouldPause, isPlaying]);

    const onPlayerReady = (event: YT.PlayerEvent) => {
        setIsReady(true);
        setDuration(event.target.getDuration());
        event.target.setVolume(volume);
        event.target.playVideo();
    };

    const onPlayerStateChange = (event: YT.OnStateChangeEvent) => {
        const playing = event.data === 1;
        setIsPlaying(playing);
        if (playing) {
            setHasStarted(true);
            setIsEnded(false);
            setDuration(event.target.getDuration());
            if (onPlayRef.current) onPlayRef.current();
        } else if (event.data === 0) {
            setIsEnded(true);
            setHasStarted(false);
            if (onPauseRef.current) onPauseRef.current();
        } else if (event.data === 2) {
            if (onPauseRef.current) onPauseRef.current();
        }
    };

    useEffect(() => {
        let isMounted = true;
        let playerInstance: YT.Player | null = null;

        const init = async () => {
            try {
                const yt = await loadYouTubeApi();

                if (!isMounted) return;

                playerInstance = new yt.Player(`youtube-player-${videoId}`, {
                    height: '100%',
                    width: '100%',
                    videoId: videoId,
                    playerVars: {
                        autoplay: 1,
                        playsinline: 1,
                        controls: 0,
                        modestbranding: 1,
                        rel: 0,
                        iv_load_policy: 3,
                        cc_load_policy: 0,
                        fs: 0,
                        disablekb: 1,
                        origin: window.location.origin,
                    },
                    events: {
                        onReady: onPlayerReady,
                        onStateChange: onPlayerStateChange
                    }
                });

                playerRef.current = playerInstance;

            } catch (error) {
                console.error("Failed to load YouTube API", error);
            }
        };

        init();

        return () => {
            isMounted = false;
            if (playerInstance) {
                playerInstance.destroy();
                playerRef.current = null;
            }
            if (onPauseRef.current) onPauseRef.current();
        };
    }, [videoId]);

    useEffect(() => {
        const updateTime = () => {
            if (playerRef.current && isPlaying) {
                const time = playerRef.current.getCurrentTime();
                setCurrentTime(time);
                animationFrameRef.current = requestAnimationFrame(updateTime);
            }
        };

        if (isPlaying) {
            animationFrameRef.current = requestAnimationFrame(updateTime);
        } else {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
        }

        return () => {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
        };
    }, [isPlaying]);

    useEffect(() => {
        return () => {
            if (controlsTimeoutRef.current) {
                clearTimeout(controlsTimeoutRef.current);
            }
        };
    }, []);

    const togglePlay = () => {
        if (!isReady || !playerRef.current) return;
        if (isPlaying) {
            playerRef.current.pauseVideo();
        } else {
            playerRef.current.playVideo();
        }
    };

    const handleStop = () => {
        if (!isReady || !playerRef.current) return;
        playerRef.current.stopVideo();
        setIsPlaying(false);
        setHasStarted(false);
        setIsEnded(false);
        setCurrentTime(0);
    };

    const handleVolumeChange = (e: ChangeEvent<HTMLInputElement>) => {
        const newVolume = Number(e.target.value);
        setVolume(newVolume);
        if (playerRef.current) {
            playerRef.current.setVolume(newVolume);
        }
    };

    const handleSeek = (e: ChangeEvent<HTMLInputElement>) => {
        const newTime = parseFloat(e.target.value);
        setCurrentTime(newTime);
        if (playerRef.current) {
            playerRef.current.seekTo(newTime, true);
            if (ownsMediaSession) {
                setMediaSessionPosition(playerRef.current.getDuration() || duration, newTime);
            }
        }
    };

    const formatTime = (time: number) => {
        const minutes = Math.floor(time / 60);
        const seconds = Math.floor(time % 60);
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    };

    const mediaActionsRef = useRef({
        play: () => {},
        pause: () => {},
        stop: () => {},
        seekBy: (_delta: number) => {},
        seekTo: (_time: number) => {},
    });

    useEffect(() => {
        mediaActionsRef.current = {
            play: () => {
                if (isReady && playerRef.current) playerRef.current.playVideo();
            },
            pause: () => {
                if (isReady && playerRef.current) playerRef.current.pauseVideo();
            },
            stop: () => handleStop(),
            seekBy: (delta: number) => {
                if (!isReady || !playerRef.current) return;
                const current = playerRef.current.getCurrentTime();
                const total = playerRef.current.getDuration() || duration;
                const target = Math.max(0, Math.min(current + delta, total));
                playerRef.current.seekTo(target, true);
                setCurrentTime(target);
                setMediaSessionPosition(total, target);
            },
            seekTo: (time: number) => {
                if (!isReady || !playerRef.current || !Number.isFinite(time)) return;
                const total = playerRef.current.getDuration() || duration;
                const target = Math.max(0, Math.min(time, total));
                playerRef.current.seekTo(target, true);
                setCurrentTime(target);
                setMediaSessionPosition(total, target);
            },
        };
    });

    // Keyboard seek (Left/Right arrows ±5s, matching YouTube) when window is active
    useEffect(() => {
        if (!isActive) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            const target = e.target as HTMLElement | null;
            if (
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable)
            ) {
                return;
            }

            e.preventDefault();
            mediaActionsRef.current.seekBy(e.key === 'ArrowRight' ? ARROW_SEEK_SECONDS : -ARROW_SEEK_SECONDS);
            setControlsVisible(true);
            if (controlsTimeoutRef.current) {
                clearTimeout(controlsTimeoutRef.current);
                controlsTimeoutRef.current = null;
            }
            if (isPlaying) {
                controlsTimeoutRef.current = setTimeout(() => {
                    setControlsVisible(false);
                }, 1200);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isActive, isPlaying]);

    // Media Session API for OS hardware media keys while video owns session
    useEffect(() => {
        if (!ownsMediaSession) return;

        setMediaSessionAction('play', () => mediaActionsRef.current.play());
        setMediaSessionAction('pause', () => mediaActionsRef.current.pause());
        setMediaSessionAction('stop', () => mediaActionsRef.current.stop());
        setMediaSessionAction('seekbackward', (details) => mediaActionsRef.current.seekBy(-(details.seekOffset || 10)));
        setMediaSessionAction('seekforward', (details) => mediaActionsRef.current.seekBy(details.seekOffset || 10));
        setMediaSessionAction('seekto', (details) => {
            if (typeof details.seekTime === 'number') {
                mediaActionsRef.current.seekTo(details.seekTime);
            }
        });
        clearMediaSessionActions(['previoustrack', 'nexttrack']);

        return () => {
            clearMediaSessionActions(['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto']);
        };
    }, [ownsMediaSession]);

    // Sync Media Session metadata and playback state
    useEffect(() => {
        if (!ownsMediaSession) return;

        const player = playerRef.current as (YT.Player & { getVideoData?: () => { title?: string; author?: string } }) | null;
        const data = player?.getVideoData?.();
        setMediaSessionMetadata({
            title: data?.title || 'Video',
            artist: data?.author || '',
            artwork: [
                {
                    src: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
                    sizes: '480x360',
                    type: 'image/jpeg',
                },
            ],
        });
        setMediaSessionPlaybackState(isPlaying ? 'playing' : 'paused');
    }, [ownsMediaSession, isPlaying, isReady, videoId]);

    // Sync Media Session position state on play/pause or duration changes
    useEffect(() => {
        if (!ownsMediaSession || !isReady || !playerRef.current) return;
        setMediaSessionPosition(duration, playerRef.current.getCurrentTime());
    }, [ownsMediaSession, isReady, isPlaying, duration]);

    const showCover = !hasStarted || isEnded;
    const isPortrait = aspectRatio < 1;

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                height: isMobile ? 'auto' : '100%',
                width: '100%',
                background: '#000',
                position: 'relative',
            }}
            onMouseEnter={() => {
                if (isMobile) return;
                if (controlsTimeoutRef.current) {
                    clearTimeout(controlsTimeoutRef.current);
                    controlsTimeoutRef.current = null;
                }
                setControlsVisible(true);
            }}
            onMouseLeave={() => {
                if (isMobile) return;
                if (isPlaying) {
                    controlsTimeoutRef.current = setTimeout(() => {
                        setControlsVisible(false);
                    }, 1200);
                }
            }}
        >
            <div
                style={{
                    flex: isMobile ? undefined : 1,
                    minHeight: 0,
                    position: 'relative',
                    overflow: 'hidden',
                    width: '100%',
                    background: '#000',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    containerType: isMobile ? undefined : 'size',
                }}
            >
                <div
                    style={
                        isMobile
                            ? {
                                position: 'relative',
                                overflow: 'hidden',
                                width: isPortrait ? 'auto' : '100%',
                                height: isPortrait ? '65vh' : 'auto',
                                maxWidth: '100%',
                                aspectRatio: `${aspectRatio}`,
                                background: '#000',
                            }
                            : {
                                position: 'relative',
                                overflow: 'hidden',
                                width: `min(100cqw, calc(100cqh * ${aspectRatio}))`,
                                height: `min(100cqh, calc(100cqw / ${aspectRatio}))`,
                                background: '#000',
                            }
                    }
                >
                    <div
                        style={{
                            position: 'absolute',
                            left: 0,
                            top: `-${CHROME_CROP_PX}px`,
                            width: '100%',
                            height: `calc(100% + ${CHROME_CROP_PX * 2}px)`,
                            pointerEvents: 'none',
                            zIndex: 1,
                        }}
                    >
                        <div id={`youtube-player-${videoId}`} style={{ width: '100%', height: '100%' }}></div>
                    </div>
                </div>

                <div
                    onClick={togglePlay}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'transparent',
                        cursor: 'pointer',
                        zIndex: 5
                    }}
                ></div>

                {showCover && (
                    <div
                        onClick={togglePlay}
                        style={{
                            position: 'absolute',
                            inset: 0,
                            background: '#000',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: isReady ? 'pointer' : 'default',
                            zIndex: 6,
                            fontFamily: 'Chicago, sans-serif',
                            fontSize: '12px',
                        }}
                    >
                        {isReady ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    togglePlay();
                                }}
                                style={{
                                    minWidth: '80px',
                                    height: '28px',
                                    padding: '0 14px',
                                    border: '2px solid',
                                    borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                                    backgroundColor: '#c0c0c0',
                                    color: '#000',
                                    cursor: 'pointer',
                                    fontFamily: 'Chicago, sans-serif',
                                    fontSize: '12px',
                                }}
                            >
                                {isEnded ? 'Replay' : 'Play'}
                            </button>
                        ) : (
                            <span style={{ color: '#c0c0c0' }}>Loading...</span>
                        )}
                    </div>
                )}
            </div>

            <div
                style={{
                    position: isMobile ? 'relative' : 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    minHeight: '40px',
                    backgroundColor: '#f6f5ecff',
                    borderTop: '2px solid #dfdfdf',
                    display: 'flex',
                    alignItems: 'center',
                    padding: isMobile ? '6px 8px' : '0 10px',
                    gap: '8px',
                    fontFamily: 'Chicago, sans-serif',
                    fontSize: '12px',
                    zIndex: 10,
                    transition: 'opacity 0.2s ease',
                    opacity: isMobile || !isPlaying || controlsVisible ? 1 : 0,
                    pointerEvents: isMobile || !isPlaying || controlsVisible ? 'auto' : 'none',
                    flexWrap: 'wrap'
                }}
                className={`video-controls video-controls-${videoId}`}
            >
                <button
                    onClick={togglePlay}
                    style={{
                        minWidth: '50px',
                        height: '24px',
                        border: '2px solid',
                        borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                        backgroundColor: '#c0c0c0',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        whiteSpace: 'nowrap'
                    }}
                >
                    {isPlaying ? 'Pause' : 'Play'}
                </button>

                <button
                    onClick={handleStop}
                    style={{
                        minWidth: '50px',
                        height: '24px',
                        border: '2px solid',
                        borderColor: '#dfdfdf #404040 #404040 #dfdfdf',
                        backgroundColor: '#c0c0c0',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        whiteSpace: 'nowrap'
                    }}
                >
                    Stop
                </button>

                <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '5px', minWidth: '130px' }}>
                    <span style={{ minWidth: '35px', fontSize: '11px' }}>{formatTime(currentTime)}</span>
                    <input
                        type="range"
                        min="0"
                        max={duration || 100}
                        step="0.1"
                        value={currentTime}
                        onChange={handleSeek}
                        className="video-seek-slider"
                        style={{
                            flex: 1,
                            height: '12px',
                            WebkitAppearance: 'none',
                            appearance: 'none',
                            background: '#4a4a4a',
                            outline: 'none',
                            border: '1px solid #2a2a2a',
                            borderRadius: '0',
                            cursor: 'pointer'
                        }}
                    />
                    <span style={{ minWidth: '35px', fontSize: '11px' }}>{formatTime(duration)}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: '80px' }}>
                    <span style={{ fontSize: '11px' }}>Vol</span>
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={volume}
                        onChange={handleVolumeChange}
                        className="video-volume-slider"
                        style={{
                            width: '100%',
                            height: '12px',
                            WebkitAppearance: 'none',
                            appearance: 'none',
                            background: '#4a4a4a',
                            outline: 'none',
                            border: '1px solid #2a2a2a',
                            borderRadius: '0',
                            cursor: 'pointer'
                        }}
                    />
                </div>
            </div>

            <style>{`
                .video-seek-slider::-webkit-slider-thumb,
                .video-volume-slider::-webkit-slider-thumb {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 14px;
                    height: 14px;
                    background: #c0c0c0;
                    cursor: pointer;
                    border: 2px solid;
                    border-color: #dfdfdf #404040 #404040 #dfdfdf;
                    border-radius: 0;
                }
                
                .video-seek-slider::-moz-range-thumb,
                .video-volume-slider::-moz-range-thumb {
                    width: 14px;
                    height: 14px;
                    background: #c0c0c0;
                    cursor: pointer;
                    border: 2px solid;
                    border-color: #dfdfdf #404040 #404040 #dfdfdf;
                    border-radius: 0;
                }
                
                @media (max-width: 500px) {
                    .video-controls-${videoId} {
                        height: auto !important;
                        padding: 5px !important;
                    }
                }
            `}</style>
        </div>
    );
};

export default VideoPlayer;
