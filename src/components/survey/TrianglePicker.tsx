import React, { useRef, useState, useEffect } from "react";

export const DEFAULT_TRIANGLE_POSITION = { x: 50, y: 66.67 };

interface TrianglePickerProps {
  topLabel: string;
  bottomLeftLabel: string;
  bottomRightLabel: string;
  position: { x: number; y: number };
  onChange: (x: number, y: number) => void;
  disabled?: boolean;
  compact?: boolean;
}

const TrianglePicker: React.FC<TrianglePickerProps> = ({
  topLabel,
  bottomLeftLabel,
  bottomRightLabel,
  position,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const svgWidth = compact ? 500 : 520;
  const height = compact ? 350 : 346;
  const verticalPadding = compact ? 40 : 60;
  const triangleBaseWidth = compact ? 350 : 280;
  const sidePadding = (svgWidth - triangleBaseWidth) / 2;

  const topVertex = { x: svgWidth / 2, y: verticalPadding };
  const bottomLeftVertex = { x: sidePadding, y: height - verticalPadding };
  const bottomRightVertex = { x: svgWidth - sidePadding, y: height - verticalPadding };

  const isPointInsideTriangle = (px: number, py: number): boolean => {
    const v0x = bottomRightVertex.x - bottomLeftVertex.x;
    const v0y = bottomRightVertex.y - bottomLeftVertex.y;
    const v1x = topVertex.x - bottomLeftVertex.x;
    const v1y = topVertex.y - bottomLeftVertex.y;
    const v2x = px - bottomLeftVertex.x;
    const v2y = py - bottomLeftVertex.y;

    const dot00 = v0x * v0x + v0y * v0y;
    const dot01 = v0x * v1x + v0y * v1y;
    const dot02 = v0x * v2x + v0y * v2y;
    const dot11 = v1x * v1x + v1y * v1y;
    const dot12 = v1x * v2x + v1y * v2y;

    const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
    const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
    const v = (dot00 * dot12 - dot01 * dot02) * invDenom;

    return u >= 0 && v >= 0 && u + v <= 1;
  };

  const svgToPercentage = (svgX: number, svgY: number) => ({
    x: Math.max(0, Math.min(100, Math.round(((svgX - sidePadding) / triangleBaseWidth) * 100))),
    y: Math.max(0, Math.min(100, Math.round(((svgY - verticalPadding) / (height - 2 * verticalPadding)) * 100))),
  });

  const percentageToSvg = (x: number, y: number) => ({
    x: sidePadding + (x / 100) * triangleBaseWidth,
    y: verticalPadding + (y / 100) * (height - 2 * verticalPadding),
  });

  const handleInteraction = (clientX: number, clientY: number) => {
    if (disabled || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * svgWidth;
    const svgY = ((clientY - rect.top) / rect.height) * height;
    if (isPointInsideTriangle(svgX, svgY)) {
      const { x, y } = svgToPercentage(svgX, svgY);
      onChange(x, y);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (disabled) return;
    setIsDragging(true);
    handleInteraction(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDragging && !disabled) handleInteraction(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (disabled) return;
    setIsDragging(true);
    handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (isDragging && !disabled) handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
  };

  useEffect(() => {
    const up = () => setIsDragging(false);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchend", up);
    };
  }, []);

  const markerPosition = percentageToSvg(position.x, position.y);
  const centroid = {
    x: (topVertex.x + bottomLeftVertex.x + bottomRightVertex.x) / 3,
    y: (topVertex.y + bottomLeftVertex.y + bottomRightVertex.y) / 3,
  };
  const altitude = height - 2 * verticalPadding;
  const outerRadius = altitude / 3;
  const innerRadius = altitude / 6;

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${svgWidth} ${height}`}
        className={`w-full h-auto ${compact ? "max-w-xl max-h-[390px]" : "max-w-2xl"} ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-crosshair"
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={() => setIsDragging(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={() => setIsDragging(false)}
      >
        <circle cx={centroid.x} cy={centroid.y} r={outerRadius} fill="none" stroke="hsl(var(--muted-foreground))" strokeWidth="1.5" opacity="0.5" />
        <circle cx={centroid.x} cy={centroid.y} r={innerRadius} fill="none" stroke="hsl(var(--muted-foreground))" strokeWidth="1.5" opacity="0.5" />

        <line x1={centroid.x} y1={centroid.y} x2={topVertex.x} y2={topVertex.y} stroke="hsl(var(--muted-foreground))" strokeWidth="1" opacity="0.5" />
        <line x1={centroid.x} y1={centroid.y} x2={bottomLeftVertex.x} y2={bottomLeftVertex.y} stroke="hsl(var(--muted-foreground))" strokeWidth="1" opacity="0.5" />
        <line x1={centroid.x} y1={centroid.y} x2={bottomRightVertex.x} y2={bottomRightVertex.y} stroke="hsl(var(--muted-foreground))" strokeWidth="1" opacity="0.5" />

        <polygon
          points={`${topVertex.x},${topVertex.y} ${bottomLeftVertex.x},${bottomLeftVertex.y} ${bottomRightVertex.x},${bottomRightVertex.y}`}
          fill="transparent"
          stroke="hsl(var(--foreground))"
          strokeWidth="2"
        />

        <text x={topVertex.x} y={topVertex.y - 15} textAnchor="middle" className="text-sm font-bold fill-foreground">
          {topLabel}
        </text>
        <text x={bottomLeftVertex.x} y={bottomLeftVertex.y + 20} textAnchor="middle" className="text-sm font-bold fill-foreground">
          {bottomLeftLabel}
        </text>
        <text x={bottomRightVertex.x} y={bottomRightVertex.y + 20} textAnchor="middle" className="text-sm font-bold fill-foreground">
          {bottomRightLabel}
        </text>

        <circle
          cx={markerPosition.x}
          cy={markerPosition.y}
          r="8"
          fill="hsl(var(--primary))"
          stroke="hsl(var(--primary-foreground))"
          strokeWidth="2"
          className={isDragging ? "opacity-80" : "opacity-100"}
        />
      </svg>
      <p className="text-xs text-muted-foreground">Click or drag to place your answer</p>
    </div>
  );
};

export default TrianglePicker;
