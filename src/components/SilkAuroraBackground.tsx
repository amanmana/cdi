import React, { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform vec2 u_res;

  // Smooth value noise for organic silk undulation
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_res.x / max(u_res.y, 1.0);
    float t = u_time * 0.62;

    // Responsive cursor perturbation (smoothly bends the wave crest & ribbon)
    vec2 mDelta = (uv - u_mouse) * vec2(aspect, 1.0);
    float mDist = length(mDelta);
    float mInfluence = exp(-mDist * mDist * 3.4);
    float mLift = (u_mouse.y - 0.5) * 0.11 + (0.5 - u_mouse.x) * 0.06;

    // Diagonal sweeping silk-wave ridge:
    // Lower-left to upper-right diagonal, keeping top-left & upper-center crisp paper white
    float diag = 0.42 + uv.x * 0.26 + pow(uv.x, 2.2) * 0.16;

    // Layered harmonic silk motion (visibly fluid & alive, yet smooth and classy)
    float wave1 = sin(uv.x * 3.8 - t * 1.25) * 0.072;
    float wave2 = cos(uv.x * 6.4 + t * 0.95) * 0.032;
    float wave3 = (noise(vec2(uv.x * 2.3 + t * 0.48, uv.y * 1.7 - t * 0.30)) - 0.5) * 0.095;
    float cursorBend = mInfluence * (0.095 * sin(t * 1.6 + uv.x * 4.2) + 0.08) + mLift * 0.38;

    float crest = diag + wave1 + wave2 + wave3 + cursorBend;

    // Signed distance from the diagonal silk crest (positive = upper paper half, negative = lower aurora field)
    float d = uv.y - crest;

    // Editorial Palette (inspired by light-to-aurora silk hero)
    vec3 paper     = vec3(0.933, 0.945, 0.957); // #eef1f4
    vec3 icySky    = vec3(0.745, 0.910, 0.985); // soft sky-cyan edge
    vec3 mint      = vec3(0.369, 0.949, 0.812); // #5ef2cf luminous mint ribbon
    vec3 teal      = vec3(0.078, 0.659, 0.722); // #14a8b8 mid-teal
    vec3 cobalt    = vec3(0.294, 0.231, 0.941); // #4b3bf0 electric cobalt-indigo
    vec3 royal     = vec3(0.227, 0.157, 0.831); // #3a28d4 deep indigo
    vec3 violet    = vec3(0.251, 0.078, 0.620); // #40149e rich violet
    vec3 lavender  = vec3(0.560, 0.510, 0.960); // soft periwinkle lower glow

    // Build deep lower aurora field (rich indigo -> cobalt -> violet with flowing lavender glow)
    float lowerFlow = noise(vec2(uv.x * 2.0 - t * 0.25, uv.y * 2.4 + t * 0.18));
    vec3 deepField = mix(royal, cobalt, smoothstep(0.0, 0.85, uv.x * 0.7 + lowerFlow * 0.45));
    deepField = mix(deepField, violet, smoothstep(0.35, 1.0, uv.x) * (1.0 - uv.y * 0.65));

    // Soft teal-blue glow near bottom-left + lavender shimmer near bottom-center
    float blGlow = exp(-length((uv - vec2(0.12, 0.08)) * vec2(1.1, 1.4)) * 2.2);
    float lavGlow = exp(-length((uv - vec2(0.52 + sin(t * 0.7) * 0.12, 0.12)) * vec2(1.0, 1.8)) * 2.4);
    deepField = mix(deepField, teal, blGlow * 0.48);
    deepField = mix(deepField, lavender, lavGlow * 0.28);

    // Subtle cursor glow inside the aurora field
    deepField += vec3(0.08, 0.16, 0.22) * mInfluence * smoothstep(0.12, -0.18, d);

    // Luminous silk ribbon along the wave crest:
    // Left side leans seafoam/mint; right side shifts to electric icy-sky blue
    vec3 ribbonColor = mix(mint, icySky, smoothstep(0.18, 0.85, uv.x + sin(t * 0.6) * 0.08));
    float ribbonBand = exp(-pow((d + 0.015) / 0.115, 2.0));
    float innerMint = exp(-pow((d + 0.03) / 0.055, 2.0)) * (1.0 - uv.x * 0.45);

    // Blend deep field -> ribbon -> clean upper paper
    vec3 col = deepField;
    col = mix(col, mix(teal, ribbonColor, 0.65), ribbonBand * 0.82);
    col = mix(col, mint, innerMint * 0.58);

    // Smooth feather into upper paper-white so hero typography stays ultra-crisp
    float paperMask = smoothstep(-0.02, 0.19, d);
    col = mix(col, paper, paperMask);

    // Very subtle icy halo right above the crest
    float topMist = exp(-pow((d - 0.12) / 0.13, 2.0)) * 0.22;
    col = mix(col, mix(paper, icySky, 0.5), topMist);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GRAIN_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

export const SilkAuroraBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [glFailed, setGlFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'low-power',
    });

    if (!gl) {
      setGlFailed(true);
      return;
    }

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setGlFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setGlFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setGlFailed(true);
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uRes = gl.getUniformLocation(program, 'u_res');

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let targetX = 0.5;
    let targetY = 0.5;
    let curX = 0.5;
    let curY = 0.5;

    const handlePointerMove = (e: PointerEvent) => {
      if (window.innerWidth === 0 || window.innerHeight === 0) return;
      targetX = Math.min(1, Math.max(0, e.clientX / window.innerWidth));
      targetY = Math.min(1, Math.max(0, 1 - e.clientY / window.innerHeight));
    };

    const resize = () => {
      // Render at capped 1.0x DPR for crisp softness + ultra-low GPU overhead
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!prefersReduced) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
    }

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      curX += (targetX - curX) * 0.095;
      curY += (targetY - curY) * 0.095;

      gl.uniform1f(uTime, prefersReduced ? 1.2 : elapsed);
      gl.uniform2f(uMouse, curX, curY);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
      aria-hidden="true"
      style={{
        background:
          'linear-gradient(158deg, #eef1f4 0%, #eef1f4 36%, #9ef5e1 51%, #4b3bf0 68%, #40149e 100%)',
      }}
    >
      {!glFailed && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full block"
        />
      )}
      {/* Matte Editorial Film Grain Overlay */}
      <div
        className="absolute inset-0 opacity-[0.20] mix-blend-soft-light"
        style={{
          backgroundImage: GRAIN_SVG,
          backgroundSize: '180px 180px',
          backgroundRepeat: 'repeat',
        }}
      />
    </div>
  );
};
