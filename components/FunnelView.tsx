
import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useDb, toCamel } from './Auth';
import { Funnel, Lead, QuizQuestion, PageCustomizationSettings, ColorSetting, User } from '../types';
import { CheckCircleIcon, ChevronDownIcon } from './Icons';
import Chatbot from './Chatbot';
import { useLanguage } from '../i18n/LanguageContext';
import { IntroPage } from './IntroPage';
import { useNotification } from '../contexts/NotificationContext';
import { supabase } from '../services/supabaseClient';

const countries = [
    "العراق", "السعودية", "مصر", "الإمارات", "الأردن", "الكويت", "قطر", "البحرين", 
    "عمان", "اليمن", "سوريا", "لبنان", "فلسطين", "ليبيا", "تونس", "الجزائر", 
    "المغرب", "موريتانيا", "السودان", "الصومال", "جيبوتي", "جزر القمر", "تركيا", 
    "ألمانيا", "السويد", "هولندا", "بريطانيا", "أمريكا", "كندا", "أستراليا", "أوروبا (أخرى)", "أخرى"
];

// --- Local Helpers ---
const getBackgroundCss = (setting?: ColorSetting): React.CSSProperties => {
    if (!setting) return {};
    if (setting.type === 'gradient' && setting.color1 && setting.color2) {
        return { background: `linear-gradient(${setting.direction}, ${setting.color1}, ${setting.color2})` };
    }
    return { backgroundColor: setting.color1 };
};

