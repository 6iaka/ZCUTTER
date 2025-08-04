import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';

// Lazy load the video player
const VideoPlayer = dynamic(() => import('../../components/VideoPlayer'), {
  loading: () => <div>Loading...</div>,
  ssr: false
});

interface Clip {
  id: string;
  title: string;
  clipUrl: string;
  thumbnail: string;
}

interface TextOverlay {
  id: string;
  text: string;
  position: { x: number; y: number };
  fontSize: number;
  color: string;
  fontFamily: string;
  fontWeight: string;
  textAlign: 'left' | 'center' | 'right';
  textShadow: string;
  opacity: number;
  rotation: number;
  backgroundColor: string;
  padding: number;
  borderRadius: number;
}

// TikTok-style fonts
const tiktokFonts = [
  { label: 'Classic', value: 'Arial, sans-serif' },
  { label: 'Elegance', value: 'Playfair Display, serif' },
  { label: 'Retro', value: 'Press Start 2P, cursive' },
  { label: 'Vintage', value: 'Special Elite, cursive' },
  { label: 'Typewriter', value: 'Courier New, Courier, monospace' },
  { label: 'Comic Sans', value: 'Comic Sans MS, cursive, sans-serif' },
  { label: 'Bold', value: 'Arial Black, Gadget, sans-serif' },
  { label: 'Serif', value: 'serif' },
  { label: 'Neon', value: 'Permanent Marker, cursive' },
  { label: 'Handwriting', value: 'Dancing Script, cursive' },
  { label: 'Freehand', value: 'Indie Flower, cursive' },
  { label: 'Heavy', value: 'Impact, Charcoal, sans-serif' },
  { label: 'Luxury', value: 'Cormorant Garamond, serif' },
  { label: 'Arcade', value: 'Press Start 2P, cursive' },
  { label: 'CuriousCat', value: 'CuriousCat, cursive' }, // custom
  { label: 'Oblique', value: 'Arial, sans-serif; font-style: oblique' },
  { label: 'Serene', value: 'Quicksand, sans-serif' },
  { label: 'Telegraph', value: 'Share Tech Mono, monospace' },
  { label: 'Paintstroke', value: 'Permanent Marker, cursive' },
  { label: 'Slab', value: 'Roboto Slab, serif' },
  { label: 'Phantom', value: 'Phantom, cursive' }, // custom
  { label: 'Postcard', value: 'Postcard, cursive' }, // custom
  { label: 'Script', value: 'Dancing Script, cursive' },
  { label: 'Technic', value: 'Orbitron, sans-serif' },
];

