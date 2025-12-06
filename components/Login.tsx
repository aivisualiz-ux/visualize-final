
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from './Auth';
import { useLoginPageSettings } from '../hooks/useSupabase';
import { SmartFunnelLogo, EyeIcon, EyeSlashIcon } from './Icons';
import { useLanguage } from '../i18n/LanguageContext';

const Login: React.FC = () => {
    // Component state
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const authMethods = useAuth();
    const navigate = useNavigate();
    const { t } = useLanguage();
    const { data: loginPageSettings = {}, isLoading: dbLoading } = useLoginPageSettings();
    
    useEffect(() => {
        if (authMethods.user) {
            navigate('/dashboard');
        }
    }, [authMethods.user, navigate]);

    const logoUrl = loginPageSettings.logoId;

    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);

        const result = await authMethods.login(email, password);
        
        if (result.status === 'SUCCESS') {
            navigate('/dashboard');
        } else {
            setError(t(result.message || 'errorInvalidCredentials'));
            setIsLoading(false);
        }
    };

    // Define defaults and apply settings
    const title = loginPageSettings.title || t('loginTitle');
    const welcomeMessage = loginPageSettings.welcomeMessage || t('loginWelcome');

    if (dbLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <p className="text-black animate-pulse">{t('loading')}</p>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-50 p-4">
            <div className="w-full max-w-md p-8 space-y-6 bg-white border border-gray-200 rounded-2xl shadow-lg sm:p-10">
                <div className="text-center">
                    {logoUrl ? (
                        <img src={logoUrl} alt="Logo" className="mx-auto h-16 w-auto object-contain" />
                    ) : (
                        <SmartFunnelLogo className="mx-auto h-16 w-16" />
                    )}
                    <h1 className="mt-6 text-center text-3xl font-bold tracking-tight text-gray-900">
                        {title}
                    </h1>
                    <p className="mt-2 text-center text-sm text-gray-600">
                        {welcomeMessage}
                    </p>
                </div>

                <form className="space-y-6" onSubmit={handleLoginSubmit}>
                    <div>
                        <input
                            id="email"
                            name="email"
                            type="email"
                            placeholder={t('usernamePlaceholder')}
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-4 py-3 bg-gray-50 text-gray-800 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                            disabled={isLoading}
                        />
                    </div>
                     <div className="relative">
                         <input
                            id="password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            placeholder={t('passwordPlaceholder')}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full px-4 py-3 bg-gray-50 text-gray-800 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                            disabled={isLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 ltr:right-0 rtl:left-0 px-3 flex items-center text-gray-400 hover:text-gray-600 focus:outline-none"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeSlashIcon /> : <EyeIcon />}
                        </button>
                    </div>
                    
                    {error && (
                        <div className="text-sm text-red-700 text-center bg-red-100 p-3 rounded-lg border border-red-200">
                            <p>{error}</p>
                        </div>
                    )}
                    <div>
                         <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 transition-colors"
                        >
                            {isLoading ? t('loggingIn') : t('loginButton')}
                        </button>
                    </div>
                </form>
                
                 <div className="mt-6">
                    <div className="text-center mt-4">
                        <Link to="/" className="text-sm text-indigo-600 hover:text-indigo-500 underline">
                            {t('backToHome')}
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
