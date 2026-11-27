import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';

export default function CameraModal({ onCapture, onClose, single = false }) {
  const video = useRef(null);
  const stream = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        stream.current?.getTracks().forEach((t) => t.stop());
        setReady(false);
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        video.current.srcObject = s;
        await video.current.play();
        setReady(true);
      } catch (e) { setError(e.message || 'Camera not available. Allow camera permission or use Gallery.'); }
    })();
    return () => { cancelled = true; };
  }, [facing]);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  const snap = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((blob) => {
      if (!blob) return;
      onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      setCount((n) => n + 1);
      if (single) onClose();
    }, 'image/jpeg', 0.92);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black">
      <div className="flex items-center justify-between p-3 text-white">
        <span className="text-sm">{single ? 'Retake photo' : `Photos taken: ${count}`}</span>
        <button onClick={onClose} className="rounded-full bg-white/20 p-2"><X size={20} /></button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} playsInline muted className="h-full w-full object-contain" />
        {error && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-white">{error}</div>}
      </div>
      <div className="flex items-center justify-around p-5">
        <button onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')} className="rounded-full bg-white/20 p-3 text-white" title="Switch camera"><RefreshCw size={22} /></button>
        <button onClick={snap} disabled={!ready} className="h-16 w-16 rounded-full border-4 border-white bg-white/90 disabled:opacity-40" title="Capture"><Camera className="mx-auto text-slate-800" /></button>
        <button onClick={onClose} className="rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white">Done</button>
      </div>
    </div>
  );
}
