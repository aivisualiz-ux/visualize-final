
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../services/supabaseClient';
import { useAuth, toCamel } from '../components/Auth';
import { 
    Funnel, Lead, SalesFunnel, OfferFunnel, DashboardStats, OfferParticipant,
    BotSettings, LoginPageSettings, IntegrationSettings, MonitoredPost, AdAccount, 
    PageCustomizationSettings, HomePageSettings, HomePageBotSettings, Order
} from '../types';

// Helper to convert array to camelCase
const mapToCamel = (data: any[]) => data?.map(toCamel) || [];

// --- Hooks ---

export const useFunnels = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['funnels', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const query = supabase.from('funnels').select('*').order('created_at', { ascending: false });
            if (user.role !== 'SUPER_ADMIN') query.eq('owner_id', user.id);
            const { data, error } = await query;
            if (error) throw error;
            return mapToCamel(data) as Funnel[];
        },
        enabled: !!user,
    });
};

export const useSalesFunnels = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['salesFunnels', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const query = supabase.from('sales_funnels').select('*').order('created_at', { ascending: false });
            if (user.role !== 'SUPER_ADMIN') query.eq('owner_id', user.id);
            const { data, error } = await query;
            if (error) throw error;
            return mapToCamel(data) as SalesFunnel[];
        },
        enabled: !!user,
    });
};

export const useOfferFunnels = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['offerFunnels', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const query = supabase.from('offer_funnels').select('*').order('created_at', { ascending: false });
            if (user.role !== 'SUPER_ADMIN') query.eq('owner_id', user.id);
            const { data, error } = await query;
            if (error) throw error;
            return mapToCamel(data) as OfferFunnel[];
        },
        enabled: !!user,
    });
};

export const useLeads = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['leads', user?.id],
        queryFn: async () => {
            if (!user) return [];
            let query = supabase.from('leads').select('*').order('created_at', { ascending: false });
            
            if (user.role !== 'SUPER_ADMIN') {
                // Determine user's funnels first to filter leads
                const { data: funnels } = await supabase.from('funnels').select('id').eq('owner_id', user.id);
                const funnelIds = funnels?.map(f => f.id) || [];
                
                if (funnelIds.length === 0) return []; // No funnels means no leads
                query = query.in('funnel_id', funnelIds);
            }
            
            const { data, error } = await query;
            if (error) throw error;
            return mapToCamel(data) as Lead[];
        },
        enabled: !!user,
    });
};

export const useOrders = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['orders', user?.id],
        queryFn: async () => {
            if (!user) return [];
            // Fetch orders with sales funnel info
            let query = supabase.from('orders')
                .select('*, sales_funnels(name, product_name)')
                .order('created_at', { ascending: false });

            if (user.role !== 'SUPER_ADMIN') {
                query = query.eq('owner_id', user.id);
            }

            const { data, error } = await query;
            if (error) throw error;
            return mapToCamel(data) as Order[];
        },
        enabled: !!user,
    });
};

export const useDashboardStats = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['dashboardStats', user?.id],
        queryFn: async () => {
            if (!user) return { totalLeads: 0, totalOrders: 0, totalSalesValue: 0, totalOfferParticipants: 0 };
            
            // 1. Leads Count (Potential Customers)
            let leadsQuery = supabase.from('leads').select('*', { count: 'exact', head: true });
            if (user.role !== 'SUPER_ADMIN') {
                 const { data: funnels } = await supabase.from('funnels').select('id').eq('owner_id', user.id);
                 const funnelIds = funnels?.map(f => f.id) || [];
                 if (funnelIds.length > 0) {
                     leadsQuery = leadsQuery.in('funnel_id', funnelIds);
                 } else {
                     leadsQuery = null as any; 
                 }
            }

            // 2. Orders Count (Sales)
            let ordersQuery = supabase.from('orders').select('*', { count: 'exact', head: true });
            if (user.role !== 'SUPER_ADMIN') {
                ordersQuery = ordersQuery.eq('owner_id', user.id);
            }

            // 3. Sales Value
            let salesValueQuery = supabase.from('orders').select('total_price');
            if (user.role !== 'SUPER_ADMIN') {
                salesValueQuery = salesValueQuery.eq('owner_id', user.id);
            }

            // 4. Offer Participants
            let participantsQuery = supabase.from('offer_participants').select('*', { count: 'exact', head: true });
            if (user.role !== 'SUPER_ADMIN') {
                participantsQuery = participantsQuery.eq('owner_id', user.id);
            }

            const [leadsRes, ordersRes, salesValueRes, participantsRes] = await Promise.all([
                leadsQuery ? leadsQuery : Promise.resolve({ count: 0 }),
                ordersQuery,
                salesValueQuery,
                participantsQuery
            ]);

            const totalSales = (salesValueRes.data || []).reduce((acc, curr) => acc + (curr.total_price || 0), 0);

            return {
                totalLeads: leadsRes.count || 0,
                totalOrders: ordersRes.count || 0,
                totalSalesValue: totalSales,
                totalOfferParticipants: participantsRes.count || 0
            } as DashboardStats;
        },
        enabled: !!user,
        staleTime: 1000 * 60 * 2, // 2 minutes
    });
};

