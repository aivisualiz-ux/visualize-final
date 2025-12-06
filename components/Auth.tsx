
import React, { createContext, useState, useContext, ReactNode, useEffect, useMemo } from 'react';
import { supabase } from '../services/supabaseClient';
import { User, GeneralSettings } from '../types';

// Helper functions kept for compatibility
export function toCamel(o: any): any {
    if (o === null || o === undefined) return o;
    if (Array.isArray(o)) return o.map(toCamel);
    if (typeof o === 'object') {
        const n: any = {};
        Object.keys(o).forEach((k) => {
            const camelK = k.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
            n[camelK] = toCamel(o[k]);
        });
        return n;
    }
    return o;
}

export const uploadFile = async (file: File, path: string, onProgress?: (p: number) => void, bucket = 'images'): Promise<string> => {
    const timestamp = Date.now();
    // Sanitize filename
    const cleanName = file.name.replace(/[^a-zA-Z0-9.]/g, '_');
    const fileName = `${path}${timestamp}_${cleanName}`;
    
    if (onProgress) onProgress(10);
    
    const { error } = await supabase.storage.from(bucket).upload(fileName, file, { 
        cacheControl: '3600', 
        upsert: false 
    });
    
    if (error) throw error;
    if (onProgress) onProgress(100);
    
    const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(fileName);
    return publicUrl;
};

export const deleteFileByUrl = async (url: string) => {
    if (!url) return;
    try {
        const urlObj = new URL(url);
        const pathParts = urlObj.pathname.split('/');
        const bucketIndex = pathParts.findIndex(p => p === 'public');
        if (bucketIndex === -1 || bucketIndex + 2 >= pathParts.length) return;
        const bucket = pathParts[bucketIndex + 1];
        const filePath = pathParts.slice(bucketIndex + 2).join('/');
        await supabase.storage.from(bucket).remove([filePath]);
    } catch (e) { console.error("Error deleting file", e); }
};

interface AuthContextType {
    user: User | null;
    login: (email: string, pass: string) => Promise<{ status: 'SUCCESS' | 'ERROR', message?: string }>;
    logout: () => Promise<void>;
    loading: boolean;
    isAdmin: boolean;
    isSuperAdmin: boolean;
}

// Deprecated DbContext interface to prevent immediate breakages during refactor, 
// but implementation is now mostly handled via React Query hooks in components.
// We keep a lightweight version for global settings that rarely change.
interface DbContextType {
    generalSettings: GeneralSettings;
    saveDoc: (tableName: string, data: any) => Promise<any>;
    deleteDoc: (tableName: string, id: string) => Promise<void>;
    loading: boolean;
    // Legacy mapping for compatibility
    funnels: any[]; salesFunnels: any[]; offerFunnels: any[]; leads: any[]; 
    dashboardStats: any; offerParticipants: any[]; notifications: any[];
    fetchStats: () => void; fetchOfferParticipants: () => void;
    markNotificationsAsRead: (ids: string[]) => Promise<void>;
    updateCurrentUser: (data: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);
const DbContext = createContext<DbContextType | null>(null);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within an AuthProvider');
    return context;
};

