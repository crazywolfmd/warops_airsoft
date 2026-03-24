import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Crosshair, Eye, EyeSlash, User, EnvelopeSimple, Lock } from '@phosphor-icons/react';

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [callsign, setCallsign] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (isLogin) {
        await login(email, password);
      } else {
        if (!callsign.trim()) {
          setError('Callsign is required');
          setLoading(false);
          return;
        }
        await register(email, password, callsign);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden">
      {/* Background image with overlay */}
      <div 
        className="absolute inset-0 bg-cover bg-center opacity-30"
        style={{ 
          backgroundImage: 'url(https://images.unsplash.com/photo-1769430534992-0c5f4a6c3fa3?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Njl8MHwxfHNlYXJjaHwyfHx0YWN0aWNhbCUyMGFpcnNvZnQlMjBwbGF5ZXJ8ZW58MHx8fHwxNzc0Mzc3NTEwfDA&ixlib=rb-4.1.0&q=85)',
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/60 to-background" />
      
      {/* Content */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-8">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Crosshair size={48} weight="duotone" className="text-primary" />
          </div>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-primary">
            GREMLINS WAROPS
          </h1>
          <p className="text-text-secondary mt-2 font-body text-lg">
            TACTICAL AIRSOFT COMMAND PLATFORM
          </p>
        </div>

        {/* Login Form */}
        <div className="w-full max-w-md">
          <div className="tactical-panel p-6 sm:p-8">
            <h2 className="font-heading text-xl mb-6 text-center">
              {isLogin ? 'OPERATOR LOGIN' : 'REGISTER CALLSIGN'}
            </h2>

            {error && (
              <div className="mb-4 p-3 bg-enemy/10 border border-enemy text-enemy text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div>
                  <label className="tactical-label">Callsign</label>
                  <div className="relative">
                    <User size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" />
                    <input
                      type="text"
                      value={callsign}
                      onChange={(e) => setCallsign(e.target.value)}
                      className="tactical-input w-full pl-10"
                      placeholder="Enter your callsign"
                      data-testid="register-callsign-input"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="tactical-label">Email</label>
                <div className="relative">
                  <EnvelopeSimple size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="tactical-input w-full pl-10"
                    placeholder="operator@warops.com"
                    required
                    data-testid="login-email-input"
                  />
                </div>
              </div>

              <div>
                <label className="tactical-label">Password</label>
                <div className="relative">
                  <Lock size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="tactical-input w-full pl-10 pr-10"
                    placeholder="••••••••"
                    required
                    data-testid="login-password-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-disabled hover:text-primary"
                  >
                    {showPassword ? <EyeSlash size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="glow-btn w-full py-3 text-sm font-semibold disabled:opacity-50"
                data-testid="login-submit-btn"
              >
                {loading ? 'PROCESSING...' : (isLogin ? 'AUTHENTICATE' : 'REGISTER')}
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError('');
                }}
                className="text-text-secondary hover:text-primary text-sm"
                data-testid="toggle-auth-mode-btn"
              >
                {isLogin ? 'Need an account? Register' : 'Already registered? Login'}
              </button>
            </div>
          </div>
        </div>

        {/* Admin login hint */}
        <p className="mt-4 text-text-disabled text-xs">
          Register with role "admin" for admin access
        </p>
      </div>

      {/* Footer */}
      <div className="relative z-10 py-4 text-center text-text-disabled text-xs">
        <p>GREMLINS WAROPS © 2024 | TACTICAL AIRSOFT COMMAND</p>
      </div>
    </div>
  );
}
