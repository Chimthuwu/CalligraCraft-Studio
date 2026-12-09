import { useCallback, useEffect, useRef, useState } from 'react';
import CanvasStage from './components/CanvasStage.jsx';
import { exportPng } from './lib/renderer.js';

const PROJECT_KEY = 'calligra-craft-studio-project-v1';
const presets = [
  { name: 'Violet Current', type: 'stroke', stops: [{ color: '#8052ff', position: 0 }, { color: '#3d83ff', position: 0.52 }, { color: '#39d9e8', position: 1 }] },
  { name: 'Heatwave', type: 'canvas', stops: [{ color: '#ff4c70', position: 0 }, { color: '#ffad4e', position: 0.5 }, { color: '#ffe16b', position: 1 }] },
  { name: 'Acid Shift', type: 'nib', stops: [{ color: '#d4ff38', position: 0 }, { color: '#25d5a5', position: 0.52 }, { color: '#42a5ff', position: 1 }] },
  { name: 'Ultraviolet', type: 'radial', stops: [{ color: '#f05cff', position: 0 }, { color: '#7948ff', position: 0.55 }, { color: '#16162d', position: 1 }] },
];
const initialGradient = { enabled: true, type: 'stroke', angle: 0, stops: presets[0].stops };
const initialEffects = { outline: { enabled: false, color: '#ffffff', width: 7 } };

