import React, { useState, useRef, useEffect } from 'react';
import { Camera, RefreshCw, X, Check, RotateCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (base64: string) => void;
  title?: string;
}

export const CameraModal: React.FC<CameraModalProps> = ({ isOpen, onClose, onCapture, title = "Capture" }) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    stopCamera();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: mode }, 
        audio: false 
      });
      setStream(s);
      if (videoRef.current) {
        videoRef.current.srcObject = s;
      }
    } catch (err) {
      console.error("Camera access failed", err);
    }
  };

  const toggleCamera = () => {
    const newMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newMode);
    if (isOpen && !preview) {
      startCamera(newMode);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
      setPreview(null);
    }
    return () => stopCamera();
  }, [isOpen]);

  const capture = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0);
      const data = canvas.toDataURL('image/jpeg');
      setPreview(data);
      stopCamera();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-zinc-900 rounded-3xl overflow-hidden relative flex flex-col aspect-[3/4]">
            <div className="p-4 flex justify-between items-center bg-zinc-800 text-white">
              <h3 className="font-medium">{title}</h3>
              <button onClick={onClose}><X size={24} /></button>
            </div>
            
            <div className="flex-1 bg-black relative overflow-hidden">
              {!preview ? (
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline 
                  className={`w-full h-full object-cover ${facingMode === 'user' ? 'mirror' : ''}`}
                />
              ) : (
                <img src={preview} className="w-full h-full object-cover" />
              )}
            </div>

            <div className="p-8 flex justify-center items-center gap-12 bg-zinc-900 relative">
              {!preview ? (
                <>
                  <button 
                    onClick={toggleCamera}
                    className="p-4 rounded-full bg-zinc-800 text-white hover:bg-zinc-700 transition-colors"
                  >
                    <RotateCw size={24} />
                  </button>
                  <button 
                    onClick={capture}
                    className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center"
                  >
                    <div className="w-12 h-12 rounded-full bg-white transition-all active:scale-90" />
                  </button>
                  <div className="w-[56px]" /> {/* Spacer to balance the layout */}
                </>
              ) : (
                <>
                  <button 
                    onClick={() => {
                      setPreview(null);
                      startCamera();
                    }}
                    className="p-4 rounded-full bg-zinc-800 text-white"
                  >
                    <RefreshCw size={28} />
                  </button>
                  <button 
                    onClick={() => onCapture(preview.split(',')[1])}
                    className="p-4 rounded-full bg-emerald-500 text-white"
                  >
                    <Check size={28} />
                  </button>
                </>
              )}
            </div>
          </div>
          <canvas ref={canvasRef} className="hidden" />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
