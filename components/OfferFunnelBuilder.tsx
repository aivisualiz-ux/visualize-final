
import React, { useState, useEffect } from 'react';
import { OfferFunnel } from '../types';
import { useAuth, useDb, uploadFile, deleteFileByUrl } from './Auth';
import { useLanguage } from '../i18n/LanguageContext';
import { useNotification } from '../contexts/NotificationContext';
import { useConfirmationModal } from '../contexts/ConfirmationModalContext';
import { TrashIcon, CheckCircleIcon } from './Icons';

interface OfferFunnelBuilderProps {
    existingFunnel: OfferFunnel | null;
    onSave: () => void;
}

// Helper to generate UUID
const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

const generateSlug = (text: string) => {
    text = text.toString().toLowerCase().trim();
    return text
        .replace(/\s+/g, '-') 
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-') 
        .replace(/^-+/, '') 
        .replace(/-+$/, ''); 
};

export const OfferFunnelBuilder: React.FC<OfferFunnelBuilderProps> = ({ existingFunnel, onSave }) => {
    const { user } = useAuth();
    const { offerFunnels, saveDoc } = useDb();
    const { t } = useLanguage();
    const { showNotification } = useNotification();
    const { showConfirmation } = useConfirmationModal();
    
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);
    const [offerImageId, setOfferImageId] = useState('');

    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isSaving, setIsSaving] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    
    useEffect(() => {
        if (existingFunnel) {
            setName(existingFunnel.name);
            setSlug(existingFunnel.slug);
            setIsSlugManuallyEdited(true);
            setOfferImageId(existingFunnel.offerImageId);
        }
    }, [existingFunnel]);

     useEffect(() => {
        if (!isSlugManuallyEdited) {
            setSlug(generateSlug(name));
        }
    }, [name, isSlugManuallyEdited]);

    const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setIsSlugManuallyEdited(true);
        setSlug(generateSlug(e.target.value));
    };

    const handleImageUpload = async (file: File | null) => {
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) { 
            showNotification(t('errorImageSize', { limit: '5' }), 'error');
            return;
        }

        setIsUploading(true);
        setUploadProgress(0);
        
        try {
            if (offerImageId) {
                await deleteFileByUrl(offerImageId).catch(err => console.error("Failed to delete old image", err));
            }
            const newUrl = await uploadFile(file, `offer-images/${user?.id}/`, setUploadProgress, 'images');
            setOfferImageId(newUrl);
            showNotification(t('imageUploadSuccess'), 'success');
        } catch (e: any) {
            showNotification(t('uploadFailed', { error: e.message }), 'error');
        } finally {
            setIsUploading(false);
        }
    };
    
    const handleRemoveImage = async () => {
        if (offerImageId) {
            try {
                await deleteFileByUrl(offerImageId);
                setOfferImageId('');
                showNotification(t('imageRemoveSuccess'), 'success');
            } catch(e: any) {
                showNotification(t('removeFailed', { error: e.message }), 'error');
            }
        }
    }

    const handleSave = async () => {
        if (!name || !slug || !user || !offerImageId) {
            showNotification(t('errorAllFieldsRequired'), 'error');
            return;
        }

        const isSlugInUse = offerFunnels.some(f => 
            f.ownerId === user.id && 
            f.slug === slug && 
            f.id !== existingFunnel?.id
        );

        if (isSlugInUse) {
            showNotification(t('errorSlugExists'), 'error');
            return;
        }
        
        showConfirmation(t('confirmSave'), async () => {
            setIsSaving(true);
            try {
                const funnelData: any = {
                    ownerId: user.id,
                    name,
                    slug,
                    offerImageId,
                    createdAt: existingFunnel ? existingFunnel.createdAt : new Date().toISOString()
                };

                if (existingFunnel && existingFunnel.id) {
                    funnelData.id = existingFunnel.id;
                } else {
                    funnelData.id = generateUUID(); // Generate ID for new records
                }

                await saveDoc('offerFunnels', funnelData);
                
                setIsSuccess(true);
                
                setTimeout(() => {
                    onSave();
                }, 1500);
            } catch (e: any) {
                 showNotification(t('saveFailed', { error: e.message }), 'error');
                 setIsSaving(false);
            }
        });
    };

    const inputClasses = "w-full p-2 border border-gray-300 rounded bg-gray-50 text-black mt-1";
    const labelClasses = "block text-sm font-medium text-black";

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
            </div>
        );
    }

    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold text-black">{existingFunnel ? 'تعديل عرض' : 'إنشاء عرض جديد'}</h2>
            
            <div className="bg-white p-6 rounded-lg border">
                <h3 className="text-xl font-semibold mb-4 text-black">معلومات العرض</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className={labelClasses}>اسم العرض</label>
                        <input type="text" value={name} onChange={e => setName(e.target.value)} className={inputClasses} placeholder="عرض الجمعة البيضاء" />
                    </div>
                     <div>
                        <label className={labelClasses}>{t('funnelSlug')}</label>
                        <div dir="ltr" className="flex items-center mt-1">
                            <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-gray-300 bg-gray-50 text-gray-500 text-sm">.../o/{user?.username}/</span>
                            <input type="text" value={slug} onChange={handleSlugChange} className="flex-1 min-w-0 block w-full px-3 py-2 rounded-none rounded-r-md border-gray-300 bg-gray-50 text-black" />
                        </div>
                    </div>
                </div>
            </div>

             <div className="bg-white p-6 rounded-lg border">
                <h3 className="text-xl font-semibold mb-4 text-black">صورة العرض</h3>
                <div className="space-y-4">
                    <div>
                        <label className={labelClasses}>صورة الفلاير / العرض</label>
                        <input type="file" accept="image/*" onChange={e => handleImageUpload(e.target.files?.[0] || null)} className={`${inputClasses} file:mr-4 file:py-1 file:px-3 file:rounded-full file:border-0`} />
                        {isUploading && <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2"><div className="bg-indigo-600 h-1.5 rounded-full" style={{ width: `${uploadProgress}%` }}></div></div>}
                        {offerImageId && !isUploading && (
                            <div className="mt-2 relative inline-block">
                                <img src={offerImageId} alt="Offer Preview" className="h-64 w-auto border rounded" />
                                <button onClick={handleRemoveImage} className="absolute top-1 right-1 bg-white/70 p-1 rounded-full text-red-600 hover:bg-white"><TrashIcon className="h-4 w-4"/></button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex justify-end">
                <button onClick={handleSave} disabled={isSaving || isUploading} className="px-8 py-3 bg-gray-800 text-white font-bold rounded-lg hover:bg-gray-900 disabled:bg-gray-400">
                    {isSaving ? t('saving') : t('save')}
                </button>
            </div>
        </div>
    );
};