function mixHex(left, right) {
  const a = left.match(/[a-f0-9]{2}/gi)?.map((part) => parseInt(part, 16)) || [128, 128, 128];
  const b = right.match(/[a-f0-9]{2}/gi)?.map((part) => parseInt(part, 16)) || [128, 128, 128];
  const rgb = a.map((value, index) => Math.round((value + b[index]) / 2));
  return `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function Icon({ name }) {
  const paths = {
    brush: <><path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z"/><path d="m14.5 6.5 3 3"/><path d="M3 21h18"/></>,
    eraser: <><path d="m7 21-4-4a2 2 0 0 1 0-3L13 4a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3L11 22H7Z"/><path d="m8 9 8 8"/></>,
    undo: <><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/></>,
    redo: <><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h2"/></>,
    save: <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/></>,
    clear: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

function RangeControl({ label, value, min, max, suffix = '', onChange }) {
  return (
    <label className="control range-control">
      <span className="control-heading"><span>{label}</span><strong>{value}{suffix}</strong></span>
      <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export default function App() {
  const canvasRef = useRef(null);
  const projectInputRef = useRef(null);
  const [strokes, setStrokes] = useState([]);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [activeTool, setActiveTool] = useState('brush');
  const [brush, setBrush] = useState({ size: 34, angle: 42, opacity: 100 });
  const [gradient, setGradient] = useState(initialGradient);
  const [effects, setEffects] = useState(initialEffects);
  const [notice, setNotice] = useState('All changes stay in this browser until exported.');
  const [projectName, setProjectName] = useState('Untitled lettering');
  const [showInspector, setShowInspector] = useState(true);
  const [inspectorOffset, setInspectorOffset] = useState({ x: 0, y: 0 });
  const inspectorDrag = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PROJECT_KEY);
      if (!saved) return;
      const project = JSON.parse(saved);
      if (project?.version === 1 && Array.isArray(project.strokes)) {
        setStrokes(project.strokes);
        setProjectName(project.name || 'Untitled lettering');
        setGradient(project.gradient || initialGradient);
        setEffects(project.effects ? { ...project.effects, outline: { ...project.effects.outline, enabled: false } } : initialEffects);
        setNotice('Recovered your last locally saved project.');
      }
    } catch {
      setNotice('A previous local project could not be loaded.');
    }
  }, []);

  const commitStroke = useCallback((stroke) => {
    setPast((items) => [...items, strokes]);
    setStrokes((items) => [...items, {
      ...stroke,
      brush: { ...stroke.brush, opacity: (stroke.brush.opacity ?? 100) / 100 },
    }]);
    setFuture([]);
  }, [strokes]);

  const undo = useCallback(() => {
    if (!past.length) return;
    setFuture((items) => [...items, strokes]);
    setStrokes(past[past.length - 1]);
    setPast((items) => items.slice(0, -1));
  }, [past, strokes]);

  const redo = useCallback(() => {
    if (!future.length) return;
    setPast((items) => [...items, strokes]);
    setStrokes(future[future.length - 1]);
    setFuture((items) => items.slice(0, -1));
  }, [future, strokes]);

  const getProjectData = () => ({
    version: 1,
    name: projectName,
    strokes,
    gradient,
    effects,
    savedAt: new Date().toISOString(),
  });

  const safeFileName = (value, fallback) =>
    value.trim().replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || fallback;

  const saveProject = async () => {
    try {
      const project = getProjectData();
      const serialized = JSON.stringify(project, null, 2);
      if (window.calligraDesktop) {
        const result = await window.calligraDesktop.saveProject(
          serialized,
          `${safeFileName(projectName, 'calligra-project')}.calligra.json`,
        );
        setNotice(result.canceled ? 'Save cancelled.' : `Project saved: ${result.filePath}`);
      } else {
        localStorage.setItem(PROJECT_KEY, serialized);
        setNotice('Project saved locally in this browser.');
      }
    } catch (error) {
      setNotice(error.message || 'Project could not be saved.');
    }
  };

  const applyProjectContent = (serialized) => {
    const project = JSON.parse(serialized);
    if (project?.version !== 1 || !Array.isArray(project.strokes)) {
      throw new Error('This is not a supported CalligraCraft project.');
    }
    setStrokes(project.strokes);
    setProjectName(project.name || 'Untitled lettering');
    setGradient(project.gradient || initialGradient);
    setEffects(project.effects || initialEffects);
    setPast([]);
    setFuture([]);
    setNotice('Project opened successfully.');
  };

  const openProject = async () => {
    if (!window.calligraDesktop) {
      projectInputRef.current?.click();
      return;
    }
    try {
      const result = await window.calligraDesktop.openProject();
      if (!result.canceled) applyProjectContent(result.content);
    } catch (error) {
      setNotice(error.message || 'Project could not be opened.');
    }
  };

  const handleProjectFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      applyProjectContent(await file.text());
    } catch (error) {
      setNotice(error.message || 'Project file could not be read.');
    }
  };

  const downloadProject = () => {
    const project = { version: 1, name: projectName, strokes, gradient, effects, savedAt: new Date().toISOString() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${projectName.trim().replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'calligra-project'}.calligra.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice('Editable project file downloaded.');
  };

  const handleExport = async () => {
    try {
      const blob = await exportPng(canvasRef.current);
      const filename = `${safeFileName(projectName, 'calligra-artwork')}.png`;
      if (window.calligraDesktop) {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Could not prepare PNG export.'));
          reader.readAsDataURL(blob);
        });
        const result = await window.calligraDesktop.exportPng(dataUrl, filename);
        setNotice(result.canceled ? 'PNG export cancelled.' : `PNG exported: ${result.filePath}`);
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
        setNotice('Transparent PNG exported at 1600 × 1200.');
      }
    } catch (error) {
      setNotice(error.message || 'PNG export failed.');
    }
  };

  const clearCanvas = () => {
    if (!strokes.length) return;
    setPast((items) => [...items, strokes]);
    setStrokes([]);
    setFuture([]);
    setNotice('Canvas cleared. Undo is available.');
  };

  const applyPreset = (preset) => {
    setGradient({ enabled: true, type: preset.type, angle: 0, stops: preset.stops.map((stop) => ({ ...stop })) });
  };

  const addGradientStop = () => {
    setGradient((currentGradient) => {
      if (currentGradient.stops.length >= 5) return currentGradient;
      const sorted = [...currentGradient.stops].sort((a, b) => a.position - b.position);
      let bestGap = -1;
      let left = sorted[0];
      let right = sorted[1];
      for (let index = 1; index < sorted.length; index += 1) {
        const gap = sorted[index].position - sorted[index - 1].position;
        if (gap > bestGap) {
          bestGap = gap;
          left = sorted[index - 1];
          right = sorted[index];
        }
      }
      const position = (left.position + right.position) / 2;
      const stop = { color: mixHex(left.color, right.color), position };
      return { ...currentGradient, stops: [...sorted, stop].sort((a, b) => a.position - b.position) };
    });
  };

  const removeGradientStop = () => {
    setGradient((currentGradient) => currentGradient.stops.length <= 2
      ? currentGradient
      : { ...currentGradient, stops: currentGradient.stops.slice(0, -1) });
  };

  useEffect(() => {
    const onPointerMove = (event) => {
      if (!inspectorDrag.current) return;
      setInspectorOffset({ x: inspectorDrag.current.offsetX + event.clientX - inspectorDrag.current.startX, y: inspectorDrag.current.offsetY + event.clientY - inspectorDrag.current.startY });
    };
    const onPointerUp = () => { inspectorDrag.current = null; };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => { window.removeEventListener('pointermove', onPointerMove); window.removeEventListener('pointerup', onPointerUp); };
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
        event.preventDefault();
        setShowInspector((visible) => !visible);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o') {
        event.preventDefault();
        openProject();
      } else if (!event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'b') {
        setActiveTool('brush');
      } else if (!event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'e') {
        setActiveTool('eraser');
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, undo]);

  return (
    <main className="app-shell">
      <input
        ref={projectInputRef}
        type="file"
        accept=".json,.calligra.json,application/json"
        hidden
        onChange={handleProjectFile}
      />
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark"><span>C</span><i /></div>
          <div><div className="brand-name">CALLIGRA<span>CRAFT</span></div><div className="brand-subtitle">LETTERING / INK / FORM</div></div>
        </div>
        <div className="document-name">
          <span className="document-indicator" />
          <input aria-label="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} />
        </div>
        <div className="top-actions">
          <button className="icon-button" title="Undo (Ctrl+Z)" onClick={undo} disabled={!past.length}><Icon name="undo" /></button>
          <button className="icon-button" title="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!future.length}><Icon name="redo" /></button>
          <span className="top-divider" />
          <button className="secondary-button" onClick={openProject}>Open</button>
          <button className="secondary-button" onClick={saveProject}><Icon name="save" /> Save</button>
          <button className="primary-button" onClick={handleExport}><Icon name="download" /> Export PNG</button>
        </div>
      </header>

      <div className="workspace">
        <aside className="tool-rail">
          <div className="rail-label">TOOLS</div>
          <button className={activeTool === 'brush' ? 'tool-button selected' : 'tool-button'} onClick={() => setActiveTool('brush')} title="Chisel marker"><Icon name="brush" /><span>Marker</span><kbd>B</kbd></button>
          <button className={activeTool === 'eraser' ? 'tool-button selected' : 'tool-button'} onClick={() => setActiveTool('eraser')} title="Eraser"><Icon name="eraser" /><span>Eraser</span><kbd>E</kbd></button>
          <div className="rail-spacer" />
          <button className="tool-button clear-tool" onClick={clearCanvas} title="Clear canvas"><Icon name="clear" /><span>Clear</span></button>
          <div className="rail-bottom"><span className="status-led" /> LOCAL<br />DOCUMENT</div>
        </aside>

        <section className="work-area">
          <div className="work-toolbar">
            <div className="context-title"><span>01</span> CANVAS <b>/</b> DRAW</div>
            <div className="toolbar-hint">DRAW WITH YOUR MARKER · EFFECTS UPDATE LIVE</div>
            <div className="work-actions">
              <button className="text-button" onClick={downloadProject}>Download project ↗</button>
              <button className="floating-panel-toggle" onClick={() => setShowInspector((visible) => !visible)}>{showInspector ? "Hide controls" : "Show controls"} <span>⌘ J</span></button>
            </div>
          </div>
          <div className="canvas-zone">
            <CanvasStage
              canvasRef={canvasRef}
              strokes={strokes}
              onCommitStroke={commitStroke}
              brush={brush}
              gradient={gradient}
              effects={effects}
              activeTool={activeTool}
            />
          </div>
          <footer className="workspace-status">
            <span>{strokes.length} {strokes.length === 1 ? 'STROKE' : 'STROKES'}</span>
            <span className="status-message">{notice}</span>
            <span>1600 × 1200 / PNG RGBA</span>
          </footer>
        </section>

        {showInspector && <aside className="inspector" style={{ transform: `translate(${inspectorOffset.x}px, ${inspectorOffset.y}px)` }}>
          <div className="inspector-heading" onPointerDown={(event) => {
            if (event.target.closest('button')) return;
            inspectorDrag.current = { startX: event.clientX, startY: event.clientY, offsetX: inspectorOffset.x, offsetY: inspectorOffset.y };
          }}><span>ADJUSTMENTS <small className="drag-hint">/ DRAG TO MOVE</small></span><button className="panel-close" onClick={() => setShowInspector(false)} aria-label="Close adjustments">×</button></div>
          <section className="panel-section">
            <div className="section-heading"><span>CHISEL MARKER</span><span className="section-number">A</span></div>
            <div className="marker-preview">
              <div
                className="marker-tip"
                style={{
                  width: `${Math.max(16, Math.min(65, brush.size))}px`,
                  transform: `rotate(-${brush.angle}deg)`,
                  background: gradient.enabled
                    ? `linear-gradient(90deg, ${gradient.stops.map((stop) => stop.color).join(', ')})`
                    : '#52d8c1',
                }}
              />
              <span>FLAT NIB / ANGLED EDGE</span>
            </div>
            <RangeControl label="Nib width" value={brush.size} min={4} max={110} suffix=" px" onChange={(size) => setBrush((b) => ({ ...b, size }))} />
            <RangeControl label="Nib angle" value={brush.angle} min={0} max={180} suffix="°" onChange={(angle) => setBrush((b) => ({ ...b, angle }))} />
            <RangeControl label="Opacity" value={brush.opacity} min={10} max={100} suffix="%" onChange={(opacity) => setBrush((b) => ({ ...b, opacity }))} />
          </section>

          <section className="panel-section gradient-section">
            <div className="section-heading"><span>GRADIENT INK</span><label className="toggle"><input type="checkbox" checked={gradient.enabled} onChange={(event) => setGradient((g) => ({ ...g, enabled: event.target.checked }))} /><span /></label></div>
            <div className="gradient-preview" style={{ background: `linear-gradient(90deg, ${gradient.stops.map((s) => s.color).join(', ')})` }} />
            <div className="gradient-modes">
              {[['canvas', 'Canvas'], ['stroke', 'Stroke'], ['nib', 'Chisel'], ['radial', 'Radial']].map(([value, label]) => (
                <button key={value} className={gradient.type === value ? 'mode-chip active' : 'mode-chip'} onClick={() => setGradient((g) => ({ ...g, type: value }))} disabled={!gradient.enabled}>{label}</button>
              ))}
            </div>
            {gradient.type === 'canvas' && <RangeControl label="Gradient angle" value={gradient.angle} min={0} max={360} suffix="°" onChange={(angle) => setGradient((g) => ({ ...g, angle }))} />}
            <div className="colour-stop-list">
              {gradient.stops.map((stop, index) => (
                <div className="colour-stop" key={index}>
                  <span>STOP 0{index + 1}</span>
                  <input type="color" aria-label={`Gradient stop ${index + 1} colour`} value={stop.color} onChange={(event) => setGradient((g) => ({ ...g, stops: g.stops.map((s, i) => i === index ? { ...s, color: event.target.value } : s) }))} />
                  <input
                    className="stop-position"
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(stop.position * 100)}
                    aria-label={`Gradient stop ${index + 1} position`}
                    onChange={(event) => setGradient((g) => ({ ...g, stops: g.stops.map((s, i) => i === index ? { ...s, position: Number(event.target.value) / 100 } : s) }))}
                  />
                  <code>{Math.round(stop.position * 100)}%</code>
                </div>
              ))}
            </div>
            <div className="stop-actions">
              <button onClick={addGradientStop} disabled={gradient.stops.length >= 5}>+ Add stop</button>
              <button onClick={removeGradientStop} disabled={gradient.stops.length <= 2}>− Remove last</button>
            </div>
            <div className="preset-label">QUICK PRESETS</div>
            <div className="preset-list">
              {presets.map((preset) => (
                <button className="preset-button" key={preset.name} onClick={() => applyPreset(preset)} title={preset.name}>
                  <span style={{ background: `linear-gradient(90deg, ${preset.stops.map((s) => s.color).join(', ')})` }} />
                  <small>{preset.name}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="panel-section effects-section">
            <div className="section-heading"><span>OUTLINE</span><label className="toggle"><input type="checkbox" checked={effects.outline.enabled} onChange={(event) => setEffects((e) => ({ ...e, outline: { ...e.outline, enabled: event.target.checked } }))} /><span /></label></div>
            <div className="outline-row">
              <label className="outline-colour"><input type="color" value={effects.outline.color} onChange={(event) => setEffects((e) => ({ ...e, outline: { ...e.outline, color: event.target.value } }))} /><span>Outline colour</span></label>
              <strong>{effects.outline.width}px</strong>
            </div>
            <RangeControl label="Thickness" value={effects.outline.width} min={1} max={28} suffix=" px" onChange={(width) => setEffects((e) => ({ ...e, outline: { ...e.outline, width } }))} />
          </section>
          <div className="inspector-footnote">NON-DESTRUCTIVE EFFECTS<br />EDITABLE WHILE YOU DRAW</div>
        </aside>}
      </div>
    </main>
  );
}