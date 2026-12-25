'use client';
import { useState, useRef, useCallback, useEffect } from 'react';
import SOSModal from './SOSModal';
import { prepareSosAudio, startSosAlarm, stopSosAlarm, triggerVibration } from '@/lib/sosAlarm';

interface SOSButtonProps {
  userName?: string;
  busId?: string;
  location?: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function SOSButton({ userName, busId, location, size = 'lg' }: SOSButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [triggered, setTriggered] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [soundAvailable, setSoundAvailable] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdStart = useRef(0);
  const active = useRef(false);
  const pointer = useRef<number | null>(null);
  const keyHeld = useRef<string | null>(null);
  const triggerButton = useRef<HTMLButtonElement>(null);
  const HOLD_DURATION = 3000; // Original Karthik branch: 3 seconds.

  const sizeMap = {
    sm: 'w-20 h-20 text-base',
    md: 'w-28 h-28 text-lg',
    lg: 'w-36 h-36 text-xl',
  };

  const cancelHold = useCallback(() => {
    if (holdTimer.current !== null) clearInterval(holdTimer.current);
    holdTimer.current = null;
    pointer.current = null;
    keyHeld.current = null;
    setHolding(false);
    setProgress(0);
  }, []);

  const startHold = useCallback(() => {
    if (active.current || holdTimer.current !== null) return;
    // Browser gesture: no oscillators start here, so a short press is silent.
    prepareSosAudio();
    setHolding(true);
    holdStart.current = performance.now();
    holdTimer.current = setInterval(() => {
      const elapsed = performance.now() - holdStart.current;
      setProgress(Math.min((elapsed / HOLD_DURATION) * 100, 100));
      if (elapsed >= HOLD_DURATION) {
        clearInterval(holdTimer.current!);
        holdTimer.current = null;
        if (active.current) return;
        active.current = true;
        setHolding(false);
        setProgress(0);
        setTriggered(true);
        setShowModal(true);
        try { startSosAlarm(0.8); setSoundAvailable(true); } catch { stopSosAlarm(); }
        try { triggerVibration(); } catch {}
      }
    }, 50);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) cancelHold();
    };
    window.addEventListener('blur', cancelHold);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', cancelHold);
      document.removeEventListener('visibilitychange', onVisibility);
      if (holdTimer.current !== null) clearInterval(holdTimer.current);
      if (active.current) stopSosAlarm();
    };
  }, [cancelHold]);

  const handleDismiss = useCallback(() => {
    stopSosAlarm();
    try { navigator.vibrate?.(0); } catch {}
    cancelHold();
    active.current = false;
    setShowModal(false);
    setTriggered(false);
    setSoundAvailable(false);
    triggerButton.current?.focus();
  }, [cancelHold]);

  const circumference = 2 * Math.PI * 52; // r=52

  return (
    <>
      <div className="relative inline-flex items-center justify-center">
        {/* Outer pulse rings when triggered */}
        {triggered && (
          <>
            <div className="absolute w-48 h-48 rounded-full border-2 border-red-500/30 animate-ping" />
            <div className="absolute w-40 h-40 rounded-full border-2 border-red-500/40 animate-ping" style={{animationDelay:'0.3s'}} />
          </>
        )}

        {/* Progress ring SVG */}
        <svg aria-hidden="true" className="absolute pointer-events-none" width="148" height="148" viewBox="0 0 148 148" style={{transform:'rotate(-90deg)'}}>
          {/* Track */}
          <circle cx="74" cy="74" r="52" fill="none" stroke="rgba(239,68,68,0.15)" strokeWidth="4" />
          {/* Progress */}
          <circle
            cx="74" cy="74" r="52"
            fill="none"
            stroke={holding ? '#ef4444' : 'transparent'}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference - (circumference * progress) / 100}
            style={{transition: 'stroke-dashoffset 0.05s linear'}}
          />
        </svg>

        {/* Main button */}
        <button
          type="button"
          ref={triggerButton}
          aria-label="SOS"
          aria-describedby="sos-hold-instruction"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0 || active.current || holdTimer.current !== null) return;
            pointer.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            startHold();
          }}
          onPointerMove={event => {
            if (pointer.current !== event.pointerId || active.current) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) cancelHold();
          }}
          onPointerUp={event => {
            if (pointer.current !== event.pointerId) return;
            // iOS may grant audio activation on release rather than pointer-down.
            if (active.current) prepareSosAudio();
            cancelHold();
          }}
          onPointerCancel={cancelHold}
          onLostPointerCapture={cancelHold}
          onKeyDown={event => {
            if (event.key !== ' ' && event.key !== 'Enter') return;
            event.preventDefault();
            if (event.repeat || active.current || holdTimer.current !== null) return;
            keyHeld.current = event.key;
            startHold();
          }}
          onKeyUp={event => {
            if (event.key !== keyHeld.current) return;
            event.preventDefault();
            if (active.current) prepareSosAudio();
            cancelHold();
          }}
          onBlur={()=>{if(!active.current) cancelHold();}}
          onContextMenu={event => event.preventDefault()}
          className={`relative ${sizeMap[size]} rounded-full font-black text-white select-none transition-all duration-200 ${
            triggered
              ? 'bg-red-600 shadow-[0_0_40px_rgba(239,68,68,0.8)] scale-95'
              : holding
              ? 'bg-red-600 scale-95 shadow-[0_0_30px_rgba(239,68,68,0.6)]'
              : 'bg-red-500 hover:bg-red-600 shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:shadow-[0_0_30px_rgba(239,68,68,0.6)]'
          }`}
          style={{
            touchAction: "none",
            animation: triggered ? 'sosBtnPulse 0.8s ease-in-out infinite' : undefined,
          }}
        >
          <span className="block leading-none">SOS</span>
          {holding && (
            <span className="block text-[10px] font-normal mt-1 opacity-80">
              {Math.ceil((HOLD_DURATION - (progress / 100) * HOLD_DURATION) / 1000)}s
            </span>
          )}
        </button>
      </div>

      <span id="sos-hold-instruction" className="sr-only">Press and hold for three seconds to activate the local alarm.</span>
      {showModal && (
        <SOSModal
          onDismiss={handleDismiss}
          userName={userName}
          busId={busId}
          location={location}
          soundAvailable={soundAvailable}
        />
      )}

      <style>{`
        @keyframes sosBtnPulse {
          0%,100% { box-shadow: 0 0 20px rgba(239,68,68,0.6); }
          50%      { box-shadow: 0 0 50px rgba(239,68,68,0.9), 0 0 80px rgba(239,68,68,0.4); }
        }
      `}</style>
    </>
  );
}
