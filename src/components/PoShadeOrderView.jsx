import React, { useState } from 'react';
import { getBackendUrl } from '../utils/api';
import { Search, Layers, CheckCircle, AlertTriangle, ArrowRight, RefreshCw, Check } from 'lucide-react';

export default function PoShadeOrderView({
  designs = [],
  onProceedToPo
}) {
  const [lotInput, setLotInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lotData, setLotData] = useState(null); // { lotNo, design, header, shades: [{ color, totalPcs, sizes }], bomItems: [...] }
  const [selectedShades, setSelectedShades] = useState({});
  const [selectedBomIdx, setSelectedBomIdx] = useState({});
  const [qtyMode, setQtyMode] = useState('cutting'); // 'cutting' | 'bom_per_pc'

  const findDesign = (lotStr) => {
    const clean = String(lotStr || '').trim().toLowerCase().replace(/^(lot\s*#?|#)/i, '').trim();
    return (
      (designs || []).find(d => String(d.id).trim().toLowerCase() === clean) ||
      (designs || []).find(d => String(d.lotNo2 || '').trim().toLowerCase() === clean) ||
      null
    );
  };

  const handleFetchLot = async (e) => {
    if (e) e.preventDefault();
    const cleanLot = String(lotInput || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    if (!cleanLot) {
      setErrorMsg('Please enter a Lot No.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setLotData(null);

    try {
      const res = await fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(cleanLot)}`);
      const cuttingJson = res.ok ? await res.json().catch(() => null) : null;

      const designObj = findDesign(cleanLot);
      const rawBom = Array.isArray(designObj?.bom) ? designObj.bom : [];
      const activeBom = rawBom.filter(b => !b.status || String(b.status).toLowerCase() === 'yes');
      const bomItems = activeBom.length > 0 ? activeBom : rawBom;

      const rawRows = Array.isArray(cuttingJson?.rows) ? cuttingJson.rows : [];
      const shadeMap = new Map();
      rawRows.forEach(r => {
        const shadeName = String(r.color || r.colour || r.shade || 'Default').trim();
        const pcs = Number(r.totalPcs ?? r.qty ?? r.total_pcs) || 0;
        if (!shadeMap.has(shadeName.toLowerCase())) {
          shadeMap.set(shadeName.toLowerCase(), {
            color: shadeName,
            totalPcs: pcs,
            sizes: r.sizes || null
          });
        } else {
          const existing = shadeMap.get(shadeName.toLowerCase());
          existing.totalPcs += pcs;
        }
      });

      const shades = Array.from(shadeMap.values());
      const header = cuttingJson?.header || {};

      if (shades.length === 0 && bomItems.length === 0) {
        setErrorMsg(`No cutting shades or BOM found for Lot #${cleanLot}.`);
        setLoading(false);
        return;
      }

      const initShades = {};
      shades.forEach((s, idx) => { initShades[idx] = true; });
      setSelectedShades(initShades);

      const initBom = {};
      bomItems.forEach((_, idx) => { initBom[idx] = true; });
      setSelectedBomIdx(initBom);

      setLotData({
        lotNo: designObj?.id ? String(designObj.id) : cleanLot,
        design: designObj,
        header,
        supervisor: designObj?.supervisor || designObj?.Supervisor || cuttingJson?.supervisor || header?.Supervisor || '',
        brand: header?.brand || header?.Brand || designObj?.brand || '',
        style: header?.style || header?.Style || designObj?.name || '',
        fabric: header?.fabric || header?.Fabric || '',
        party: header?.party || header?.Party || '',
        totalCuttingQty: Number(header?.cuttingQty ?? header?.cutting_qty ?? header?.totalQty) || shades.reduce((s, x) => s + x.totalPcs, 0),
        shades,
        bomItems
      });
    } catch (err) {
      console.error('Failed to fetch lot shades:', err);
      setErrorMsg('Failed to load cutting shades and BOM. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAllShades = (val) => {
    if (!lotData) return;
    const next = {};
    lotData.shades.forEach((_, i) => { next[i] = val; });
    setSelectedShades(next);
  };

  const toggleAllBom = (val) => {
    if (!lotData) return;
    const next = {};
    lotData.bomItems.forEach((_, i) => { next[i] = val; });
    setSelectedBomIdx(next);
  };

  const chosenShades = lotData ? lotData.shades.filter((_, i) => selectedShades[i]) : [];
  const chosenBoms = lotData ? lotData.bomItems.filter((_, i) => selectedBomIdx[i]) : [];

  const handleProceed = () => {
    if (!lotData) return;
    if (chosenShades.length === 0) {
      alert('Please select at least one Cutting Shade.');
      return;
    }
    if (chosenBoms.length === 0) {
      alert('Please select at least one BOM Component.');
      return;
    }

    const generatedRows = [];
    chosenBoms.forEach(bom => {
      chosenShades.forEach(sh => {
        const bomAvg = Number(bom.avg || bom.qty || bom.quantity) || 1;
        const computedQty = qtyMode === 'bom_per_pc' && sh.totalPcs > 0
          ? Math.ceil(sh.totalPcs * bomAvg)
          : (sh.totalPcs > 0 ? sh.totalPcs : 100);

        generatedRows.push({
          department: bom.name || bom.category || 'Item',
          description: bom.name + (bom.detail ? ` (${bom.detail})` : ''),
          lotNo: lotData.lotNo,
          brand: lotData.brand || '',
          shade: sh.color || '',
          uom: bom.unit || 'PCS',
          qty: computedQty,
          rate: 0
        });
      });
    });

    onProceedToPo({
      lotNo: lotData.lotNo,
      supervisor: lotData.supervisor,
      brand: lotData.brand,
      rows: generatedRows
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Top Search Card */}
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        border: '1.5px solid #bfdbfe',
        padding: '20px 24px',
        boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{
              background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)',
              color: '#ffffff',
              padding: '4px 12px',
              borderRadius: '999px',
              fontSize: '11px',
              fontWeight: '800',
              letterSpacing: '0.05em'
            }}>
              PO SHADE WISE
            </span>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
              Enter Lot No to Load Cutting Shades &amp; BOM Components
            </h3>
          </div>
        </div>

        <form onSubmit={handleFetchLot} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            className="form-input"
            autoComplete="off"
            placeholder="Enter Lot No * (e.g. 12094, 62115)"
            value={lotInput}
            onChange={e => setLotInput(e.target.value)}
            style={{
              flex: '1 1 260px',
              maxWidth: '380px',
              height: '42px',
              borderColor: '#93c5fd',
              background: '#f8fafc',
              fontWeight: '700',
              fontSize: '13.5px'
            }}
          />
          <button
            type="submit"
            disabled={loading}
            style={{
              height: '42px',
              padding: '0 22px',
              borderRadius: '9px',
              border: 'none',
              background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)',
              color: '#ffffff',
              fontWeight: '700',
              fontSize: '13px',
              cursor: loading ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              boxShadow: '0 4px 12px rgba(30, 58, 138, 0.2)'
            }}
          >
            {loading ? <RefreshCw size={15} className="spin" /> : <Search size={15} />}
            {loading ? 'Loading Shades & BOM...' : 'Fetch Lot Shades & BOM'}
          </button>
        </form>

        {errorMsg && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '12.5px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={16} /> {errorMsg}
          </div>
        )}
      </div>

      {/* Results Section */}
      {lotData && (
        <>
          {/* Lot Header Summary */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '12px'
          }}>
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Lot No</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#1e3a8a', marginTop: '3px' }}>Lot #{lotData.lotNo}</div>
            </div>
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Total Cutting Qty</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#0369a1', marginTop: '3px' }}>{Number(lotData.totalCuttingQty || 0).toLocaleString()} pcs</div>
            </div>
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Cutting Shades</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a', marginTop: '3px' }}>{lotData.shades.length} Shades</div>
            </div>
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>BOM Components</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: lotData.bomItems.length > 0 ? '#15803d' : '#b91c1c', marginTop: '3px' }}>
                {lotData.bomItems.length} Items
              </div>
            </div>
            {(lotData.brand || lotData.style) && (
              <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Brand / Style</div>
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', marginTop: '3px' }}>
                  {[lotData.brand, lotData.style].filter(Boolean).join(' • ')}
                </div>
              </div>
            )}
          </div>

          {lotData.bomItems.length === 0 && (
            <div style={{ padding: '12px 16px', borderRadius: '10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '12.5px', fontWeight: '800' }}>
              ❌ BOM is not created for Lot #{lotData.lotNo}. Please create the BOM for this lot before generating a PO.
            </div>
          )}

          {/* Two-Column Grid: Cutting Shades + BOM Components */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px' }}>
            {/* Cutting Shades Table */}
            <div style={{ background: '#ffffff', border: '1.5px solid #bfdbfe', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)' }}>
              <div style={{
                padding: '11px 16px',
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span style={{ fontSize: '13px', fontWeight: '800' }}>
                  🎨 Cutting Shades ({chosenShades.length}/{lotData.shades.length})
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" onClick={() => toggleAllShades(true)} style={{ padding: '3px 8px', fontSize: '10.5px', fontWeight: '700', borderRadius: '5px', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.15)', color: '#fff', cursor: 'pointer' }}>All</button>
                  <button type="button" onClick={() => toggleAllShades(false)} style={{ padding: '3px 8px', fontSize: '10.5px', fontWeight: '700', borderRadius: '5px', border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: '#fff', cursor: 'pointer' }}>None</button>
                </div>
              </div>
              <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ background: '#eff6ff', color: '#1e3a8a', borderBottom: '1px solid #bfdbfe' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'center', width: '38px' }}>✓</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>SHADE / COLOUR</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>CUTTING QTY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lotData.shades.length === 0 ? (
                      <tr><td colSpan={3} style={{ padding: '18px', textAlign: 'center', color: '#64748b' }}>No cutting shades recorded for this lot.</td></tr>
                    ) : lotData.shades.map((sh, idx) => (
                      <tr
                        key={idx}
                        onClick={() => setSelectedShades(prev => ({ ...prev, [idx]: !prev[idx] }))}
                        style={{
                          cursor: 'pointer',
                          background: selectedShades[idx] ? '#f8fbff' : '#ffffff',
                          borderBottom: '1px solid #e2e8f0'
                        }}
                      >
                        <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                          <input type="checkbox" checked={Boolean(selectedShades[idx])} onChange={() => {}} style={{ accentColor: '#1e3a8a', width: '15px', height: '15px' }} />
                        </td>
                        <td style={{ padding: '9px 12px', fontWeight: '700', color: '#0f172a' }}>{sh.color}</td>
                        <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: '800', color: '#1e3a8a' }}>{sh.totalPcs.toLocaleString()} pcs</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* BOM Components Table */}
            <div style={{ background: '#ffffff', border: '1.5px solid #bfdbfe', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)' }}>
              <div style={{
                padding: '11px 16px',
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span style={{ fontSize: '13px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Layers size={15} /> BOM Components ({chosenBoms.length}/{lotData.bomItems.length})
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" onClick={() => toggleAllBom(true)} style={{ padding: '3px 8px', fontSize: '10.5px', fontWeight: '700', borderRadius: '5px', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.15)', color: '#fff', cursor: 'pointer' }}>All</button>
                  <button type="button" onClick={() => toggleAllBom(false)} style={{ padding: '3px 8px', fontSize: '10.5px', fontWeight: '700', borderRadius: '5px', border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: '#fff', cursor: 'pointer' }}>None</button>
                </div>
              </div>
              <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ background: '#eff6ff', color: '#1e3a8a', borderBottom: '1px solid #bfdbfe' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'center', width: '38px' }}>✓</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>ITEM NAME</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>DETAIL / DESCRIPTION</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center' }}>UNIT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lotData.bomItems.length === 0 ? (
                      <tr><td colSpan={4} style={{ padding: '18px', textAlign: 'center', color: '#64748b' }}>No BOM components found.</td></tr>
                    ) : lotData.bomItems.map((bom, idx) => (
                      <tr
                        key={idx}
                        onClick={() => setSelectedBomIdx(prev => ({ ...prev, [idx]: !prev[idx] }))}
                        style={{
                          cursor: 'pointer',
                          background: selectedBomIdx[idx] ? '#f8fbff' : '#ffffff',
                          borderBottom: '1px solid #e2e8f0'
                        }}
                      >
                        <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                          <input type="checkbox" checked={Boolean(selectedBomIdx[idx])} onChange={() => {}} style={{ accentColor: '#1e3a8a', width: '15px', height: '15px' }} />
                        </td>
                        <td style={{ padding: '9px 12px', fontWeight: '800', color: '#1e3a8a' }}>{bom.name || '—'}</td>
                        <td style={{ padding: '9px 12px', fontWeight: '600', color: '#0f172a' }}>
                          {bom.name}{bom.detail ? ` (${bom.detail})` : ''}
                        </td>
                        <td style={{ padding: '9px 12px', textAlign: 'center', color: '#475569' }}>{bom.unit || 'PCS'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div style={{
            background: '#eff6ff',
            border: '1.5px solid #93c5fd',
            borderRadius: '12px',
            padding: '14px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '12.5px', color: '#1e3a8a', fontWeight: '700' }}>
              <span>
                <CheckCircle size={15} style={{ verticalAlign: 'middle', marginRight: '5px' }} />
                Ready to generate <strong>{chosenBoms.length * chosenShades.length}</strong> shade-wise PO rows ({chosenBoms.length} BOM × {chosenShades.length} Shades)
              </span>
              <select
                value={qtyMode}
                onChange={e => setQtyMode(e.target.value)}
                style={{ padding: '5px 10px', borderRadius: '7px', border: '1px solid #93c5fd', background: '#ffffff', color: '#0f172a', fontSize: '12px', fontWeight: '700' }}
              >
                <option value="cutting">Qty = Cutting Pcs per Shade</option>
                <option value="bom_per_pc">Qty = Cutting Pcs × BOM Avg</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleProceed}
              disabled={chosenShades.length === 0 || chosenBoms.length === 0}
              style={{
                height: '42px',
                padding: '0 22px',
                borderRadius: '9px',
                border: 'none',
                background: (chosenShades.length === 0 || chosenBoms.length === 0)
                  ? '#cbd5e1'
                  : 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)',
                color: '#ffffff',
                fontWeight: '800',
                fontSize: '13px',
                cursor: (chosenShades.length === 0 || chosenBoms.length === 0) ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(30, 58, 138, 0.2)'
              }}
            >
              Create Shade PO ({chosenBoms.length * chosenShades.length} Rows) <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
