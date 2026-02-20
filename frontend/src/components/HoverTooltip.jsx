import React, { useEffect, useRef } from "react";
import { useStore } from "../store.js";

// Keep mouse pos outside React to avoid re-renders on every mouse move
let _mouseX = 0;
let _mouseY = 0;

export default function HoverTooltip({ canvasRef }) {
  const { hoveredObjectName, hoveredObjectType } = useStore();
  const tooltipRef = useRef(null);

  useEffect(() => {
    const handleMouseMove = (e) => {
      _mouseX = e.clientX;
      _mouseY = e.clientY;
      if (tooltipRef.current) {
        tooltipRef.current.style.left = `${e.clientX + 16}px`;
        tooltipRef.current.style.top = `${e.clientY - 10}px`;
      }
    };

    // Listen on window so tooltip tracks even outside canvas
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  // Update position immediately when tooltip appears
  useEffect(() => {
    if (tooltipRef.current && hoveredObjectName) {
      tooltipRef.current.style.left = `${_mouseX + 16}px`;
      tooltipRef.current.style.top = `${_mouseY - 10}px`;
    }
  }, [hoveredObjectName]);

  if (!hoveredObjectName) return null;

  const typeLabel = hoveredObjectType
    ? hoveredObjectType.replace("_", " ")
    : "";

  const typeClass = hoveredObjectType
    ? `tooltip-type-${hoveredObjectType}`
    : "";

  return (
    <div ref={tooltipRef} className="hover-tooltip">
      <span className="hover-tooltip-name">{hoveredObjectName}</span>
      {typeLabel && (
        <span className={`hover-tooltip-type ${typeClass}`}>{typeLabel}</span>
      )}
    </div>
  );
}
