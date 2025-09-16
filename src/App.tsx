import React, { useEffect, useMemo, useRef, useState } from "react";

type PaConvention = "eastOfNorth" | "fromXcw";

type EllipseParams = {
  x: number; // center x in pixels
  y: number; // center y in pixels
  paDeg: number; // position angle
  halfLightRadius: number; // semi-major axis a (px)
  axisRatio: number; // q = b/a, in (0, 1]
};

type ImageDims = { width: number; height: number };

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function paToSvgRotationDeg(
  paDeg: number,
  convention: PaConvention
): number {
  // Astronomical PA: 0° = North, increasing toward East (clockwise on screen).
  // SVG rotation expects degrees clockwise from +X.
  return convention === "eastOfNorth" ? 90 - paDeg : paDeg;
}

function loadImageSize(url: string): Promise<ImageDims> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = url;
  });
}

export default function App() {
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<ImageDims | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [params, setParams] = useState<EllipseParams>({
    x: 0,
    y: 0,
    paDeg: 35,
    halfLightRadius: 80,
    axisRatio: 0.6
  });

  const [paConvention, setPaConvention] =
    useState<PaConvention>("eastOfNorth");

  // Demo container sizing
  const [stretch, setStretch] = useState<boolean>(false);
  const [w, setW] = useState<number>(800);
  const [h, setH] = useState<number>(450);

  // Keep track of previous object URL to revoke it
  const prevUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) {
        URL.revokeObjectURL(prevUrlRef.current);
      }
    };
  }, []);

  async function handleFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Revoke previous URL
    if (prevUrlRef.current) {
      URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = null;
    }

    const url = URL.createObjectURL(file);
    prevUrlRef.current = url;
    setFileUrl(url);
    setError(null);
    setImgSize(null);

    try {
      const dims = await loadImageSize(url);
      setImgSize(dims);
      // Initialize ellipse near image center
      setParams((p) => ({
        ...p,
        x: Math.round(dims.width / 2),
        y: Math.round(dims.height / 2),
        halfLightRadius: Math.round(Math.min(dims.width, dims.height) / 6),
        axisRatio: 0.6
      }));
    } catch {
      setError("Failed to read image size.");
    }
  }

  const a = Math.max(0, params.halfLightRadius);
  const q = clamp(params.axisRatio, 1e-4, 1);
  const b = a * q;

  const svgRotation = useMemo(
    () => paToSvgRotationDeg(params.paDeg, paConvention),
    [params.paDeg, paConvention]
  );

  const viewBox =
    imgSize != null
      ? `0 0 ${imgSize.width} ${imgSize.height}`
      : undefined;

  const preserve = stretch ? "none" : "xMidYMid meet";

  const svgStyle: React.CSSProperties = {
    width: typeof w === "number" ? `${w}px` : String(w),
    height: stretch ? (typeof h === "number" ? `${h}px` : String(h)) : "auto",
    display: "block",
    background: "#000",
    border: "1px solid #ddd"
  };

  const svgRef = useRef<SVGSVGElement | null>(null);

  function handleSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!svgRef.current) return;
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());
    if (!imgSize) return;

    const nx = clamp(loc.x, 0, imgSize.width);
    const ny = clamp(loc.y, 0, imgSize.height);
    setParams((p) => ({ ...p, x: nx, y: ny }));
  }

  return (
    <div style={{ padding: 16, maxWidth: 1100, margin: "0 auto" }}>
      <h2
        style={{
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto',
          margin: 0,
          marginBottom: 12
        }}
      >
        Upload image and overlay a rotated ellipse (React + TypeScript)
      </h2>

      <div
        style={{
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          alignItems: "center",
          marginBottom: 12
        }}
      >
        <input
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          style={{ maxWidth: 280 }}
        />

        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={stretch}
            onChange={(e) => setStretch(e.target.checked)}
          />
          Stretch to container (deform)
        </label>

        <label>
          Width:
          <input
            type="number"
            value={w}
            onChange={(e) => setW(Number(e.target.value))}
            style={{ width: 90, marginLeft: 6 }}
          />
        </label>

        {stretch ? (
          <label>
            Height:
            <input
              type="number"
              value={h}
              onChange={(e) => setH(Number(e.target.value))}
              style={{ width: 90, marginLeft: 6 }}
            />
          </label>
        ) : null}

        <label>
          PA convention:
          <select
            value={paConvention}
            onChange={(e) =>
              setPaConvention(e.target.value as PaConvention)
            }
            style={{ marginLeft: 6 }}
          >
            <option value="eastOfNorth">East of North</option>
            <option value="fromXcw">From +X (clockwise)</option>
          </select>
        </label>
      </div>

      {error ? (
        <div style={{ color: "crimson", marginBottom: 8 }}>{error}</div>
      ) : null}

      {imgSize && viewBox && fileUrl ? (
        <svg
          ref={svgRef}
          viewBox={viewBox}
          preserveAspectRatio={preserve}
          xmlns="http://www.w3.org/2000/svg"
          style={svgStyle}
          onClick={handleSvgClick}
        >
          <title>User image with ellipse overlay</title>

          <image
            href={fileUrl}
            x={0}
            y={0}
            width={imgSize.width}
            height={imgSize.height}
            preserveAspectRatio="none"
          />

          <ellipse
            cx={params.x}
            cy={params.y}
            rx={a}
            ry={b}
            transform={`rotate(${svgRotation}, ${params.x}, ${params.y})`}
            fill="none"
            stroke="red"
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />

          <line
            x1={params.x - 10}
            y1={params.y}
            x2={params.x + 10}
            y2={params.y}
            stroke="red"
            strokeWidth={1}
            opacity={0.8}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
          <line
            x1={params.x}
            y1={params.y - 10}
            x2={params.x}
            y2={params.y + 10}
            stroke="red"
            strokeWidth={1}
            opacity={0.8}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        </svg>
      ) : (
        <div
          style={{
            ...svgStyle,
            display: "grid",
            placeItems: "center",
            color: "#666"
          }}
        >
          {fileUrl ? "Reading image..." : "Choose an image to begin"}
        </div>
      )}

      <Controls
        params={params}
        setParams={(next) => {
          if (!imgSize) return;
          setParams({
            ...next,
            x: clamp(next.x, 0, imgSize.width),
            y: clamp(next.y, 0, imgSize.height),
            axisRatio: clamp(next.axisRatio, 0.01, 1)
          });
        }}
        imgSize={imgSize}
      />
    </div>
  );
}

