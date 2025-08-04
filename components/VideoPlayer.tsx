import { useRef, useEffect } from 'react';

interface VideoPlayerProps {
  src: string;
  autoPlay?: boolean;
  controls?: boolean;
  className?: string;
}

export default function VideoPlayer({ src, autoPlay = false, controls = true, className = '' }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && autoPlay) {
      videoRef.current.play().catch(error => {
        console.error('Error playing video:', error);
      });
    }
  }, [autoPlay]);

  return (
    <div className="relative w-full max-w-[360px] mx-auto">
      <div className="relative aspect-[9/16] bg-black rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          src={src}
          className="w-full h-full object-contain"
          controls={controls}
          autoPlay={autoPlay}
        />
      </div>
    </div>
  );
} 