export const useOfferParticipants = (limit = 100) => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['offerParticipants', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const query = supabase.from('offer_participants')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(limit);
            if (user.role !== 'SUPER_ADMIN') query.eq('owner_id', user.id);
            const { data, error } = await query;
            if (error) throw error;
            return mapToCamel(data) as OfferParticipant[];
        },
        enabled: !!user,
    });
};

export const useNotifications = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['notifications', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const { data, error } = await supabase.from('notifications')
                .select('*')
                .eq('owner_id', user.id)
                .order('created_at', { ascending: false })
                .limit(20);
            if (error) throw error;
            return mapToCamel(data);
        },
        enabled: !!user,
        refetchInterval: 15000, // Frequent refresh for notifications
    });
};

export const useBotSettings = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['botSettings', user?.id],
        queryFn: async () => {
            if (!user) return { provider: 'none', ownerId: user?.id || '' } as BotSettings;
            const { data } = await supabase.from('bot_settings').select('*').eq('owner_id', user.id).maybeSingle();
            return (data ? toCamel(data) : { provider: 'none', ownerId: user.id }) as BotSettings;
        },
        enabled: !!user,
    });
};

export const useLoginPageSettings = () => {
    return useQuery({
        queryKey: ['loginPageSettings'],
        queryFn: async () => {
            const { data } = await supabase.from('login_page_settings').select('*').maybeSingle();
            return (data ? toCamel(data) : {}) as LoginPageSettings;
        }
    });
};

export const useIntegrationSettings = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['integrationSettings', user?.id],
        queryFn: async () => {
            if (!user) return {};
            const { data } = await supabase.from('integration_settings').select('*').eq('owner_id', user.id).maybeSingle();
            return (data ? toCamel(data) : { facebook: { connected: false, availablePages: [], selectedPages: [] } }) as IntegrationSettings;
        },
        enabled: !!user,
    });
};

export const useMonitoredPosts = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['monitoredPosts', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const { data } = await supabase.from('monitored_posts').select('*');
            return mapToCamel(data || []) as MonitoredPost[];
        },
        enabled: !!user
    });
};

export const useAdAccounts = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['adAccounts', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const { data } = await supabase.from('ad_accounts').select('*').eq('owner_id', user.id);
            return mapToCamel(data || []) as AdAccount[];
        },
        enabled: !!user
    });
};

export const usePageCustomizationSettings = () => {
    const { user } = useAuth();
    return useQuery({
        queryKey: ['pageCustomizationSettings', user?.id],
        queryFn: async () => {
            if (!user) return [];
            const { data } = await supabase.from('page_customization_settings').select('*');
            return mapToCamel(data || []) as PageCustomizationSettings[];
        },
        enabled: !!user
    });
};

export const useHomePageSettings = () => {
    return useQuery({
        queryKey: ['homePageSettings'],
        queryFn: async () => {
            const { data } = await supabase.from('home_page_settings').select('*').maybeSingle();
            return (data ? toCamel(data) : {}) as HomePageSettings;
        }
    });
};

export const useHomePageBotSettings = () => {
    return useQuery({
        queryKey: ['homePageBotSettings'],
        queryFn: async () => {
            const { data } = await supabase.from('home_page_bot_settings').select('*').maybeSingle();
            return (data ? toCamel(data) : { isEnabled: false }) as HomePageBotSettings;
        }
    });
};

// --- Mutations ---

export const useDeleteDoc = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ collection, id }: { collection: string, id: string }) => {
            const tableMap: Record<string, string> = {
                'funnels': 'funnels',
                'salesFunnels': 'sales_funnels',
                'offerFunnels': 'offer_funnels',
                'adAccounts': 'ad_accounts',
                'monitoredPosts': 'monitored_posts',
                'orders': 'orders'
            };
            const table = tableMap[collection] || collection;
            const { error } = await supabase.from(table).delete().eq('id', id);
            if (error) throw error;
            return { collection, id };
        },
        onSuccess: (data) => {
            const queryMap: Record<string, string> = {
                'funnels': 'funnels',
                'salesFunnels': 'salesFunnels',
                'offerFunnels': 'offerFunnels',
                'adAccounts': 'adAccounts',
                'monitoredPosts': 'monitoredPosts',
                'orders': 'orders'
            };
            const key = queryMap[data.collection] || data.collection;
            queryClient.invalidateQueries({ queryKey: [key] });
            queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
        }
    });
};

export const useUpdateOrder = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, updates }: { id: string; updates: Partial<Order> }) => {
            // Convert to snake_case for DB
            const snakeUpdates: any = {};
            Object.keys(updates).forEach(key => {
                const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
                snakeUpdates[snakeKey] = (updates as any)[key];
            });

            const { error } = await supabase.from('orders').update(snakeUpdates).eq('id', id);
            if (error) throw error;
            return { id, updates };
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
        }
    });
};
