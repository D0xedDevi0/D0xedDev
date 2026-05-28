"use client";

import { useEffect, useRef, useState } from "react";

const NODE_LABELS = [
  "BASE",
  "SOCIAL",
  "x402",
  "SCAM",
  "RECEIPTS",
  "DEVIO",
] as const;

function shouldEnableWebGL() {
  if (typeof window === "undefined") return false;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobileViewport = window.innerWidth < 768;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowCpu =
    typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency < 4;
  const lowMemory =
    typeof nav.deviceMemory === "number" && nav.deviceMemory < 4;

  return !reducedMotion.matches && !mobileViewport && !lowCpu && !lowMemory;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}

function createProgram(gl: WebGLRenderingContext) {
  const vertexShader = compileShader(
    gl,
    gl.VERTEX_SHADER,
    `
      attribute vec2 a_position;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `,
  );

  const fragmentShader = compileShader(
    gl,
    gl.FRAGMENT_SHADER,
    `
      precision mediump float;
      uniform vec2 u_resolution;
      uniform float u_time;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float node(vec2 uv, vec2 center, float radius) {
        float d = length(uv - center);
        return smoothstep(radius, 0.0, d);
      }

      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
        float t = u_time * 0.18;
        float angle = atan(uv.y, uv.x);
        float dist = length(uv);
        float spiral = sin(angle * 6.0 - dist * 18.0 + t * 6.0);
        float rings = smoothstep(0.02, 0.0, abs(fract(dist * 8.0 - t) - 0.5) - 0.47);
        float filaments = smoothstep(0.72, 1.0, spiral) * smoothstep(0.62, 0.0, dist);
        float pixel = step(0.77, hash(floor((uv + 1.0) * 46.0 + t)));
        float core = node(uv, vec2(0.0), 0.18);
        float pulse = 0.58 + 0.42 * sin(u_time * 1.4);
        float signal = max(core * pulse, max(filaments, rings * 0.34));
        signal += pixel * smoothstep(0.58, 0.1, dist) * 0.16;

        vec3 baseBlue = vec3(0.0, 0.32, 1.0);
        vec3 cyan = vec3(0.28, 0.92, 1.0);
        vec3 whiteHot = vec3(0.86, 0.96, 1.0);
        vec3 color = mix(baseBlue, cyan, clamp(signal, 0.0, 1.0));
        color = mix(color, whiteHot, core * 0.42);
        float alpha = clamp(signal * 0.72 + core * 0.34, 0.0, 0.82);
        gl_FragColor = vec4(color, alpha);
      }
    `,
  );

  if (!vertexShader || !fragmentShader) return null;

  const program = gl.createProgram();
  if (!program) return null;

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  return program;
}

export default function DevioNeuralCore() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [webglActive, setWebglActive] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !shouldEnableWebGL()) return;

    const gl =
      canvas.getContext("webgl2", { alpha: true, antialias: false }) ??
      canvas.getContext("webgl", { alpha: true, antialias: false });

    if (!gl) return;

    const program = createProgram(gl);
    if (!program) return;

    const positionBuffer = gl.createBuffer();
    const positionLocation = gl.getAttribLocation(program, "a_position");
    const resolutionLocation = gl.getUniformLocation(program, "u_resolution");
    const timeLocation = gl.getUniformLocation(program, "u_time");

    if (!positionBuffer || positionLocation < 0) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const render = (time: number) => {
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
      gl.uniform1f(timeLocation, time * 0.001);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafRef.current = window.requestAnimationFrame(render);
    };

    resize();
    setWebglActive(true);
    rafRef.current = window.requestAnimationFrame(render);
    window.addEventListener("resize", resize, { passive: true });

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
      gl.deleteBuffer(positionBuffer);
      gl.deleteProgram(program);
      setWebglActive(false);
    };
  }, []);

  return (
    <div
      data-devio-neural-core
      data-webgl-active={webglActive ? "true" : "false"}
      className="devio-neural-core"
      aria-label="DEVIO Neural Core visualizing Base social collaboration signals"
      role="img"
    >
      <canvas
        ref={canvasRef}
        className="devio-neural-core__canvas"
        aria-hidden={true}
      />
      <div
        data-neural-core-fallback
        className="devio-neural-core__fallback"
        aria-hidden={true}
      >
        <span className="devio-neural-core__orbit devio-neural-core__orbit--outer" />
        <span className="devio-neural-core__orbit devio-neural-core__orbit--mid" />
        <span className="devio-neural-core__orbit devio-neural-core__orbit--inner" />
        {NODE_LABELS.map((label, index) => (
          <span
            key={label}
            className={`devio-neural-core__node devio-neural-core__node--${index + 1}`}
          >
            {label}
          </span>
        ))}
      </div>
      <div className="devio-neural-core__readout">
        <span>NEURAL CORE</span>
        <strong>Base social graph syncing</strong>
        <em>{webglActive ? "webgl enhancement online" : "static safe mode"}</em>
      </div>
    </div>
  );
}