export const useDb = () => {
    const context = useContext(DbContext);
    // If context is null (during migration), return mock/empty to prevent crash until full hook replacement
    return context || { 
        loading: false, funnels: [], salesFunnels: [], offerFunnels: [], leads: [], 
        dashboardStats: { totalLeads: 0, totalOrders: 0, totalSalesValue: 0 },
        generalSettings: {}, offerParticipants: [], notifications: [],
        saveDoc: async () => {}, deleteDoc: async () => {}, fetchStats: () => {}, 
        fetchOfferParticipants: () => {}, markNotificationsAsRead: async () => {},
        updateCurrentUser: async () => {}
    };
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true); 
    const [generalSettings, setGeneralSettings] = useState<GeneralSettings>({});

    // 1. Auth Check - Optimized
    useEffect(() => {
        let mounted = true;
        const checkUser = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (session?.user && mounted) {
                    // Fetch profile only
                    const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
                    if (profile) setUser(toCamel(profile));
                }
            } catch (e) { 
                console.error("Auth Check Error", e); 
            } finally {
                if (mounted) setLoading(false);
            }
        };
        checkUser();

        const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (!mounted) return;
            if (session?.user) {
                const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
                if (profile) setUser(toCamel(profile));
            } else {
                setUser(null);
            }
            setLoading(false);
        });
        return () => { mounted = false; authListener.subscription.unsubscribe(); };
    }, []);

    // Fetch General Settings once (Lightweight)
    useEffect(() => {
        const fetchSettings = async () => {
            const { data } = await supabase.from('general_settings').select('*').maybeSingle();
            if (data) setGeneralSettings(toCamel(data));
        };
        fetchSettings();
    }, []);

    const login = async (email: string, pass: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
        if (error) return { status: 'ERROR' as const, message: error.message };
        return { status: 'SUCCESS' as const };
    };

    const logout = async () => {
        await supabase.auth.signOut();
        setUser(null);
    };

    // --- Legacy DB Context Implementation (Wrapper for React Query transition) ---
    // This allows existing components using useDb to function while being migrated
    const saveDoc = async (tableName: string, data: any) => {
        // Simple generic saver. Components should move to useMutation
        const mapping: Record<string, string> = {
            'funnels': 'funnels', 'leads': 'leads', 'orders': 'orders', 
            'salesFunnels': 'sales_funnels', 'offerFunnels': 'offer_funnels',
            'generalSettings': 'general_settings', 'adAccounts': 'ad_accounts',
            'monitoredPosts': 'monitored_posts', 'pageCustomizationSettings': 'page_customization_settings',
            'notifications': 'notifications'
        };
        const table = mapping[tableName] || tableName;
        
        // Remove ID if empty to allow auto-gen
        const payload = { ...data };
        if (!payload.id) delete payload.id;
        
        // Convert to snake_case manually or via helper if needed (assuming DB uses snake_case)
        const snakePayload: any = {};
        Object.keys(payload).forEach(key => {
            const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
            snakePayload[snakeKey] = payload[key];
        });

        const { data: res, error } = await supabase.from(table).upsert(snakePayload).select().single();
        if (error) throw error;
        return toCamel(res);
    };

    const deleteDoc = async (tableName: string, id: string) => {
        // This acts as a pass-through. 
        // Note: This won't automatically update the query cache in legacy components
        // Migrated components use `useDeleteDoc` hook.
        const mapping: Record<string, string> = {
            'funnels': 'funnels', 'salesFunnels': 'sales_funnels', 'offerFunnels': 'offer_funnels', 'adAccounts': 'ad_accounts'
        };
        const table = mapping[tableName] || tableName;
        await supabase.from(table).delete().eq('id', id);
    };

    const markNotificationsAsRead = async (ids: string[]) => {
        if(ids.length === 0) return;
        await supabase.from('notifications').update({ is_read: true }).in('id', ids);
    };

    const updateCurrentUser = async (data: Partial<User>) => {
        if(!user) return;
        await saveDoc('users', { ...data, id: user.id });
        setUser(prev => prev ? ({...prev, ...data}) : null);
    };

    const authContextValue = useMemo(() => ({
        user, login, logout, loading,
        isAdmin: user?.role === 'SUPER_ADMIN' || user?.role === 'PREMIUM_ADMIN',
        isSuperAdmin: user?.role === 'SUPER_ADMIN'
    }), [user, loading]);

    // Lightweight mock DB context to satisfy TS until full migration
    const dbContextValue = useMemo(() => ({
        generalSettings, saveDoc, deleteDoc, loading: false,
        funnels: [], salesFunnels: [], offerFunnels: [], leads: [], 
        dashboardStats: { totalLeads: 0, totalOrders: 0, totalSalesValue: 0 },
        offerParticipants: [], notifications: [],
        fetchStats: () => {}, fetchOfferParticipants: () => {}, markNotificationsAsRead,
        updateCurrentUser
    }), [generalSettings]);

    return (
        <AuthContext.Provider value={authContextValue}>
            <DbContext.Provider value={dbContextValue}>
                {children}
            </DbContext.Provider>
        </AuthContext.Provider>
    );
};
