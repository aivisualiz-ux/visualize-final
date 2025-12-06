
import React, { useState, useEffect, useMemo } from 'react';
import { Funnel, FunnelStep, QuizQuestion } from '../types';
import { useAuth, useDb, uploadFile, deleteFileByUrl } from './Auth';
import { useLeads } from '../hooks/useSupabase';
import { PlusIcon, TrashIcon, CheckCircleIcon, BoltIcon, EditIcon, SettingsIcon, ChartBarIcon, BellIcon, CloseIcon, VideoCameraIcon } from './Icons';
import { useLanguage } from '../i18n/LanguageContext';
import { useNotification } from '../contexts/NotificationContext';
import { useConfirmationModal } from '../contexts/ConfirmationModalContext';
import { supabase } from '../services/supabaseClient';

interface FunnelBuilderProps {
    existingFunnel: Funnel | null;
    onSave: () => void;
}

// Helper to generate UUID if DB doesn't have default
const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

// Improved Slug Generation supporting Arabic and English properly
const generateSlug = (text: string) => {
    if (!text) return '';
    let cleanText = text.trim();
    
    // Replace spaces with dashes
    cleanText = cleanText.replace(/\s+/g, '-');
    
    // Allow Arabic, English, Numbers, underscores, and dashes. Remove everything else.
    // Range \u0600-\u06FF covers standard Arabic.
    cleanText = cleanText.replace(/[^\w\-\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, '');
    
    // Remove repeated dashes and leading/trailing dashes
    cleanText = cleanText.replace(/\-\-+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
    
    return cleanText.toLowerCase();
};

const VideoPreview: React.FC<{ url: string }> = ({ url }) => {
    if (!url) return null;
    return <video src={url} controls className="mt-2 rounded max-h-48" />;
}

export const FunnelBuilder: React.FC<FunnelBuilderProps> = ({ existingFunnel, onSave }) => {
    const { user } = useAuth();
    const { saveDoc, deleteDoc } = useDb();
    const { data: leads = [] } = useLeads();
    const { t } = useLanguage();
    const { showNotification } = useNotification();
    const { showConfirmation } = useConfirmationModal();
    
    const [name, setName] = useState(existingFunnel?.name || '');
    const [slug, setSlug] = useState(existingFunnel?.slug || '');
    const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(!!existingFunnel?.slug);
    
    const [steps, setSteps] = useState<FunnelStep[]>(() => {
        const initialSteps = existingFunnel?.steps || [];
        return initialSteps.length > 0 ? initialSteps.map(s => ({
            ...s,
            questions: (s.questions || []).map(q => ({
                ...q,
                options: Array.isArray(q.options) ? q.options : ['', ''],
                correctAnswers: Array.isArray(q.correctAnswers) ? q.correctAnswers : []
            }))
        })) : [{ id: `step_${Date.now()}`, videoUrl: '', questions: [] }];
    });

    const [ctaButtons, setCtaButtons] = useState<{ label: string; url: string }[]>(() => 
        (existingFunnel?.ctaButtons || []).length > 0 ? existingFunnel!.ctaButtons : [{ label: '', url: '' }]
    );

    const [chatbotInstructions, setChatbotInstructions] = useState(existingFunnel?.chatbotInstructions || '');
    const [showIntroPage, setShowIntroPage] = useState(existingFunnel?.showIntroPage || false);
    const [webhookUrl, setWebhookUrl] = useState(existingFunnel?.webhookUrl || '');
    const [webhookEnabled, setWebhookEnabled] = useState(existingFunnel?.webhookEnabled || false);
    const [botProvider, setBotProvider] = useState<'google' | 'openai' | 'deepsearch' | undefined>(existingFunnel?.botProvider || 'google');
    const [botApiKey, setBotApiKey] = useState(existingFunnel?.botApiKey || '');

    const [activeTab, setActiveTab] = useState<'editor' | 'settings' | 'analytics'>('editor');
    
    const [uploadingState, setUploadingState] = useState<Record<string, boolean>>({});
    const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
    const [isSaving, setIsSaving] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false); 
    const [uploadErrors, setUploadErrors] = useState<Record<string, string | null>>({});
    const [uploadSuccess, setUploadSuccess] = useState<Record<string, boolean>>({});
    const [isTestingWebhook, setIsTestingWebhook] = useState(false);
    
    const [fileInputKeys, setFileInputKeys] = useState<Record<string, number>>({});

    useEffect(() => {
        if (!existingFunnel && !isSlugManuallyEdited) {
            setSlug(generateSlug(name));
        }
    }, [name, isSlugManuallyEdited, existingFunnel]);

    function handleStepChange<K extends keyof FunnelStep>(stepIndex: number, field: K, value: FunnelStep[K]) {
        setSteps(prevSteps => prevSteps.map((step, i) => 
            i === stepIndex ? { ...step, [field]: value } : step
        ));
    }

    const handleVideoUpload = async (stepIndex: number, file: File | null) => {
        const stepId = steps[stepIndex]?.id;
        if (!stepId || !user) return;
        setUploadErrors(prev => ({ ...prev, [stepId]: null }));
        if (!file) {
            setSteps(prev => prev.map((step, i) => i === stepIndex ? { ...step, videoUrl: '' } : step));
            return;
        }
        if (file.size > 200 * 1024 * 1024) { showNotification(t('errorImageSize', { limit: '200' }), 'error'); return; }
        setUploadingState(prev => ({ ...prev, [stepId]: true }));
        try {
            const newUrl = await uploadFile(file, `funnel-videos/${user.id}/`, (p) => setUploadProgress(prev => ({ ...prev, [stepId]: p })), 'videos');
            setSteps(prev => prev.map((step, i) => i === stepIndex ? { ...step, videoUrl: newUrl } : step));
            setUploadSuccess(prev => ({ ...prev, [stepId]: true }));
        } catch (error: any) {
            setUploadErrors(prev => ({ ...prev, [stepId]: error.message }));
        } finally { setUploadingState(prev => ({ ...prev, [stepId]: false })); }
    };

    const handleQuestionChange = (stepIndex: number, qIndex: number, field: 'question', value: string) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: step.questions.map((q, j) => j === qIndex ? { ...q, [field]: value } : q)} : step));
    };
    const handleOptionChange = (stepIndex: number, qIndex: number, optIndex: number, value: string) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: step.questions.map((q, j) => j === qIndex ? { ...q, options: q.options.map((o, k) => k === optIndex ? value : o) } : q)} : step));
    };
    const handleCorrectAnswerChange = (stepIndex: number, qIndex: number, option: string) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: step.questions.map((q, j) => j === qIndex ? { ...q, correctAnswers: [option] } : q)} : step));
    };
    const addQuestion = (stepIndex: number) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: [...step.questions, { id: `q_${Date.now()}`, question: '', options: ['', ''], correctAnswers: [] }]} : step));
    };
    const removeQuestion = (stepIndex: number, qIndex: number) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: step.questions.filter((_, j) => j !== qIndex)} : step));
    }
    const addOption = (stepIndex: number, qIndex: number) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: step.questions.map((q, j) => j === qIndex ? { ...q, options: [...q.options, ''] } : q)} : step));
    };
    const removeOption = (stepIndex: number, qIndex: number, optIndex: number) => {
        setSteps(prev => prev.map((step, i) => i === stepIndex ? {...step, questions: step.questions.map((q, j) => j === qIndex ? { ...q, options: q.options.filter((_, k) => k !== optIndex) } : q)} : step));
    };
    const addStep = () => setSteps(prev => [...prev, { id: `step_${Date.now()}`, videoUrl: '', questions: [] }]);
    const removeStep = (stepIndex: number) => {
        if (steps.length > 1) setSteps(prev => prev.filter((_, i) => i !== stepIndex));
        else showNotification(t('stepRequiredError'), 'error');
    };
    const addCtaButton = () => setCtaButtons(prev => [...prev, { label: '', url: '' }]);
    const removeCtaButton = (index: number) => setCtaButtons(prev => prev.filter((_, i) => i !== index));
    const handleCtaChange = (index: number, field: 'label' | 'url', value: string) => setCtaButtons(prev => prev.map((cta, i) => i === index ? { ...cta, [field]: value } : cta));
    
    const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setIsSlugManuallyEdited(true);
        setSlug(generateSlug(e.target.value)); 
    };

    const handleTestWebhook = async () => {
        if (!webhookUrl) return;
        setIsTestingWebhook(true);
        try {
            await fetch(webhookUrl, { method: 'POST', body: JSON.stringify({ event: 'test_lead', funnel: { id: existingFunnel?.id, name, slug } }), mode: 'no-cors' });
            showNotification(t('webhookTestSuccess'), 'success');
        } catch (e: any) { showNotification(t('webhookTestFailed', { error: e.message }), 'error'); } 
        finally { setIsTestingWebhook(false); }
    };

    const handleDelete = () => {
        if (!existingFunnel) return;
        showConfirmation(t('deleteFunnelConfirm'), async () => {
            try {
                await deleteDoc('funnels', existingFunnel.id);
                showNotification(t('removeSuccess'), 'success');
                onSave(); 
            } catch (e: any) {
                showNotification(t('removeFailed', {error: e.message}), 'error');
            }
        });
    };

    const handleSave = async () => {
        if (Object.values(uploadingState).some(s => s)) { showNotification(t('videoUploadInProgressError'), 'error'); return; }
        
        if (!name || !user) { showNotification(t('errorFunnelNameSlug'), 'error'); return; }

        let safeSlug = generateSlug(slug);
        if (!safeSlug) {
            safeSlug = generateSlug(name);
        }
        if (!safeSlug) {
            safeSlug = `funnel-${Date.now()}`;
        }

        // Check for duplicates
        let query = supabase.from('funnels')
            .select('id')
            .eq('owner_id', user.id)
            .eq('slug', safeSlug);

        if (existingFunnel && existingFunnel.id) {
            query = query.neq('id', existingFunnel.id);
        }

        const { data: slugCheck } = await query.maybeSingle();

        if (slugCheck) { showNotification(t('errorSlugExists'), 'error'); return; }
        
        setIsSaving(true);
        try {
            const baseFunnelData = {
                name, 
                slug: safeSlug, 
                ownerId: user.id, 
                steps: steps || [], 
                ctaButtons: ctaButtons || [], 
                chatbotInstructions: chatbotInstructions || '',
                botProvider: botProvider || 'google', 
                botApiKey: botApiKey || '', 
                showIntroPage, 
                webhookUrl: webhookUrl || '', 
                webhookEnabled, 
            };

            let funnelDataToSave: any;

            if (existingFunnel && existingFunnel.id) {
                funnelDataToSave = {
                    ...baseFunnelData,
                    id: existingFunnel.id,
                    createdAt: existingFunnel.createdAt,
                    visits: existingFunnel.visits || 0,
                    conversionRate: existingFunnel.conversionRate || 0
                };
            } else {
                funnelDataToSave = {
                    ...baseFunnelData,
                    id: generateUUID(),
                    createdAt: new Date().toISOString(),
                    visits: 0,
                    conversionRate: 0
                };
            }

            await saveDoc('funnels', funnelDataToSave);
            setIsSuccess(true);
            setTimeout(() => { if (onSave) onSave(); }, 1500);
        } catch (e: any) {
             console.error("Save Funnel Error:", e);
             showNotification(t('saveFailed', { error: e.message || 'Unknown error' }), 'error');
             setIsSaving(false);
        }
    };
    
    const funnelLeads = useMemo(() => leads.filter(l => l.funnelId === existingFunnel?.id), [leads, existingFunnel]);
    const totalVisits = existingFunnel?.visits || 0;
    const totalLeadsCount = funnelLeads.length;
    const conversionRate = totalVisits > 0 ? ((totalLeadsCount / totalVisits) * 100).toFixed(1) : 0;

    if (isSuccess) {
        return (
            <div className="flex flex-col items-center justify-center h-[600px] animate-fade-in-up bg-white rounded-xl shadow-sm border border-slate-100">
                <div className="relative mb-6">
                    <div className="w-24 h-24 bg-green-50 rounded-full flex items-center justify-center">
                        <CheckCircleIcon className="w-12 h-12 text-green-500" />
                    </div>
                    <div className="absolute inset-0 rounded-full border-4 border-green-100 animate-ping opacity-20"></div>
                </div>
                <h2 className="text-3xl font-bold text-slate-800 mb-2">{t('saveSuccess')}</h2>
                <p className="text-slate-500 mb-8">{t('redirectingToDashboard')}</p>
                <div className="w-64 h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-green-500 rounded-full animate-[loadProgress_1.5s_ease-in-out_forwards]" style={{ width: '0%' }}></div>
                </div>
                <style>{`
                    @keyframes loadProgress {
                        0% { width: 0%; }
                        100% { width: 100%; }
                    }
                `}</style>
            </div>
        );
    }

    return (
        <div className="space-y-6 max-w-5xl mx-auto pb-20">
            {/* Header */}
            <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-slate-100 shadow-sm sticky top-0 z-20">
                <h2 className="text-2xl font-bold text-slate-800">{existingFunnel ? t('editFunnel') : t('createFunnel')}</h2>
                <div className="flex gap-2">
                    <button onClick={onSave} className="px-6 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition">{t('cancel')}</button>
                    <button onClick={handleSave} disabled={isSaving || Object.values(uploadingState).some(s => s)} className="px-8 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition shadow-lg shadow-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                        {isSaving ? <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span> : <CheckCircleIcon className="w-5 h-5" />}
                        {isSaving ? t('saving') : t('save')}
                    </button>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-4 border-b border-slate-200 mb-6 overflow-x-auto">
                <button onClick={() => setActiveTab('editor')} className={`pb-3 px-4 font-bold text-sm transition-colors border-b-2 ${activeTab === 'editor' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                    محرر المسار
                </button>
                <button onClick={() => setActiveTab('settings')} className={`pb-3 px-4 font-bold text-sm transition-colors border-b-2 ${activeTab === 'settings' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                    الإعدادات
                </button>
                {existingFunnel && (
                    <button onClick={() => setActiveTab('analytics')} className={`pb-3 px-4 font-bold text-sm transition-colors border-b-2 ${activeTab === 'analytics' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                        التحليلات
                    </button>
                )}
            </div>

            {activeTab === 'editor' && (
                <div className="space-y-8 animate-fade-in-up">
                    {/* Basic Info */}
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('funnelNameLabel')}</label>
                                <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition" placeholder={t('stepNamePlaceholder')} />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('funnelSlug')}</label>
                                <div className="flex" dir="ltr">
                                    <span className="inline-flex items-center px-4 rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 text-slate-500 text-sm font-mono">.../t/{user?.username}/</span>
                                    <input type="text" value={slug} onChange={handleSlugChange} className="flex-1 min-w-0 block w-full px-4 py-3 rounded-none rounded-r-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none transition font-mono text-sm" placeholder="new-funnel-slug" />
                                </div>
                                <p className="text-xs text-slate-400 mt-2 text-right">{t('funnelSlugHint')}</p>
                            </div>
                        </div>
                    </div>

                    {/* Steps Editor */}
                    <div className="space-y-6">
                        {steps.map((step, index) => (
                            <div key={step.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden group">
                                <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                        <span className="bg-indigo-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs">{index + 1}</span>
                                        {t('stepTitle', { stepIndex: (index + 1).toString() })}
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        {steps.length > 1 && (
                                            <button onClick={() => removeStep(index)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition" title={t('delete')}>
                                                <TrashIcon className="w-5 h-5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                
                                <div className="p-6 space-y-6">
                                    {/* Step Title */}
                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-2">{t('stepNameLabel')}</label>
                                        <input type="text" value={step.title || ''} onChange={e => handleStepChange(index, 'title', e.target.value)} className="w-full p-3 border border-slate-300 rounded-xl" placeholder={t('stepNamePlaceholder')} />
                                    </div>

                                    {/* Video Upload */}
                                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 border-dashed">
                                        <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                                            <VideoCameraIcon className="w-5 h-5 text-indigo-600"/> {t('uploadVideoLabel')}
                                        </label>
                                        <input 
                                            key={fileInputKeys[step.id] || 0}
                                            type="file" 
                                            accept="video/*" 
                                            onChange={e => handleVideoUpload(index, e.target.files?.[0] || null)}
                                            disabled={uploadingState[step.id]}
                                            className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                                        />
                                        {uploadingState[step.id] && (
                                            <div className="mt-2 w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                                <div className="bg-indigo-600 h-full rounded-full animate-pulse" style={{width: `${uploadProgress[step.id] || 0}%`}}></div>
                                            </div>
                                        )}
                                        {step.videoUrl && !uploadingState[step.id] && (
                                            <div className="mt-4">
                                                <VideoPreview url={step.videoUrl} />
                                                <button onClick={() => { handleStepChange(index, 'videoUrl', ''); setFileInputKeys(prev => ({...prev, [step.id]: (prev[step.id] || 0) + 1})); }} className="mt-2 text-red-600 text-sm hover:underline">{t('delete')}</button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Quiz Section */}
                                    <div>
                                        <h4 className="font-bold text-slate-800 mb-4 border-b pb-2 flex items-center justify-between">
                                            <span>{t('quizQuestionsTitle')}</span>
                                            <button onClick={() => addQuestion(index)} className="text-xs bg-indigo-50 text-indigo-600 px-3 py-1.5 rounded-lg hover:bg-indigo-100 font-bold flex items-center gap-1">
                                                <PlusIcon className="w-3 h-3"/> {t('addQuestion')}
                                            </button>
                                        </h4>
                                        
                                        <div className="space-y-4">
                                            {step.questions.map((q, qIndex) => (
                                                <div key={q.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200 relative group/quiz">
                                                    <button onClick={() => removeQuestion(index, qIndex)} className="absolute top-2 left-2 text-slate-400 hover:text-red-500 opacity-0 group-hover/quiz:opacity-100 transition"><TrashIcon className="w-4 h-4"/></button>
                                                    <div className="mb-3">
                                                        <label className="block text-xs font-bold text-slate-500 mb-1">{t('questionLabel', {qIndex: (qIndex+1).toString()})}</label>
                                                        <input type="text" value={q.question} onChange={e => handleQuestionChange(index, qIndex, 'question', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg text-sm" placeholder={t('questionPlaceholder')} />
                                                    </div>
                                                    
                                                    <div className="space-y-2">
                                                        {q.options.map((opt, optIndex) => (
                                                            <div key={optIndex} className="flex items-center gap-2">
                                                                <input 
                                                                    type="radio" 
                                                                    name={`correct_${q.id}`} 
                                                                    checked={q.correctAnswers.includes(opt)} 
                                                                    onChange={() => handleCorrectAnswerChange(index, qIndex, opt)}
                                                                    className="w-4 h-4 text-indigo-600"
                                                                    disabled={!opt}
                                                                    title={t('optionCorrectTooltip')}
                                                                />
                                                                <input type="text" value={opt} onChange={e => handleOptionChange(index, qIndex, optIndex, e.target.value)} className="flex-1 p-2 border border-slate-300 rounded-lg text-sm" placeholder={t('optionPlaceholder', {optIndex: (optIndex+1).toString()})} />
                                                                <button onClick={() => removeOption(index, qIndex, optIndex)} className="text-slate-400 hover:text-red-500"><CloseIcon className="w-4 h-4"/></button>
                                                            </div>
                                                        ))}
                                                        <button onClick={() => addOption(index, qIndex)} className="text-xs text-indigo-600 font-bold hover:underline mt-1 block">+ {t('addOption')}</button>
                                                    </div>
                                                </div>
                                            ))}
                                            {step.questions.length === 0 && <p className="text-sm text-slate-400 italic text-center py-2">لا توجد أسئلة لهذا القسم</p>}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <button onClick={addStep} className="w-full py-4 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 font-bold hover:border-indigo-500 hover:text-indigo-600 hover:bg-indigo-50 transition flex items-center justify-center gap-2">
                        <PlusIcon className="w-5 h-5"/> {t('addStep')}
                    </button>
                </div>
            )}

            {activeTab === 'settings' && (
                <div className="space-y-6 animate-fade-in-up">
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <h3 className="font-bold text-lg mb-4 text-slate-800 border-b pb-2">{t('ctaButtonsTitle')}</h3>
                        {ctaButtons.map((btn, i) => (
                            <div key={i} className="flex flex-col md:flex-row gap-4 mb-4 p-4 bg-slate-50 rounded-lg border border-slate-100 relative group">
                                <button onClick={() => removeCtaButton(i)} className="absolute top-2 left-2 text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition"><TrashIcon className="w-4 h-4"/></button>
                                <div className="flex-1">
                                    <label className="block text-xs font-bold text-slate-500 mb-1">{t('ctaButtonTextLabel')}</label>
                                    <input type="text" value={btn.label} onChange={e => handleCtaChange(i, 'label', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg" placeholder={t('defaultCtaLabel')}/>
                                </div>
                                <div className="flex-1">
                                    <label className="block text-xs font-bold text-slate-500 mb-1">{t('ctaButtonUrlLabel')}</label>
                                    <input type="text" value={btn.url} onChange={e => handleCtaChange(i, 'url', e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg" placeholder="https://..." dir="ltr"/>
                                </div>
                            </div>
                        ))}
                        <button onClick={addCtaButton} className="text-sm font-bold text-indigo-600 hover:underline">+ {t('addCtaButton')}</button>
                    </div>

                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <h3 className="font-bold text-lg mb-4 text-slate-800 border-b pb-2 flex items-center gap-2"><BoltIcon className="w-5 h-5 text-amber-500"/> {t('chatbotSettingsTitle')}</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('chatbotInstructionsLabel')}</label>
                                <textarea value={chatbotInstructions} onChange={e => setChatbotInstructions(e.target.value)} className="w-full p-3 border border-slate-300 rounded-xl h-32" placeholder={t('chatbotPlaceholder')}></textarea>
                                <p className="text-xs text-slate-400 mt-1">{t('instructionsFallbackHint')}</p>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1">{t('apiProvider')}</label>
                                    <select value={botProvider} onChange={e => setBotProvider(e.target.value as any)} className="w-full p-2 border border-slate-300 rounded-lg">
                                        <option value="google">Google Gemini</option>
                                        <option value="openai">OpenAI</option>
                                        <option value="deepsearch">DeepSearch</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1">{t('apiKeyPlaceholder')} (Optional Override)</label>
                                    <input type="password" value={botApiKey} onChange={e => setBotApiKey(e.target.value)} className="w-full p-2 border border-slate-300 rounded-lg" placeholder="sk-..." dir="ltr"/>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <h3 className="font-bold text-lg mb-4 text-slate-800 border-b pb-2">{t('integrationsTitle')}</h3>
                        <div className="flex items-center gap-3 mb-4">
                            <input type="checkbox" checked={webhookEnabled} onChange={e => setWebhookEnabled(e.target.checked)} className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500" />
                            <span className="text-sm font-medium">{t('enableWebhookLabel')}</span>
                        </div>
                        {webhookEnabled && (
                            <div className="space-y-2">
                                <label className="block text-xs font-bold text-slate-500">{t('webhookUrlLabel')}</label>
                                <div className="flex gap-2">
                                    <input type="text" value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)} className="flex-1 p-2 border border-slate-300 rounded-lg font-mono text-sm" placeholder="https://your-server.com/webhook" dir="ltr" />
                                    <button onClick={handleTestWebhook} disabled={isTestingWebhook || !webhookUrl} className="px-4 py-2 bg-slate-800 text-white rounded-lg text-sm font-bold hover:bg-slate-900 disabled:opacity-50">
                                        {isTestingWebhook ? '...' : t('testWebhookButton')}
                                    </button>
                                </div>
                                <p className="text-xs text-slate-400">{t('webhookHint')}</p>
                            </div>
                        )}
                    </div>

                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <h3 className="font-bold text-lg mb-4 text-slate-800 border-b pb-2">{t('funnelIntroPageSettings')}</h3>
                        <label className="flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" checked={showIntroPage} onChange={e => setShowIntroPage(e.target.checked)} className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500" />
                            <div>
                                <span className="block text-sm font-bold text-slate-800">{t('showPersonalPage')}</span>
                                <span className="block text-xs text-slate-500">{t('showPersonalPageHint')}</span>
                            </div>
                        </label>
                    </div>

                    {existingFunnel && (
                        <div className="pt-6 border-t border-slate-200">
                            <button onClick={handleDelete} className="w-full py-3 border border-red-200 bg-red-50 text-red-600 rounded-xl font-bold hover:bg-red-100 transition flex items-center justify-center gap-2">
                                <TrashIcon className="w-5 h-5"/>
                                {t('deleteFunnelConfirm')}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'analytics' && existingFunnel && (
                <div className="space-y-6 animate-fade-in-up">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-center">
                            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">{t('visits')}</p>
                            <p className="text-3xl font-extrabold text-slate-900 mt-2">{totalVisits}</p>
                        </div>
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-center">
                            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">{t('totalLeads')}</p>
                            <p className="text-3xl font-extrabold text-indigo-600 mt-2">{totalLeadsCount}</p>
                        </div>
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-center">
                            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">{t('conversionRate')}</p>
                            <p className="text-3xl font-extrabold text-emerald-500 mt-2">{conversionRate}%</p>
                        </div>
                    </div>
                    
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <h3 className="font-bold text-lg mb-4 text-slate-800 flex items-center gap-2"><ChartBarIcon className="w-5 h-5 text-indigo-500"/> تقرير العملاء</h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-right text-sm">
                                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="p-3">الاسم</th>
                                        <th className="p-3">الهاتف</th>
                                        <th className="p-3">التاريخ</th>
                                        <th className="p-3">الحالة</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {funnelLeads.slice(0, 10).map(lead => (
                                        <tr key={lead.id} className="hover:bg-slate-50">
                                            <td className="p-3 font-medium">{lead.name}</td>
                                            <td className="p-3 font-mono text-slate-500" dir="ltr">{lead.phone}</td>
                                            <td className="p-3 text-slate-500">{new Date(lead.createdAt).toLocaleDateString()}</td>
                                            <td className="p-3">
                                                {lead.progress.completed ? 
                                                    <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full font-bold">مكتمل</span> : 
                                                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded-full font-bold">جاري</span>
                                                }
                                            </td>
                                        </tr>
                                    ))}
                                    {funnelLeads.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-400">لا توجد بيانات بعد</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
