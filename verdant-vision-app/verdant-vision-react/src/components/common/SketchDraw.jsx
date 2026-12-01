import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';

/**
 * Pure 2D outlined SVG line-art illustrations animated cleanly via GSAP stroke-dashoffset.
 */
export default function SketchDraw({ variant = 'wallet', size = 48 }) {
  const svgRef = useRef(null);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const ctx = gsap.context(() => {
      const paths = Array.from(svg.querySelectorAll('[data-draw="true"]'));
      paths.forEach((p) => {
        const len = typeof p.getTotalLength === 'function' ? p.getTotalLength() : 120;
        gsap.set(p, {
          strokeDasharray: len + 2,
          strokeDashoffset: len + 2,
        });
      });

      gsap.to(paths, {
        strokeDashoffset: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power2.out',
      });
    }, svgRef);

    return () => ctx.revert();
  }, [variant]);

  if (variant === 'check') {
    return (
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <circle
          data-draw="true"
          cx="24"
          cy="24"
          r="19"
          stroke="#16A34A"
          strokeWidth="2.4"
          fill="#DCFCE7"
        />
        <path
          data-draw="true"
          d="M15.5 24.5L21.5 30.5L33 18.5"
          stroke="#0F291A"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (variant === 'sprout') {
    return (
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <path
          data-draw="true"
          d="M24 41V20"
          stroke="#0F291A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          data-draw="true"
          d="M24 27C15 27 10 21 10 13C18 13 24 18 24 27Z"
          stroke="#0F291A"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="#DCFCE7"
        />
        <path
          data-draw="true"
          d="M24 22C33 22 38 16 38 8C30 8 24 13 24 22Z"
          stroke="#15803D"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="#E9F5EC"
        />
        <path
          data-draw="true"
          d="M14 41H34"
          stroke="#0F291A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === 'shield') {
    return (
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <path
          data-draw="true"
          d="M24 6L39 12V23C39 32.5 32.5 39.8 24 43C15.5 39.8 9 32.5 9 23V12L24 6Z"
          stroke="#0F291A"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="#DCFCE7"
        />
        <path
          data-draw="true"
          d="M17.5 24.5L22 29L31 19.5"
          stroke="#15803D"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (variant === 'filter') {
    return (
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <path
          data-draw="true"
          d="M10 15H38"
          stroke="#0F291A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle
          data-draw="true"
          cx="18"
          cy="15"
          r="3.5"
          stroke="#0F291A"
          strokeWidth="2"
          fill="#DCFCE7"
        />
        <path
          data-draw="true"
          d="M10 24H38"
          stroke="#0F291A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle
          data-draw="true"
          cx="30"
          cy="24"
          r="3.5"
          stroke="#15803D"
          strokeWidth="2"
          fill="#16A34A"
        />
        <path
          data-draw="true"
          d="M10 33H38"
          stroke="#0F291A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle
          data-draw="true"
          cx="21"
          cy="33"
          r="3.5"
          stroke="#0F291A"
          strokeWidth="2"
          fill="#DCFCE7"
        />
      </svg>
    );
  }

  if (variant === 'deal') {
    return (
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <rect
          data-draw="true"
          x="8"
          y="9"
          width="32"
          height="30"
          rx="5"
          stroke="#0F291A"
          strokeWidth="2"
          fill="#FFFFFF"
        />
        <path
          data-draw="true"
          d="M14 17H26"
          stroke="#0F291A"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          data-draw="true"
          d="M14 23H32"
          stroke="#15803D"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle
          data-draw="true"
          cx="31"
          cy="31"
          r="5"
          stroke="#0F291A"
          strokeWidth="2"
          fill="#DCFCE7"
        />
        <path
          data-draw="true"
          d="M28.8 31L30.5 32.8L33.8 29.2"
          stroke="#15803D"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Default: 2D outlined wallet with rupee coin line drawing
  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <rect
        data-draw="true"
        x="6"
        y="13"
        width="34"
        height="25"
        rx="5"
        stroke="#0F291A"
        strokeWidth="2"
        fill="#FFFFFF"
      />
      <path
        data-draw="true"
        d="M10 13V10C10 8.34 11.34 7 13 7H33C34.66 7 36 8.34 36 10V13"
        stroke="#15803D"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        data-draw="true"
        x="29"
        y="21"
        width="13"
        height="9"
        rx="4"
        stroke="#0F291A"
        strokeWidth="2"
        fill="#DCFCE7"
      />
      <circle
        data-draw="true"
        cx="34"
        cy="25.5"
        r="1.6"
        stroke="#0F291A"
        strokeWidth="1.6"
        fill="#16A34A"
      />
      <path
        data-draw="true"
        d="M14 21H22M14 25H21M17.5 21C19.5 21 20.5 22.5 20.5 24C20.5 25.8 19 26.8 17 26.8L21 31"
        stroke="#15803D"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
