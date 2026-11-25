import React, { useState, useEffect, useRef, useMemo } from 'react';
import { User, Check, ChevronDown } from 'lucide-react';

/**
 * StaffAutoSuggestInput
 * Smart auto-suggest input for staff names (Receivers, Supervisors, Store Persons).
 * Features:
 * - Learns and remembers entered names automatically (localStorage + database history)
 * - Interactive suggestion dropdown on focus/typing with avatar icons
 * - HTML5 datalist for native keyboard/browser autocomplete
 */
export default function StaffAutoSuggestInput({
  value = '',
  onChange,
  placeholder = 'Enter name...',
  required = false,
  suggestions = [],
  localStorageKey = '',
  listId = 'staff-suggestions-list',
  className = 'yarn-touch-input',
  style = {}
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [localHistory, setLocalHistory] = useState([]);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Load locally saved staff names from localStorage
  useEffect(() => {
    if (!localStorageKey) return;
    try {
      const stored = localStorage.getItem(localStorageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setLocalHistory(parsed.filter(Boolean));
        }
      }
    } catch (_) {}
  }, [localStorageKey]);

  // Combine suggestions: localStorage first (most recent), then database suggestions, deduplicated
  const allSuggestions = useMemo(() => {
    const seen = new Set();
    const result = [];

    const addName = (raw) => {
      if (!raw || typeof raw !== 'string') return;
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    };

    // 1. Locally saved recent entries (highest priority)
    (localHistory || []).forEach(addName);

    // 2. Incoming database suggestions
    (suggestions || []).forEach(addName);

    return result;
  }, [localHistory, suggestions]);

  // Filter suggestions based on current value
  const filteredSuggestions = useMemo(() => {
    const q = (value || '').trim().toLowerCase();
    if (!q) {
      // If empty, return top 8 recent recommendations
      return allSuggestions.slice(0, 8);
    }
    return allSuggestions
      .filter(name => name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [allSuggestions, value]);

  // Save new name to localStorage
  const saveNameToHistory = (nameToSave) => {
    if (!nameToSave || !localStorageKey) return;
    const clean = String(nameToSave).trim();
    if (!clean) return;

    try {
      const prev = [...localHistory];
      const filtered = prev.filter(n => n.toUpperCase() !== clean.toUpperCase());
      const updated = [clean, ...filtered].slice(0, 30); // keep up to 30 recent names
      setLocalHistory(updated);
      localStorage.setItem(localStorageKey, JSON.stringify(updated));
    } catch (_) {}
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectName = (name) => {
    onChange(name);
    saveNameToHistory(name);
    setIsOpen(false);
  };

  const handleBlur = () => {
    if (value && value.trim()) {
      saveNameToHistory(value.trim());
    }
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {/* Input Field */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={handleBlur}
          placeholder={placeholder}
          required={required}
          list={listId}
          autoComplete="off"
          className={className}
          style={{
            width: '100%',
            height: '42px',
            padding: '0 32px 0 12px',
            borderRadius: '8px',
            border: isOpen ? '1.5px solid #4f46e5' : '1.5px solid #cbd5e1',
            fontSize: '13px',
            boxSizing: 'border-box',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            outline: 'none',
            transition: 'border-color 0.2s',
            ...style
          }}
        />

        {/* Dropdown toggle / indicator icon */}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsOpen(!isOpen);
            if (!isOpen && inputRef.current) inputRef.current.focus();
          }}
          style={{
            position: 'absolute',
            right: '8px',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px',
            color: '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <ChevronDown size={15} style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
        </button>
      </div>

      {/* Native datalist for browser fallback & mobile keyboards */}
      <datalist id={listId}>
        {allSuggestions.map((sug) => (
          <option key={sug} value={sug} />
        ))}
      </datalist>

      {/* Floating Auto-Suggestion Dropdown */}
      {isOpen && filteredSuggestions.length > 0 && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 4px)',
          left: 0,
          right: 0,
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          border: '1.5px solid #cbd5e1',
          boxShadow: '0 10px 25px rgba(0, 0, 0, 0.12)',
          zIndex: 1000,
          overflow: 'hidden',
          animation: 'fadeIn 0.15s ease'
        }}>
          {/* Header */}
          <div style={{
            padding: '6px 12px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: '600',
            color: '#64748b'
          }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <User size={12} color="#64748b" />
              <span>Suggested Staff</span>
            </span>
            <span style={{ fontSize: '10px', color: '#94a3b8' }}>{filteredSuggestions.length} found</span>
          </div>

          {/* Suggestions List */}
          <div style={{ maxHeight: '200px', overflowY: 'auto', padding: '4px' }}>
            {filteredSuggestions.map((name) => {
              const isSelected = value && value.trim().toUpperCase() === name.toUpperCase();
              return (
                <div
                  key={name}
                  onMouseDown={(e) => {
                    e.preventDefault(); // prevent blur before click
                    handleSelectName(name);
                  }}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '13px',
                    fontWeight: isSelected ? '800' : '600',
                    color: isSelected ? '#4f46e5' : '#1e293b',
                    backgroundColor: isSelected ? '#eef2ff' : 'transparent',
                    transition: 'background-color 0.12s'
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) e.currentTarget.style.backgroundColor = '#f1f5f9';
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      backgroundColor: isSelected ? '#e0e7ff' : '#f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: isSelected ? '#4f46e5' : '#64748b',
                      fontSize: '11px',
                      fontWeight: '800'
                    }}>
                      <User size={13} />
                    </div>
                    <span>{name}</span>
                  </div>
                  {isSelected && <Check size={14} color="#4f46e5" strokeWidth={2.5} />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
