import { getBackendUrl } from '../utils/api';
import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Layers3, PlusCircle, Trash2, Tag, Search, Database, Printer, Scissors, Image as ImageIcon, ImageOff, ExternalLink, X, Edit3, Zap, CheckCircle, AlertTriangle, ChevronDown, ChevronUp, RefreshCw, Clock, Maximize2, Link2, Check, ArrowRight, ArrowLeft } from 'lucide-react';

import { getCleanImageUrl, getGoogleDrivePreviewUrl, formatDesignTime, GARMENT_CATEGORIES } from '../utils/designHelpers';
export { getCleanImageUrl, getGoogleDrivePreviewUrl, formatDesignTime, GARMENT_CATEGORIES };

export const formatCuttingDate = (dateVal) => {
  if (!dateVal) return 'Recently verified';
  if (typeof dateVal === 'string' && /^\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}/.test(dateVal.trim())) {
    return dateVal.trim();
  }
  try {
    const d = new Date(dateVal);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      let hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return `${day}/${month}/${year}, ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
    }
  } catch (_) { }
  return String(dateVal);
};

export const getSortedMaterialsForBom = (bomItem, materials = []) => {
  if (!materials || materials.length === 0) return [];
  const nameLower = (bomItem?.name || '').toLowerCase().trim();
  const descLower = (bomItem?.description || '').toLowerCase().trim();
  const detailLower = (bomItem?.detail || '').toLowerCase().trim();

  // Helper score for relevance
  const scoreMat = (m) => {
    const mName = (m.name || '').toLowerCase();
    const mCat = (m.category || '').toLowerCase();
    const mId = (m.id || '').toLowerCase();
    const mCode = (m.itemCode || '').toLowerCase();

    let s = 0;
    if (nameLower.includes('elastic') && (mCat.includes('elastic') || mName.includes('elastic'))) {
      s += 500; // Super high priority for elastic materials
    }
    if (descLower && (mName.includes(descLower) || descLower.includes(mName))) s += 100;
    if (nameLower && (mName.includes(nameLower) || mCat.includes(nameLower))) s += 50;
    if (detailLower && isNaN(Number(detailLower)) && (mName.includes(detailLower) || mCat.includes(detailLower))) s += 30;
    if (m.stock > 0) s += 10;
    return s;
  };

  return [...materials].sort((a, b) => {
    const scoreA = scoreMat(a);
    const scoreB = scoreMat(b);
    if (scoreA !== scoreB) return scoreB - scoreA;
    return (a.name || '').localeCompare(b.name || '');
  });
};

function SearchableBomMaterialSelect({
  materials = [],
  value = '',
  onChange,
  bomRow,
  placeholder = "— Select or Search Material —"
}) {
  const isElasticRow = (bomRow?.name || '').toLowerCase().includes('elastic');
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyElastic, setOnlyElastic] = useState(isElasticRow);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 380, isAbove: false });
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Keep onlyElastic synced if bomRow switches
  useEffect(() => {
    if (isElasticRow) setOnlyElastic(true);
  }, [isElasticRow]);

  const matchedMat = materials.find(m => String(m.id) === String(value));

  const updateCoords = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const isAbove = spaceBelow < 320 && rect.top > 320;
      const desiredWidth = Math.min(680, Math.max(rect.width, 480));
      setCoords({
        top: isAbove ? rect.top : rect.bottom + 4,
        left: Math.max(10, Math.min(rect.left, window.innerWidth - desiredWidth - 12)),
        width: desiredWidth,
        isAbove
      });
    }
  };

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      const handleReposition = () => updateCoords();
      window.addEventListener('resize', handleReposition);
      window.addEventListener('scroll', handleReposition, true);
      const timer = setTimeout(() => searchInputRef.current?.focus(), 50);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', handleReposition);
        window.removeEventListener('scroll', handleReposition, true);
      };
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current && !containerRef.current.contains(event.target) &&
        dropdownRef.current && !dropdownRef.current.contains(event.target)
      ) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Sort & filter materials based on search query and elastic category
  const sorted = getSortedMaterialsForBom(bomRow, materials);
  const baseList = (isElasticRow && onlyElastic)
    ? sorted.filter(m => (m.category || '').toLowerCase().includes('elastic') || (m.name || '').toLowerCase().includes('elastic'))
    : sorted;
  const q = searchQuery.toLowerCase().trim();
  const filtered = q
    ? baseList.filter(m => {
      const name = (m.name || '').toLowerCase();
      const cat = (m.category || '').toLowerCase();
      const code = (m.itemCode || m.stCode || '').toLowerCase();
      const color = (m.color || '').toLowerCase();
      return name.includes(q) || cat.includes(q) || code.includes(q) || color.includes(q);
    })
    : baseList;

  return (
    <div ref={containerRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      {/* Trigger / Select Input Box */}
      <div
        onClick={() => {
          if (!isOpen) {
            updateCoords();
            setSearchQuery('');
          }
          setIsOpen(!isOpen);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          width: '100%',
          height: '36px',
          padding: '4px 10px',
          borderRadius: '6px',
          border: '1px solid',
          borderColor: value ? 'var(--accent-color, #0284c7)' : isOpen ? '#6366f1' : '#f59e0b',
          backgroundColor: value ? 'rgba(59, 130, 246, 0.04)' : isOpen ? '#ffffff' : '#fffbeb',
          color: matchedMat ? 'var(--text-main, #0f172a)' : 'var(--text-muted, #64748b)',
          fontSize: '12px',
          fontWeight: value ? '600' : 'normal',
          boxShadow: isOpen ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : 'none',
          boxSizing: 'border-box',
          gap: '8px'
        }}
        title="Click to search or select material"
      >
        <span style={{
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          flex: 1,
          textAlign: 'left'
        }}>
          {matchedMat ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong style={{ color: '#0f172a' }}>
                {matchedMat.name} {matchedMat.color && matchedMat.color !== 'Default' ? `(${matchedMat.color})` : ''}
              </strong>
              <span style={{ color: '#64748b', fontSize: '11px', fontWeight: 'normal' }}>
                [{matchedMat.itemCode || matchedMat.stCode || '—'} • {matchedMat.category || 'Item'}]
              </span>
            </span>
          ) : (
            <span style={{ color: '#b45309', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Search size={13} style={{ color: '#d97706' }} />
              <span>{placeholder}</span>
            </span>
          )}
        </span>
        <ChevronDown size={14} style={{
          color: 'var(--text-muted)',
          transform: isOpen ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.2s ease',
          flexShrink: 0
        }} />
      </div>

      {/* Floating Dropdown Card with Live Search Bar */}
      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            ...(coords.isAbove
              ? { bottom: `${window.innerHeight - coords.top + 4}px` }
              : { top: `${coords.top}px` }),
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            maxWidth: 'calc(100vw - 20px)',
            border: '1.5px solid var(--accent-color, #0284c7)',
            borderRadius: '10px',
            boxShadow: '0 16px 36px rgba(0, 0, 0, 0.22), 0 4px 12px rgba(0, 0, 0, 0.1)',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            zIndex: 9999999,
            padding: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            boxSizing: 'border-box'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Search Input Bar */}
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={14} style={{
              position: 'absolute',
              left: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--accent-color, #0284c7)'
            }} />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Type to search Item Code (ST...), Name, or Category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                height: '34px',
                padding: '4px 28px 4px 30px',
                fontSize: '12.5px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                outline: 'none',
                background: '#f8fafc',
                color: '#0f172a',
                boxSizing: 'border-box'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8'
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Elastic Category Filter Banner & 3 Types Quick Shortcuts */}
          {isElasticRow && (
            <div style={{
              background: '#f0fdf4',
              border: '1.5px solid #86efac',
              borderRadius: '8px',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '11px', fontWeight: '800', color: '#047857' }}>
                  ⚡ {onlyElastic ? 'Elastic Category (Filtered)' : 'All Inventory Materials'}
                </span>
                <button
                  type="button"
                  onClick={() => setOnlyElastic(!onlyElastic)}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #86efac',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    fontSize: '10.5px',
                    fontWeight: '700',
                    color: '#047857',
                    cursor: 'pointer'
                  }}
                >
                  {onlyElastic ? 'Show All Categories' : 'Show Only Elastic'}
                </button>
              </div>

              {/* 3 Quick Select Types with Divisors */}
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {[
                  { label: '1" (÷ 25)', match: '1' },
                  { label: '1.5" (÷ 23)', match: '1.5' },
                  { label: '2" (÷ 23)', match: '2' }
                ].map(item => {
                  const targetMat = materials.find(m => {
                    const n = (m.name || '').toLowerCase();
                    const c = (m.category || '').toLowerCase();
                    if (!c.includes('elastic') && !n.includes('elastic')) return false;
                    if (item.match === '1.5') return n.includes('1.5');
                    if (item.match === '2') return n.includes('2') && !n.includes('1.5');
                    return n.includes('1') && !n.includes('1.5');
                  });
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        if (targetMat) {
                          onChange(targetMat.id);
                          setIsOpen(false);
                          setSearchQuery('');
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '4px 6px',
                        borderRadius: '5px',
                        border: '1px solid #10b981',
                        background: '#ffffff',
                        color: '#047857',
                        fontSize: '11px',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                      title={targetMat ? `Click to map ${targetMat.name} (${targetMat.id})` : 'Type'}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Header count info */}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 4px', fontSize: '11px', color: '#64748b', fontWeight: '500' }}>
            <span>{filtered.length} inventory items available</span>
            <span>Click any item to map</span>
          </div>

          {/* Scrollable Items List */}
          <div style={{
            maxHeight: '280px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}>
            {/* Clear / Unmapped option */}
            <div
              onClick={() => {
                onChange('');
                setIsOpen(false);
                setSearchQuery('');
              }}
              style={{
                padding: '7px 10px',
                fontSize: '11.5px',
                borderRadius: '6px',
                cursor: 'pointer',
                color: '#64748b',
                fontStyle: 'italic',
                backgroundColor: !value ? '#f1f5f9' : 'transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f1f5f9'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = !value ? '#f1f5f9' : 'transparent'}
            >
              <X size={12} />
              <span>— None / Unmapped —</span>
            </div>

            {filtered.length === 0 ? (
              <div style={{ padding: '20px 10px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                No materials matching "{searchQuery}"
              </div>
            ) : (
              filtered.map(m => {
                const isSelected = String(m.id) === String(value);
                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      onChange(m.id);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    style={{
                      padding: '6px 8px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: isSelected ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
                      border: isSelected ? '1px solid rgba(2, 132, 199, 0.25)' : '1px solid transparent',
                      gap: '8px',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.backgroundColor = '#f8fafc';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                      {/* Photo Thumbnail */}
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '4px',
                        overflow: 'hidden',
                        flexShrink: 0,
                        backgroundColor: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        {m.imageUrl ? (
                          <img
                            src={getCleanImageUrl(m.imageUrl)}
                            alt={m.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(e) => {
                              e.target.style.display = 'none';
                              if (e.target.parentElement) {
                                e.target.parentElement.innerHTML = '<span style="font-size:12px;">🧵</span>';
                              }
                            }}
                          />
                        ) : (
                          <span style={{ fontSize: '12px' }}>🧵</span>
                        )}
                      </div>

                      {/* Material Info */}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: '600', fontSize: '12px', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {m.name} {m.color && m.color !== 'Default' ? `(${m.color})` : ''}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px', flexWrap: 'wrap' }}>
                          <span style={{
                            padding: '0 4px',
                            borderRadius: '3px',
                            backgroundColor: '#eef2ff',
                            color: '#4338ca',
                            fontSize: '10.5px',
                            fontWeight: '700',
                            fontFamily: 'monospace'
                          }}>
                            🏷️ {m.itemCode || m.stCode || '—'}
                          </span>
                          <span style={{
                            padding: '0 4px',
                            borderRadius: '3px',
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            fontSize: '10.5px',
                            fontWeight: '500'
                          }}>
                            📁 {m.category || 'Accessory'}
                          </span>
                          {/* Elastic Roll Divisor Indicator */}
                          {((m.category || '').toLowerCase().includes('elastic') || (m.name || '').toLowerCase().includes('elastic')) && (
                            <span style={{
                              padding: '0 5px',
                              borderRadius: '3px',
                              backgroundColor: '#ecfdf5',
                              color: '#047857',
                              fontSize: '10.5px',
                              fontWeight: '800'
                            }}>
                              {(m.name || '').includes('1.5') ? '÷ 23 (1.5" Elastic)' : (m.name || '').includes('2') ? '÷ 23 (2" Elastic)' : '÷ 25 (1" Elastic)'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Stock & Selection Indicator */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <span style={{
                        padding: '1px 5px',
                        borderRadius: '4px',
                        backgroundColor: m.stock > 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                        color: m.stock > 0 ? '#059669' : '#dc2626',
                        fontSize: '11px',
                        fontWeight: '700'
                      }}>
                        {m.stock} {m.unit || 'pcs'}
                      </span>
                      {isSelected && (
                        <CheckCircle size={14} style={{ color: 'var(--accent-color, #0284c7)' }} />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export const findMatchingMaterialId = (bomItem, materials) => {
  const detailLower = (bomItem.detail || '').toLowerCase();
  const nameLower = (bomItem.name || '').toLowerCase();

  // Determine description: use description field, or if empty, check if detail is a text string (not numeric)
  const rawDesc = (bomItem.description || '').trim().toLowerCase() ||
    (!/^\d+(\.\d+)?$/.test(detailLower.trim()) ? detailLower.trim() : '');

  // Strip common generic words that lead to false positives (e.g. "Pocket required" matching any item with "required")
  const stopWords = new Set(['required', 'yes', 'no', 'need', 'needed', 'item', 'items', 'accessory', 'accessories']);
  const descWords = rawDesc.split(/[\s,/-]+/).filter(w => w && !stopWords.has(w) && w.length > 2);
  const descClean = descWords.join(' ');

  if (!descClean && !nameLower) return "";

  let bestMaterial = null;
  let highestScore = 0;

  materials.forEach(m => {
    const mName = (m.name || '').toLowerCase().replace(/[^a-z0-9\s]/g, '');
    const mCategory = (m.category || '').toLowerCase().replace(/[^a-z0-9\s]/g, '');
    const bName = nameLower.replace(/[^a-z0-9\s]/g, '');

    let score = 0;

    // Direct clean alphanumeric match on meaningful description
    if (descClean && mName.includes(descClean)) {
      score += 80;
    }

    // Word-by-word overlap match for description
    if (descWords.length > 0) {
      let matchedDescWords = 0;
      descWords.forEach(w => {
        if (mName.includes(w)) {
          matchedDescWords++;
        }
      });
      if (matchedDescWords > 0) {
        score += (matchedDescWords / descWords.length) * 50;
      }
    }

    // Category or base name alignment (e.g. "zip" or "elastic")
    if (bName && (mName.includes(bName) || mCategory.includes(bName))) {
      score += 20;
    }

    if (score > highestScore) {
      highestScore = score;
      bestMaterial = m;
    }
  });

  // Only consider confident matches (score >= 60)
  if (highestScore >= 60 && bestMaterial) {
    return bestMaterial.id;
  }

  return "";
};

// Inline SVG sketches for premium placeholders
const GarmentSketch = ({ category, color = '#6b7280' }) => {
  const catLower = (category || '').toLowerCase();

  if (
    catLower.includes('jacket') ||
    catLower.includes('windcheater') ||
    (catLower.includes('track suit') && !catLower.includes('+'))
  ) {
    // Jacket / Outerwear shape
    return (
      <svg width="100" height="100" viewBox="0 0 100 100" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {/* Jacket body & long sleeves */}
        <path d="M 22,30 L 35,16 L 65,16 L 78,30 L 72,78 L 68,78 L 68,85 L 32,85 L 32,78 L 28,78 Z" />
        {/* Long sleeves lines */}
        <path d="M 32,38 L 24,78 M 68,38 L 76,78" />
        {/* Collar stand */}
        <path d="M 38,16 L 38,24 L 62,24 L 62,16 Z" />
        {/* Front zipper line */}
        <line x1="50" y1="24" x2="50" y2="85" strokeWidth="2" />
        {/* Zipper pull */}
        <rect x="48" y="32" width="4" height="6" rx="1" fill={color} />
        {/* Side pockets */}
        <path d="M 35,62 H 44 M 65,62 H 56" />
      </svg>
    );
  } else if (
    catLower.includes('collar') ||
    catLower.includes('shirt') ||
    catLower.includes('upper')
  ) {
    // Collared Shirt shape (with flaps & button line)
    return (
      <svg width="100" height="100" viewBox="0 0 100 100" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {/* Body and sleeves */}
        <path d="M 20,32 L 35,20 L 65,20 L 80,32 L 72,48 L 66,45 L 66,85 L 34,85 L 34,45 L 28,48 Z" />
        {/* Collar flaps */}
        <path d="M 35,20 L 50,30 L 65,20" />
        <path d="M 42,20 L 50,30 L 58,20" />
        {/* Button placket */}
        <line x1="50" y1="30" x2="50" y2="58" />
        <circle cx="50" cy="38" r="1.5" fill={color} />
        <circle cx="50" cy="48" r="1.5" fill={color} />
      </svg>
    );
  } else if (
    catLower.includes('lower') ||
    catLower.includes('jogger') ||
    catLower.includes('nikker')
  ) {
    // Bottomwear shape
    return (
      <svg width="100" height="100" viewBox="0 0 100 100" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 30,15 H 70 L 75,40 L 70,85 L 52,85 L 50,48 L 48,85 L 30,85 L 25,40 Z" />
        <line x1="30" y1="23" x2="70" y2="23" />
        {/* Pocket openings */}
        <path d="M 30,32 L 36,40 M 70,32 L 64,40" />
      </svg>
    );
  } else {
    // Round Neck T-Shirt shape (T-shirt R/N, sweatshirt R/N, sweatshirt hoodie, dropshoulder, sandow, etc.)
    return (
      <svg width="100" height="100" viewBox="0 0 100 100" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {/* Tee body and short sleeves */}
        <path d="M 20,30 L 35,20 L 42,27 A 10,10 0 0,0 58,27 L 65,20 L 80,30 L 72,48 L 66,45 L 66,85 L 34,85 L 34,45 L 28,48 Z" />
        {/* Round collar line */}
        <path d="M 42,27 A 10,10 0 0,0 58,27" />
      </svg>
    );
  }
};

const DEFAULT_ACCESSORY_BOM = [
  { name: 'Zip', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Button', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Elastic', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Tape / Lace', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Rib', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Collar', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Sticker / Label', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Thread', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Pocket', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Drawstring / Nara', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Hook, buckle, velcro', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Interlining / fusing', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Bone', status: 'No', detail: '', description: '', materialId: '' },
  { name: 'Full Baju', status: 'No', detail: '', description: '', materialId: '' }
];

const isSheetValueYes = (val) => {
  if (val === undefined || val === null) return false;
  const s = String(val).trim().toUpperCase();
  if (!s || ['NO', 'N', 'NONE', 'N/A', 'NA', 'FALSE', '-', '0'].includes(s)) {
    return false;
  }
  return true;
};

const extractInteger = (str) => {
  if (!str) return '1';
  const match = String(str).match(/\d+/);
  return match ? match[0] : '1';
};

const getSheetDescription = (val, defaultFallback = '') => {
  if (!val) return defaultFallback;
  const s = String(val).trim();
  const upper = s.toUpperCase();
  if (['YES', 'Y', 'TRUE', '1'].includes(upper)) {
    return defaultFallback;
  }
  return s;
};

const getAccessorySheetValue = (accName, lotData) => {
  if (!lotData) return '';
  const norm = (accName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  if (norm.includes('zip')) return lotData.zip;
  if (norm.includes('button')) return lotData.button;
  if (norm.includes('collar')) return lotData.collar;
  if (norm.includes('tapelace') || norm.includes('tape') || norm.includes('lace')) return lotData.tapeLace;
  if (norm.includes('bone') || norm.includes('piping')) return lotData.bone;
  if (norm.includes('fullbaju') || norm.includes('baju') || norm.includes('sleeve')) return lotData.fullBaju;
  if (norm.includes('elastic')) {
    if (lotData.bottomType && lotData.bottomType.toLowerCase().includes('elastic')) return lotData.bottomType;
    return lotData.elastic || '';
  }
  if (norm.includes('rib')) {
    if (lotData.bottomType && lotData.bottomType.toLowerCase().includes('rib')) return lotData.bottomType;
    return lotData.rib || '';
  }
  if (norm.includes('sticker') || norm.includes('label')) {
    return lotData.sticker || lotData.label;
  }
  if (norm.includes('tag')) return lotData.tag;
  if (norm.includes('dori') || norm.includes('drawstring') || norm.includes('nara')) {
    return lotData.dori || lotData.drawstring;
  }
  if (norm.includes('pocket')) return lotData.pocket;
  if (norm.includes('thread')) return lotData.thread;
  if (norm.includes('hook') || norm.includes('buckle') || norm.includes('velcro')) return lotData.hook;
  if (norm.includes('interlining') || norm.includes('fusing')) return lotData.fusing;

  if (lotData[accName] !== undefined && lotData[accName] !== null) return lotData[accName];
  if (lotData.rawRow) {
    const rawKeys = Object.keys(lotData.rawRow);
    const matchedKey = rawKeys.find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '') === norm);
    if (matchedKey) return lotData.rawRow[matchedKey];
  }
  return '';
};

const createDefaultBomItems = (accList = [], matList = []) => {
  const baseList = (accList && accList.length > 0) ? accList : [
    'Zip', 'Button', 'Elastic', 'Tape / Lace', 'Rib', 'Collar',
    'Sticker / Label', 'Thread', 'Pocket', 'Drawstring / Nara',
    'Hook, buckle, velcro', 'Interlining / fusing', 'Bone', 'Full Baju'
  ];
  const uniqueNames = [...new Set(baseList)];
  return uniqueNames.map(name => ({
    name,
    status: 'No',
    detail: '',
    description: '',
    materialId: ''
  }));
};

export default function DesignView({
  designs = [],
  materials = [],
  onAddDesign,
  onUpdateDesignMapping,
  currencySymbol = 'R',
  accessoriesList = [],
  designersList = [],
  onRedirectToTab,
  prefilledLotNo,
  setPrefilledLotNo
}) {
  const [selectedDesignId, setSelectedDesignId] = useState(designs?.[0]?.id || null);
  const [showMoreBomSpecs, setShowMoreBomSpecs] = useState(false);
  const [printingDesign, setPrintingDesign] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [editingDesignId, setEditingDesignId] = useState(null);
  const [submitStatus, setSubmitStatus] = useState('In Verification');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('latest');
  const [filterStatus, setFilterStatus] = useState('all');
  const [imageError, setImageError] = useState(false);
  const [isImageLoading, setIsImageLoading] = useState(true);
  const [formImageError, setFormImageError] = useState(false);

  // BOM Steps & Tabs: Part 1 (Component Selection) vs Part 2 (Material Mapping)
  const [formBomStep, setFormBomStep] = useState(1); // 1 = Component Decision, 2 = Material Mapping
  const [panelBomTab, setPanelBomTab] = useState('components'); // 'components' | 'mapping'
  const [panelMappingBom, setPanelMappingBom] = useState([]);
  const [isSavingMapping, setIsSavingMapping] = useState(false);
  const [mappingSaveMessage, setMappingSaveMessage] = useState(null);
  const [editingMappingItem, setEditingMappingItem] = useState(null);
  const [editingFormMappingItem, setEditingFormMappingItem] = useState(null);

  // Auto-handle prefilled lot number (from Undesigned Lots / OnlyCutting)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const lotFromUrl = urlParams.get('lot');
    const targetLot = prefilledLotNo || lotFromUrl;

    if (targetLot) {
      const cleanTarget = String(targetLot).trim().toLowerCase();
      const existing = (designs || []).find(d =>
        String(d.id || '').trim().toLowerCase() === cleanTarget ||
        (d.lotNo2 && d.lotNo2 !== 'N/A' && String(d.lotNo2).trim().toLowerCase() === cleanTarget)
      );

      if (existing && String(existing.status).trim().toLowerCase() === 'approved') {
        setSelectedDesignId(existing.id);
        setIsCreating(false);
        setFetchMessage({
          type: 'info',
          text: `BOM for Lot #${existing.id} is Approved. You can view components or edit material mapping.`
        });
        if (setPrefilledLotNo) setPrefilledLotNo('');
        return;
      }

      setIsCreating(true);
      setEditingDesignId(existing ? existing.id : null);
      setLotNo(targetLot);
      // Small timeout to allow state to initialize
      const timer = setTimeout(() => {
        handleFetchLotData(targetLot, true);
      }, 150);
      if (setPrefilledLotNo) setPrefilledLotNo('');
      return () => clearTimeout(timer);
    }
  }, [prefilledLotNo, designs]);


  useEffect(() => {
    setImageError(false);
    setIsImageLoading(true);
  }, [selectedDesignId]);

  // Set default selected Lot to the latest one if not already set or invalid
  useEffect(() => {
    if (designs && designs.length > 0) {
      const sorted = [...designs].sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeA !== timeB) {
          return timeB - timeA;
        }
        const numA = parseInt(a.id, 10);
        const numB = parseInt(b.id, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numB - numA;
        }
        return (b.id || '').localeCompare(a.id || '');
      });
      if (!selectedDesignId || !designs.some(d => d.id === selectedDesignId)) {
        setSelectedDesignId(sorted[0]?.id);
      }
    }
  }, [designs, selectedDesignId]);

  // Sheet fetch state
  const [isFetching, setIsFetching] = useState(false);
  const [fetchMessage, setFetchMessage] = useState({ type: '', text: '' });
  const [lastFetchedLotNo, setLastFetchedLotNo] = useState('');

  const sortedDesigns = [...(designs || [])].sort((a, b) => {
    if (sortBy === 'latest') {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (timeA !== timeB) {
        return timeB - timeA;
      }
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numB - numA;
      }
      return b.id.localeCompare(a.id);
    } else if (sortBy === 'lotNoDesc') {
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numB - numA;
      }
      return b.id.localeCompare(a.id);
    } else if (sortBy === 'lotNoAsc') {
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numA - numB;
      }
      return a.id.localeCompare(b.id);
    }
    return 0;
  });

  const selectedDesign = designs.find(d => d.id === selectedDesignId) || sortedDesigns[0];
  const printableDesign = printingDesign || selectedDesign || sortedDesigns[0];

  const cleanSearchQuery = searchQuery.toLowerCase().trim();
  const statusFiltered = filterStatus === 'all'
    ? sortedDesigns
    : sortedDesigns.filter(d => d.status.toLowerCase().trim() === filterStatus.toLowerCase().trim());

  const filteredDesigns = cleanSearchQuery
    ? statusFiltered.filter(design => {
      const id = String(design.id || '').toLowerCase();
      const lotNo2 = String(design.lotNo2 || '').toLowerCase();
      const brand = String(design.brand || '').toLowerCase();
      const style = String(design.style || '').toLowerCase();
      const category = String(design.category || '').toLowerCase();
      const fabric = String(design.fabricType || '').toLowerCase();
      const designer = String(design.designer || '').toLowerCase();
      return (
        id.includes(cleanSearchQuery) ||
        (lotNo2 !== 'n/a' && lotNo2.includes(cleanSearchQuery)) ||
        brand.includes(cleanSearchQuery) ||
        style.includes(cleanSearchQuery) ||
        category.includes(cleanSearchQuery) ||
        fabric.includes(cleanSearchQuery) ||
        designer.includes(cleanSearchQuery)
      );
    })
    : statusFiltered.slice(0, 10);

  // Auto-calculate next Lot No for preview in form
  const getNextLotNo = () => {
    const numericIds = designs.map(d => parseInt(d.id, 10)).filter(id => !isNaN(id) && id >= 30000 && id < 60000);
    const maxId = numericIds.length > 0 ? Math.max(...numericIds) : 0;
    return maxId >= 30000 ? maxId + 1 : 30000;
  };

  // New design form state (no name — Lot No IS the name)
  const [category, setCategory] = useState('T-SHIRT R/N');
  const [designer, setDesigner] = useState('Admin');
  const [fabricType, setFabricType] = useState('Cotton Blend');
  const [targetSizes, setTargetSizes] = useState(['M']);
  const [colorCode, setColorCode] = useState('#3b82f6');
  const [quantity, setQuantity] = useState(100);

  // Expanded fields state
  const [lotNo, setLotNo] = useState('');
  const [lotNo2, setLotNo2] = useState('');
  const [brand, setBrand] = useState('');

  const handleBrandChange = (newBrand) => {
    setBrand(newBrand);
  };
  const [style, setStyle] = useState('');
  const [section, setSection] = useState('Men');
  const [season, setSeason] = useState('Summer');
  const [imageUrl, setImageUrl] = useState('');

  // Latest Cutting Details & Updated At State
  const [latestCuttingData, setLatestCuttingData] = useState(null);
  const [isCheckingCutting, setIsCheckingCutting] = useState(false);
  const [cuttingChecked, setCuttingChecked] = useState(false);
  const [showCuttingBreakdown, setShowCuttingBreakdown] = useState(false);

  const checkLatestCutting = async (targetLot, forceFresh = false) => {
    const lot = (targetLot || lotNo || editingDesignId || '').trim();
    if (!lot) return;

    setIsCheckingCutting(true);
    try {
      const url = `${getBackendUrl()}/api/cutting/${encodeURIComponent(lot)}${forceFresh ? '?refresh=true' : ''}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const cutQty = Number(data.cuttingQty || data.header?.Cutting_Qty || 0);
        const updAt = data.updatedAt || data.header?.updated_at || data.header?.Saved_At || null;

        setLatestCuttingData({
          lotNumber: data.lotNumber || lot,
          cuttingQty: cutQty,
          updatedAt: updAt,
          rows: data.rows || [],
          source: data.source || (data.rows && data.rows.length > 0 ? 'Cutting Matrix' : 'Cutting DB'),
          style: data.style || data.header?.Style || '',
          fabric: data.fabric || data.header?.Fabric || '',
          garmentType: data.garmentType || data.header?.Garment_Type || ''
        });
        setCuttingChecked(true);

        // If forceFresh or creating with empty/default quantity, auto-sync
        if (cutQty > 0 && (!quantity || quantity === 100)) {
          setQuantity(cutQty);
        }
      }
    } catch (err) {
      console.warn('Error checking latest cutting:', err);
    } finally {
      setIsCheckingCutting(false);
    }
  };

  // Check if current entered lot already has a BOM created & its approval status
  const existingDesignForLot = useMemo(() => {
    const rawLot = (lotNo || editingDesignId || '').trim().toLowerCase();
    if (!rawLot) return null;
    return (designs || []).find(d => {
      const idMatch = String(d.id || '').trim().toLowerCase() === rawLot;
      const lot2Match = d.lotNo2 && d.lotNo2 !== 'N/A' && String(d.lotNo2).trim().toLowerCase() === rawLot;
      return idMatch || lot2Match;
    });
  }, [lotNo, editingDesignId, designs]);

  const isBomAlreadyApproved = Boolean(
    !editingDesignId && existingDesignForLot && String(existingDesignForLot.status).trim().toLowerCase() === 'approved'
  );
  const isBomExistingNotApproved = Boolean(
    existingDesignForLot && String(existingDesignForLot.status).trim().toLowerCase() !== 'approved'
  );

  // Sync selected design BOM to panelMappingBom for Part 2 Material Mapping tab
  useEffect(() => {
    if (selectedDesign?.bom) {
      setPanelMappingBom(JSON.parse(JSON.stringify(selectedDesign.bom)));
    } else {
      setPanelMappingBom([]);
    }
    setMappingSaveMessage(null);
  }, [selectedDesign?.id, selectedDesign?.bom]);

  const handlePanelMaterialChange = (itemName, materialId) => {
    setPanelMappingBom(prev => prev.map(item => item.name === itemName ? { ...item, materialId } : item));
  };

  const handlePanelAutoMapAll = () => {
    setPanelMappingBom(prev => {
      return prev.map(item => {
        if (item.status === 'Yes' && !item.materialId) {
          const autoId = findMatchingMaterialId(item, materials);
          return autoId ? { ...item, materialId: autoId } : item;
        }
        return item;
      });
    });
  };

  const handleSavePanelMapping = async () => {
    if (!selectedDesign?.id) return;
    setIsSavingMapping(true);
    setMappingSaveMessage(null);
    try {
      if (onUpdateDesignMapping) {
        await onUpdateDesignMapping(selectedDesign.id, panelMappingBom);
      } else if (onAddDesign) {
        await onAddDesign({ ...selectedDesign, bom: panelMappingBom, isEdit: true });
      }
      setMappingSaveMessage({ type: 'success', text: `Material mapping for Lot #${selectedDesign.id} saved successfully!` });
      setTimeout(() => setMappingSaveMessage(null), 4000);
    } catch (err) {
      console.error('Failed to save mapping:', err);
      setMappingSaveMessage({ type: 'error', text: 'Failed to save mapping. Please try again.' });
    } finally {
      setIsSavingMapping(false);
    }
  };

  // Accessories states
  const [tapeLace, setTapeLace] = useState('No');
  const [bottomType, setBottomType] = useState('N/A');
  const [zip, setZip] = useState('No');
  const [sticker, setSticker] = useState('No');
  const [collar, setCollar] = useState('No');
  const [bone, setBone] = useState('No');
  const [fullBaju, setFullBaju] = useState('No');

  // New design BOM items state
  const [bomItems, setBomItems] = useState(() => createDefaultBomItems(accessoriesList, materials));

  // Image preview modal state
  const [previewModalData, setPreviewModalData] = useState(null);

  // Full Screen Garment Accessories BOM Dialog states
  const [showFullBomModal, setShowFullBomModal] = useState(false);
  const [fullBomModalSearch, setFullBomModalSearch] = useState('');
  const [fullBomModalFilter, setFullBomModalFilter] = useState('all');

  // Close full BOM modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && showFullBomModal) {
        setShowFullBomModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showFullBomModal]);

  const [showAddInline, setShowAddInline] = useState(false);
  const [newInlineName, setNewInlineName] = useState('');
  const [accessoryError, setAccessoryError] = useState('');

  const handleStartCreating = () => {
    setBomItems(createDefaultBomItems(accessoriesList, materials));
    setIsCreating(true);
    setEditingDesignId(null);
    setShowAddInline(false);
    setNewInlineName('');
    setImageUrl('');
    setFormImageError(false);
    setLastFetchedLotNo('');
    setFormBomStep(1);
    // Reset cutting status
    setLatestCuttingData(null);
    setCuttingChecked(false);
    setShowCuttingBreakdown(false);
    // Reset values to defaults
    setCategory('T-SHIRT R/N');
    setDesigner(designersList[0] || 'Admin');
    setFabricType('Cotton Blend');
    setTargetSizes(['M']);
    setColorCode('#3b82f6');
    setQuantity(100);
    setLotNo('');
    setLotNo2('');
    setBrand('');
    setStyle('');
    setSection('Men');
    setSeason('Summer');
  };

  const handleCancelCreating = () => {
    setIsCreating(false);
    setEditingDesignId(null);
    setShowAddInline(false);
    setNewInlineName('');
    setImageUrl('');
    setFormImageError(false);
    setLastFetchedLotNo('');
    setFormBomStep(1);
    // Reset cutting status
    setLatestCuttingData(null);
    setCuttingChecked(false);
    setShowCuttingBreakdown(false);
    // Reset values to defaults
    setCategory('T-SHIRT R/N');
    setDesigner(designersList[0] || 'Admin');
    setFabricType('Cotton Blend');
    setTargetSizes(['M']);
    setColorCode('#3b82f6');
    setQuantity(100);
    setLotNo('');
    setLotNo2('');
    setBrand('');
    setStyle('');
    setSection('Men');
    setSeason('Summer');
    setBomItems(createDefaultBomItems(accessoriesList, materials));
  };

  const handleEditDraft = (design, initialStep = 1) => {
    if (!design) return;
    setEditingDesignId(design.id);
    setCategory(design.category);
    setDesigner(design.designer || 'Admin');
    setFabricType(design.fabricType);
    setTargetSizes(design.targetSizes ? design.targetSizes.split(',').map(s => s.trim()) : ['M']);
    setColorCode(design.colorCode);
    setQuantity(design.quantity || 100);
    setLotNo(design.id);
    setLotNo2(design.lotNo2 === 'N/A' ? '' : design.lotNo2);
    setBrand(design.brand === 'Custom Brand' ? '' : design.brand);
    setStyle(design.style === 'ST-DEFAULT' ? '' : design.style);
    setSection(design.section);
    setSeason(design.season);
    setBomItems(design.bom || []);
    setImageUrl(design.imageUrl || '');
    setFormImageError(false);
    setSubmitStatus(design.status || 'In Verification');
    setFormBomStep(initialStep);
    setIsCreating(true);

    // Automatically check latest cutting status for this lot so user sees latest cutting & updated_at
    checkLatestCutting(design.id, false);
  };

  const handleAddInlineAccessory = (e) => {
    e.preventDefault();
    if (!newInlineName.trim()) return;
    const name = newInlineName.trim();
    const exists = bomItems.some(b => b.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      setAccessoryError('This accessory already exists.');
      return;
    }
    setAccessoryError('');
    const newItem = { name, status: 'Yes', detail: '1', description: `${name} required`, materialId: '' };
    setBomItems([...bomItems, newItem]);
    setNewInlineName('');
    setShowAddInline(false);
  };

  const handleDeleteBOMItem = (index) => {
    setBomItems(bomItems.filter((_, idx) => idx !== index));
  };

  const handleSizeToggle = (size) => {
    if (targetSizes.includes(size)) {
      setTargetSizes(targetSizes.filter(s => s !== size));
    } else {
      setTargetSizes([...targetSizes, size]);
    }
  };

  const handleBomChange = (index, field, value) => {
    const newItems = [...bomItems];
    if (field === 'status') {
      newItems[index].status = value;
      if (value === 'No') {
        newItems[index].detail = '';
        newItems[index].description = '';
        newItems[index].materialId = '';
      } else if (value === 'Yes') {
        if (!newItems[index].detail) newItems[index].detail = '1';
        if (!newItems[index].description) newItems[index].description = `${newItems[index].name} required`;
        // By default, item is NOT mapped. Only mapped when person chooses and selects a material.
      }
    } else if (field === 'detail') {
      newItems[index][field] = value.replace(/\D/g, '');
    } else if (field === 'materialId') {
      newItems[index].materialId = value;
    } else if (field === 'description') {
      newItems[index].description = value;
      // Do not auto-map material on description typing.
    } else {
      newItems[index][field] = value;
    }

    setBomItems(newItems);
  };

  const handleAutoMapAll = () => {
    const updated = bomItems.map(item => {
      if (item.status === 'Yes' && !item.materialId) {
        const matchId = findMatchingMaterialId(item, materials);
        return { ...item, materialId: matchId || '' };
      }
      return item;
    });
    setBomItems(updated);
  };

  // Debounced auto-fetch for Lot No
  useEffect(() => {
    if (!isCreating || editingDesignId) return;
    const trimmed = lotNo.trim();
    if (!trimmed || trimmed.length < 4) return;

    const delayDebounceFn = setTimeout(() => {
      handleFetchLotData(trimmed, false);
    }, 1000);

    return () => clearTimeout(delayDebounceFn);
  }, [lotNo, isCreating, editingDesignId]);

  const handleFetchLotData = async (overrideLot, isManual = false) => {
    const targetLot = (typeof overrideLot === 'string' ? overrideLot : lotNo).trim();
    if (!targetLot) return;
    if (!isManual && targetLot === lastFetchedLotNo) return;

    setIsFetching(true);
    setFetchMessage({ type: '', text: '' });

    try {
      const response = await fetch(`${getBackendUrl()}/api/lot/${targetLot}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch lot data');
      }

      setLastFetchedLotNo(targetLot);

      // Successfully fetched data! Update state fields
      if (data.lotNo2) setLotNo2(data.lotNo2);
      if (data.brand) setBrand(data.brand);
      if (data.style) setStyle(data.style);
      if (data.fabric) setFabricType(data.fabric);

      // Prioritize actual cutting quantity from cutting sheet
      let cuttingSheetQty = data.cuttingQuantity || null;
      let cuttingUpdated = data.cuttingUpdatedAt || null;
      let cutDataObj = null;

      try {
        const cutRes = await fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(targetLot)}`);
        if (cutRes.ok) {
          const cutData = await cutRes.json();
          cutDataObj = cutData;
          if (cutData && Number(cutData.cuttingQty) > 0) {
            cuttingSheetQty = Number(cutData.cuttingQty);
          }
          if (cutData && (cutData.updatedAt || cutData.header?.updated_at || cutData.header?.Saved_At)) {
            cuttingUpdated = cutData.updatedAt || cutData.header?.updated_at || cutData.header?.Saved_At;
          }
        }
      } catch (_) { }

      const finalQuantityToSet = cuttingSheetQty || data.quantity || 100;
      setQuantity(Number(finalQuantityToSet));

      setLatestCuttingData({
        lotNumber: targetLot,
        cuttingQty: cuttingSheetQty || Number(finalQuantityToSet),
        updatedAt: cuttingUpdated || new Date().toISOString(),
        rows: cutDataObj?.rows || [],
        source: cutDataObj?.source || 'Cutting Sheet',
        style: cutDataObj?.style || data.style || '',
        fabric: cutDataObj?.fabric || data.fabric || '',
        garmentType: cutDataObj?.garmentType || data.garmentType || ''
      });
      setCuttingChecked(true);

      setImageUrl(data.imageUrl || '');
      setFormImageError(false);

      // Standardize/Match Garment Category (exact match first so "SHIRT" never matches "T-SHIRT R/N")
      if (data.garmentType) {
        const typeNormalized = data.garmentType.trim().toUpperCase();
        const exactMatch = GARMENT_CATEGORIES.find(cat => cat === typeNormalized);
        const matchedCategory = exactMatch || GARMENT_CATEGORIES.find(cat => {
          if (typeNormalized.includes('SHIRT') && !typeNormalized.includes('T-SHIRT') && !typeNormalized.includes('TSHIRT') && cat.includes('T-SHIRT')) {
            return false;
          }
          return cat.includes(typeNormalized) || typeNormalized.includes(cat);
        });
        if (matchedCategory) {
          setCategory(matchedCategory);
        } else if (data.garmentType.trim()) {
          setCategory(data.garmentType.trim());
        }
      }

      // Standardize/Match Section
      if (data.section) {
        const secLower = data.section.trim().toLowerCase();
        if (secLower.includes('gents') || secLower.includes('men') || secLower.includes('man')) {
          setSection('Men');
        } else if (secLower.includes('ladies') || secLower.includes('women') || secLower.includes('woman')) {
          setSection('Women');
        } else if (secLower.includes('kids') || secLower.includes('kid')) {
          setSection('Kids');
        } else if (secLower.includes('boys')) {
          setSection('Boys');
        } else if (secLower.includes('girls')) {
          setSection('Girls');
        } else if (secLower.includes('infant')) {
          setSection('Infant');
        } else {
          setSection('Unisex');
        }
      }

      // Standardize/Match Season
      if (data.season) {
        const seasLower = data.season.trim().toLowerCase();
        if (seasLower.includes('winter')) {
          setSeason('Winter');
        } else if (seasLower.includes('summer')) {
          setSeason('Summer');
        }
      }

      // Accessories matching
      if (data.tapeLace) setTapeLace(data.tapeLace);
      if (data.bottomType) setBottomType(data.bottomType);
      if (data.zip) setZip(data.zip);
      if (data.sticker) setSticker(data.sticker);
      if (data.collar) setCollar(data.collar);
      if (data.bone) setBone(data.bone);
      if (data.fullBaju) setFullBaju(data.fullBaju);

      // Parse sizes (e.g. "M, L, L, XL, XXL" or "M/L/L/XL/XXL")
      if (data.size) {
        const sizeDelim = data.size.includes('/') ? '/' : ',';
        const parsedSizes = data.size
          .split(sizeDelim)
          .map(s => s.trim().toUpperCase())
          .filter((s, idx, self) => s && self.indexOf(s) === idx);

        const validSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
        const matchedSizes = parsedSizes.filter(s => validSizes.includes(s));
        if (matchedSizes.length > 0) {
          setTargetSizes(matchedSizes);
        }
      }

      // Auto-populate checklist accessories strictly from fetched Google Sheet data
      const baseChecklist = (accessoriesList && accessoriesList.length > 0) ? accessoriesList : [
        'Zip', 'Button', 'Elastic', 'Tape / Lace', 'Rib', 'Collar',
        'Sticker / Label', 'Thread', 'Pocket', 'Drawstring / Nara',
        'Hook, buckle, velcro', 'Interlining / fusing', 'Bone', 'Full Baju'
      ];
      const uniqueNames = [...new Set(baseChecklist)];

      const updatedBom = uniqueNames.map(name => {
        const sheetVal = getAccessorySheetValue(name, data);
        const isYes = isSheetValueYes(sheetVal);
        const norm = name.toLowerCase();

        let detail = '';
        let description = '';

        if (isYes) {
          if (norm.includes('elastic') || norm.includes('rib')) {
            detail = extractInteger(sheetVal);
          } else {
            detail = '1';
          }
          description = getSheetDescription(sheetVal, `${name} required`);
        }

        const item = {
          name,
          status: isYes ? 'Yes' : 'No',
          detail,
          description,
          materialId: '' // By default item is NOT mapped. Only mapped when person chooses and selects a material.
        };

        return item;
      });

      setBomItems(updatedBom);

      // Only overwrite Lot No input if externally passed (e.g. from browsing or selection)
      if (overrideLot) {
        setLotNo(data.lotNo || targetLot);
      }

      // Check if BOM already exists and its approval status
      const matchedLot = data.lotNo || targetLot;
      const cleanTarget = String(matchedLot).trim().toLowerCase();
      const existing = (designs || []).find(d =>
        String(d.id || '').trim().toLowerCase() === cleanTarget ||
        (d.lotNo2 && d.lotNo2 !== 'N/A' && String(d.lotNo2).trim().toLowerCase() === cleanTarget)
      );

      if (existing && String(existing.status).trim().toLowerCase() === 'approved') {
        setFetchMessage({
          type: 'error',
          text: `Already Created: BOM for Lot #${matchedLot} is already Approved! It cannot be created again.`
        });
      } else if (existing) {
        setFetchMessage({
          type: 'warning',
          text: `Specs loaded for Lot #${matchedLot}. Note: BOM exists with status "${existing.status}" (Not Approved). You can edit and update it.`
        });
      } else {
        const cutQtyDisplay = (data.cuttingQuantity || cuttingSheetQty) ? ` • Cutting Qty: ${Number(data.cuttingQuantity || cuttingSheetQty).toLocaleString()} pcs` : '';
        setFetchMessage({
          type: 'success',
          text: `Specs for Lot #${data.lotNo || targetLot} loaded successfully! (${data.brand || 'Brand'} — ${data.garmentType || 'Garment'}${cutQtyDisplay})`
        });
      }

    } catch (err) {
      console.error(err);
      if (isManual) {
        setFetchMessage({
          type: 'error',
          text: err.message || 'Failed to fetch lot details.'
        });
      }
    } finally {
      setIsFetching(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // Auto-increment Lot Number (Design ID) starting at 11000 — Lot No IS the name
    const nextId = getNextLotNo();
    const finalId = (lotNo.trim() || editingDesignId || String(nextId)).trim();

    // STRICT VALIDATION: If BOM is already created and approved and user is trying to CREATE (not edit), block duplicate creation
    const cleanFinalId = finalId.toLowerCase();
    const existing = (designs || []).find(d =>
      String(d.id || '').trim().toLowerCase() === cleanFinalId ||
      (d.lotNo2 && d.lotNo2 !== 'N/A' && String(d.lotNo2).trim().toLowerCase() === cleanFinalId)
    );

    if (!editingDesignId && existing && String(existing.status).trim().toLowerCase() === 'approved') {
      alert(`Already Created: BOM is already Approved for Lot #${finalId}. Please use "Edit Design & Mapping" instead of creating a duplicate.`);
      return;
    }

    const getBOMAccessoryStatus = (name) => {
      const item = bomItems.find(b => b.name.toLowerCase() === name.toLowerCase());
      return item ? item.status : 'No';
    };
    const getBOMAccessoryDetail = (name) => {
      const item = bomItems.find(b => b.name.toLowerCase() === name.toLowerCase());
      return item ? item.detail : '';
    };

    const newDesign = {
      id: finalId,
      isEdit: !!editingDesignId,
      name: finalId, // Lot No serves as primary identifier / name
      lotNo2: lotNo2.trim() || 'N/A',
      brand: brand.trim() || 'Custom Brand',
      category,
      designer,
      fabricType,
      targetSizes: targetSizes.join(', '),
      colorCode,
      status: (editingDesignId && existing && String(existing.status).toLowerCase() === 'approved') ? 'Approved' : submitStatus,
      date: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      section,
      season,
      style: style.trim() || 'ST-DEFAULT',
      tapeLace: getBOMAccessoryStatus('Tape / Lace'),
      bottomType: getBOMAccessoryDetail('Elastic') || getBOMAccessoryDetail('Rib') || 'N/A',
      zip: getBOMAccessoryStatus('Zip'),
      sticker: getBOMAccessoryStatus('Sticker / Label'),
      collar: getBOMAccessoryStatus('Collar'),
      bone: getBOMAccessoryStatus('Bone'),
      fullBaju: getBOMAccessoryStatus('Full Baju'),
      bom: bomItems,
      totalCost: 0,
      imageUrl: getCleanImageUrl(imageUrl.trim()),
      quantity: Number(quantity) || 100
    };

    onAddDesign(newDesign);
    setSelectedDesignId(newDesign.id);
    setPrintingDesign(newDesign);

    // Reset state
    setEditingDesignId(null);
    setCategory('T-SHIRT R/N');
    setFabricType('Cotton Blend');
    setTargetSizes(['M']);
    setColorCode('#3b82f6');
    setQuantity(100);
    setLotNo('');
    setLotNo2('');
    setBrand('');
    setStyle('');
    setSection('Men');
    setSeason('Summer');
    setTapeLace('No');
    setBottomType('N/A');
    setZip('No');
    setSticker('No');
    setCollar('No');
    setBone('No');
    setFullBaju('No');
    setBomItems(createDefaultBomItems(accessoriesList, materials));
    setImageUrl('');
    setLastFetchedLotNo('');
    setLatestCuttingData(null);
    setCuttingChecked(false);
    setShowCuttingBreakdown(false);
    setIsCreating(false);

    // Automatically trigger printing of the new Tech Pack if NOT a draft
    if (submitStatus !== 'Draft') {
      setTimeout(() => {
        document.body.classList.add('print-techpack-mode');
        window.print();
      }, 150);
    }
  };

  return (
    <div className="animate-fade design-portal-root">
      {/* Royal Navy & White Portal Header */}
      <div style={{
        background: 'linear-gradient(135deg, #071330 0%, #0b1d51 55%, #1e3a8a 100%)',
        borderRadius: '14px',
        padding: '16px 22px',
        marginBottom: '18px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        boxShadow: '0 8px 24px rgba(7, 19, 48, 0.16)',
        border: '1px solid rgba(255, 255, 255, 0.12)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.14)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Layers3 size={20} />
          </div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-family-title)', fontSize: '20px', fontWeight: '800', margin: 0, color: '#ffffff', letterSpacing: '-0.01em' }}>
              Garment Design Portal
            </h2>
            <div style={{ fontSize: '12px', color: '#bfdbfe', marginTop: '2px', fontWeight: 500 }}>
              Master Lot Specifications, BOM Components &amp; Stock Mapping &bull; {filteredDesigns.length} Lots
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onRedirectToTab ? onRedirectToTab('only_cutting') : (window.location.href = '/only-cutting')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 15px',
              borderRadius: '9px',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              background: 'rgba(255, 255, 255, 0.12)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            <Scissors size={15} />
            <span>Cutting Done BOM Pending</span>
          </button>
          {!isCreating && (
            <button
              type="button"
              onClick={handleStartCreating}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 16px',
                borderRadius: '9px',
                border: 'none',
                background: '#ffffff',
                color: '#0b1d51',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)'
              }}
            >
              <PlusCircle size={16} />
              <span>Create Design Request</span>
            </button>
          )}
        </div>
      </div>

      {isCreating ? (
        /* Create New Design View */
        <div className="panel animate-scale">
          <div className="panel-header">
            <h3 className="panel-title">New Garment Design</h3>
            <button className="btn btn-secondary btn-sm" onClick={handleCancelCreating}>Cancel</button>
          </div>

          {/* Auto Lot No Preview Banner */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            backgroundColor: 'var(--accent-light)',
            border: '1.5px solid var(--accent-color)',
            borderRadius: 'var(--border-radius-md)',
            padding: '14px 20px',
            marginBottom: '24px'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--accent-color)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Auto-Generated Lot No</span>
              <span style={{ fontFamily: 'var(--font-family-title)', fontSize: '28px', fontWeight: '800', color: 'var(--accent-color)', lineHeight: 1.2 }}>{getNextLotNo()}</span>
            </div>
            <div style={{ borderLeft: '1px solid var(--accent-color)', paddingLeft: '16px', flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label className="form-label" style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: 'bold', marginBottom: '2px' }}>Lot Number</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter Lot No (e.g. 11028)"
                  value={lotNo}
                  onChange={(e) => setLotNo(e.target.value)}
                  style={{ height: '38px', fontSize: '14px', flexGrow: 1 }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleFetchLotData(undefined, true)}
                  disabled={isFetching}
                  style={{ padding: '0 16px', display: 'flex', alignItems: 'center', gap: '6px', height: '38px', whiteSpace: 'nowrap' }}
                >
                  <Database size={14} />
                  {isFetching ? 'Fetching...' : 'Fetch Sheet'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onRedirectToTab ? onRedirectToTab('only_cutting') : (window.location.href = '/only-cutting')}
                  title="Browse Undesigned Cutting Lots"
                  style={{ padding: '0 12px', display: 'flex', alignItems: 'center', gap: '6px', height: '38px', whiteSpace: 'nowrap' }}
                >
                  <Scissors size={14} />
                  <span>Browse Lots</span>
                </button>
              </div>
            </div>
          </div>

          {/* Already Approved Alert Banner: Shows "Already Created" and options to edit or view */}
          {isBomAlreadyApproved && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              backgroundColor: '#fef2f2',
              border: '2px solid #ef4444',
              borderRadius: 'var(--border-radius-md)',
              padding: '14px 18px',
              marginBottom: '20px',
              boxShadow: '0 2px 8px rgba(239, 68, 68, 0.12)',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <AlertTriangle size={24} color="#dc2626" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: '800', fontSize: '14.5px', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>Already Created: BOM is Approved!</span>
                    <span className="status-badge approved" style={{ fontSize: '11px', padding: '1px 8px' }}>Approved</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#7f1d1d', marginTop: '2px' }}>
                    Bill of Materials (BOM) has already been created and Approved for Lot #{existingDesignForLot?.id}. You can edit components or change inventory mapping below.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleEditDraft(existingDesignForLot, 1)}
                  style={{ whiteSpace: 'nowrap', borderColor: '#2563eb', color: '#2563eb', backgroundColor: '#fff', fontWeight: '700' }}
                >
                  Edit Components
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleEditDraft(existingDesignForLot, 2)}
                  style={{ whiteSpace: 'nowrap', borderColor: '#059669', color: '#059669', backgroundColor: '#fff', fontWeight: '700' }}
                >
                  Map Materials
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    handleCancelCreating();
                    if (existingDesignForLot?.id) setSelectedDesignId(existingDesignForLot.id);
                  }}
                  style={{ whiteSpace: 'nowrap', borderColor: '#dc2626', color: '#dc2626', backgroundColor: '#fff', fontWeight: '700' }}
                >
                  View Approved BOM
                </button>
              </div>
            </div>
          )}

          {/* Existing BOM (Not Approved) Info Banner: "if bom is not approved do it" */}
          {!isBomAlreadyApproved && isBomExistingNotApproved && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              backgroundColor: '#fffbeb',
              border: '1.5px solid #f59e0b',
              borderRadius: 'var(--border-radius-md)',
              padding: '12px 18px',
              marginBottom: '20px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertTriangle size={20} color="#d97706" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#92400e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Existing BOM Found ({existingDesignForLot?.status})</span>
                    <span className="status-badge" style={{ fontSize: '10.5px', padding: '1px 6px', backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }}>
                      Not Approved
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#78350f', marginTop: '2px' }}>
                    BOM for Lot #{existingDesignForLot?.id} is currently <strong>{existingDesignForLot?.status}</strong> (not approved). You can edit, modify, and update this BOM.
                  </div>
                </div>
              </div>
              {!editingDesignId && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleEditDraft(existingDesignForLot)}
                  style={{ whiteSpace: 'nowrap', borderColor: '#d97706', color: '#b45309', backgroundColor: '#fff', fontWeight: '600' }}
                >
                  Load Existing Specs
                </button>
              )}
            </div>
          )}

          {/* Fetch feedback messages */}
          {fetchMessage.text && (
            <div style={{
              padding: '12px 16px',
              borderRadius: 'var(--border-radius-sm)',
              marginBottom: '20px',
              fontSize: '14px',
              fontWeight: '500',
              backgroundColor: fetchMessage.type === 'success' ? '#ecfdf5' : '#fef2f2',
              border: fetchMessage.type === 'success' ? '1px solid #10b981' : '1px solid #ef4444',
              color: fetchMessage.type === 'success' ? '#065f46' : '#991b1b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <span>{fetchMessage.text}</span>
              <button
                type="button"
                onClick={() => setFetchMessage({ type: '', text: '' })}
                style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 'bold' }}
              >
                ✕
              </button>
            </div>
          )}

          {imageUrl && (
            <div style={{
              marginBottom: '20px',
              borderRadius: 'var(--border-radius-md)',
              border: '1.5px solid var(--border-color)',
              overflow: 'hidden',
              backgroundColor: '#f8fafc',
              padding: '14px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ImageIcon size={14} className="text-accent" />
                  Garment Visual Preview
                </span>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {imageUrl.startsWith('http') && (
                    <a
                      href={imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '11px', padding: '3px 8px', height: 'auto', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <ExternalLink size={11} />
                      <span>Original Link</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => { setImageUrl(''); setFormImageError(false); }}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '11px', cursor: 'pointer', padding: '2px 6px' }}
                    title="Remove Visual"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div style={{
                width: '100%',
                height: '190px',
                borderRadius: 'var(--border-radius-sm)',
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                overflow: 'hidden',
                position: 'relative'
              }}>
                {!formImageError ? (
                  <img
                    src={getCleanImageUrl(imageUrl)}
                    alt="Garment Design Preview"
                    style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                    onError={() => setFormImageError(true)}
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
                    <ImageOff size={24} />
                    <span style={{ fontSize: '12px', fontWeight: '500' }}>Could not render inline preview</span>
                    <a href={imageUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: 'bold' }}>
                      Click to open image in new tab ↗
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Lot No 2 (Secondary Lot / Dye Batch)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. LOT-MH-B"
                  value={lotNo2}
                  onChange={(e) => setLotNo2(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Brand / Client Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Zara, Nike, Adidas, custom"
                  value={brand}
                  onChange={(e) => handleBrandChange(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Garment Category</label>
                <select
                  className="form-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {GARMENT_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Style Code / Reference No</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. ST-9921, TS-2201"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Primary Fabric Type</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. 100% Organic Cotton"
                  value={fabricType}
                  onChange={(e) => setFabricType(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Designer In-charge</label>
                <input
                  type="text"
                  list="designer-suggestions"
                  className="form-input"
                  placeholder="e.g. Admin or enter designer name"
                  value={designer}
                  onChange={(e) => setDesigner(e.target.value)}
                />
                <datalist id="designer-suggestions">
                  <option value="Admin" />
                  {designersList
                    .filter(name => !['sarah connor', 'michael scott'].includes(name.toLowerCase()))
                    .map(name => (
                      <option key={name} value={name} />
                    ))}
                </datalist>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Garment Section / Target Audience</label>
                <select
                  className="form-input"
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                >
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                  <option value="Kids">Kids</option>
                  <option value="Boys">Boys</option>
                  <option value="Girls">Girls</option>
                  <option value="Infant">Infant</option>
                  <option value="Unisex">Unisex</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Season Campaign</label>
                <select
                  className="form-input"
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                >
                  <option value="Summer">Summer</option>
                  <option value="Winter">Winter</option>
                </select>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label">Target Size Specifications</label>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((sz) => (
                  <button
                    type="button"
                    key={sz}
                    onClick={() => handleSizeToggle(sz)}
                    className={`btn btn-sm ${targetSizes.includes(sz) ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '6px 14px', borderRadius: '4px' }}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Primary Colorway Swatch</label>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <input
                    type="color"
                    className="form-input"
                    style={{ width: '60px', height: '40px', padding: '2px', cursor: 'pointer' }}
                    value={colorCode}
                    onChange={(e) => setColorCode(e.target.value)}
                  />
                  <span style={{ fontSize: '13px', fontFamily: 'monospace', fontWeight: 'bold' }}>{colorCode.toUpperCase()}</span>
                </div>
              </div>

              <div className="form-group" style={{ position: 'relative' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="form-label" style={{ margin: 0, fontWeight: '600' }}>Order Quantity (Pieces)</label>
                  {(lotNo || editingDesignId) && (
                    <button
                      type="button"
                      onClick={() => checkLatestCutting(lotNo || editingDesignId, true)}
                      disabled={isCheckingCutting}
                      title="Fetch live cutting sheet to check if new pieces were cut"
                      style={{
                        background: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        padding: '3px 9px',
                        fontSize: '11px',
                        fontWeight: '600',
                        color: '#334155',
                        cursor: isCheckingCutting ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <RefreshCw size={12} style={isCheckingCutting ? { animation: 'spin 1s linear infinite' } : {}} />
                      {isCheckingCutting ? 'Checking...' : 'Check Latest Cutting'}
                    </button>
                  )}
                </div>

                <div style={{ position: 'relative' }}>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    placeholder="e.g. 500"
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value) || 100)}
                    style={{
                      borderColor: (latestCuttingData && latestCuttingData.cuttingQty > 0 && latestCuttingData.cuttingQty !== quantity)
                        ? '#f59e0b'
                        : undefined
                    }}
                  />
                  {latestCuttingData && latestCuttingData.cuttingQty > 0 && latestCuttingData.cuttingQty === quantity && (
                    <span
                      title="Quantity matches latest cutting details"
                      style={{
                        position: 'absolute',
                        right: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#16a34a',
                        fontWeight: 'bold',
                        fontSize: '14px'
                      }}
                    >
                      ✓
                    </span>
                  )}
                </div>

                {/* Latest Cutting Status & Updated At Info Card */}
                {latestCuttingData && latestCuttingData.cuttingQty > 0 && (
                  <div style={{
                    marginTop: '8px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: (latestCuttingData.cuttingQty !== quantity) ? '#fffbeb' : '#f0fdf4',
                    border: (latestCuttingData.cuttingQty !== quantity) ? '1px solid #fde68a' : '1px solid #bbf7d0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}>
                    {/* Header Row */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {latestCuttingData.cuttingQty !== quantity ? (
                          <>
                            <AlertTriangle size={15} color="#d97706" />
                            <span style={{ fontSize: '12px', fontWeight: '700', color: '#b45309' }}>
                              New Cutting: {latestCuttingData.cuttingQty.toLocaleString()} Pcs
                            </span>
                          </>
                        ) : (
                          <>
                            <CheckCircle size={15} color="#16a34a" />
                            <span style={{ fontSize: '12px', fontWeight: '600', color: '#15803d' }}>
                              Cutting Verified: {latestCuttingData.cuttingQty.toLocaleString()} Pcs
                            </span>
                          </>
                        )}
                      </div>

                      {latestCuttingData.cuttingQty !== quantity && (
                        <button
                          type="button"
                          onClick={() => setQuantity(latestCuttingData.cuttingQty)}
                          style={{
                            background: '#d97706',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '5px',
                            padding: '3px 10px',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                          }}
                        >
                          <Zap size={11} />
                          Sync ({latestCuttingData.cuttingQty.toLocaleString()} Pcs)
                        </button>
                      )}
                    </div>

                    {/* Updated At Timestamp & Details Toggle */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '11px',
                      color: (latestCuttingData.cuttingQty !== quantity) ? '#92400e' : '#166534',
                      paddingTop: '3px',
                      borderTop: (latestCuttingData.cuttingQty !== quantity) ? '1px dashed #fde68a' : '1px dashed #bbf7d0'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} />
                        <span>Updated at: <strong>{formatCuttingDate(latestCuttingData.updatedAt)}</strong></span>
                      </div>

                      {latestCuttingData.rows && latestCuttingData.rows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowCuttingBreakdown(!showCuttingBreakdown)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: (latestCuttingData.cuttingQty !== quantity) ? '#b45309' : '#15803d',
                            fontWeight: '600',
                            cursor: 'pointer',
                            fontSize: '11px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: 0
                          }}
                        >
                          <Scissors size={11} />
                          {showCuttingBreakdown ? 'Hide Details' : `Breakdown (${latestCuttingData.rows.length})`}
                          {showCuttingBreakdown ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        </button>
                      )}
                    </div>

                    {/* Expandable Cutting Matrix Breakdown Table */}
                    {showCuttingBreakdown && latestCuttingData.rows && latestCuttingData.rows.length > 0 && (
                      <div style={{
                        marginTop: '4px',
                        background: '#ffffff',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        overflowX: 'auto',
                        maxHeight: '180px',
                        fontSize: '11px'
                      }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                              <th style={{ padding: '4px 8px' }}>Shade/Color</th>
                              <th style={{ padding: '4px 8px', textAlign: 'center' }}>Table</th>
                              <th style={{ padding: '4px 8px', textAlign: 'right' }}>Cut Pcs</th>
                            </tr>
                          </thead>
                          <tbody>
                            {latestCuttingData.rows.map((r, rIdx) => (
                              <tr key={rIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '4px 8px', fontWeight: '600', color: '#1e293b' }}>
                                  {r.color}
                                </td>
                                <td style={{ padding: '4px 8px', textAlign: 'center', color: '#64748b' }}>
                                  {r.cuttingTable || '—'}
                                </td>
                                <td style={{ padding: '4px 8px', textAlign: 'right', fontWeight: 'bold', color: '#0f172a' }}>
                                  {Number(r.totalPcs || 0).toLocaleString()}
                                </td>
                              </tr>
                            ))}
                            <tr style={{ background: '#f8fafc', fontWeight: 'bold', borderTop: '2px solid #e2e8f0' }}>
                              <td style={{ padding: '4px 8px' }}>Total Cut Pieces</td>
                              <td style={{ padding: '4px 8px', textAlign: 'center' }}>—</td>
                              <td style={{ padding: '4px 8px', textAlign: 'right', color: '#1e40af' }}>
                                {latestCuttingData.cuttingQty.toLocaleString()} Pcs
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Design Image URL (Auto-fetched or Manual)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Google Drive link or direct image link"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>
            </div>

            {/* Bill of Materials (BOM) Section - Divided into 2 Parts */}
            <div style={{ marginTop: '24px', borderTop: '2px solid var(--border-color)', paddingTop: '20px' }}>
              {/* Step Navigation Tabs */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '18px',
                flexWrap: 'wrap',
                gap: '12px',
                backgroundColor: '#f8fafc',
                padding: '10px 14px',
                borderRadius: '12px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setFormBomStep(1)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 18px',
                      borderRadius: '8px',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      border: formBomStep === 1 ? '2px solid #2563eb' : '1px solid #cbd5e1',
                      backgroundColor: formBomStep === 1 ? '#eff6ff' : '#ffffff',
                      color: formBomStep === 1 ? '#1d4ed8' : '#64748b',
                      boxShadow: formBomStep === 1 ? '0 2px 4px rgba(37,99,235,0.15)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>📋 BOM Components &amp; Material Mapping</span>
                    <span style={{
                      backgroundColor: '#1d4ed8',
                      color: '#ffffff',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      fontSize: '11px',
                      fontWeight: '800'
                    }}>
                      {bomItems.filter(b => b.status === 'Yes').length} Required
                    </span>
                    <span style={{
                      backgroundColor: '#ecfdf5',
                      color: '#047857',
                      border: '1px solid #a7f3d0',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      fontSize: '11px',
                      fontWeight: '800'
                    }}>
                      {bomItems.filter(b => b.status === 'Yes' && b.materialId).length} / {bomItems.filter(b => b.status === 'Yes').length} Mapped
                    </span>
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {formBomStep === 1 ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowAddInline(!showAddInline)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <PlusCircle size={15} />
                      <span>{showAddInline ? 'Close Form' : 'Add Custom Accessory'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleAutoMapAll}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        borderColor: '#0284c7',
                        color: '#0284c7',
                        fontWeight: '700'
                      }}
                      title="Auto-map all required components to matching materials from inventory"
                    >
                      <Zap size={14} />
                      <span>Auto-Map All</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Add Custom Accessory Input (Step 1) */}
              {showAddInline && formBomStep === 1 && (
                <div
                  className="animate-scale"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '14px',
                    backgroundColor: 'var(--accent-light, #e0f2fe)',
                    border: '1.5px solid var(--accent-color, #0284c7)',
                    borderRadius: 'var(--border-radius-md)',
                    marginBottom: '16px'
                  }}
                >
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter name of new custom accessory (one-time for this design)..."
                      value={newInlineName}
                      onChange={(e) => {
                        setNewInlineName(e.target.value);
                        if (accessoryError) setAccessoryError('');
                      }}
                      style={{ flexGrow: 1, height: '36px', fontSize: '13px' }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleAddInlineAccessory}
                      style={{ height: '36px' }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => { setShowAddInline(false); setNewInlineName(''); setAccessoryError(''); }}
                      style={{ height: '36px' }}
                    >
                      Cancel
                    </button>
                  </div>
                  {accessoryError && (
                    <div style={{ color: 'var(--danger-color, #f43e5c)', fontSize: '12px', fontWeight: '600', textAlign: 'left', width: '100%' }}>
                      {accessoryError}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 1: COMPONENT SELECTION & DECISION */}
              {formBomStep === 1 && (
                <div>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '12px',
                    padding: '10px 14px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    color: '#1e40af'
                  }}>
                    <div>
                      <strong>Component Decisions &amp; Material Mapping</strong> — Select which accessories/components are required, enter quantity per piece and specifications, and map warehouse inventory materials directly in each row.
                    </div>
                  </div>

                  {/* Headers for Component Decisions */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1.5fr 0.9fr 0.8fr 2fr 2.6fr 0.4fr',
                    gap: '10px',
                    marginBottom: '10px',
                    padding: '0 8px',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                  }}>
                    <span>Accessory Name</span>
                    <span style={{ textAlign: 'center' }}>Required Status</span>
                    <span>Qty/Piece</span>
                    <span>Description / Specification</span>
                    <span>Material Mapping</span>
                    <span style={{ textAlign: 'right' }}>Remove</span>
                  </div>

                  {bomItems.map((bomRow, index) => {
                    const isYes = bomRow.status === 'Yes';
                    const isMapped = !!bomRow.materialId;
                    const matchedMat = isMapped ? materials.find(m => String(m.id) === String(bomRow.materialId)) : null;
                    return (
                      <div
                        key={index}
                        className="bom-builder-row animate-fade"
                        style={{
                          gridTemplateColumns: '1.5fr 0.9fr 0.8fr 2fr 2.6fr 0.4fr',
                          gap: '10px',
                          alignItems: 'center',
                          marginBottom: '8px',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          backgroundColor: isYes ? 'rgba(37, 99, 235, 0.04)' : 'transparent',
                          border: isYes ? '1px solid rgba(37, 99, 235, 0.2)' : '1px solid #f1f5f9'
                        }}
                      >
                        <div style={{ fontWeight: '600', fontSize: '13.5px', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {bomRow.name}
                        </div>

                        <div>
                          <select
                            className="form-input"
                            value={bomRow.status || 'No'}
                            onChange={(e) => handleBomChange(index, 'status', e.target.value)}
                            style={{
                              textAlign: 'center',
                              height: '36px',
                              fontSize: '13px',
                              fontWeight: '700',
                              backgroundColor: isYes ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-secondary)',
                              color: isYes ? 'var(--success, #10b981)' : 'var(--text-muted)',
                              border: isYes ? '1.5px solid #10b981' : '1px solid #cbd5e1'
                            }}
                          >
                            <option value="No">No</option>
                            <option value="Yes">Yes</option>
                          </select>
                        </div>

                        <div>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            disabled={!isYes}
                            className="form-input"
                            placeholder="Qty..."
                            value={bomRow.detail || ''}
                            onChange={(e) => handleBomChange(index, 'detail', e.target.value)}
                            style={{ height: '36px', fontSize: '13px' }}
                          />
                        </div>

                        <div>
                          <input
                            type="text"
                            disabled={!isYes}
                            className="form-input"
                            placeholder={`Description / specs for ${bomRow.name.toLowerCase()}...`}
                            value={bomRow.description || ''}
                            onChange={(e) => handleBomChange(index, 'description', e.target.value)}
                            style={{ height: '36px', fontSize: '13px' }}
                          />
                        </div>

                        <div style={{ minWidth: 0 }}>
                          {isYes ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
                              {isMapped && matchedMat && (
                                <div
                                  onClick={() => setPreviewModalData({
                                    imageUrl: matchedMat.imageUrl,
                                    name: matchedMat.name,
                                    itemCode: matchedMat.itemCode || matchedMat.stCode,
                                    category: matchedMat.category,
                                    stock: `${matchedMat.stock} ${matchedMat.unit || 'pcs'}`
                                  })}
                                  title="Click to preview material photo"
                                  style={{
                                    width: '36px',
                                    height: '36px',
                                    borderRadius: '6px',
                                    overflow: 'hidden',
                                    flexShrink: 0,
                                    cursor: 'pointer',
                                    border: '1.5px solid #cbd5e1',
                                    backgroundColor: '#f8fafc',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.06)'
                                  }}
                                >
                                  {matchedMat.imageUrl ? (
                                    <img
                                      src={getCleanImageUrl(matchedMat.imageUrl)}
                                      alt={matchedMat.name}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                      onError={(e) => {
                                        e.target.style.display = 'none';
                                        if (e.target.parentElement) {
                                          e.target.parentElement.innerHTML = '<span style="font-size:15px;">🧵</span>';
                                        }
                                      }}
                                    />
                                  ) : (
                                    <span style={{ fontSize: '15px' }}>🧵</span>
                                  )}
                                </div>
                              )}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <SearchableBomMaterialSelect
                                  materials={materials}
                                  value={bomRow.materialId || ''}
                                  onChange={(val) => handleBomChange(index, 'materialId', val)}
                                  bomRow={bomRow}
                                  placeholder={`Map ${bomRow.name} material...`}
                                />
                              </div>
                              {!isMapped ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const autoId = findMatchingMaterialId(bomRow, materials);
                                    if (autoId) handleBomChange(index, 'materialId', autoId);
                                  }}
                                  className="btn btn-secondary btn-sm"
                                  style={{
                                    padding: '0 8px',
                                    height: '36px',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    whiteSpace: 'nowrap',
                                    color: '#059669',
                                    borderColor: 'rgba(16, 185, 129, 0.4)',
                                    backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                    flexShrink: 0
                                  }}
                                  title="Auto-match best material from inventory"
                                >
                                  ⚡ Auto
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleBomChange(index, 'materialId', '')}
                                  className="btn btn-secondary btn-sm"
                                  style={{
                                    padding: '0 8px',
                                    height: '36px',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    color: '#dc2626',
                                    borderColor: '#fecaca',
                                    backgroundColor: '#fef2f2',
                                    flexShrink: 0
                                  }}
                                  title="Clear mapped material"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                              Not Required
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => handleDeleteBOMItem(index)}
                            className="btn btn-danger btn-sm"
                            style={{
                              padding: '6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239, 68, 68, 0.2)',
                              color: 'var(--danger)'
                            }}
                            title={`Remove ${bomRow.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* STEP 2: INVENTORY MATERIAL MAPPING */}
              {formBomStep === 2 && (
                <div>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '12px',
                    padding: '10px 14px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    color: '#065f46'
                  }}>
                    <div>
                      <strong>Part 2: Material Mapping</strong> — Map required components to physical warehouse inventory items. You can edit or change mapped materials at any time.
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormBomStep(1)}
                      style={{
                        padding: '5px 12px',
                        backgroundColor: '#fff',
                        color: '#047857',
                        border: '1px solid #10b981',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        marginLeft: '12px'
                      }}
                    >
                      ⬅ Back to Step 1
                    </button>
                  </div>

                  {bomItems.filter(b => b.status === 'Yes').length === 0 ? (
                    <div style={{
                      padding: '24px',
                      textAlign: 'center',
                      backgroundColor: '#f8fafc',
                      borderRadius: '8px',
                      border: '1px dashed #cbd5e1',
                      color: '#64748b'
                    }}>
                      <div style={{ fontSize: '15px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        No Required Components Selected
                      </div>
                      <div style={{ fontSize: '13px', marginBottom: '14px' }}>
                        Please go to Step 1 and mark the components needed for this design as <strong>Yes</strong>.
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setFormBomStep(1)}
                      >
                        ⬅ Go to Step 1: Component Decisions
                      </button>
                    </div>
                  ) : (
                    <div>
                      {/* Subtitle / summary bar */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '12px',
                        padding: '0 4px',
                        fontSize: '11px',
                        fontWeight: 'bold',
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em'
                      }}>
                        <span>Required Components &amp; Inventory Material Map</span>
                        <span>{bomItems.filter(b => b.status === 'Yes' && b.materialId).length} / {bomItems.filter(b => b.status === 'Yes').length} Mapped</span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {bomItems.map((bomRow, index) => {
                          if (bomRow.status !== 'Yes') return null;
                          const matchedMat = materials.find(m => String(m.id) === String(bomRow.materialId));
                          const isMapped = !!bomRow.materialId;
                          const isEditing = editingFormMappingItem === index;

                          return (
                            <div
                              key={index}
                              className="animate-fade"
                              style={{
                                backgroundColor: '#ffffff',
                                borderRadius: '10px',
                                border: isMapped ? '1.5px solid #bbf7d0' : '1.5px dashed #fcd34d',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column'
                              }}
                            >
                              {/* Card Header: Component Name + Qty + Description + Status */}
                              <div style={{
                                padding: '8px 12px',
                                backgroundColor: isMapped ? '#f0fdf4' : '#fffbeb',
                                borderBottom: isMapped ? '1px solid #dcfce7' : '1px dashed #fef3c7',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '6px'
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: '700', fontSize: '13.5px', color: '#0f172a' }}>
                                    {bomRow.name}
                                  </span>
                                  <span style={{
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    backgroundColor: '#e2e8f0',
                                    color: '#334155',
                                    padding: '1px 7px',
                                    borderRadius: '12px'
                                  }}>
                                    {bomRow.detail || '1'} Pc
                                  </span>
                                  {bomRow.description && (
                                    <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>
                                      • {bomRow.description}
                                    </span>
                                  )}
                                </div>

                                <div>
                                  {isMapped ? (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      backgroundColor: '#dcfce7',
                                      color: '#15803d',
                                      border: '1px solid #86efac',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}>
                                      🔒 BOM Mapped
                                    </span>
                                  ) : (
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      backgroundColor: '#fef3c7',
                                      color: '#b45309',
                                      border: '1px solid #fcd34d',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}>
                                      ⚠️ Unmapped
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Card Body: Material Details or Selector */}
                              <div style={{ padding: '10px 12px' }}>
                                {isMapped && !isEditing ? (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    flexWrap: 'wrap'
                                  }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                                      {/* Photo Thumbnail */}
                                      <div
                                        onClick={() => matchedMat && setPreviewModalData({
                                          imageUrl: matchedMat.imageUrl,
                                          name: matchedMat.name,
                                          itemCode: matchedMat.itemCode || matchedMat.stCode,
                                          category: matchedMat.category,
                                          stock: `${matchedMat.stock} ${matchedMat.unit || 'pcs'}`
                                        })}
                                        title="Click to preview image"
                                        style={{
                                          width: '38px',
                                          height: '38px',
                                          borderRadius: '6px',
                                          overflow: 'hidden',
                                          flexShrink: 0,
                                          cursor: 'pointer',
                                          border: '1.5px solid #cbd5e1',
                                          backgroundColor: '#f8fafc',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          boxShadow: '0 1px 2px rgba(0,0,0,0.06)'
                                        }}
                                      >
                                        {matchedMat?.imageUrl ? (
                                          <img
                                            src={getCleanImageUrl(matchedMat.imageUrl)}
                                            alt={matchedMat.name}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            onError={(e) => {
                                              e.target.style.display = 'none';
                                              if (e.target.parentElement) {
                                                e.target.parentElement.innerHTML = '<span style="font-size:16px;">🧵</span>';
                                              }
                                            }}
                                          />
                                        ) : (
                                          <span style={{ fontSize: '16px' }}>🧵</span>
                                        )}
                                      </div>

                                      {/* Material Info & Badges */}
                                      <div style={{ minWidth: 0, flex: 1 }}>
                                        <div style={{
                                          fontWeight: '700',
                                          fontSize: '13px',
                                          color: '#0f172a',
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis'
                                        }}>
                                          {matchedMat?.name || 'Selected Material'} {matchedMat?.color && matchedMat.color !== 'Default' ? `(${matchedMat.color})` : ''}
                                        </div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '3px' }}>
                                          <span style={{
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                            backgroundColor: '#eef2ff',
                                            color: '#4338ca',
                                            fontWeight: '700',
                                            fontFamily: 'monospace',
                                            border: '1px solid #c7d2fe',
                                            fontSize: '10.5px'
                                          }}>
                                            🏷️ {matchedMat?.itemCode || matchedMat?.stCode || '—'}
                                          </span>
                                          <span style={{
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                            backgroundColor: '#f1f5f9',
                                            color: '#475569',
                                            fontWeight: '600',
                                            border: '1px solid #e2e8f0',
                                            fontSize: '10.5px'
                                          }}>
                                            📁 {matchedMat?.category || 'Accessory'}
                                          </span>
                                          <span style={{
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                            backgroundColor: (matchedMat?.stock || 0) > 0 ? '#dcfce7' : '#fee2e2',
                                            color: (matchedMat?.stock || 0) > 0 ? '#15803d' : '#b91c1c',
                                            fontWeight: '700',
                                            fontSize: '10.5px'
                                          }}>
                                            📦 Stock: {matchedMat?.stock ?? 0} {matchedMat?.unit || 'pcs'}
                                          </span>
                                          <span style={{ fontSize: '10.5px', color: '#64748b' }}>
                                            📍 {matchedMat?.location || 'Main Store'}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Action Buttons: Change & Unmap */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                      <button
                                        type="button"
                                        onClick={() => setEditingFormMappingItem(index)}
                                        className="btn btn-secondary btn-sm"
                                        style={{
                                          padding: '4px 10px',
                                          fontSize: '11.5px',
                                          fontWeight: '600',
                                          color: '#0284c7',
                                          borderColor: '#bae6fd',
                                          backgroundColor: '#f0f9ff',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px'
                                        }}
                                        title="Change mapped material"
                                      >
                                        <Edit3 size={12} />
                                        <span>Change</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleBomChange(index, 'materialId', '')}
                                        className="btn btn-secondary btn-sm"
                                        style={{
                                          padding: '4px 8px',
                                          fontSize: '11.5px',
                                          fontWeight: '600',
                                          color: '#dc2626',
                                          borderColor: '#fecaca',
                                          backgroundColor: '#fef2f2'
                                        }}
                                        title="Clear mapping"
                                      >
                                        ✕ Unmap
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                                      <SearchableBomMaterialSelect
                                        materials={materials}
                                        value={bomRow.materialId || ''}
                                        onChange={(val) => {
                                          handleBomChange(index, 'materialId', val);
                                          setEditingFormMappingItem(null);
                                        }}
                                        bomRow={bomRow}
                                        placeholder={`Search or select material for ${bomRow.name}...`}
                                      />

                                      {!isMapped && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const autoId = findMatchingMaterialId(bomRow, materials);
                                            if (autoId) handleBomChange(index, 'materialId', autoId);
                                          }}
                                          className="btn btn-secondary btn-sm"
                                          style={{
                                            padding: '4px 10px',
                                            height: '36px',
                                            fontSize: '11.5px',
                                            fontWeight: '700',
                                            whiteSpace: 'nowrap',
                                            color: '#059669',
                                            borderColor: 'rgba(16, 185, 129, 0.4)',
                                            backgroundColor: 'rgba(16, 185, 129, 0.08)'
                                          }}
                                          title="Auto-match best material from inventory"
                                        >
                                          ⚡ Auto
                                        </button>
                                      )}

                                      {isEditing && (
                                        <button
                                          type="button"
                                          onClick={() => setEditingFormMappingItem(null)}
                                          className="btn btn-secondary btn-sm"
                                          style={{
                                            padding: '4px 10px',
                                            height: '36px',
                                            fontSize: '11.5px',
                                            whiteSpace: 'nowrap'
                                          }}
                                        >
                                          Cancel
                                        </button>
                                      )}
                                    </div>

                                    {!isMapped && (
                                      <div style={{
                                        fontSize: '11px',
                                        color: '#d97706',
                                        marginTop: '5px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px'
                                      }}>
                                        ⚠️ Unmapped component: will not be permitted for store issue until mapped.
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-between', alignItems: 'center', marginTop: '24px', borderTop: '1px solid var(--border-color)', paddingTop: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <button type="button" className="btn btn-secondary" onClick={handleCancelCreating}>Cancel</button>

              <div style={{ display: 'flex', gap: '10px', marginLeft: 'auto', flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className="btn btn-secondary"
                  style={{
                    borderColor: 'var(--accent-color)',
                    color: 'var(--accent-color)',
                    opacity: isBomAlreadyApproved ? 0.45 : 1,
                    cursor: isBomAlreadyApproved ? 'not-allowed' : 'pointer'
                  }}
                  onClick={() => setSubmitStatus('Draft')}
                  disabled={isBomAlreadyApproved}
                  title={isBomAlreadyApproved ? "BOM is already approved. Modifications blocked." : "Save as Draft"}
                >
                  Save Draft
                </button>

                {formBomStep === 1 && (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    onClick={() => setSubmitStatus('In Verification')}
                    disabled={isBomAlreadyApproved}
                    style={{
                      opacity: isBomAlreadyApproved ? 0.45 : 1,
                      backgroundColor: isBomAlreadyApproved ? '#6b7280' : '#2563eb',
                      cursor: isBomAlreadyApproved ? 'not-allowed' : 'pointer'
                    }}
                    title="Send decided BOM components for verification/approval"
                  >
                    🚀 Send BOM Components for Approval
                  </button>
                )}

                {formBomStep === 2 && (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    onClick={() => setSubmitStatus(editingDesignId ? 'Approved' : 'In Verification')}
                    disabled={isBomAlreadyApproved}
                    style={{
                      opacity: isBomAlreadyApproved ? 0.45 : 1,
                      backgroundColor: isBomAlreadyApproved ? '#6b7280' : '#059669',
                      borderColor: '#059669',
                      cursor: isBomAlreadyApproved ? 'not-allowed' : 'pointer'
                    }}
                    title={editingDesignId ? "Update Design & Mappings" : "Confirm Design with Mappings"}
                  >
                    {editingDesignId ? '💾 Update Design & Material Mapping' : 'Confirm Design with Mapping'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      ) : (
        /* Standard Split View: Designs List & Tech Pack BOM details */
        <div className="split-view design-portal-split">
          <style>{`
            @keyframes designPanelFadeSlide {
              from { opacity: 0; transform: translateY(8px); }
              to { opacity: 1; transform: translateY(0); }
            }
            @media screen and (min-width: 1200px) {
              .design-portal-split {
                display: grid !important;
                grid-template-columns: minmax(380px, 0.95fr) minmax(560px, 1.25fr) !important;
                gap: 20px !important;
                align-items: start !important;
              }
              .design-portal-left {
                display: flex;
                flex-direction: column;
                gap: 14px;
                height: calc(100vh - 185px);
                min-height: 540px;
                background: #ffffff;
                border: 1px solid #dbeafe;
                border-radius: 14px;
                padding: 14px;
                box-shadow: 0 4px 18px rgba(11, 29, 81, 0.06);
              }
              .design-portal-grid {
                flex: 1 1 auto;
                min-height: 0 !important;
                overflow-y: auto;
                padding: 4px 6px 14px 2px;
                display: grid !important;
                grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
                grid-auto-rows: max-content !important;
                align-content: start !important;
                gap: 14px !important;
              }
              .design-portal-panel {
                height: calc(100vh - 185px);
                min-height: 540px;
                overflow-y: auto;
                display: block !important;
                background: #ffffff !important;
                padding: 0 !important;
              }
            }
            .design-portal-grid .design-card {
              height: auto !important;
              min-height: 0 !important;
              display: block !important;
              overflow: visible !important;
            }
            .design-portal-grid .design-card-preview {
              height: 175px !important;
              min-height: 175px !important;
              max-height: 175px !important;
              padding: 8px !important;
              background: #f8fafc !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              overflow: hidden !important;
            }
            .design-portal-grid .design-card-preview img {
              width: 100% !important;
              height: 100% !important;
              max-height: 100% !important;
              max-width: 100% !important;
              object-fit: contain !important;
              border-radius: 6px !important;
            }
            .design-portal-grid .design-card-info {
              padding: 10px 12px 12px !important;
              display: flex !important;
              flex-direction: column !important;
              gap: 6px !important;
              height: auto !important;
              overflow: visible !important;
            }
            .design-portal-panel .fashion-customization-header {
              background: linear-gradient(135deg, #071330 0%, #0b1d51 60%, #1e3a8a 100%);
              color: #ffffff !important;
              padding: 14px 20px !important;
              border-bottom: 1px solid rgba(255, 255, 255, 0.14) !important;
              position: sticky;
              top: 0;
              z-index: 15;
            }
            .design-portal-panel .fashion-customization-header .panel-title,
            .design-portal-panel .fashion-customization-header .panel-title svg,
            .design-portal-panel .fashion-customization-header .lot-no-badge-group,
            .design-portal-panel .fashion-customization-header .lot-no-badge-group * {
              color: #ffffff !important;
            }
            .design-portal-panel > div:not(.fashion-customization-header) {
              padding-left: 20px;
              padding-right: 20px;
            }
            .design-portal-panel .design-image-container {
              margin-top: 16px !important;
              border-radius: 12px !important;
              border: 1px solid #dbeafe !important;
              background: #f8fafc !important;
            }
            .design-portal-panel .spec-list {
              display: grid !important;
              grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
              gap: 10px !important;
              margin-top: 14px !important;
            }
            .design-portal-panel .spec-list .spec-item {
              background: #f8fafc !important;
              border: 1px solid #e2e8f0 !important;
              border-radius: 10px !important;
              padding: 9px 12px !important;
              display: flex !important;
              flex-direction: column !important;
              align-items: flex-start !important;
              gap: 3px !important;
              margin: 0 !important;
            }
            .design-portal-panel .spec-list .spec-item .spec-label {
              font-size: 10.5px !important;
              font-weight: 700 !important;
              text-transform: uppercase !important;
              letter-spacing: 0.04em !important;
              color: #64748b !important;
            }
            .design-portal-panel .spec-list .spec-item .spec-value {
              font-size: 13px !important;
              font-weight: 700 !important;
              color: #0f172a !important;
            }
            .design-portal-panel > div:last-child {
              padding-bottom: 20px;
            }
            .design-portal-grid::-webkit-scrollbar,
            .design-portal-panel::-webkit-scrollbar {
              width: 6px;
              height: 6px;
            }
            .design-portal-grid::-webkit-scrollbar-thumb,
            .design-portal-panel::-webkit-scrollbar-thumb {
              background: #bfdbfe;
              border-radius: 999px;
            }
            .design-portal-grid::-webkit-scrollbar-thumb:hover,
            .design-portal-panel::-webkit-scrollbar-thumb:hover {
              background: #1e3a8a;
            }
            .design-portal-split .design-card {
              transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease !important;
              border-radius: 12px !important;
              overflow: hidden !important;
              background: #ffffff !important;
            }
            .design-portal-split .design-card:hover {
              transform: translateY(-3px);
              box-shadow: 0 10px 22px rgba(11, 29, 81, 0.1);
              border-color: #1e3a8a !important;
            }
            .design-portal-split .design-card.active {
              border-color: #0b1d51 !important;
              box-shadow: 0 0 0 2px rgba(11, 29, 81, 0.25), 0 10px 24px rgba(11, 29, 81, 0.14);
            }
            .design-portal-panel-animate {
              animation: designPanelFadeSlide 0.22s ease-out;
              border-radius: 14px !important;
              border: 1px solid #dbeafe !important;
              box-shadow: 0 6px 22px rgba(11, 29, 81, 0.08) !important;
            }
            .design-portal-panel .custom-table-container {
              overflow-x: auto;
              border-radius: 10px;
              border: 1px solid #dbeafe;
              background: #ffffff;
            }
            .design-portal-panel .custom-table thead th {
              background: #0b1d51 !important;
              color: #ffffff !important;
              white-space: nowrap;
              font-size: 11.5px;
              letter-spacing: 0.03em;
            }
            .design-portal-panel .custom-table tbody tr:hover td {
              background: #eff6ff !important;
            }
          `}</style>
          {/* Left Side: Search and Designs Grid */}
          <div className="design-portal-left" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Search, Sort and Filter Inputs bar */}
            <div style={{ display: 'flex', gap: '8px', position: 'relative', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Search */}
              <div style={{ position: 'relative', flex: '1 1 200px' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                  <Search size={16} />
                </span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search by Lot No, Brand, Style code, Category..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '36px', height: '38px', fontSize: '13.5px' }}
                />
              </div>

              {/* Status Filter */}
              <div style={{ width: '130px' }}>
                <select
                  className="form-input"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  style={{ height: '38px', fontSize: '13.5px', padding: '0 8px', cursor: 'pointer' }}
                >
                  <option value="all">All Statuses</option>
                  <option value="In Verification">In Verification</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>

              {/* Sort Order */}
              <div style={{ width: '130px' }}>
                <select
                  className="form-input"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{ height: '38px', fontSize: '13.5px', padding: '0 8px', cursor: 'pointer' }}
                >
                  <option value="latest">Latest Design</option>
                  <option value="lotNoDesc">Lot No: High-Low</option>
                  <option value="lotNoAsc">Lot No: Low-High</option>
                </select>
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setFilterStatus('all');
                  setSortBy('latest');
                }}
                disabled={!searchQuery && filterStatus === 'all' && sortBy === 'latest'}
                style={{ height: '38px', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                Clear
              </button>
            </div>

            <div className="design-grid design-portal-grid" style={{ flexGrow: 1, alignContent: 'start' }}>
              {filteredDesigns.length > 0 ? (
                filteredDesigns.map((design) => (
                  <div
                    key={design.id}
                    className={`design-card cursor-pointer ${selectedDesignId === design.id ? 'active' : ''}`}
                    style={{ border: selectedDesignId === design.id ? '2px solid var(--accent-color)' : '1px solid var(--border-color)' }}
                    onClick={() => setSelectedDesignId(design.id)}
                  >
                    {/* Proper Card Header Bar (Lot No & Status) */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      padding: '8px 10px',
                      background: 'linear-gradient(135deg, #f4f9ff 0%, #e6f2ff 100%)',
                      borderBottom: '1px solid #BDDDFC'
                    }}>
                      <span style={{
                        backgroundColor: '#151b3b',
                        color: '#ffffff',
                        padding: '3px 9px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: '800',
                        fontFamily: 'var(--font-family-title)',
                        letterSpacing: '0.04em',
                        whiteSpace: 'nowrap'
                      }}>
                        #{getLotVersionInfo(design.id, designs).displayLot}
                      </span>
                      <span
                        className={`status-badge ${(design.status || '').toLowerCase().replace(/\s+/g, '-')}`}
                        style={{
                          padding: '3px 9px',
                          borderRadius: '999px',
                          fontSize: '10.5px',
                          fontWeight: '800',
                          whiteSpace: 'nowrap',
                          backgroundColor: String(design.status || '').toLowerCase() === 'approved'
                            ? '#ecfdf5'
                            : (String(design.status || '').toLowerCase().includes('verif') ? '#fffbeb' : '#eef6ff'),
                          color: String(design.status || '').toLowerCase() === 'approved'
                            ? '#047857'
                            : (String(design.status || '').toLowerCase().includes('verif') ? '#b45309' : '#1d4ed8'),
                          border: String(design.status || '').toLowerCase() === 'approved'
                            ? '1px solid #a7f3d0'
                            : (String(design.status || '').toLowerCase().includes('verif') ? '1px solid #fde68a' : '1px solid #bfdbfe')
                        }}
                      >
                        {design.status}
                      </span>
                    </div>
                    <div className="design-card-preview">
                      {design.imageUrl ? (
                        <img
                          src={getCleanImageUrl(design.imageUrl)}
                          alt={design.name}
                          style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <GarmentSketch category={design.category} color={design.colorCode} />
                      )}
                    </div>
                    <div className="design-card-info">
                      <h3 className="design-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: '600', fontFamily: 'monospace' }}>LOT</span>
                            <span style={{ fontWeight: 'bold' }}>{getLotVersionInfo(design.id, designs).displayLot}</span>
                          </div>
                        </div>
                        {design.style && (
                          <span
                            style={{
                              fontSize: '11px',
                              color: 'var(--text-muted)',
                              fontWeight: 'normal',
                              maxWidth: '120px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                            title={design.style}
                          >
                            {design.style}
                          </span>
                        )}
                      </h3>
                      <div className="design-card-meta" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Tag size={12} /> {design.category}
                        </span>
                        {design.brand && <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--accent-color)' }}>{design.brand}</span>}
                      </div>
                      {design.created_at && (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontWeight: '600', color: 'var(--accent-color)' }}>Created:</span>
                          <span style={{ fontWeight: '500' }}>{formatDesignTime(design.created_at)}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                        <span>{design.lotNo2 && design.lotNo2 !== 'N/A' ? `Lot 2: ${design.lotNo2}` : ''}</span>
                        {design.totalCost > 0 && (
                          <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>
                            Cost: {currencySymbol}{design.totalCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ padding: '24px', gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No designs found matching search criteria.
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Selected Design BOM Technical Pack */}
          {selectedDesign && (
            <>
              {/* 1. INTERACTIVE SCREEN-ONLY VERSION */}
              <div key={selectedDesign.id} className="panel animate-scale techspec-panel design-portal-panel design-portal-panel-animate screen-only-element">
                <div className="panel-header fashion-customization-header" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  paddingBottom: '16px',
                  borderBottom: '1px solid var(--border-color)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <h3 className="panel-title" style={{
                      margin: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontFamily: 'var(--font-family-title)',
                      fontSize: '18px',
                      fontWeight: '700',
                      color: 'var(--text-main)',
                      whiteSpace: 'nowrap'
                    }}>
                      <Layers3 size={20} className="text-accent" />
                      <span>Fashion Customization</span>
                    </h3>
                  </div>

                  {/* Prominent Lot No badge & Print / Edit actions */}
                  <div className="fashion-header-actions" style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap'
                  }}>
                    {/* Action buttons: Edit Design, Map Materials, and Approved badge */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {selectedDesign?.status === 'Approved' && (
                        <div
                          className="print-hide"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 12px',
                            borderRadius: '10px',
                            border: '1.5px solid #10b981',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            color: '#059669'
                          }}
                          title="This BOM is Approved. You can still modify components or edit/update material mappings."
                        >
                          <CheckCircle size={15} strokeWidth={2.5} color="#059669" />
                          <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#059669' }}>Approved</span>
                        </div>
                      )}

                      {/* Edit Design & BOM Components */}
                      <button
                        type="button"
                        className="fashion-print-btn fashion-edit-btn print-hide"
                        onClick={() => handleEditDraft(selectedDesign, 1)}
                        title="Edit Design & BOM Components Specification"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 14px',
                          borderRadius: '10px',
                          border: '1.5px solid var(--accent-color, #0284c7)',
                          backgroundColor: 'var(--accent-light, #e0f2fe)',
                          color: 'var(--accent-color, #0284c7)',
                          cursor: 'pointer',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                          boxShadow: '0 1px 3px rgba(2, 132, 199, 0.1)'
                        }}
                      >
                        <Edit3 size={16} strokeWidth={2.2} color="var(--accent-color, #0284c7)" />
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.05 }}>
                          <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.01em', color: 'var(--accent-color, #0284c7)' }}>Edit</span>
                          <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.01em', color: 'var(--accent-color, #0284c7)' }}>Design</span>
                        </div>
                      </button>
                    </div>

                    {/* Exact Print PDF Button with stacked Print / PDF text */}
                    <button
                      type="button"
                      className="fashion-print-btn print-hide"
                      onClick={() => {
                        setPrintingDesign(selectedDesign);
                        document.body.classList.add('print-techpack-mode');
                        window.print();
                      }}
                      title="Print Tech Pack PDF"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 14px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--accent-color, #0284c7)',
                        backgroundColor: 'var(--accent-light, #e0f2fe)',
                        color: 'var(--accent-color, #0284c7)',
                        cursor: 'pointer',
                        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        boxShadow: '0 1px 3px rgba(2, 132, 199, 0.1)'
                      }}
                    >
                      <Printer size={16} strokeWidth={2.2} color="var(--accent-color, #0284c7)" />
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.05 }}>
                        <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.01em', color: 'var(--accent-color, #0284c7)' }}>Print</span>
                        <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.01em', color: 'var(--accent-color, #0284c7)' }}>PDF</span>
                      </div>
                    </button>

                    {/* Prominent LOT NO Badge matching reference image */}
                    <div className="lot-no-badge-group" style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '2px 4px',
                      userSelect: 'none'
                    }}>
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        lineHeight: 1.05,
                        fontSize: '11px',
                        fontWeight: '800',
                        color: 'var(--text-muted, #64748b)',
                        letterSpacing: '0.04em'
                      }}>
                        <span>LOT</span>
                        <span>NO</span>
                      </div>
                      <span style={{
                        fontFamily: 'var(--font-family-title, "Inter", sans-serif)',
                        fontSize: '26px',
                        fontWeight: '800',
                        color: 'var(--accent-color, #0284c7)',
                        letterSpacing: '0.02em',
                        lineHeight: 1
                      }}>
                        {selectedDesign.id}
                      </span>
                    </div>

                    {/* Mobile Close Button */}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm mobile-only-inline"
                      onClick={() => setSelectedDesignId(null)}
                      title="Close Details Panel"
                      style={{
                        padding: '6px 10px',
                        fontSize: '12.5px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        borderRadius: '8px'
                      }}
                    >
                      <X size={14} />
                      <span>Close</span>
                    </button>
                  </div>
                </div>

                {selectedDesign.imageUrl && (
                  <div
                    style={{
                      marginBottom: '24px',
                      borderRadius: 'var(--border-radius-md)',
                      border: '1.5px solid var(--border-color)',
                      overflow: 'hidden',
                      backgroundColor: '#f8fafc',
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      height: '320px',
                      width: '100%',
                      padding: '12px',
                      position: 'relative'
                    }}
                    className="design-image-container animate-fade"
                  >
                    {/* Fetching or Loading Spinner Overlay */}
                    {(isFetching || (isImageLoading && !imageError)) && (
                      <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        minHeight: '200px',
                        backgroundColor: 'rgba(248, 250, 252, 0.96)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: '12px',
                        borderRadius: '10px',
                        zIndex: 10
                      }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          border: '3px solid #dbeafe',
                          borderTopColor: '#0b1d51',
                          animation: 'spin 0.9s linear infinite'
                        }}></div>
                        <span style={{ fontSize: '12.5px', color: '#0b1d51', fontWeight: '700' }}>
                          {isFetching ? 'Syncing Lot Specs...' : 'Loading Design Visual...'}
                        </span>
                      </div>
                    )}

                    {/* Standard Image Tag */}
                    {!imageError ? (
                      <img
                        src={getCleanImageUrl(selectedDesign.imageUrl)}
                        alt={`Lot ${selectedDesign.id} design visual`}
                        style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                        onLoad={() => setIsImageLoading(false)}
                        onError={() => {
                          setImageError(true);
                          setIsImageLoading(false);
                        }}
                      />
                    ) : (
                      /* Fallback to premium vector sketch if image fails to load */
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                        <GarmentSketch category={selectedDesign.category} color={selectedDesign.colorCode} />
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No design preview available</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Garment Details Grid */}
                <div className="spec-list">
                  <div className="spec-item" style={{ backgroundColor: '#eff6ff', borderRadius: '10px', padding: '10px 12px', border: '1.5px solid #1e3a8a', gridColumn: '1 / -1', display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="spec-label" style={{ color: '#1e3a8a', fontWeight: '800' }}>Lot Number</span>
                    <span className="spec-value" style={{ color: '#0b1d51', fontSize: '16px', fontWeight: '900', fontFamily: 'var(--font-family-title)' }}>#{selectedDesign.id}</span>
                  </div>
                  {selectedDesign.lotNo2 && selectedDesign.lotNo2 !== 'N/A' && (
                    <div className="spec-item">
                      <span className="spec-label">Secondary Lot No</span>
                      <span className="spec-value" style={{ fontWeight: 'bold' }}>{selectedDesign.lotNo2}</span>
                    </div>
                  )}
                  {selectedDesign.brand && (
                    <div className="spec-item">
                      <span className="spec-label">Brand / Client</span>
                      <span className="spec-value" style={{ fontWeight: 'bold', color: 'var(--accent-color)' }}>{selectedDesign.brand}</span>
                    </div>
                  )}
                  {selectedDesign.style && (
                    <div className="spec-item">
                      <span className="spec-label">Style Code</span>
                      <span className="spec-value" style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{selectedDesign.style}</span>
                    </div>
                  )}
                  {selectedDesign.section && (
                    <div className="spec-item">
                      <span className="spec-label">Section</span>
                      <span className="spec-value">{selectedDesign.section}</span>
                    </div>
                  )}
                  {selectedDesign.season && (
                    <div className="spec-item">
                      <span className="spec-label">Season</span>
                      <span className="spec-value">{selectedDesign.season}</span>
                    </div>
                  )}
                  <div className="spec-item">
                    <span className="spec-label">Designer</span>
                    <span className="spec-value">{selectedDesign.designer}</span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Category</span>
                    <span className="spec-value">{selectedDesign.category}</span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Primary Fabric</span>
                    <span className="spec-value">{selectedDesign.fabricType}</span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Sizes Configured</span>
                    <span className="spec-value" style={{ letterSpacing: '1px' }}>{selectedDesign.targetSizes}</span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Status</span>
                    <span className={`status-badge ${selectedDesign.status.toLowerCase().replace(/\s+/g, '-')}`}>
                      {selectedDesign.status}
                    </span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Order Quantity</span>
                    <span className="spec-value" style={{ fontWeight: 'bold', color: '#1e40af' }}>
                      {Number(selectedDesign.quantity || 100).toLocaleString()} Pcs
                    </span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Date Created</span>
                    <span className="spec-value">{selectedDesign.date}</span>
                  </div>
                </div>

                {/* Collapsible More Component Details */}
                {(() => {
                  const componentSpecs = [
                    { label: 'Label', val: selectedDesign.bom?.find(b => b.name.toLowerCase() === 'label')?.status || 'Yes' },
                    { label: 'Tag', val: selectedDesign.bom?.find(b => b.name.toLowerCase() === 'tag')?.status || 'Yes' },
                    { label: 'Dori / Drawstring', val: selectedDesign.bom?.find(b => b.name.toLowerCase().includes('dori'))?.status || selectedDesign.bom?.find(b => b.name.toLowerCase().includes('drawstring'))?.status || 'Yes' },
                    { label: 'Tape/Lace', val: selectedDesign.tapeLace || 'No' },
                    { label: 'Bottom Type', val: selectedDesign.bottomType || 'N/A' },
                    { label: 'Zip Requirement', val: selectedDesign.zip || 'No' },
                    { label: 'Sticker', val: selectedDesign.sticker || 'No' },
                    { label: 'Collar', val: selectedDesign.collar || 'No' },
                    { label: 'Bone', val: selectedDesign.bone || 'No' },
                    { label: 'Full Baju', val: selectedDesign.fullBaju || 'No' }
                  ];
                  const activeCount = componentSpecs.filter(c => {
                    const v = String(c.val || '').trim().toLowerCase();
                    return v && v !== 'no' && v !== 'n/a';
                  }).length;

                  return (
                    <div style={{ marginTop: '12px' }}>
                      <button
                        type="button"
                        onClick={() => setShowMoreBomSpecs(prev => !prev)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '9px 14px',
                          borderRadius: '10px',
                          border: '1.5px solid #bae6fd',
                          background: showMoreBomSpecs ? '#e0f2fe' : '#f0f9ff',
                          color: '#0369a1',
                          fontSize: '12px',
                          fontWeight: '800',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span>{showMoreBomSpecs ? '▲ Hide Component Details' : '▼ More (Component Details)'}</span>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: '#ffffff',
                            border: '1px solid #bae6fd',
                            fontSize: '10.5px',
                            fontWeight: '700',
                            color: '#0284c7'
                          }}>
                            {activeCount} Active / {componentSpecs.length} Total
                          </span>
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: '700' }}>
                          {showMoreBomSpecs ? 'Collapse' : 'View All'}
                        </span>
                      </button>

                      {showMoreBomSpecs && (
                        <div style={{
                          marginTop: '10px',
                          padding: '12px',
                          borderRadius: '10px',
                          border: '1.5px solid #bae6fd',
                          background: '#ffffff',
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                          gap: '8px',
                          boxShadow: '0 4px 12px rgba(2, 132, 199, 0.06)'
                        }}>
                          {componentSpecs.map(spec => {
                            const norm = String(spec.val || '').trim().toLowerCase();
                            const isActive = norm && norm !== 'no' && norm !== 'n/a';
                            return (
                              <div
                                key={spec.label}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '8px',
                                  padding: '8px 10px',
                                  borderRadius: '8px',
                                  background: isActive ? '#f0f9ff' : '#f8fafc',
                                  border: `1px solid ${isActive ? '#bae6fd' : '#e2e8f0'}`
                                }}
                              >
                                <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#334155' }}>
                                  {spec.label}
                                </span>
                                <span style={{
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  fontSize: '10.5px',
                                  fontWeight: '800',
                                  background: isActive ? '#e0f2fe' : '#ffffff',
                                  color: isActive ? '#0369a1' : '#64748b',
                                  border: `1px solid ${isActive ? '#93c5fd' : '#cbd5e1'}`,
                                  whiteSpace: 'nowrap'
                                }}>
                                  {spec.val}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* BOM Section: Divided into Part 1 (Component Selection) & Part 2 (Material Mapping) */}
                <div style={{ marginTop: '24px' }}>
                  {/* Two Part Tabs Header */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '14px',
                    flexWrap: 'wrap',
                    gap: '10px',
                    borderBottom: '2px solid #e2e8f0',
                    paddingBottom: '10px'
                  }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setPanelBomTab('components')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '7px 14px',
                          borderRadius: '8px',
                          fontSize: '13px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          border: panelBomTab === 'components' ? '1.5px solid #1e40af' : '1px solid #cbd5e1',
                          backgroundColor: panelBomTab === 'components' ? '#eff6ff' : '#ffffff',
                          color: panelBomTab === 'components' ? '#1e40af' : '#64748b',
                          boxShadow: panelBomTab === 'components' ? '0 1px 3px rgba(30, 64, 175, 0.12)' : 'none',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <Layers3 size={15} />
                        <span>BOM Components</span>
                        <span style={{
                          backgroundColor: '#1e40af',
                          color: '#ffffff',
                          padding: '1px 6px',
                          borderRadius: '10px',
                          fontSize: '11px',
                          fontWeight: '800'
                        }}>
                          {selectedDesign.bom?.filter(b => b.status === 'Yes').length || 0} Req
                        </span>
                        <span style={{
                          backgroundColor: '#ecfdf5',
                          color: '#047857',
                          border: '1px solid #a7f3d0',
                          padding: '1px 6px',
                          borderRadius: '10px',
                          fontSize: '11px',
                          fontWeight: '800'
                        }}>
                          {panelMappingBom.filter(b => b.status === 'Yes' && b.materialId).length} / {panelMappingBom.filter(b => b.status === 'Yes').length} Mapped
                        </span>
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {panelBomTab === 'components' && (
                        <button
                          type="button"
                          onClick={() => setPanelBomTab('mapping')}
                          className="btn btn-secondary btn-sm"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '12px',
                            fontWeight: '700',
                            borderColor: '#059669',
                            color: '#059669',
                            backgroundColor: '#ecfdf5'
                          }}
                          title="Open Material Mapping for this BOM"
                        >
                          <Zap size={13} color="#059669" />
                          <span>Map Materials</span>
                        </button>
                      )}
                      {panelBomTab === 'mapping' && (
                        <>
                          <button
                            type="button"
                            onClick={handlePanelAutoMapAll}
                            className="btn btn-secondary btn-sm"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              fontSize: '12px',
                              color: '#0284c7',
                              borderColor: '#0284c7',
                              fontWeight: '600'
                            }}
                            title="Auto-map all required components"
                          >
                            <Zap size={13} />
                            <span>Auto-Map All</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSavePanelMapping}
                            disabled={isSavingMapping}
                            className="btn btn-primary btn-sm"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontSize: '12px',
                              fontWeight: '700',
                              backgroundColor: '#059669',
                              borderColor: '#059669'
                            }}
                          >
                            <span>{isSavingMapping ? 'Saving...' : '💾 Save Mapping'}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setShowFullBomModal(true);
                          setFullBomModalSearch('');
                          setFullBomModalFilter('all');
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 14px',
                          fontSize: '12px',
                          fontWeight: '700',
                          color: '#1e40af',
                          backgroundColor: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          boxShadow: '0 1px 2px rgba(30, 64, 175, 0.08)'
                        }}
                        title="View all garment BOM accessories in full screen dialog"
                      >
                        <Maximize2 size={13} />
                        <span>Full Screen</span>
                      </button>
                    </div>
                  </div>

                  {/* Mapping Save Feedback Banner */}
                  {mappingSaveMessage && (
                    <div style={{
                      padding: '10px 14px',
                      marginBottom: '14px',
                      borderRadius: '8px',
                      backgroundColor: mappingSaveMessage.type === 'success' ? '#ecfdf5' : '#fef2f2',
                      border: `1.5px solid ${mappingSaveMessage.type === 'success' ? '#10b981' : '#ef4444'}`,
                      color: mappingSaveMessage.type === 'success' ? '#047857' : '#b91c1c',
                      fontSize: '13px',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <span>{mappingSaveMessage.type === 'success' ? '✓' : '⚠️'}</span>
                      <span>{mappingSaveMessage.text}</span>
                    </div>
                  )}

                  {/* PART 1 TAB CONTENT: COMPONENT DECISION TABLE */}
                  {panelBomTab === 'components' && (
                    <div>
                      <div className="custom-table-container">
                        <table className="custom-table">
                          <thead>
                            <tr>
                              <th>Accessory Name</th>
                              <th style={{ textAlign: 'center' }}>Required status</th>
                              <th>Qty/Piece</th>
                              <th>Description / Specs</th>
                              <th>Current Material Map</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedDesign.bom && selectedDesign.bom.map((item, idx) => {
                              const matchedMat = materials.find(m => m.id === item.materialId);
                              return (
                                <tr key={idx}>
                                  <td style={{ fontWeight: '600' }}>{item.name}</td>
                                  <td style={{ textAlign: 'center' }}>
                                    <span className={`status-badge ${String(item.status).toLowerCase() === 'yes' ? 'verified' : 'rejected'}`}>
                                      {item.status}
                                    </span>
                                  </td>
                                  <td>{item.detail || '—'}</td>
                                  <td>{item.description || '—'}</td>
                                  <td>
                                    {matchedMat ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {matchedMat.imageUrl && (
                                          <div
                                            onClick={() => setPreviewModalData({
                                              imageUrl: matchedMat.imageUrl,
                                              name: matchedMat.name,
                                              itemCode: matchedMat.itemCode || matchedMat.stCode,
                                              category: matchedMat.category,
                                              stock: `${matchedMat.stock} ${matchedMat.unit || 'pcs'}`
                                            })}
                                            title="Click to view full photo"
                                            style={{ width: '28px', height: '28px', borderRadius: '4px', overflow: 'hidden', cursor: 'pointer', border: '1px solid #cbd5e1', flexShrink: 0 }}
                                          >
                                            <img src={getCleanImageUrl(matchedMat.imageUrl)} alt={matchedMat.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                          </div>
                                        )}
                                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
                                          <span className="status-badge verified" style={{ fontSize: '12px', fontWeight: '600' }}>
                                            {matchedMat.name} {matchedMat.color && matchedMat.color !== 'Default' ? `(${matchedMat.color})` : ''}
                                          </span>
                                          <span style={{ padding: '1px 5px', borderRadius: '4px', backgroundColor: '#eef2ff', color: '#4338ca', fontSize: '11px', fontWeight: '700', fontFamily: 'monospace' }}>
                                            🏷️ {matchedMat.itemCode || matchedMat.stCode || '—'}
                                          </span>
                                        </div>
                                      </div>
                                    ) : (
                                      String(item.status).toLowerCase() === 'yes' ? (
                                        <button
                                          type="button"
                                          onClick={() => setPanelBomTab('mapping')}
                                          style={{
                                            background: 'none',
                                            border: 'none',
                                            padding: 0,
                                            cursor: 'pointer',
                                            color: '#d97706',
                                            fontSize: '12px',
                                            fontWeight: '600',
                                            textDecoration: 'underline',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px'
                                          }}
                                          title="Click to map material in BOM"
                                        >
                                          <span>⚠️ Unmapped (Click to Map)</span>
                                        </button>
                                      ) : (
                                        <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontStyle: 'italic' }}>Not Required</span>
                                      )
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div style={{
                        marginTop: '14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: '#f8fafc',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        flexWrap: 'wrap',
                        gap: '10px'
                      }}>
                        <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                          💡 <strong>Part 1 complete:</strong> You can choose, change, or update material stock mapping in Part 2.
                        </div>
                        <button
                          type="button"
                          onClick={() => setPanelBomTab('mapping')}
                          style={{
                            padding: '6px 14px',
                            backgroundColor: '#059669',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            fontSize: '12.5px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                        >
                          <Zap size={14} />
                          <span>Map Materials</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* PART 2 TAB CONTENT: INTERACTIVE MATERIAL MAPPING */}
                  {panelBomTab === 'mapping' && (
                    <div>
                      {panelMappingBom.filter(b => b.status === 'Yes').length === 0 ? (
                        <div style={{
                          padding: '24px',
                          textAlign: 'center',
                          backgroundColor: '#f8fafc',
                          borderRadius: '8px',
                          border: '1px dashed #cbd5e1',
                          color: '#64748b'
                        }}>
                          <div style={{ fontSize: '14px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                            No Required Components to Map
                          </div>
                          <div style={{ fontSize: '12.5px', marginBottom: '12px' }}>
                            This design has no components marked as Required (Yes). Edit design to select components first.
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleEditDraft(selectedDesign, 1)}
                          >
                            Edit Components
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '10px',
                            padding: '0 4px',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            color: 'var(--text-muted)',
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em'
                          }}>
                            <span>Required Components &amp; Inventory Mapping</span>
                            <span>{panelMappingBom.filter(b => b.status === 'Yes' && b.materialId).length} / {panelMappingBom.filter(b => b.status === 'Yes').length} Mapped</span>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {panelMappingBom.map((item, idx) => {
                              if (item.status !== 'Yes') return null;
                              const matchedMat = materials.find(m => String(m.id) === String(item.materialId));
                              const isMapped = !!item.materialId;
                              const isEditing = editingMappingItem === item.name;

                              return (
                                <div
                                  key={idx}
                                  className="animate-fade"
                                  style={{
                                    backgroundColor: '#ffffff',
                                    borderRadius: '10px',
                                    border: isMapped ? '1.5px solid #bbf7d0' : '1.5px dashed #fcd34d',
                                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                                    overflow: 'hidden',
                                    display: 'flex',
                                    flexDirection: 'column'
                                  }}
                                >
                                  {/* Card Header: Component Name + Qty + Description + Status */}
                                  <div style={{
                                    padding: '8px 12px',
                                    backgroundColor: isMapped ? '#f0fdf4' : '#fffbeb',
                                    borderBottom: isMapped ? '1px solid #dcfce7' : '1px dashed #fef3c7',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '6px'
                                  }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexWrap: 'wrap' }}>
                                      <span style={{ fontWeight: '700', fontSize: '13.5px', color: '#0f172a' }}>
                                        {item.name}
                                      </span>
                                      <span style={{
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        backgroundColor: '#e2e8f0',
                                        color: '#334155',
                                        padding: '1px 7px',
                                        borderRadius: '12px'
                                      }}>
                                        {item.detail || '1'} Pc
                                      </span>
                                      {item.description && (
                                        <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>
                                          • {item.description}
                                        </span>
                                      )}
                                    </div>

                                    <div>
                                      {isMapped ? (
                                        <span style={{
                                          fontSize: '11px',
                                          fontWeight: '700',
                                          backgroundColor: '#dcfce7',
                                          color: '#15803d',
                                          border: '1px solid #86efac',
                                          padding: '2px 8px',
                                          borderRadius: '6px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px'
                                        }}>
                                          🔒 BOM Mapped
                                        </span>
                                      ) : (
                                        <span style={{
                                          fontSize: '11px',
                                          fontWeight: '700',
                                          backgroundColor: '#fef3c7',
                                          color: '#b45309',
                                          border: '1px solid #fcd34d',
                                          padding: '2px 8px',
                                          borderRadius: '6px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px'
                                        }}>
                                          ⚠️ Unmapped
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Card Body: Material Details or Selector */}
                                  <div style={{ padding: '10px 12px' }}>
                                    {isMapped && !isEditing ? (
                                      <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '10px',
                                        flexWrap: 'wrap'
                                      }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                                          {/* Photo Thumbnail */}
                                          <div
                                            onClick={() => matchedMat && setPreviewModalData({
                                              imageUrl: matchedMat.imageUrl,
                                              name: matchedMat.name,
                                              itemCode: matchedMat.itemCode || matchedMat.stCode,
                                              category: matchedMat.category,
                                              stock: `${matchedMat.stock} ${matchedMat.unit || 'pcs'}`
                                            })}
                                            title="Click to preview image"
                                            style={{
                                              width: '38px',
                                              height: '38px',
                                              borderRadius: '6px',
                                              overflow: 'hidden',
                                              flexShrink: 0,
                                              cursor: 'pointer',
                                              border: '1.5px solid #cbd5e1',
                                              backgroundColor: '#f8fafc',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              boxShadow: '0 1px 2px rgba(0,0,0,0.06)'
                                            }}
                                          >
                                            {matchedMat?.imageUrl ? (
                                              <img
                                                src={getCleanImageUrl(matchedMat.imageUrl)}
                                                alt={matchedMat.name}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                onError={(e) => {
                                                  e.target.style.display = 'none';
                                                  if (e.target.parentElement) {
                                                    e.target.parentElement.innerHTML = '<span style="font-size:16px;">🧵</span>';
                                                  }
                                                }}
                                              />
                                            ) : (
                                              <span style={{ fontSize: '16px' }}>🧵</span>
                                            )}
                                          </div>

                                          {/* Material Info & Badges */}
                                          <div style={{ minWidth: 0, flex: 1 }}>
                                            <div style={{
                                              fontWeight: '700',
                                              fontSize: '13px',
                                              color: '#0f172a',
                                              whiteSpace: 'nowrap',
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis'
                                            }}>
                                              {matchedMat?.name || 'Selected Material'} {matchedMat?.color && matchedMat.color !== 'Default' ? `(${matchedMat.color})` : ''}
                                            </div>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '3px' }}>
                                              <span style={{
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                backgroundColor: '#eef2ff',
                                                color: '#4338ca',
                                                fontWeight: '700',
                                                fontFamily: 'monospace',
                                                border: '1px solid #c7d2fe',
                                                fontSize: '10.5px'
                                              }}>
                                                🏷️ {matchedMat?.itemCode || matchedMat?.stCode || '—'}
                                              </span>
                                              <span style={{
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                backgroundColor: '#f1f5f9',
                                                color: '#475569',
                                                fontWeight: '600',
                                                border: '1px solid #e2e8f0',
                                                fontSize: '10.5px'
                                              }}>
                                                📁 {matchedMat?.category || 'Accessory'}
                                              </span>
                                              <span style={{
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                backgroundColor: (matchedMat?.stock || 0) > 0 ? '#dcfce7' : '#fee2e2',
                                                color: (matchedMat?.stock || 0) > 0 ? '#15803d' : '#b91c1c',
                                                fontWeight: '700',
                                                fontSize: '10.5px'
                                              }}>
                                                📦 Stock: {matchedMat?.stock ?? 0} {matchedMat?.unit || 'pcs'}
                                              </span>
                                              <span style={{ fontSize: '10.5px', color: '#64748b' }}>
                                                📍 {matchedMat?.location || 'Main Store'}
                                              </span>
                                            </div>
                                          </div>
                                        </div>

                                        {/* Action Buttons: Change & Unmap */}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                          <button
                                            type="button"
                                            onClick={() => setEditingMappingItem(item.name)}
                                            className="btn btn-secondary btn-sm"
                                            style={{
                                              padding: '4px 10px',
                                              fontSize: '11.5px',
                                              fontWeight: '600',
                                              color: '#0284c7',
                                              borderColor: '#bae6fd',
                                              backgroundColor: '#f0f9ff',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '4px'
                                            }}
                                            title="Change mapped material"
                                          >
                                            <Edit3 size={12} />
                                            <span>Change</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handlePanelMaterialChange(item.name, '')}
                                            className="btn btn-secondary btn-sm"
                                            style={{
                                              padding: '4px 8px',
                                              fontSize: '11.5px',
                                              fontWeight: '600',
                                              color: '#dc2626',
                                              borderColor: '#fecaca',
                                              backgroundColor: '#fef2f2'
                                            }}
                                            title="Clear mapping"
                                          >
                                            ✕ Unmap
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                                          <SearchableBomMaterialSelect
                                            materials={materials}
                                            value={item.materialId || ''}
                                            onChange={(val) => {
                                              handlePanelMaterialChange(item.name, val);
                                              setEditingMappingItem(null);
                                            }}
                                            bomRow={item}
                                            placeholder={`Search or select material for ${item.name}...`}
                                          />

                                          {!isMapped && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const autoId = findMatchingMaterialId(item, materials);
                                                if (autoId) handlePanelMaterialChange(item.name, autoId);
                                              }}
                                              className="btn btn-secondary btn-sm"
                                              style={{
                                                padding: '4px 10px',
                                                height: '36px',
                                                fontSize: '11.5px',
                                                fontWeight: '700',
                                                whiteSpace: 'nowrap',
                                                color: '#059669',
                                                borderColor: 'rgba(16, 185, 129, 0.4)',
                                                backgroundColor: 'rgba(16, 185, 129, 0.08)'
                                              }}
                                              title="Auto-match best material from inventory"
                                            >
                                              ⚡ Auto
                                            </button>
                                          )}

                                          {isEditing && (
                                            <button
                                              type="button"
                                              onClick={() => setEditingMappingItem(null)}
                                              className="btn btn-secondary btn-sm"
                                              style={{
                                                padding: '4px 10px',
                                                height: '36px',
                                                fontSize: '11.5px',
                                                whiteSpace: 'nowrap'
                                              }}
                                            >
                                              Cancel
                                            </button>
                                          )}
                                        </div>

                                        {!isMapped && (
                                          <div style={{
                                            fontSize: '11px',
                                            color: '#d97706',
                                            marginTop: '5px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px'
                                          }}>
                                            ⚠️ Unmapped component: will not be permitted for store issue until mapped.
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Save Mapping Bar */}
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginTop: '16px',
                            padding: '12px 16px',
                            backgroundColor: '#f0fdf4',
                            border: '1.5px solid #86efac',
                            borderRadius: '10px',
                            flexWrap: 'wrap',
                            gap: '10px'
                          }}>
                            <div style={{ fontSize: '13px', color: '#166534', fontWeight: '600' }}>
                              <span>✓ {panelMappingBom.filter(b => b.status === 'Yes' && b.materialId).length} of {panelMappingBom.filter(b => b.status === 'Yes').length} required components mapped to warehouse inventory stock.</span>
                            </div>

                            <button
                              type="button"
                              onClick={handleSavePanelMapping}
                              disabled={isSavingMapping}
                              className="btn btn-primary"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px',
                                backgroundColor: '#059669',
                                borderColor: '#059669',
                                fontWeight: '700',
                                padding: '8px 20px',
                                fontSize: '13.5px'
                              }}
                            >
                              <span>{isSavingMapping ? 'Saving...' : '💾 Save Material Mapping'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. PRINT-ONLY LAYOUT (Always rendered at root level so print view never breaks) */}
      {printableDesign && (
        <div className="print-layout-container print-only-element">
          <div className="print-header">
            <h2>Fashion Customization</h2>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
              <div className="lot-badge">LOT NO: {printableDesign.id}</div>
            </div>
          </div>

          <div className="print-columns">
            {/* Left Column: Image */}
            <div className="print-image-col">
              {printableDesign.imageUrl ? (
                <img
                  src={getCleanImageUrl(printableDesign.imageUrl)}
                  alt={`Lot ${printableDesign.id} design visual`}
                />
              ) : (
                <GarmentSketch category={printableDesign.category} color={printableDesign.colorCode} />
              )}
            </div>

            {/* Right Column: Accessories Detail */}
            <div className="print-accessories-col">
              <h3>Accessories Detail</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {printableDesign.bom && printableDesign.bom.filter(item => String(item.status).toLowerCase() === 'yes').map((item, idx) => {
                  const matchedMat = materials.find(m => m.id === item.materialId);
                  return (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #cccccc', paddingBottom: '4px', fontSize: '13px' }}>
                      <span style={{ fontWeight: '700' }}>
                        {item.name} {item.detail && `(Qty: ${item.detail})`}
                        {matchedMat && <span style={{ fontWeight: 'normal', color: 'var(--text-muted)', marginLeft: '6px' }}>[Map: {matchedMat.name} {matchedMat.color && matchedMat.color !== 'Default' && `(${matchedMat.color})`}]</span>}
                      </span>
                      <span style={{ color: '#333333', fontWeight: '500' }}>{item.description || 'Required'}</span>
                    </div>
                  );
                })}
                {(!printableDesign.bom || printableDesign.bom.filter(item => String(item.status).toLowerCase() === 'yes').length === 0) && (
                  <div style={{ color: '#888888', fontSize: '13px', fontStyle: 'italic', textAlign: 'center', marginTop: '20px' }}>
                    No accessories required
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Details Section */}
          <div className="print-details-section">
            <div className="print-details-grid">
              <div className="print-detail-item">
                <span className="print-detail-label">Lot no</span>
                <span className="print-detail-value">{printableDesign.id}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Secondary Lot</span>
                <span className="print-detail-value">{printableDesign.lotNo2 || '—'}</span>
              </div>

              <div className="print-detail-item">
                <span className="print-detail-label">Brand</span>
                <span className="print-detail-value">{printableDesign.brand || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Style</span>
                <span className="print-detail-value">{printableDesign.style || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Section</span>
                <span className="print-detail-value">{printableDesign.section || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Season</span>
                <span className="print-detail-value">{printableDesign.season || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Designer</span>
                <span className="print-detail-value">{printableDesign.designer || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Category</span>
                <span className="print-detail-value">{printableDesign.category || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Primary Fabric</span>
                <span className="print-detail-value">{printableDesign.fabricType || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Sizes</span>
                <span className="print-detail-value">{printableDesign.targetSizes || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Status</span>
                <span className="print-detail-value">{printableDesign.status || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Label</span>
                <span className="print-detail-value">{printableDesign.bom?.find(b => b.name.toLowerCase() === 'label')?.status || 'Yes'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Tag</span>
                <span className="print-detail-value">{printableDesign.bom?.find(b => b.name.toLowerCase() === 'tag')?.status || 'Yes'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Dori</span>
                <span className="print-detail-value">{printableDesign.bom?.find(b => b.name.toLowerCase().includes('dori'))?.status || printableDesign.bom?.find(b => b.name.toLowerCase().includes('drawstring'))?.status || 'Yes'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Tape / Lace</span>
                <span className="print-detail-value">{printableDesign.tapeLace || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Bottom Type</span>
                <span className="print-detail-value">{printableDesign.bottomType || '—'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Zip</span>
                <span className="print-detail-value">{printableDesign.zip || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Sticker</span>
                <span className="print-detail-value">{printableDesign.sticker || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Button</span>
                <span className="print-detail-value">{printableDesign.bom?.find(b => b.name.toLowerCase() === 'button')?.status || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Collar</span>
                <span className="print-detail-value">{printableDesign.collar || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Bone</span>
                <span className="print-detail-value">{printableDesign.bone || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Full Baju</span>
                <span className="print-detail-value">{printableDesign.fullBaju || 'No'}</span>
              </div>
              <div className="print-detail-item">
                <span className="print-detail-label">Date Created</span>
                <span className="print-detail-value">{printableDesign.date || '—'}</span>
              </div>
            </div>
          </div>

          {/* Signatures Section */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '55px',
            padding: '0 20px'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', width: '220px' }}>
              <div style={{ borderBottom: '1.5px solid #000000', height: '40px' }}></div>
              <span style={{ fontWeight: '700', textAlign: 'center', marginTop: '6px', textTransform: 'uppercase', fontSize: '11px', letterSpacing: '0.05em', color: '#000000' }}>Designer Sign</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', width: '220px' }}>
              <div style={{ borderBottom: '1.5px solid #000000', height: '40px' }}></div>
              <span style={{ fontWeight: '700', textAlign: 'center', marginTop: '6px', textTransform: 'uppercase', fontSize: '11px', letterSpacing: '0.05em', color: '#000000' }}>Authority Sign</span>
            </div>
          </div>
        </div>
      )}

      {/* ── FULL SCREEN GARMENT ACCESSORIES BOM DIALOG BOX (PORTALIZED TO BODY) ─────────────── */}
      {showFullBomModal && selectedDesign && createPortal(
        <div
          onClick={() => setShowFullBomModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999999,
            padding: '20px',
            boxSizing: 'border-box'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '1200px',
              width: 'min(1200px, 96vw)',
              maxHeight: '90vh',
              height: 'auto',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 0, 0, 0.1)',
              border: '1px solid #cbd5e1',
              overflow: 'hidden',
              position: 'relative'
            }}
          >
            {/* Modal Header */}
            <div style={{
              padding: '16px 24px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#f8fafc',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: '#1e3a8a',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 2px 6px rgba(30, 58, 138, 0.3)'
                }}>
                  <Layers3 size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a', lineHeight: 1.2 }}>
                    Garment Accessories BOM — Full Detail View
                  </h3>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px', fontSize: '12px', color: '#64748b', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: '800', color: '#1e3a8a', backgroundColor: '#dbeafe', padding: '2px 8px', borderRadius: '4px' }}>
                      Lot #{selectedDesign.id}
                    </span>
                    <span>•</span>
                    <span>Item: <strong style={{ color: '#0f172a' }}>{selectedDesign.category}</strong></span>
                    {selectedDesign.brand && (
                      <>
                        <span>•</span>
                        <span>Brand: <strong style={{ color: '#0f172a' }}>{selectedDesign.brand}</strong></span>
                      </>
                    )}
                    {selectedDesign.style && (
                      <>
                        <span>•</span>
                        <span>Style: <strong style={{ color: '#0f172a' }}>{selectedDesign.style}</strong></span>
                      </>
                    )}
                    {selectedDesign.fabricType && (
                      <>
                        <span>•</span>
                        <span>Fabric: <strong style={{ color: '#0f172a' }}>{selectedDesign.fabricType}</strong></span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowFullBomModal(false)}
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '7px 16px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  fontWeight: '700',
                  color: '#334155',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  transition: 'all 0.15s ease'
                }}
                title="Close Full Screen View (Esc)"
              >
                <X size={16} />
                <span>Close</span>
              </button>
            </div>

            {/* Modal Controls Bar (Search & Filter Pills) */}
            <div style={{
              padding: '12px 24px',
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap'
            }}>
              {/* Search Bar */}
              <div style={{ position: 'relative', width: '320px', maxWidth: '100%' }}>
                <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Search accessory, description, material code..."
                  value={fullBomModalSearch}
                  onChange={(e) => setFullBomModalSearch(e.target.value)}
                  style={{
                    width: '100%',
                    paddingLeft: '32px',
                    paddingRight: '10px',
                    height: '34px',
                    fontSize: '12.5px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Filter Pills */}
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                {(() => {
                  const allBom = selectedDesign.bom || [];
                  const yesCount = allBom.filter(b => String(b.status).toLowerCase() === 'yes').length;
                  const noCount = allBom.filter(b => String(b.status).toLowerCase() !== 'yes').length;
                  const mappedCount = allBom.filter(b => b.materialId).length;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setFullBomModalFilter('all')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: fullBomModalFilter === 'all' ? '#1e3a8a' : '#f1f5f9',
                          color: fullBomModalFilter === 'all' ? '#ffffff' : '#475569',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        All ({allBom.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFullBomModalFilter('yes')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: fullBomModalFilter === 'yes' ? '#059669' : '#ecfdf5',
                          color: fullBomModalFilter === 'yes' ? '#ffffff' : '#059669',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        ✓ Required Only ({yesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFullBomModalFilter('no')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: fullBomModalFilter === 'no' ? '#dc2626' : '#fef2f2',
                          color: fullBomModalFilter === 'no' ? '#ffffff' : '#dc2626',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        ✕ Not Required ({noCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFullBomModalFilter('mapped')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: fullBomModalFilter === 'mapped' ? '#4338ca' : '#eef2ff',
                          color: fullBomModalFilter === 'mapped' ? '#ffffff' : '#4338ca',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        🔒 Mapped ({mappedCount})
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Modal Table Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 24px 24px' }}>
              <div style={{ overflowX: 'auto', borderRadius: '8px', border: '1px solid #cbd5e1', marginTop: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                    <tr style={{ backgroundColor: '#1a365d', color: '#ffffff' }}>
                      <th style={{ padding: '12px 16px', fontWeight: '800', letterSpacing: '0.04em', fontSize: '12px', textTransform: 'uppercase' }}>
                        Accessory Name
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: '800', letterSpacing: '0.04em', fontSize: '12px', textTransform: 'uppercase', textAlign: 'center' }}>
                        Required Status
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: '800', letterSpacing: '0.04em', fontSize: '12px', textTransform: 'uppercase', textAlign: 'center' }}>
                        Qty/Piece
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: '800', letterSpacing: '0.04em', fontSize: '12px', textTransform: 'uppercase' }}>
                        Description
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: '800', letterSpacing: '0.04em', fontSize: '12px', textTransform: 'uppercase' }}>
                        Inventory Item Map &amp; Photo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const allBom = selectedDesign.bom || [];
                      const filtered = allBom.filter(item => {
                        const isYes = String(item.status).toLowerCase() === 'yes';
                        if (fullBomModalFilter === 'yes' && !isYes) return false;
                        if (fullBomModalFilter === 'no' && isYes) return false;
                        if (fullBomModalFilter === 'mapped' && !item.materialId) return false;
                        if (fullBomModalSearch.trim()) {
                          const q = fullBomModalSearch.toLowerCase();
                          const mat = materials.find(m => m.id === item.materialId);
                          const mName = mat?.name?.toLowerCase() || '';
                          const mCode = mat?.itemCode?.toLowerCase() || '';
                          const iName = (item.name || '').toLowerCase();
                          const iDesc = (item.description || '').toLowerCase();
                          const iDetail = (item.detail || '').toLowerCase();
                          return iName.includes(q) || iDesc.includes(q) || iDetail.includes(q) || mName.includes(q) || mCode.includes(q);
                        }
                        return true;
                      });

                      if (filtered.length === 0) {
                        return (
                          <tr>
                            <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                              No accessories found matching the selected filter or search term.
                            </td>
                          </tr>
                        );
                      }

                      return filtered.map((item, idx) => {
                        const matchedMat = materials.find(m => m.id === item.materialId);
                        const isYes = String(item.status).toLowerCase() === 'yes';
                        return (
                          <tr
                            key={idx}
                            style={{
                              borderBottom: '1px solid #e2e8f0',
                              backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                              transition: 'background-color 0.15s'
                            }}
                          >
                            <td style={{ padding: '12px 16px', fontWeight: '700', color: '#0f172a' }}>
                              {item.name}
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                              <span style={{
                                display: 'inline-block',
                                padding: '3px 14px',
                                borderRadius: '16px',
                                fontSize: '12px',
                                fontWeight: '800',
                                backgroundColor: isYes ? '#ecfdf5' : '#fef2f2',
                                color: isYes ? '#059669' : '#dc2626',
                                border: `1px solid ${isYes ? '#a7f3d0' : '#fecaca'}`
                              }}>
                                {isYes ? 'Yes' : 'No'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '600', color: '#334155' }}>
                              {item.detail || '—'}
                            </td>
                            <td style={{ padding: '12px 16px', color: '#475569', fontSize: '13px' }}>
                              {item.description || '—'}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              {matchedMat ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  {matchedMat.imageUrl && (
                                    <div
                                      onClick={() => setPreviewModalData({
                                        imageUrl: matchedMat.imageUrl,
                                        name: matchedMat.name,
                                        itemCode: matchedMat.itemCode || matchedMat.stCode,
                                        category: matchedMat.category,
                                        stock: `${matchedMat.stock} ${matchedMat.unit || 'pcs'}`
                                      })}
                                      title="Click to view enlarged material photo"
                                      style={{
                                        width: '36px',
                                        height: '36px',
                                        borderRadius: '6px',
                                        overflow: 'hidden',
                                        cursor: 'pointer',
                                        border: '1.5px solid #cbd5e1',
                                        flexShrink: 0,
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                                      }}
                                    >
                                      <img
                                        src={getCleanImageUrl(matchedMat.imageUrl)}
                                        alt={matchedMat.name}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                      />
                                    </div>
                                  )}
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                    <span style={{ fontWeight: '700', fontSize: '13px', color: '#0f172a' }}>
                                      {matchedMat.name} {matchedMat.color && matchedMat.color !== 'Default' ? `(${matchedMat.color})` : ''}
                                    </span>
                                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '11px', flexWrap: 'wrap' }}>
                                      <span style={{ padding: '1px 6px', borderRadius: '4px', backgroundColor: '#eef2ff', color: '#4338ca', fontWeight: '700', fontFamily: 'monospace', border: '1px solid #c7d2fe' }}>
                                        🏷️ Code: {matchedMat.itemCode || matchedMat.stCode || '—'}
                                      </span>
                                      <span style={{ color: '#64748b' }}>
                                        📁 {matchedMat.category || 'Accessory'}
                                      </span>
                                      <span style={{ color: '#059669', fontWeight: '700' }}>
                                        • Stock: {matchedMat.stock} {matchedMat.unit || 'pcs'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: '12px', fontStyle: 'italic' }}>
                                  — Unmapped —
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── PHOTO FULL PREVIEW MODAL (PORTALIZED TO BODY) ───────────────────── */}
      {previewModalData && createPortal(
        <div
          onClick={() => setPreviewModalData(null)}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000000,
            padding: '24px',
            boxSizing: 'border-box'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '22px',
              maxWidth: '520px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
              position: 'relative'
            }}
          >
            <button
              type="button"
              onClick={() => setPreviewModalData(null)}
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#64748b'
              }}
              title="Close"
            >
              <X size={18} />
            </button>

            <div style={{
              width: '100%',
              height: '300px',
              borderRadius: '12px',
              overflow: 'hidden',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '14px'
            }}>
              {previewModalData.imageUrl ? (
                <img
                  src={getCleanImageUrl(previewModalData.imageUrl)}
                  alt={previewModalData.name || 'Material Photo'}
                  style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                  onError={(e) => {
                    e.target.style.display = 'none';
                    if (e.target.parentElement) {
                      e.target.parentElement.innerHTML = '<span style="font-size:48px;">🧵</span>';
                    }
                  }}
                />
              ) : (
                <span style={{ fontSize: '48px' }}>🧵</span>
              )}
            </div>

            <h3 style={{ fontSize: '17px', fontWeight: '700', color: '#0f172a', margin: '0 0 10px 0', textAlign: 'center' }}>
              {previewModalData.name}
            </h3>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
              {previewModalData.itemCode && (
                <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: '#eef2ff', color: '#4338ca', fontWeight: '700', fontSize: '13px', fontFamily: 'monospace', border: '1px solid #c7d2fe' }}>
                  🏷️ Item Code: {previewModalData.itemCode}
                </span>
              )}
              {previewModalData.category && (
                <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: '#f1f5f9', color: '#475569', fontWeight: '600', fontSize: '13px', border: '1px solid #e2e8f0' }}>
                  📁 Category: {previewModalData.category}
                </span>
              )}
              {previewModalData.stock && (
                <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#059669', fontWeight: '700', fontSize: '13px' }}>
                  Stock: {previewModalData.stock}
                </span>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

const getLotVersionInfo = (lotNo, designs = []) => {
  const lotStr = String(lotNo || '').trim();
  if (lotStr.includes('-V')) {
    const parts = lotStr.split('-V');
    return {
      displayLot: parts[0],
      versionText: `Recreated (Run ${parts[1]})`,
      isRecreated: true
    };
  }
  return {
    displayLot: lotStr,
    versionText: 'Original Lot',
    isRecreated: false
  };
};
