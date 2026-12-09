import { useEffect, useRef, useState } from 'react';
import { DOCUMENT_HEIGHT, DOCUMENT_WIDTH, renderScene } from '../lib/renderer.js';

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 6;

export default function CanvasStage({ canvasRef, strokes, onCommitStroke, brush, gradient, effects, activeTool }) {
  const [activeStroke, setActiveStroke] = useState(null);
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const activePointer = useRef(null);
  const activeStrokeRef = useRef(null);
  const viewportRef = useRef(null);
  const viewRef = useRef(view);

  useEffect(() => {
    renderScene(canvasRef.current, strokes, activeStroke, effects);
  }, [canvasRef, strokes, activeStroke, effects]);

  // A non-passive native listener is intentional: Chromium otherwise performs
  // its own Ctrl+wheel page zoom before the drawing surface can handle it.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const handleWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();

      const current = viewRef.current;
      const rect = viewport.getBoundingClientRect();
      const anchorX = event.clientX - (rect.left + rect.width / 2);
      const anchorY = event.clientY - (rect.top + rect.height / 2);
      const factor = Math.exp(-event.deltaY * 0.002);
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor));
      const ratio = zoom / current.zoom;

      // Keep the exact canvas point beneath the pointer stationary while zooming.
      const nextView = {
        zoom,
        panX: anchorX - (anchorX - current.panX) * ratio,
        panY: anchorY - (anchorY - current.panY) * ratio,
      };
      viewRef.current = nextView;
      setView(nextView);
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, []);

  function resetZoom() {
    const nextView = { zoom: 1, panX: 0, panY: 0 };
    viewRef.current = nextView;
    setView(nextView);
  }

  function pointFromEvent(event) {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0, pressure: 1 };
    // Map from the visible, transformed canvas bounds back to the fixed document.
    const localX = (event.clientX - rect.left) / rect.width;
    const localY = (event.clientY - rect.top) / rect.height;
    return {
      x: Math.max(0, Math.min(DOCUMENT_WIDTH, localX * DOCUMENT_WIDTH)),
      y: Math.max(0, Math.min(DOCUMENT_HEIGHT, localY * DOCUMENT_HEIGHT)),
      pressure: event.pointerType === 'pen' && event.pressure > 0 ? event.pressure : 1,
    };
  }

  function handlePointerDown(event) {
    if (event.button !== 0 || activePointer.current !== null || event.target !== canvasRef.current) return;
    event.preventDefault();
    // Capture on the stationary viewport, not the zoomed canvas.
    viewportRef.current?.setPointerCapture(event.pointerId);
    activePointer.current = event.pointerId;
    const stroke = {
      id: `stroke-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      tool: activeTool,
      points: [pointFromEvent(event)],
      brush: { ...brush },
      gradient: { ...gradient, stops: gradient.stops.map((stop) => ({ ...stop })) },
      color: '#17191c',
    };
    activeStrokeRef.current = stroke;
    setActiveStroke(stroke);
  }

  function handlePointerMove(event) {
    if (activePointer.current !== event.pointerId) return;
    const current = activeStrokeRef.current;
    if (!current) return;
    const coalesced = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event];
    const next = {
      ...current,
      points: [...current.points, ...coalesced.map(pointFromEvent)],
    };
    activeStrokeRef.current = next;
    setActiveStroke(next);
  }

  function finishStroke(event) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    let completed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setActiveStroke(null);
    if (completed?.points?.length) {
      const finalPoint = pointFromEvent(event);
      const lastPoint = completed.points[completed.points.length - 1];
      if (Math.hypot(finalPoint.x - lastPoint.x, finalPoint.y - lastPoint.y) > 0.5) {
        completed = { ...completed, points: [...completed.points, finalPoint] };
      }
      onCommitStroke(completed);
    }
  }

  return (
    <div className="stage-frame">
      <div className="canvas-meta">
        <span><i className="live-dot" /> TRANSPARENT DOCUMENT</span>
        <div className="canvas-view-controls">
          <span>1600 × 1200 PX</span>
          <button type="button" onClick={resetZoom} title="Reset canvas zoom and position">
            {Math.round(view.zoom * 100)}% <span>RESET</span>
          </button>
        </div>
      </div>
      <div
        className="canvas-mat"
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onLostPointerCapture={finishStroke}
      >
        <canvas
          ref={canvasRef}
          width={DOCUMENT_WIDTH}
          height={DOCUMENT_HEIGHT}
          className={`drawing-canvas ${activeTool === 'eraser' ? 'tool-eraser' : ''}`}
          style={{ transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})` }}
          aria-label="Drawing canvas"
        />
      </div>
      <div className="canvas-footer">
        <span>CHISEL MARKER ENGINE</span>
        <span>CTRL + SCROLL TO ZOOM · DRAG TO DRAW</span>
      </div>
    </div>
  );
}