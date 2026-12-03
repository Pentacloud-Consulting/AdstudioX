'use client';

import React, { useMemo, useRef, useEffect, useCallback } from 'react';

/* 1️⃣ Fallback SVG */
const FALLBACK =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" ' +
  'width="200" height="270"><rect width="100%" height="100%" ' +
  'fill="%23fff7ed"/><text x="50%" y="50%" dominant-baseline="middle"' +
  ' text-anchor="middle" fill="%23ea580c" font-size="16">Social Media Reel</text></svg>';

/* Curated Social Media / Creator / Reel Visuals */
const SOCIAL_MEDIA_IMAGES = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=800',
];

/* 2️⃣ Config */
const CARD_W = 200;
const CARD_H = 270;
const RADIUS = 260;
const TILT_SENSITIVITY = 8;
const DRAG_SENSITIVITY = 0.45;
const INERTIA_FRICTION = 0.94;
const AUTOSPIN_SPEED = 0.14;

/* 3️⃣ Card Component */
interface CardProps {
  src: string;
  transform: string;
  cardW: number;
  cardH: number;
}

const Card = React.memo(({ src, transform, cardW, cardH }: CardProps) => (
  <div
    className="absolute"
    style={{
      width: cardW,
      height: cardH,
      transform,
      transformStyle: 'preserve-3d',
      willChange: 'transform',
    }}
  >
    <div
      className="relative w-full h-full rounded-2xl overflow-hidden isolate border border-orange-200/70 shadow-[0_18px_40px_rgba(20,18,16,0.12)] transition-transform duration-300 hover:scale-105 hover:shadow-[0_22px_50px_rgba(234,88,12,0.22)] hover:border-orange-500/60 hover:z-20 group"
      style={{
        backfaceVisibility: 'hidden',
        clipPath: 'inset(0 round 16px)',
      }}
    >
      <img
        src={src}
        alt="Social Media Reel"
        width={cardW}
        height={cardH}
        className="w-full h-full rounded-2xl object-cover transition-transform duration-500 group-hover:scale-110 pointer-events-none"
        loading="eager"
        draggable="false"
        onError={(e) => {
          e.currentTarget.src = FALLBACK;
        }}
      />
      {/* Subtle warm editorial glass reflection */}
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-t from-[#1C120C]/45 via-transparent to-white/10 pointer-events-none" />
    </div>
  </div>
));

Card.displayName = 'Card';

/* 4️⃣ Main 3D Carousel Component */
interface ThreeDCarouselProps {
  images?: string[];
  radius?: number;
  cardW?: number;
  cardH?: number;
  className?: string;
}

const ThreeDCarousel = React.memo(
  ({
    images = SOCIAL_MEDIA_IMAGES,
    radius = RADIUS,
    cardW = CARD_W,
    cardH = CARD_H,
    className = '',
  }: ThreeDCarouselProps) => {
    const parentRef = useRef<HTMLDivElement>(null);
    const wheelRef = useRef<HTMLDivElement>(null);

    const rotationRef = useRef(0);
    const tiltRef = useRef(0);
    const targetTiltRef = useRef(0);
    const velocityRef = useRef(0);
    const isDraggingRef = useRef(false);
    const dragStartRef = useRef(0);
    const initialRotationRef = useRef(0);
    const animationFrameRef = useRef<number | null>(null);

    // Main animation loop: always auto-rotates smoothly when not dragging
    useEffect(() => {
      const animate = () => {
        if (!isDraggingRef.current) {
          // If flung with drag velocity, smoothly glide down to autospin speed
          if (Math.abs(velocityRef.current) > 0.05) {
            rotationRef.current += velocityRef.current;
            velocityRef.current *= INERTIA_FRICTION;
          } else {
            // Continual smooth auto-rotation
            rotationRef.current += AUTOSPIN_SPEED;
          }
        }

        // Smooth tilt damping
        tiltRef.current += (targetTiltRef.current - tiltRef.current) * 0.08;

        if (wheelRef.current) {
          wheelRef.current.style.transform = `rotateX(${tiltRef.current}deg) rotateY(${rotationRef.current}deg)`;
        }

        animationFrameRef.current = requestAnimationFrame(animate);
      };

      animationFrameRef.current = requestAnimationFrame(animate);

      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      };
    }, []);

    // Drag handlers - strictly scoped to this container
    const handleDragStart = useCallback((clientX: number) => {
      isDraggingRef.current = true;
      velocityRef.current = 0;
      dragStartRef.current = clientX;
      initialRotationRef.current = rotationRef.current;
    }, []);

    const handleDragMove = useCallback((clientX: number) => {
      if (!isDraggingRef.current) return;
      const deltaX = clientX - dragStartRef.current;
      const newRotation = initialRotationRef.current + deltaX * DRAG_SENSITIVITY;

      velocityRef.current = newRotation - rotationRef.current;
      rotationRef.current = newRotation;
    }, []);

    const handleDragEnd = useCallback(() => {
      isDraggingRef.current = false;
      targetTiltRef.current = 0;
    }, []);

    // Mouse handlers - strictly scoped to carousel
    const onMouseDown = (e: React.MouseEvent) => handleDragStart(e.clientX);

    const onMouseMove = (e: React.MouseEvent) => {
      if (isDraggingRef.current) {
        handleDragMove(e.clientX);
      } else if (parentRef.current) {
        // Calculate tilt strictly inside the carousel box
        const rect = parentRef.current.getBoundingClientRect();
        const mouseY = e.clientY - rect.top;
        const normalizedY = (mouseY / rect.height - 0.5) * 2;
        targetTiltRef.current = -normalizedY * TILT_SENSITIVITY;
      }
    };

    const onMouseLeave = () => {
      handleDragEnd();
    };

    const onMouseUp = () => {
      handleDragEnd();
    };

    // Touch handlers
    const onTouchStart = (e: React.TouchEvent) => handleDragStart(e.touches[0].clientX);
    const onTouchMove = (e: React.TouchEvent) => handleDragMove(e.touches[0].clientX);
    const onTouchEnd = () => handleDragEnd();

    const cards = useMemo(
      () =>
        images.map((src, idx) => {
          const angle = (idx * 360) / images.length;
          return {
            key: idx,
            src,
            transform: `rotateY(${angle}deg) translateZ(${radius}px)`,
          };
        }),
      [images, radius]
    );

    return (
      <div
        ref={parentRef}
        className={`w-full h-full flex items-center justify-center overflow-hidden font-sans cursor-grab active:cursor-grabbing select-none ${className}`}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div
          className="relative flex items-center justify-center"
          style={{
            perspective: 1500,
            perspectiveOrigin: 'center',
            width: Math.max(cardW * 1.5, radius * 2.2),
            height: Math.max(cardH * 1.8, radius * 1.6),
          }}
        >
          <div
            ref={wheelRef}
            className="relative"
            style={{
              width: cardW,
              height: cardH,
              transformStyle: 'preserve-3d',
              willChange: 'transform',
              position: 'absolute',
              left: '50%',
              top: '50%',
              marginLeft: -cardW / 2,
              marginTop: -cardH / 2,
            }}
          >
            {cards.map((card) => (
              <Card
                key={card.key}
                src={card.src}
                transform={card.transform}
                cardW={cardW}
                cardH={cardH}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }
);

ThreeDCarousel.displayName = 'ThreeDCarousel';

export default ThreeDCarousel;
