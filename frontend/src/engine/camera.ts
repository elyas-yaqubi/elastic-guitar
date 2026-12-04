// Webcam capture. The <video> element is never shown; the renderer draws its
// frames (mirrored) onto the canvas, and MediaPipe reads frames from it.

export class CameraError extends Error {
  constructor(
    public readonly kind: 'denied' | 'not-found' | 'in-use' | 'unsupported' | 'unknown',
    message: string,
  ) {
    super(message);
    this.name = 'CameraError';
  }
}

export class Camera {
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true; // iOS Safari: don't go fullscreen
    this.video.muted = true;
  }

  /** Starts (or restarts) the camera at roughly the requested resolution. */
  async start(width: number, height: number): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new CameraError('unsupported', 'This browser cannot access a camera (HTTPS required).');
    }
    this.stop();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: width }, height: { ideal: height } },
      });
    } catch (err) {
      throw toCameraError(err);
    }
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  /** True once the video has real frames with known dimensions. */
  get ready(): boolean {
    return this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && this.video.videoWidth > 0;
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

// getUserMedia rejects with DOMException names documented on MDN:
// https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia#exceptions
function toCameraError(err: unknown): CameraError {
  const name = err instanceof DOMException ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new CameraError('denied', 'Camera permission was denied.');
    case 'NotFoundError':
    case 'OverconstrainedError':
      return new CameraError('not-found', 'No camera was found.');
    case 'NotReadableError':
      return new CameraError('in-use', 'The camera is in use by another app.');
    default:
      return new CameraError('unknown', `Could not start the camera (${String(err)}).`);
  }
}