const ensureAbsoluteUrl = (url: string | undefined): string | undefined => {
    if (!url) return undefined;
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return undefined;
    if (trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')) return trimmedUrl;
    return `https://${trimmedUrl}`;
};

// Robust normalizer for comparison
const normalizeForMatch = (str: string) => {
    if (!str) return '';
    try {
        let decoded = decodeURIComponent(str);
        try { decoded = decodeURIComponent(decoded); } catch {}
        return decoded.toLowerCase().replace(/[\s\-_%]+/g, '').trim();
    } catch (e) {
        return str.toLowerCase().replace(/[\s\-_%]+/g, '').trim();
    }
};

const DynamicLeadCapturePage: React.FC<{ 
    settings: PageCustomizationSettings;
    funnelName: string;
    funnelId: string;
    onLeadSubmit: (leadData: Omit<Lead, 'id' | 'progress' | 'createdAt' | 'funnelId'>) => Promise<void> 
}> = ({ settings, funnelName, funnelId, onLeadSubmit }) => {
    const { t } = useLanguage();
    const [name, setName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [country, setCountry] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!name.trim() || !phoneNumber.trim() || !country.trim()) { setError("يرجى ملء جميع البيانات (الاسم، الهاتف، الدولة)"); return; }
        setIsSubmitting(true);
        try {
            await onLeadSubmit({ name, country, phone: phoneNumber.trim() });
        } catch (err: any) {
             setError(err.message || "حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.");
             setIsSubmitting(false);
        }
    };

    return (
        <div className="relative min-h-screen p-4 flex items-center justify-center" style={getBackgroundCss(settings.pageBackground)}>
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${settings.backgroundImageId})` }}></div>
            <div className="absolute inset-0" style={{ backgroundColor: settings.backgroundOverlayColor, opacity: settings.backgroundOverlayOpacity }}></div>
            <div className="relative z-10 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden" style={getBackgroundCss(settings.cardBackground)}>
                <div className="p-8 space-y-6">
                    <div className="text-center space-y-4">
                        {settings.logoId && <img src={settings.logoId} alt="Logo" className="mx-auto h-24 w-auto object-contain" />}
                        <h1 className="text-3xl font-bold" style={{ color: settings.textColor }}>{settings.title || funnelName}</h1>
                        <p className="text-lg" style={{ color: settings.secondaryTextColor }}>{settings.description}</p>
                    </div>
                    <form className="space-y-5" onSubmit={handleSubmit}>
                        <div>
                            <label htmlFor="name" className="sr-only">{t('fullNamePlaceholder')}</label>
                            <input id="name" type="text" placeholder={t('fullNamePlaceholder')} value={name} onChange={e => setName(e.target.value)} required className="w-full px-4 py-3 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" />
                        </div>
                        <div>
                            <label htmlFor="phone" className="sr-only">{t('phonePlaceholder')}</label>
                            <input id="phone" type="tel" placeholder={t('phonePlaceholder')} value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} required className="w-full px-4 py-3 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" dir="ltr" />
                        </div>
                        <div className="relative">
                            <label htmlFor="country" className="sr-only">{t('countryPlaceholder')}</label>
                            <select 
                                id="country"
                                value={country} 
                                onChange={e => setCountry(e.target.value)} 
                                required
                                className="w-full px-4 py-3 border border-slate-300 rounded-xl bg-slate-50 text-slate-700 appearance-none focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition cursor-pointer"
                            >
                                <option value="" disabled>{t('countryPlaceholder')}</option>
                                {countries.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center px-3 text-slate-400">
                                <ChevronDownIcon className="w-5 h-5" />
                            </div>
                        </div>

                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        <button type="submit" disabled={isSubmitting} className="w-full py-3.5 rounded-xl font-bold text-lg flex items-center justify-center gap-2" style={{ ...getBackgroundCss(settings.buttonBackground), color: settings.buttonTextColor }}>
                            {isSubmitting ? (
                                <>
                                    <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                    {t('saving')}
                                </>
                            ) : t('videoAccessButton')}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

const Quiz: React.FC<{ questions: QuizQuestion[]; onComplete: (answers: any) => void; }> = ({ questions, onComplete }) => {
    const { t } = useLanguage();
    const [answers, setAnswers] = useState<any>({});
    return (
        <div className="max-w-3xl mx-auto my-8 p-6 bg-white rounded-lg shadow-lg">
            <h2 className="text-2xl font-bold mb-6">{t('quizTitle')}</h2>
            {questions.map((q, i) => (
                <div key={q.id} className="mb-6 p-4 border rounded-lg">
                    <p className="font-bold mb-3">{i + 1}. {q.question}</p>
                    {q.options.map(opt => (
                        <label key={opt} className="flex items-center gap-2 p-2 cursor-pointer hover:bg-gray-50 rounded">
                            <input type="radio" name={q.id} value={opt} onChange={() => setAnswers({...answers, [q.id]: [opt]})} checked={answers[q.id]?.[0] === opt} />
                            {opt}
                        </label>
                    ))}
                </div>
            ))}
            <button onClick={() => onComplete(answers)} className="w-full py-3 bg-indigo-600 text-white rounded-lg font-bold">{t('submit')}</button>
        </div>
    );
}

// --- Main Component ---

const FunnelView: React.FC = () => {
    const { username, funnelSlug } = useParams<{ username?: string, funnelSlug?: string }>();
    const { saveDoc } = useDb();
    const { t } = useLanguage();
    const { showNotification } = useNotification();
    
    const [funnel, setFunnel] = useState<Funnel | null>(null);
    const [owner, setOwner] = useState<User | null>(null);
    const [localSettings, setLocalSettings] = useState<PageCustomizationSettings | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    
    const [currentLead, setCurrentLead] = useState<Lead | null>(null);
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [view, setView] = useState<'intro' | 'capture' | 'video' | 'quiz' | 'completed'>('capture');
    
    const videoRef = useRef<HTMLVideoElement>(null);
    const visitIncremented = useRef(false);
    
    useEffect(() => {
        let isMounted = true;

        const loadData = async () => {
            setIsLoading(true);
            setErrorMsg('');
            
            try {
                if (!username || !funnelSlug) throw new Error("Missing URL parameters");

                let decodedUsername = '';
                try { decodedUsername = decodeURIComponent(username).trim(); } catch { decodedUsername = username; }

                // Optimized Strategy: Try direct slug match first (most common case)
                // This saves scanning all funnels for smart matching in 90% of cases
                const { data: directMatch } = await supabase
                    .from('funnels')
                    .select('*, profiles!owner_id(id, username)')
                    .eq('slug', funnelSlug)
                    .maybeSingle();

                if (directMatch && directMatch.profiles) {
                    const dbUsername = (directMatch.profiles as any).username;
                    if (normalizeForMatch(dbUsername) === normalizeForMatch(decodedUsername)) {
                        await finalizeLoad(toCamel(directMatch), toCamel(directMatch.profiles));
                        if(isMounted) setIsLoading(false);
                        return; 
                    }
                }

                // Fallback: Get User -> Then scan funnels (Heavier but necessary if slug doesn't match exactly)
                const { data: u, error: userError } = await supabase
                    .from('profiles')
                    .select('id, username, role')
                    .ilike('username', decodedUsername)
                    .maybeSingle();
                
                if (userError || !u) {
                    if (isMounted) setErrorMsg("User not found.");
                    return;
                }
                
                const { data: allFunnels, error: funnelsError } = await supabase
                    .from('funnels')
                    .select('*')
                    .eq('owner_id', u.id);

                if (funnelsError) throw funnelsError;

                let matchedFunnel = null;
                if (allFunnels && allFunnels.length > 0) {
                    const target = normalizeForMatch(funnelSlug);
                    matchedFunnel = allFunnels.find(f => normalizeForMatch(f.slug) === target);
                    if (!matchedFunnel) {
                        matchedFunnel = allFunnels.find(f => normalizeForMatch(f.name) === target);
                    }
                    if (!matchedFunnel) {
                         matchedFunnel = allFunnels.find(f => normalizeForMatch(f.slug).includes(target) || target.includes(normalizeForMatch(f.slug)));
                    }
                }

                if (matchedFunnel) {
                    await finalizeLoad(toCamel(matchedFunnel), toCamel(u));
                } else {
                     if (isMounted) setErrorMsg("Funnel not found.");
                }

            } catch (e: any) {
                console.error("Error in FunnelView:", e);
                if (isMounted) setErrorMsg("Unexpected error.");
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        const finalizeLoad = async (funnelObj: Funnel, userObj: User) => {
            if (!isMounted) return;
            
            // Increment Visits logic (runs once per load)
            if (!visitIncremented.current) {
                visitIncremented.current = true;
                const currentVisits = funnelObj.visits || 0;
                supabase.from('funnels')
                    .update({ visits: currentVisits + 1 })
                    .eq('id', funnelObj.id)
                    .then(({ error }) => {
                        if (error) console.warn("Failed to increment visits", error);
                    });
            }

            // Fetch settings
            const { data: settingsData } = await supabase
                .from('page_customization_settings')
                .select('*')
                .eq('owner_id', userObj.id)
                .maybeSingle();

            if (isMounted) {
                setOwner(userObj);
                setFunnel(funnelObj);
                setLocalSettings(settingsData ? toCamel(settingsData) : null);
                setView(funnelObj.showIntroPage ? 'intro' : 'capture');
            }
        };

        loadData();

        return () => { isMounted = false; };
    }, [username, funnelSlug]);

    const handleLeadSubmit = async (leadData: any) => {
        if (!funnel) return;
        try {
            // Check existence first
            const { data: existing } = await supabase.from('leads').select('id').eq('funnel_id', funnel.id).eq('phone', leadData.phone).maybeSingle();
            if (existing) { 
                showNotification("رقم الهاتف مسجل مسبقاً في هذا المسار", 'error'); 
                throw new Error("رقم الهاتف مسجل مسبقاً");
            }

            const newLead = {
                funnelId: funnel.id,
                ownerId: funnel.ownerId, // Include ownerId for better query performance/indexing
                ...leadData,
                progress: { currentStep: 0, completed: false },
                createdAt: new Date().toISOString(),
                lastActive: new Date().toISOString()
            };
            const saved = await saveDoc('leads', newLead);
            setCurrentLead(saved);
            
            // Fire real-time notification
            const notificationData: any = {
                ownerId: funnel.ownerId,
                type: 'NEW_LEAD',
                message: `عميل جديد: ${leadData.name} في مسار ${funnel.name}`,
                relatedId: saved.id,
                funnelId: funnel.id,
                isRead: false,
                createdAt: new Date().toISOString(),
                leadName: leadData.name,
                funnelName: funnel.name
            };
            
            // Using toCamel/snake_case conversion inside saveDoc or supabase insert directly if needed
            // Assuming saveDoc handles camelCase -> snake_case conversion for us:
            await saveDoc('notifications', notificationData);

            setView('video');
        } catch (e: any) {
            console.error("Failed to save lead:", e);
            throw e; // Re-throw to be caught by the UI handler for visual feedback
        }
    };

    const handleVideoEnd = () => {
        const step = funnel?.steps[currentStepIndex];
        if (step?.questions?.length > 0) setView('quiz');
        else handleStepComplete({});
    };

    const handleStepComplete = async (answers: any) => {
        if (!currentLead || !funnel) return;
        const nextIdx = currentStepIndex + 1;
        const isComplete = nextIdx >= funnel.steps.length;
        
        const updatedLead = {
            ...currentLead,
            lastActive: new Date().toISOString(),
            progress: {
                ...currentLead.progress,
                currentStep: nextIdx,
                completed: isComplete,
                quizAnswers: { ...currentLead.progress.quizAnswers, [funnel.steps[currentStepIndex].id]: answers }
            }
        };
        
        // Optimistic update locally? No, ensure save for progress integrity
        await saveDoc('leads', updatedLead);
        setCurrentLead(updatedLead);
        
        if (isComplete) setView('completed');
        else {
            setCurrentStepIndex(nextIdx);
            setView('video');
        }
    };

    if (isLoading) return <div className="flex h-screen items-center justify-center"><div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div></div>;
    
    if (errorMsg || !funnel) return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gray-100 p-4 text-center" dir="ltr">
            <h1 className="text-4xl font-bold text-gray-800 mb-4">Funnel Not Found</h1>
            <p className="text-gray-600 mb-6">{errorMsg || "The funnel you are looking for does not exist or has been removed."}</p>
        </div>
    );

    const displaySettings = {
        ownerId: funnel.ownerId,
        title: t('welcomeToFunnel', {funnelName: funnel.name}),
        description: t('leadFormDescription'),
        pageBackground: { type: 'solid' as const, color1: '#f3f4f6' },
        cardBackground: { type: 'solid' as const, color1: '#ffffff' },
        buttonBackground: { type: 'solid' as const, color1: '#6366f1' },
        textColor: '#1f2937',
        ...(localSettings || {})
    };

    if (view === 'intro') return <IntroPage settings={displaySettings} onProceed={() => setView('capture')} owner={owner} currentFunnelId={funnel.id} />;
    if (view === 'capture') return <DynamicLeadCapturePage settings={displaySettings} funnelName={funnel.name} funnelId={funnel.id} onLeadSubmit={handleLeadSubmit} />;

    const currentStep = funnel.steps[currentStepIndex];

    return (
        <div className="bg-gray-100 min-h-screen p-4">
            <div className="max-w-4xl mx-auto">
                <header className="mb-6 text-center">
                    <h1 className="text-2xl font-bold">{funnel.name}</h1>
                    <p className="text-gray-500">{t('progressStep', { step: (currentStepIndex + 1).toString() })}</p>
                </header>

                {view === 'video' && (
                    <div className="bg-black rounded-xl overflow-hidden shadow-lg aspect-video relative group">
                        {currentStep.videoUrl ? (
                            <video 
                                ref={videoRef} 
                                src={currentStep.videoUrl} 
                                className="w-full h-full" 
                                controls 
                                autoPlay 
                                onEnded={handleVideoEnd}
                            />
                        ) : (
                            <div className="flex items-center justify-center h-full text-white">No Video</div>
                        )}
                    </div>
                )}

                {view === 'quiz' && <Quiz questions={currentStep.questions} onComplete={handleStepComplete} />}

                {view === 'completed' && (
                    <div className="bg-white p-10 rounded-xl text-center shadow-lg animate-fade-in-up">
                        <CheckCircleIcon className="w-20 h-20 text-green-500 mx-auto mb-4" />
                        <h2 className="text-3xl font-bold text-green-600 mb-2">{t('congratsTitle')}</h2>
                        <p className="text-gray-600 mb-8">{t('congratsMessage')}</p>
                        <div className="flex justify-center gap-4">
                            {funnel.ctaButtons.map((btn, i) => (
                                <a key={i} href={ensureAbsoluteUrl(btn.url)} target="_blank" className="bg-indigo-600 text-white px-8 py-3 rounded-lg font-bold hover:bg-indigo-700">{btn.label}</a>
                            ))}
                        </div>
                    </div>
                )}
            </div>
            {/* Chatbot */}
            <Chatbot instructions={funnel.chatbotInstructions || ''} provider={funnel.botProvider} apiKey={funnel.botApiKey} />
        </div>
    );
};

export default FunnelView;
