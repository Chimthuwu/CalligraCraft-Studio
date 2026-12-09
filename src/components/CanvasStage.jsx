import { useEffect, useRef, useState } from 'react';
import { DOCUMENT_HEIGHT, DOCUMENT_WIDTH, renderScene } from '../lib/renderer.js';

export default function CanvasStage({ canvasRef, strokes, onCommitStroke, brush, gradient, effects, activeTool }) {
  const [activeStroke, setActiveStroke] = useState(null);
  const activePointer = useRef(null);
  const activeStrokeRef = useRef(null);

  useEffect(() => {
    renderScene(canvasRef.current, strokes, activeStroke, effects);
  }, [canvasRef, strokes, activeStroke, effects]);

  function pointFromEvent(event) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0, pressure: 1 };
    return {
      x: Math.max(0, Math.min(DOCUMENT_WIDTH, ((event.clientX - rect.left) / rect.width) * DOCUMENT_WIDTH)),
      y: Math.max(0, Math.min(DOCUMENT_HEIGHT, ((event.clientY - rect.top) / rect.height) * DOCUMENT_HEIGHT)),
      pressure: event.pointerType === 'pen' && event.pressure > 0 ? event.pressure : 1,
    };
  }

  function handlePointerDown(event) {
    if (event.button !== 0 || activePointer.current !== null) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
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
        <span>1600 × 1200 PX</span>
      </div>
      <div className="canvas-mat">
        <canvas
          ref={canvasRef}
          width={DOCUMENT_WIDTH}
          height={DOCUMENT_HEIGHT}
          className={`drawing-canvas ${activeTool === 'eraser' ? 'tool-eraser' : ''}`}
          aria-label="Drawing canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onLostPointerCapture={finishStroke}
        />
      </div>
      <div className="canvas-footer">
        <span>CHISEL MARKER ENGINE</span>
        <span>{activeTool === 'eraser' ? 'ERASER ACTIVE' : 'READY TO DRAW'}</span>
      </div>
    </div>
  );
}