function Controls(props: {
  params: EllipseParams;
  setParams: (p: EllipseParams) => void;
  imgSize: ImageDims | null;
}) {
  const { params, setParams, imgSize } = props;

  const rowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 8,
    marginBottom: 8
  };

  const numStyle: React.CSSProperties = { width: 120 };

  return (
    <div
      style={{
        marginTop: 12,
        padding: 12,
        border: "1px solid #eee",
        borderRadius: 6,
        fontFamily:
          'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto'
      }}
    >
      <div style={rowStyle}>
        <label style={{ width: 140 }}>x (px):</label>
        <input
          type="number"
          value={params.x}
          onChange={(e) =>
            setParams({ ...params, x: Number(e.target.value) })
          }
          style={numStyle}
        />
        <label style={{ width: 140 }}>y (px):</label>
        <input
          type="number"
          value={params.y}
          onChange={(e) =>
            setParams({ ...params, y: Number(e.target.value) })
          }
          style={numStyle}
        />
      </div>

      <div style={rowStyle}>
        <label style={{ width: 140 }}>PA (deg):</label>
        <input
          type="number"
          value={params.paDeg}
          onChange={(e) =>
            setParams({ ...params, paDeg: Number(e.target.value) })
          }
          style={numStyle}
        />
        <label style={{ width: 140 }}>Half-light R (px):</label>
        <input
          type="number"
          value={params.halfLightRadius}
          onChange={(e) =>
            setParams({
              ...params,
              halfLightRadius: Math.max(0, Number(e.target.value))
            })
          }
          style={numStyle}
        />
      </div>

      <div style={rowStyle}>
        <label style={{ width: 140 }}>Axis ratio b/a:</label>
        <input
          type="number"
          min={0.01}
          max={1}
          step={0.01}
          value={params.axisRatio}
          onChange={(e) =>
            setParams({
              ...params,
              axisRatio: Number(e.target.value)
            })
          }
          style={numStyle}
        />
      </div>

      <div style={{ marginTop: 8 }}>
        <button
          onClick={() => {
            if (!imgSize) return;
            setParams({
              ...params,
              x: Math.round(imgSize.width / 2),
              y: Math.round(imgSize.height / 2)
            });
          }}
        >
          Center ellipse
        </button>
        <span style={{ marginLeft: 12, color: "#666" }}>
          Tip: Click on the image to set the center.
        </span>
      </div>
    </div>
  );
}