export default function Editor() {
  const router = useRouter();
  const { id } = router.query;
  const [clip, setClip] = useState<Clip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [textOverlays, setTextOverlays] = useState<TextOverlay[]>([]);
  const [selectedOverlay, setSelectedOverlay] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingText, setEditingText] = useState('');
  const [customTitle, setCustomTitle] = useState<string>('');

  useEffect(() => {
    if (!id) return;

    const fetchClip = async () => {
      try {
        setLoading(true);
        setError(null);
        console.log('Fetching clip with ID:', id);
        const response = await fetch(`/api/get-clip?id=${id}`);
        const data = await response.json();
        
        if (!response.ok) {
          throw new Error(data.error || data.details || 'Failed to fetch clip');
        }
        
        console.log('Received clip data:', data);
        setClip(data.clip);
        if (data.clip.textOverlays) {
          setTextOverlays(data.clip.textOverlays);
        }
        if (data.clip) {
          setCustomTitle(data.clip.title);
        }
      } catch (err) {
        console.error('Error fetching clip:', err);
        setError(err instanceof Error ? err.message : 'Failed to load clip');
      } finally {
        setLoading(false);
      }
    };

    fetchClip();
  }, [id]);

  const handleAddText = () => {
    const newOverlay: TextOverlay = {
      id: Date.now().toString(),
      text: 'New Text',
      position: { x: 50, y: 50 },
      fontSize: 24,
      color: '#ffffff',
      fontFamily: 'Arial',
      fontWeight: 'normal',
      textAlign: 'left',
      textShadow: '2px 2px 4px rgba(0,0,0,0.5)',
      opacity: 1,
      rotation: 0,
      backgroundColor: 'transparent',
      padding: 0,
      borderRadius: 0
    };
    setTextOverlays([...textOverlays, newOverlay]);
    setSelectedOverlay(newOverlay.id);
  };

  const handleTextChange = (id: string, text: string) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, text } : overlay
      )
    );
  };

  const handleFontSizeChange = (id: string, size: number) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, fontSize: size } : overlay
      )
    );
  };

  const handleColorChange = (id: string, color: string) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, color } : overlay
      )
    );
  };

  const handleFontFamilyChange = (id: string, fontFamily: string) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, fontFamily } : overlay
      )
    );
  };

  const handleFontWeightChange = (id: string, fontWeight: string) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, fontWeight } : overlay
      )
    );
  };

  const handleTextAlignChange = (id: string, textAlign: 'left' | 'center' | 'right') => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, textAlign } : overlay
      )
    );
  };

  const handleTextShadowChange = (id: string, textShadow: string) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, textShadow } : overlay
      )
    );
  };

  const handleOpacityChange = (id: string, opacity: number) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, opacity } : overlay
      )
    );
  };

  const handleRotationChange = (id: string, rotation: number) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, rotation } : overlay
      )
    );
  };

  const handleBackgroundColorChange = (id: string, backgroundColor: string) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, backgroundColor } : overlay
      )
    );
  };

  const handlePaddingChange = (id: string, padding: number) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, padding } : overlay
      )
    );
  };

  const handleBorderRadiusChange = (id: string, borderRadius: number) => {
    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === id ? { ...overlay, borderRadius } : overlay
      )
    );
  };

  const handleMouseDown = (e: React.MouseEvent, id: string) => {
    const overlay = textOverlays.find(o => o.id === id);
    if (!overlay) return;

    setIsDragging(true);
    setSelectedOverlay(id);
    
    // Get the video container's position
    const videoContainer = videoRef.current?.parentElement;
    if (!videoContainer) return;
    
    const rect = videoContainer.getBoundingClientRect();
    
    // Calculate offset relative to the video container
    setDragOffset({
      x: e.clientX - rect.left - overlay.position.x,
      y: e.clientY - rect.top - overlay.position.y
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !selectedOverlay) return;

    const videoContainer = videoRef.current?.parentElement;
    if (!videoContainer) return;

    const rect = videoContainer.getBoundingClientRect();
    
    // Calculate new position relative to the video container
    const newX = Math.max(0, Math.min(rect.width, e.clientX - rect.left - dragOffset.x));
    const newY = Math.max(0, Math.min(rect.height, e.clientY - rect.top - dragOffset.y));

    setTextOverlays(overlays =>
      overlays.map(overlay =>
        overlay.id === selectedOverlay
          ? {
              ...overlay,
              position: {
                x: newX,
                y: newY
              }
            }
          : overlay
      )
    );
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleDeleteOverlay = (id: string) => {
    setTextOverlays(overlays => overlays.filter(overlay => overlay.id !== id));
    if (selectedOverlay === id) {
      setSelectedOverlay(null);
    }
  };

  const handleCleanupEmptyOverlays = () => {
    setTextOverlays(overlays => overlays.filter(overlay => 
      overlay.text && overlay.text.trim().length > 0
    ));
    setSelectedOverlay(null);
  };

  const handleSave = async () => {
    if (!clip) return;

    setIsSaving(true);
    try {
      // Clean and validate text overlays before sending
      const cleanedOverlays = textOverlays
        .filter(overlay => overlay.text && overlay.text.trim().length > 0)
        .map(overlay => ({
          ...overlay,
          text: overlay.text.trim() // Remove leading/trailing whitespace
        }));

      console.log(`Sending ${cleanedOverlays.length} valid overlays (filtered from ${textOverlays.length} total)`);

      const response = await fetch('/api/process-video-simple', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clipId: clip.id,
          textOverlays: cleanedOverlays,
          originalVideoPath: `/clips/${clip.id}.mp4`,
          customTitle: customTitle
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.details || 'Failed to process video');
      }
      
      const data = await response.json();
      
      // Redirect to Dealership page
      router.push('/dealership');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const overlay = textOverlays.find(o => o.id === id);
    if (!overlay) return;

    setSelectedOverlay(id);
    setIsEditing(true);
    setEditingText(overlay.text);
  };

  const handleTextEdit = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setEditingText(e.target.value);
  };

  const handleTextEditComplete = () => {
    if (selectedOverlay) {
      setTextOverlays(overlays =>
        overlays.map(overlay =>
          overlay.id === selectedOverlay
            ? { ...overlay, text: editingText }
            : overlay
        )
      );
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      // Ctrl+Enter to complete editing
      handleTextEditComplete();
    } else if (e.key === 'Escape') {
      // Escape to cancel editing
      setIsEditing(false);
    }
    // Regular Enter will create a new line (default textarea behavior)
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <div className="container mx-auto px-4 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="flex items-center space-x-2">
              <svg className="animate-spin h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Loading...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !clip) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <div className="container mx-auto px-4 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h3 className="text-sm font-medium text-red-800">Error</h3>
                <div className="mt-2 text-sm text-red-700">
                  <p>{error || 'Clip not found'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <label htmlFor="clip-title" className="block text-sm font-medium text-gray-700 mb-1">Clip Title</label>
            <input
              id="clip-title"
              type="text"
              value={customTitle}
              onChange={e => setCustomTitle(e.target.value)}
              className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
            {textOverlays.some(overlay => !overlay.text || overlay.text.trim().length === 0) && (
              <p className="text-sm text-amber-600 mt-2">
                ⚠️ Empty text overlays will be automatically removed when saving
              </p>
            )}
          </div>
            <button
              onClick={handleSave}
              disabled={isSaving}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
        </div>

        <div className="grid grid-cols-12 gap-6">
          {/* Video Preview */}
          <div className="col-span-8 bg-white rounded-lg shadow-sm p-4">
            <div 
              className="relative max-w-[360px] mx-auto"
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
              <div className="relative aspect-[9/16] bg-black rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  src={clip.clipUrl}
                  className="w-full h-full object-contain"
                  controls
                />
                {textOverlays.map(overlay => (
                  <div
                    key={overlay.id}
                    className={`absolute cursor-move select-none ${
                      selectedOverlay === overlay.id ? 'ring-2 ring-blue-500' : ''
                    } ${!overlay.text || overlay.text.trim().length === 0 ? 'ring-2 ring-red-300 opacity-50' : ''}`}
                    style={{
                      left: `${overlay.position.x}px`,
                      top: `${overlay.position.y}px`,
                      fontSize: `${overlay.fontSize}px`,
                      color: overlay.color,
                      fontFamily: overlay.fontFamily,
                      fontWeight: overlay.fontWeight,
                      textAlign: overlay.textAlign,
                      textShadow: overlay.textShadow,
                      opacity: overlay.opacity,
                      transform: `rotate(${overlay.rotation}deg)`,
                      backgroundColor: overlay.backgroundColor,
                      padding: `${overlay.padding}px`,
                      borderRadius: `${overlay.borderRadius}px`,
                      pointerEvents: 'auto',
                      minWidth: '100px',
                      maxWidth: '300px'
                    }}
                    onMouseDown={(e) => handleMouseDown(e, overlay.id)}
                    onDoubleClick={(e) => handleDoubleClick(e, overlay.id)}
                  >
                    {isEditing && selectedOverlay === overlay.id ? (
                      <textarea
                        value={editingText}
                        onChange={handleTextEdit}
                        onBlur={handleTextEditComplete}
                        onKeyDown={handleKeyDown}
                        className="bg-transparent border-none outline-none text-inherit font-inherit resize-none"
                        style={{
                          fontSize: 'inherit',
                          color: 'inherit',
                          fontFamily: 'inherit',
                          fontWeight: 'inherit',
                          textAlign: 'inherit',
                          width: '100%',
                          minWidth: '100px',
                          minHeight: '1em',
                          padding: 0,
                          margin: 0,
                          lineHeight: 'inherit',
                          whiteSpace: 'pre-wrap',
                          overflow: 'hidden',
                          backgroundColor: 'transparent'
                        }}
                        autoFocus
                        placeholder="Enter text..."
                      />
                    ) : (
                      <div style={{ whiteSpace: 'pre-wrap' }}>
                        {overlay.text && overlay.text.trim().length > 0 ? overlay.text : 'Empty text overlay'}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Editing Tools */}
          <div className="col-span-4 space-y-6">
            <div className="bg-white rounded-lg shadow-sm p-4">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Text Overlays</h2>
              <div className="space-y-2">
              <button
                onClick={handleAddText}
                className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                Add Text
              </button>
                {textOverlays.some(overlay => !overlay.text || overlay.text.trim().length === 0) && (
                  <button
                    onClick={handleCleanupEmptyOverlays}
                    className="w-full px-4 py-2 text-sm font-medium text-amber-700 bg-amber-100 rounded-md hover:bg-amber-200"
                  >
                    Remove Empty Overlays
                  </button>
                )}
              </div>
            </div>

            {selectedOverlay && (
              <div className="bg-white rounded-lg shadow-sm p-4">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Text Properties</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Text</label>
                    <textarea
                      value={textOverlays.find(o => o.id === selectedOverlay)?.text || ''}
                      onChange={(e) => handleTextChange(selectedOverlay, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                      rows={3}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Font Family</label>
                    <select
                      value={textOverlays.find(o => o.id === selectedOverlay)?.fontFamily || 'Arial, sans-serif'}
                      onChange={(e) => handleFontFamilyChange(selectedOverlay, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                    >
                      {tiktokFonts.map(font => (
                        <option key={font.label} value={font.value}>{font.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Font Weight</label>
                    <select
                      value={textOverlays.find(o => o.id === selectedOverlay)?.fontWeight || 'normal'}
                      onChange={(e) => handleFontWeightChange(selectedOverlay, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                    >
                      <option value="normal">Normal</option>
                      <option value="bold">Bold</option>
                      <option value="lighter">Light</option>
                      <option value="bolder">Bolder</option>
                      <option value="100">100</option>
                      <option value="200">200</option>
                      <option value="300">300</option>
                      <option value="400">400</option>
                      <option value="500">500</option>
                      <option value="600">600</option>
                      <option value="700">700</option>
                      <option value="800">800</option>
                      <option value="900">900</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Text Align</label>
                    <select
                      value={textOverlays.find(o => o.id === selectedOverlay)?.textAlign || 'left'}
                      onChange={(e) => handleTextAlignChange(selectedOverlay, e.target.value as 'left' | 'center' | 'right')}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Font Size</label>
                    <input
                      type="range"
                      min="12"
                      max="72"
                      value={textOverlays.find(o => o.id === selectedOverlay)?.fontSize || 24}
                      onChange={(e) => handleFontSizeChange(selectedOverlay, parseInt(e.target.value))}
                      className="mt-1 block w-full"
                    />
                    <span className="text-sm text-gray-500">
                      {textOverlays.find(o => o.id === selectedOverlay)?.fontSize || 24}px
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Text Color</label>
                    <input
                      type="color"
                      value={textOverlays.find(o => o.id === selectedOverlay)?.color || '#ffffff'}
                      onChange={(e) => handleColorChange(selectedOverlay, e.target.value)}
                      className="mt-1 block w-full h-10 rounded-md border-gray-300"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Background Color</label>
                    <input
                      type="color"
                      value={textOverlays.find(o => o.id === selectedOverlay)?.backgroundColor || 'transparent'}
                      onChange={(e) => handleBackgroundColorChange(selectedOverlay, e.target.value)}
                      className="mt-1 block w-full h-10 rounded-md border-gray-300"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Opacity</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={(textOverlays.find(o => o.id === selectedOverlay)?.opacity || 1) * 100}
                      onChange={(e) => handleOpacityChange(selectedOverlay, parseInt(e.target.value) / 100)}
                      className="mt-1 block w-full"
                    />
                    <span className="text-sm text-gray-500">
                      {Math.round((textOverlays.find(o => o.id === selectedOverlay)?.opacity || 1) * 100)}%
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Rotation</label>
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      value={textOverlays.find(o => o.id === selectedOverlay)?.rotation || 0}
                      onChange={(e) => handleRotationChange(selectedOverlay, parseInt(e.target.value))}
                      className="mt-1 block w-full"
                    />
                    <span className="text-sm text-gray-500">
                      {textOverlays.find(o => o.id === selectedOverlay)?.rotation || 0}°
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Padding</label>
                    <input
                      type="range"
                      min="0"
                      max="20"
                      value={textOverlays.find(o => o.id === selectedOverlay)?.padding || 0}
                      onChange={(e) => handlePaddingChange(selectedOverlay, parseInt(e.target.value))}
                      className="mt-1 block w-full"
                    />
                    <span className="text-sm text-gray-500">
                      {textOverlays.find(o => o.id === selectedOverlay)?.padding || 0}px
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Border Radius</label>
                    <input
                      type="range"
                      min="0"
                      max="20"
                      value={textOverlays.find(o => o.id === selectedOverlay)?.borderRadius || 0}
                      onChange={(e) => handleBorderRadiusChange(selectedOverlay, parseInt(e.target.value))}
                      className="mt-1 block w-full"
                    />
                    <span className="text-sm text-gray-500">
                      {textOverlays.find(o => o.id === selectedOverlay)?.borderRadius || 0}px
                    </span>
                  </div>

                  <button
                    onClick={() => handleDeleteOverlay(selectedOverlay)}
                    className="w-full px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700"
                  >
                    Delete Overlay
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
} 