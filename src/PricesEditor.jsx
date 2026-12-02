import { useState, useEffect } from 'react';
import { supabase } from './supabase.js';
import useAuth from './useAuth.js';
import LoginForm from './LoginForm.jsx';
import { DEFAULT_PRICES } from './hooks/usePrices.js';
import { IS_PHP } from './config.js';
import './prices.css';

// Те же поля цен, что использует калькулятор (usePrices/calcItem).
// Держим список здесь, чтобы редактор цен не зависел от дашборда.
const PRICE_FIELDS = [
  { key: 'cold_alu_default', label: 'Хол. алюминий (окно/дверь)', unit: '₽/м²' },
  { key: 'cold_alu_partition', label: 'Хол. алюминий (перегородка)', unit: '₽/м²' },
  { key: 'warm_alu', label: 'Тёплый алюминий', unit: '₽/м²' },
  { key: 'pvc_3_deaf', label: 'ПВХ 3-кам. глухое', unit: '₽/м²' },
  { key: 'pvc_3_open', label: 'ПВХ 3-кам. открывающееся', unit: '₽/м²' },
  { key: 'pvc_5_deaf', label: 'ПВХ 5-кам. глухое', unit: '₽/м²' },
  { key: 'pvc_5_open', label: 'ПВХ 5-кам. открывающееся', unit: '₽/м²' },
  { key: 'ral_multiplier', label: 'RAL наценка (множитель)', unit: '×' },
  { key: 'tinting_per_sqm', label: 'Тонировка', unit: '₽/м²' },
  { key: 'install_per_sqm', label: 'Монтаж', unit: '₽/м²' },
  { key: 'demolition_per_sqm', label: 'Демонтаж', unit: '₽/м²' },
  { key: 'delivery_per_km', label: 'Доставка', unit: '₽/км' },
  { key: 'otliv_per_meter', label: 'Отлив', unit: '₽/м' },
  { key: 'podokonnik_per_meter', label: 'Подоконник', unit: '₽/м' },
  { key: 'mosquito_net_per_piece', label: 'Москитная сетка', unit: '₽/шт' },
  { key: 'dovodchik_per_piece', label: 'Доводчик', unit: '₽/шт' },
];

export default function PricesEditor() {
  const { session, loading: authLoading, signIn, signOut } = useAuth();

  if (IS_PHP) return <PhpPricesGate />;

  if (authLoading) {
    return (
      <div className="dashboard" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!session) {
    return <LoginForm onLogin={signIn} />;
  }

  return <PricesEditorContent onLogout={signOut} />;
}

// PHP-режим: по умолчанию админка открывается сразу, без входа.
// Если в api/config.php задан admin_key — сначала спрашиваем ключ;
// ключ хранится в sessionStorage и уходит заголовком X-Admin-Key при сохранении.
function PhpPricesGate() {
  const [key, setKey] = useState(() => sessionStorage.getItem('prices_admin_key') || '');
  const [draft, setDraft] = useState('');
  const [required, setRequired] = useState(null);

  useEffect(() => {
    fetch('api/prices.php?check=1')
      .then((r) => r.json())
      .then((d) => setRequired(!!d.requires_key))
      .catch(() => setRequired(false));
  }, []);

  if (required === null) {
    return (
      <div className="dashboard" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (required && !key) {
    return (
      <div className="dashboard" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <form className="login-form" onSubmit={(e) => { e.preventDefault(); sessionStorage.setItem('prices_admin_key', draft); setKey(draft); }}>
          <h2 style={{ textAlign: 'center', marginBottom: '0.5rem', color: '#e5e7eb' }}>Комфорт+</h2>
          <p style={{ textAlign: 'center', marginBottom: '1.5rem', color: '#9ca3af', fontSize: '0.875rem' }}>Введите ключ доступа к ценам</p>
          <input type="password" placeholder="Ключ доступа" value={draft} onChange={(e) => setDraft(e.target.value)} required className="login-input" />
          <button type="submit" className="login-btn">Войти</button>
        </form>
      </div>
    );
  }
  return <PricesEditorContent onLogout={() => { sessionStorage.removeItem('prices_admin_key'); setKey(''); }} />;
}

function PricesEditorContent({ onLogout }) {
  const [prices, setPrices] = useState({ ...DEFAULT_PRICES });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      if (IS_PHP) {
        try {
          const res = await fetch('api/prices.php');
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) setPrices((prev) => ({ ...prev, ...data }));
          }
        } catch {
          // остаются DEFAULT_PRICES
        }
        if (!cancelled) setLoading(false);
        return;
      }
      const { data } = await supabase.from('prices').select('key, value');
      if (!cancelled && data && data.length > 0) {
        const fetched = {};
        data.forEach((r) => { fetched[r.key] = Number(r.value); });
        setPrices((prev) => ({ ...prev, ...fetched }));
      }
      if (!cancelled) setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const handleChange = (key, val) => {
    setPrices((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      if (IS_PHP) {
        const body = {};
        PRICE_FIELDS.forEach((f) => { body[f.key] = Number(prices[f.key]); });
        const res = await fetch('api/prices.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Admin-Key': sessionStorage.getItem('prices_admin_key') || '' },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setMessage('Сохранено!');
        setTimeout(() => setMessage(''), 3000);
        return;
      }
      const rows = PRICE_FIELDS.map((field) => ({
        key: field.key,
        value: Number(prices[field.key]),
        label: field.label,
      }));
      const { error } = await supabase.from('prices').upsert(rows, { onConflict: 'key' });
      if (error) throw error;
      setMessage('Сохранено!');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      console.error(err);
      setMessage('Ошибка сохранения: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="prices-panel" style={{ position: 'fixed', inset: 0, overflowY: 'auto' }}>
      <div style={{ maxWidth: '620px', margin: '0 auto' }}>
      <div className="prices-header">
        <div className="prices-header-left">
          <button className="back-link" onClick={() => { window.location.hash = ''; }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M12 15L7 10L12 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Калькулятор
          </button>
          <h2 className="prices-title">Цены</h2>
        </div>
        <div className="prices-header-right">
          {message && (
            <span className={`prices-message ${message.startsWith('Ошибка') ? 'error' : 'success'}`}>
              {message}
            </span>
          )}
          <button className="prices-save-btn" onClick={handleSave} disabled={saving || loading}>
            {saving ? 'Сохранение...' : 'Сохранить'}
          </button>
          <button className="back-link" onClick={onLogout} style={{ marginLeft: '0.75rem' }}>
            Выйти
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading-state">
          <div className="spinner" />
          <span>Загрузка...</span>
        </div>
      ) : (
        <div className="prices-grid">
          {PRICE_FIELDS.map((field) => (
            <div key={field.key} className="prices-field">
              <label className="prices-label" style={{ fontSize: '15px' }}>{field.label}</label>
              <div className="prices-input-wrapper">
                <input
                  type="number"
                  step="any"
                  className="prices-input"
                  style={{ fontSize: '16px', padding: '4px 10px', width: '92px' }}
                  value={prices[field.key] ?? ''}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                />
                <span className="prices-unit" style={{ fontSize: '13px' }}>{field.unit}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
