import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Turnstile } from '@marsidev/react-turnstile';
import { DISABLE_TURNSTILE, ENABLE_AURORA_BG } from '../config/features';
import { OrgSelector, OrgSelection } from '../components/OrgSelector';
import { SilkAuroraBackground, AuroraPresetId } from '../components/SilkAuroraBackground';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orgSelection, setOrgSelection] = useState<OrgSelection>({
    company: '',
    sector: '',
    division: '',
    department: '',
  });
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState(DISABLE_TURNSTILE ? 'demo_turnstile_pass_token' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [auroraSettings, setAuroraSettings] = useState<{ enabled: boolean; preset: AuroraPresetId }>(() => {
    try {
      const cached = localStorage.getItem('cdi_aurora_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          enabled: parsed.enabled !== false,
          preset: (parsed.preset || 'ocean_aurora') as AuroraPresetId,
        };
      }
    } catch {}
    return { enabled: ENABLE_AURORA_BG, preset: 'ocean_aurora' };
  });
  const isAuroraActive = ENABLE_AURORA_BG && auroraSettings.enabled;

  useEffect(() => {
    fetch('/api/public/settings')
      .then((res) => res.json())
      .then((data) => {
        if (data) {
          const nextAurora = {
            enabled: data.homepage_aurora_enabled !== false,
            preset: (data.homepage_aurora_preset || 'ocean_aurora') as AuroraPresetId,
          };
          setAuroraSettings(nextAurora);
          try {
            localStorage.setItem('cdi_aurora_settings', JSON.stringify(nextAurora));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (!orgSelection.company || !orgSelection.department) {
      setError('Please select your Organization and Department/Unit.');
      return;
    }

    if (!DISABLE_TURNSTILE && !turnstileToken) {
      setError('Sila lengkapkan pengesahan keselamatan (Turnstile) terlebih dahulu.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password,
          company: orgSelection.company,
          sector: orgSelection.sector,
          division: orgSelection.division,
          department: orgSelection.department,
          organization: orgSelection,
          unit: orgSelection.company,
          phone,
          turnstileToken,
          role: 'client',
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || 'Registration failed.');
      } else if (data.token && data.user) {
        login(data.token, data.user);
        navigate('/portal/dashboard');
      }
    } catch (err) {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`relative min-h-[calc(100vh-4.25rem)] flex items-center justify-center p-4 md:p-8 antialiased ${
        isAuroraActive ? 'bg-[#eef1f4]' : 'bg-slate-50/50'
      }`}
    >
      {isAuroraActive && <SilkAuroraBackground preset={auroraSettings.preset} />}

      <div
        className={`relative z-10 max-w-xl w-full ${
          isAuroraActive
            ? 'p-2 sm:p-2.5 rounded-[2.9rem] bg-white/30 backdrop-blur-md border border-white/55 shadow-[0_28px_60px_-24px_rgba(30,20,120,0.48)]'
            : ''
        }`}
      >
        <div
          className={`w-full bg-white p-8 md:p-12 space-y-6 text-center ${
            isAuroraActive
              ? 'rounded-[2.4rem] border border-white/80 shadow-xl shadow-indigo-950/15'
              : 'rounded-[2.5rem] shadow-2xl border border-slate-100/80'
          }`}
        >
        {/* Title & Subtitle */}
        <div>
          <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">
            Create Account
          </h1>
          <p className="text-sm font-semibold text-slate-500 mt-1">
            Sign up to track all your job requests.
          </p>
          <div className="w-12 h-1 bg-blue-600 rounded-full mx-auto mt-4"></div>
        </div>

        {error && (
          <div className="alert alert-error bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs font-bold p-4 text-left">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          {/* Full Name */}
          <div>
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
              FULL NAME *
            </label>
            <input
              type="text"
              required
              placeholder="John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none transition-all shadow-inner"
            />
          </div>

          {/* Email */}
          <div>
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
              MIMOS EMAIL *
            </label>
            <input
              type="email"
              required
              placeholder="john@mimos.my"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none transition-all shadow-inner"
            />
          </div>

          {/* Organization & Department Selector (Company, Sector, Division, Department) */}
          <div className="pt-1">
            <OrgSelector
              value={orgSelection}
              onChange={setOrgSelection}
              required={true}
              title="ORGANIZATION & DEPARTMENT"
              helperText="Select your official company, sector, division, and department/unit"
            />
          </div>

          {/* Phone Number */}
          <div>
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
              PHONE NUMBER
            </label>
            <input
              type="tel"
              placeholder="e.g. +60123456789"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none transition-all shadow-inner"
            />
          </div>

          {/* Password */}
          <div>
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
              PASSWORD *
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none transition-all shadow-inner"
            />
          </div>

          {/* Turnstile Security Verification */}
          {!DISABLE_TURNSTILE && (
            <div className="pt-2 flex justify-center">
              <Turnstile 
                siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAD8gBivlSDINW9Ne'} 
                onSuccess={(tok) => {
                  setTurnstileToken(tok);
                  setError('');
                }}
                onError={() => {
                  setTurnstileToken('demo_turnstile_pass_token');
                  setError('');
                }}
                onExpire={() => {
                  setTurnstileToken('');
                }}
              />
            </div>
          )}

          {/* Register Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn w-full bg-blue-600 hover:bg-blue-700 border-none text-white font-extrabold text-sm rounded-2xl h-12 shadow-lg shadow-blue-500/25 tracking-wide"
            >
              {loading ? <span className="loading loading-spinner"></span> : 'Register Account'}
            </button>
          </div>
        </form>

        <div className="pt-4 border-t border-slate-100 text-xs font-semibold text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-600 font-extrabold hover:underline">
            Sign In
          </Link>
        </div>

        <p className="text-[11px] text-slate-400 font-medium">
          By registering, you agree to our{' '}
          <Link to="/terms" className="text-blue-600 font-bold hover:underline">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="text-blue-600 font-bold hover:underline">
            Privacy Policy
          </Link>.
        </p>
        </div>
      </div>
    </div>
  );
};
