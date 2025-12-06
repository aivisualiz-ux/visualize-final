
import React, { useState, useMemo, Suspense } from 'react';
import { useAuth, useDb } from './Auth'; 
import { useFunnels, useSalesFunnels, useOfferFunnels, useDashboardStats, useOfferParticipants, useNotifications, useDeleteDoc } from '../hooks/useSupabase';
import { useLanguage } from '../i18n/LanguageContext';
import { useConfirmationModal } from '../contexts/ConfirmationModalContext';
import { useNotification } from '../contexts/NotificationContext';
import { DashboardView, Funnel, SalesFunnel } from '../types';
import { 
    DashboardIcon, UsersIcon, HomeIcon, SettingsIcon, LinkIcon, ShoppingCartIcon, 
    GiftIcon, UsersGroupIcon, ChartBarIcon, MessageBotIcon, SmartReplyIcon, 
    VideoCameraIcon, PlusIcon, CopyIcon, TrashIcon, ExcelIcon, BellIcon, CloseIcon, EyeIcon,
    SmartFunnelLogo, SparklesIcon, LeadsIcon
} from './Icons';

// Lazy Load Heavy Components
const FunnelBuilder = React.lazy(() => import('./FunnelBuilder').then(module => ({ default: module.FunnelBuilder })));
const OfferFunnelBuilder = React.lazy(() => import('./OfferFunnelBuilder').then(module => ({ default: module.OfferFunnelBuilder })));
const SalesFunnelBuilder = React.lazy(() => import('./SalesFunnelBuilder').then(module => ({ default: module.SalesFunnelBuilder })));
const LeadManagement = React.lazy(() => import('./LeadManagement')); // This now handles Orders primarily
const CustomerJourney = React.lazy(() => import('./CustomerJourney'));
const AdAccountManagement = React.lazy(() => import('./AdAccountManagement'));
const SmartReplyManagement = React.lazy(() => import('./SmartReplyManagement'));
const PageDesigner = React.lazy(() => import('./PageDesigner'));
const PersonalPageEditor = React.lazy(() => import('./PersonalPageEditor'));
const IntroVideo = React.lazy(() => import('./IntroVideo'));
const Settings = React.lazy(() => import('./Settings'));
const HomePageEditor = React.lazy(() => import('./HomePageEditor'));
const BulkMessaging = React.lazy(() => import('./BulkMessaging'));

// --- Professional Dashboard Components ---

const StatCard: React.FC<{ 
    title: string; 
    value: string | number; 
    icon: any; 
    color: string; 
    subText?: string;
    onClick?: () => void;
}> = ({ title, value, icon: Icon, color, subText, onClick }) => (
    <div 
        onClick={onClick}
        className={`bg-white p-6 rounded-[20px] shadow-sm border border-slate-100 hover:shadow-md transition-all group relative overflow-hidden ${onClick ? 'cursor-pointer hover:border-indigo-100 transform hover:-translate-y-1' : ''}`}
    >
        <div className={`absolute top-0 right-0 w-24 h-24 bg-${color}-50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110`}></div>
        <div className="relative z-10 flex justify-between items-start">
            <div>
                <p className="text-slate-500 text-sm font-semibold mb-2">{title}</p>
                <h3 className="text-3xl font-extrabold text-slate-800">{value}</h3>
                {subText && <p className="text-xs text-slate-400 mt-2 font-medium">{subText}</p>}
            </div>
            <div className={`p-3 rounded-xl bg-${color}-100 text-${color}-600 shadow-sm`}>
                <Icon className="w-6 h-6" />
            </div>
        </div>
    </div>
);

const QuickAction: React.FC<{ title: string; icon: any; color: string; onClick: () => void }> = ({ title, icon: Icon, color, onClick }) => (
    <button 
        onClick={onClick}
        className="flex flex-col items-center justify-center p-6 bg-white border border-slate-100 rounded-[20px] shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 group w-full"
    >
        <div className={`w-14 h-14 rounded-full bg-${color}-50 text-${color}-600 flex items-center justify-center mb-3 group-hover:bg-${color}-100 transition-colors`}>
            <Icon className="w-7 h-7" />
        </div>
        <span className="font-bold text-slate-700 text-sm">{title}</span>
    </button>
);

const ComponentLoader = () => (
    <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
    </div>
);

// --- Main Dashboard Component ---

export const Dashboard: React.FC = () => {
    const { user, isSuperAdmin, logout } = useAuth();
    const { markNotificationsAsRead } = useDb(); 
    const { t, dir } = useLanguage();
    const { showNotification } = useNotification();
    const { showConfirmation } = useConfirmationModal();
    const deleteMutation = useDeleteDoc();
    
    // React Query Hooks
    const { data: dashboardStats = { totalLeads: 0, totalOrders: 0, totalSalesValue: 0, totalOfferParticipants: 0 } } = useDashboardStats();
    const { data: myFunnels = [] } = useFunnels();
    const { data: mySalesFunnels = [] } = useSalesFunnels();
    const { data: myOfferFunnels = [] } = useOfferFunnels();
    const { data: notifications = [] } = useNotifications();
    const { data: offerParticipants = [] } = useOfferParticipants();

    const [currentView, setCurrentView] = useState<DashboardView>('DASHBOARD');
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    
    const [editingOfferFunnel, setEditingOfferFunnel] = useState<any>(null);
    const [editingFunnel, setEditingFunnel] = useState<Funnel | null>(null);
    const [editingSalesFunnel, setEditingSalesFunnel] = useState<SalesFunnel | null>(null);

    const unreadNotifications = useMemo(() => notifications.filter(n => !n.isRead), [notifications]);

    // Calculate aggregated visits for display if needed
    // const salesVisits = useMemo(() => mySalesFunnels.reduce((sum, f) => sum + (f.visits || 0), 0), [mySalesFunnels]);
    // const offerVisits = useMemo(() => myOfferFunnels.reduce((sum, f) => sum + (f.visits || 0), 0), [myOfferFunnels]);

    const handleNotificationsClick = () => {
        setIsNotificationOpen(!isNotificationOpen);
        if (!isNotificationOpen && unreadNotifications.length > 0) {
            setTimeout(() => markNotificationsAsRead(unreadNotifications.map(n => n.id)), 2000);
        }
    };

    const handleDelete = async (collection: string, id: string) => {
        let message = t('deleteConfirm');
        if (['funnels', 'salesFunnels', 'offerFunnels'].includes(collection)) {
            message = t('deleteFunnelConfirm');
        }
        
        showConfirmation(message, async () => {
            try { 
                await deleteMutation.mutateAsync({ collection, id }); 
                showNotification(t('removeSuccess'), 'success'); 
            } 
            catch { showNotification(t('removeFailed'), 'error'); }
        });
    }

    const copyLink = (path: string) => {
        const fullPath = `${window.location.origin}${path}`; // Removed /# prefix
        navigator.clipboard.writeText(fullPath);
        showNotification(t('linkCopied'), 'success');
    }

    const menuItems = [
        { id: 'DASHBOARD', label: t('dashboard'), icon: DashboardIcon },
        ...(isSuperAdmin ? [
            { id: 'USERS', label: t('users'), icon: UsersIcon },
            { id: 'HOME_SETTINGS', label: 'إدارة الموقع', icon: HomeIcon },
        ] : []),
        { section: 'الأدوات الأساسية' },
        { id: 'FUNNELS', label: t('funnels'), icon: LinkIcon },
        { id: 'SALES_FUNNELS', label: t('salesFunnels'), icon: ShoppingCartIcon },
        { id: 'OFFER_FUNNELS', label: 'العروض والمسابقات', icon: GiftIcon },
        { section: 'إدارة العملاء' },
        { id: 'LEADS', label: 'الطلبات', icon: ShoppingCartIcon }, 
        { id: 'OFFER_PARTICIPANTS', label: 'المشتركين بالعروض', icon: UsersIcon },
        { id: 'CUSTOMER_JOURNEY', label: t('customerJourney'), icon: ChartBarIcon },
        { section: 'أدوات التسويق' },
        { id: 'BULK_MESSAGING', label: t('bulkMessaging'), icon: MessageBotIcon },
        { id: 'SMART_REPLY', label: t('smartReply'), icon: SmartReplyIcon },
        { id: 'AD_ACCOUNTS', label: t('adAccounts'), icon: ChartBarIcon },
        { section: 'التخصيص' },
        { id: 'PAGE_DESIGN', label: t('pageDesign'), icon: SparklesIcon },
        { id: 'PERSONAL_PAGE', label: t('personalPage'), icon: UsersGroupIcon },
        { id: 'INTRO_VIDEO', label: t('introVideo'), icon: VideoCameraIcon },
        { id: 'SETTINGS', label: t('settings'), icon: SettingsIcon },
    ];

    const renderContent = () => {
        return (
            <Suspense fallback={<ComponentLoader />}>
                {(() => {
                    if (currentView === 'DASHBOARD') {
                        return (
                            <div className="space-y-10 animate-fade-in-up pb-12">
                                <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-8 text-white shadow-xl flex justify-between items-center">
                                    <div>
                                        <h1 className="text-3xl font-bold mb-2">مرحباً بك، {user?.username} 👋</h1>
                                        <p className="text-slate-300 opacity-90">إليك نظرة عامة على أداء أعمالك اليوم.</p>
                                    </div>
                                    <div className="hidden md:block opacity-20">
                                        <SmartFunnelLogo className="w-24 h-24 text-white" />
                                    </div>
                                </div>

                                {/* Stats Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    <StatCard 
                                        title="عدد العملاء المحتملين" 
                                        value={dashboardStats.totalLeads} 
                                        icon={LeadsIcon} 
                                        color="indigo" 
                                        subText="المشتركين في مسارات التدريب"
                                        onClick={() => setCurrentView('CUSTOMER_JOURNEY')}
                                    />
                                    <StatCard 
                                        title="المشتركين في العروض" 
                                        value={dashboardStats.totalOfferParticipants} 
                                        icon={GiftIcon} 
                                        color="purple" 
                                        subText="المشتركين في المسابقات والعروض"
                                        onClick={() => setCurrentView('OFFER_PARTICIPANTS')}
                                    />
                                    <StatCard 
                                        title="عدد طلبات المبيعات" 
                                        value={dashboardStats.totalOrders} 
                                        icon={ShoppingCartIcon} 
                                        color="green" 
                                        subText="طلبات المنتجات (فنل المبيعات)"
                                        onClick={() => setCurrentView('LEADS')} 
                                    />
                                    <StatCard 
                                        title={t('totalSales')} 
                                        value={`${dashboardStats.totalSalesValue.toLocaleString()}`} 
                                        icon={ChartBarIcon} 
                                        color="amber" 
                                        subText={t('currency')}
                                    />
                                </div>

                                {/* Quick Actions */}
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                                        <span className="w-1.5 h-6 bg-indigo-600 rounded-full"></span>
                                        إجراءات سريعة
                                    </h2>
                                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                        <QuickAction title="إنشاء مسار جديد" icon={PlusIcon} color="indigo" onClick={() => { setEditingFunnel(null); setCurrentView('FUNNEL_BUILDER'); }} />
                                        <QuickAction title="إنشاء عرض جديد" icon={GiftIcon} color="purple" onClick={() => { setEditingOfferFunnel(null); setCurrentView('OFFER_FUNNEL_BUILDER'); }} />
                                        <QuickAction title="إنشاء مسار بيع" icon={ShoppingCartIcon} color="emerald" onClick={() => { setEditingSalesFunnel(null); setCurrentView('SALES_FUNNEL_BUILDER'); }} />
                                        <QuickAction title="رسائل جماعية" icon={MessageBotIcon} color="green" onClick={() => setCurrentView('BULK_MESSAGING')} />
                                        <QuickAction title="الطلبات" icon={ShoppingCartIcon} color="blue" onClick={() => setCurrentView('LEADS')} />
                                    </div>
                                </div>
                            </div>
                        );
                    }

                    if (currentView === 'FUNNELS') {
                        return (
                            <div className="space-y-6 animate-fade-in-up">
                                <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                                    <h2 className="text-2xl font-bold text-slate-900">{t('funnels')}</h2>
                                    <button onClick={() => { setEditingFunnel(null); setCurrentView('FUNNEL_BUILDER'); }} className="btn-primary px-6 py-3 rounded-xl flex items-center gap-2 shadow-lg">
                                        <PlusIcon className="w-5 h-5"/> {t('createFunnel')}
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                    {myFunnels.map(f => (
                                        <div key={f.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg transition-all group">
                                            <h3 className="font-bold text-lg mb-2 truncate">{f.name}</h3>
                                            <div className="text-sm text-slate-500 mb-4">{f.visits || 0} زيارة</div>
                                            <div className="flex gap-2 pt-4 border-t border-slate-50">
                                                <button onClick={() => { setEditingFunnel(f); setCurrentView('FUNNEL_BUILDER'); }} className="flex-1 py-2 bg-slate-50 text-slate-700 rounded-lg hover:bg-slate-100 font-bold text-sm transition">{t('edit')}</button>
                                                {/* Corrected Link Format for Training Funnel */}
                                                <button onClick={() => copyLink(`/t/${user?.username}/${f.slug}`)} className="p-2 text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition"><CopyIcon className="w-5 h-5"/></button>
                                                <button onClick={() => handleDelete('funnels', f.id)} className="p-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition"><TrashIcon className="w-5 h-5"/></button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    }

                    if (currentView === 'FUNNEL_BUILDER') return <FunnelBuilder existingFunnel={editingFunnel} onSave={() => setCurrentView('FUNNELS')} />;
                    
                    if (currentView === 'OFFER_FUNNELS') {
                         return (
                            <div className="space-y-6 animate-fade-in-up">
                                <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                                    <h2 className="text-2xl font-bold text-slate-900">العروض والمسابقات</h2>
                                    <button onClick={() => { setEditingOfferFunnel(null); setCurrentView('OFFER_FUNNEL_BUILDER'); }} className="bg-purple-600 text-white px-6 py-3 rounded-xl flex items-center gap-2 shadow-lg hover:bg-purple-700 transition font-bold">
                                        <PlusIcon className="w-5 h-5"/> إنشاء عرض جديد
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {myOfferFunnels.map(f => (
                                        <div key={f.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all group">
                                            <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center mb-4">
                                                <GiftIcon className="w-6 h-6"/>
                                            </div>
                                            <h3 className="font-bold text-lg mb-4 truncate">{f.name}</h3>
                                            <div className="text-sm text-slate-500 mb-2">{f.visits || 0} زيارة</div>
                                            <div className="flex gap-2">
                                                <button onClick={() => { setEditingOfferFunnel(f); setCurrentView('OFFER_FUNNEL_BUILDER'); }} className="flex-1 py-2 bg-slate-50 text-slate-700 rounded-lg hover:bg-slate-100 font-bold text-sm">{t('edit')}</button>
                                                {/* Corrected Link Format for Offers */}
                                                <button onClick={() => copyLink(`/o/${user?.username}/${f.slug}`)} className="p-2 text-purple-600 bg-purple-50 rounded-lg hover:bg-purple-100"><CopyIcon className="w-5 h-5"/></button>
                                                <button onClick={() => handleDelete('offerFunnels', f.id)} className="p-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100"><TrashIcon className="w-5 h-5"/></button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    }

                    if (currentView === 'OFFER_FUNNEL_BUILDER') return <OfferFunnelBuilder existingFunnel={editingOfferFunnel} onSave={() => setCurrentView('OFFER_FUNNELS')} />;
                    
                    if (currentView === 'SALES_FUNNELS') {
                        return (
                            <div className="space-y-6 animate-fade-in-up">
                                <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                                    <h2 className="text-2xl font-bold text-slate-900">{t('salesFunnels')}</h2>
                                    <button onClick={() => { setEditingSalesFunnel(null); setCurrentView('SALES_FUNNEL_BUILDER'); }} className="bg-emerald-600 text-white px-6 py-3 rounded-xl flex items-center gap-2 shadow-lg hover:bg-emerald-700 transition font-bold">
                                        <PlusIcon className="w-5 h-5"/> {t('createSalesFunnel')}
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {mySalesFunnels.map(f => (
                                        <div key={f.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg transition-all group">
                                            <div className="flex items-center gap-4 mb-4">
                                                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                                                    <ShoppingCartIcon className="w-6 h-6"/>
                                                </div>
                                                <div className="overflow-hidden">
                                                    <h3 className="font-bold text-lg truncate">{f.name}</h3>
                                                    <p className="text-sm text-slate-500 truncate">{f.productName}</p>
                                                    <div className="text-xs text-slate-400 mt-1">{f.visits || 0} زيارة</div>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <button onClick={() => { setEditingSalesFunnel(f); setCurrentView('SALES_FUNNEL_BUILDER'); }} className="flex-1 py-2 bg-slate-50 text-slate-700 rounded-lg hover:bg-slate-100 font-bold text-sm">{t('edit')}</button>
                                                {/* Corrected Link Format for Sales */}
                                                <button onClick={() => copyLink(`/s/${user?.username}/${f.slug}`)} className="p-2 text-emerald-600 bg-emerald-50 rounded-lg hover:bg-emerald-100"><CopyIcon className="w-5 h-5"/></button>
                                                <button onClick={() => handleDelete('salesFunnels', f.id)} className="p-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100"><TrashIcon className="w-5 h-5"/></button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    }

                    if (currentView === 'SALES_FUNNEL_BUILDER') return <SalesFunnelBuilder existingFunnel={editingSalesFunnel} onSave={() => setCurrentView('SALES_FUNNELS')} />;

                    if (currentView === 'OFFER_PARTICIPANTS') return <OfferParticipantsList offerFunnels={myOfferFunnels} participants={offerParticipants} />;
                    if (currentView === 'LEADS') return <LeadManagement />;
                    if (currentView === 'CUSTOMER_JOURNEY') return <CustomerJourney />;
                    if (currentView === 'BULK_MESSAGING') return <BulkMessaging />;
                    if (currentView === 'SMART_REPLY') return <SmartReplyManagement />;
                    if (currentView === 'AD_ACCOUNTS') return <AdAccountManagement />;
                    if (currentView === 'PAGE_DESIGN') return <PageDesigner />;
                    if (currentView === 'PERSONAL_PAGE') return <PersonalPageEditor />;
                    if (currentView === 'INTRO_VIDEO') return <IntroVideo />;
                    if (currentView === 'SETTINGS') return <Settings />;
                    if (currentView === 'HOME_SETTINGS') return <HomePageEditor />;
                    
                    return null;
                })()}
            </Suspense>
        );
    };

    // Helper for Offer Participants
    const OfferParticipantsList: React.FC<{ offerFunnels: any[], participants: any[] }> = ({ offerFunnels, participants }) => {
        const getFunnelName = (id: string) => offerFunnels.find(f => f.id === id)?.name || 'Unknown';

        return (
            <div className="space-y-6 animate-fade-in-up">
                <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h2 className="text-2xl font-bold text-slate-900">المشاركين في العروض</h2>
                    <button onClick={() => {
                         if (window.XLSX) {
                            const data = participants.map(p => ({
                                'الاسم': p.participantName, 'رقم العضوية': p.membershipNumber, 'العرض': getFunnelName(p.offerFunnelId),
                                'التاريخ': new Date(p.createdAt).toLocaleDateString()
                            }));
                            const ws = window.XLSX.utils.json_to_sheet(data); const wb = window.XLSX.utils.book_new();
                            window.XLSX.utils.book_append_sheet(wb, ws, "Participants"); window.XLSX.writeFile(wb, "participants.xlsx");
                         }
                    }} className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-xl hover:bg-emerald-700 shadow-lg font-bold text-sm">
                        <ExcelIcon className="w-5 h-5" /> تصدير Excel
                    </button>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                    <table className="w-full text-right">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                            <tr><th className="p-5">الاسم</th><th className="p-5">العضوية</th><th className="p-5">العرض</th><th className="p-5">الإثبات</th><th className="p-5">التاريخ</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {participants.map(p => (
                                <tr key={p.id} className="hover:bg-slate-50">
                                    <td className="p-5 font-bold">{p.participantName}</td>
                                    <td className="p-5 font-mono text-slate-600">{p.membershipNumber}</td>
                                    <td className="p-5">{getFunnelName(p.offerFunnelId)}</td>
                                    <td className="p-5">{p.receiptImageId ? <a href={p.receiptImageId} target="_blank" className="text-indigo-600 hover:underline flex items-center gap-1"><EyeIcon className="w-4 h-4"/> عرض</a> : <span className="text-slate-400">لا يوجد</span>}</td>
                                    <td className="p-5 text-slate-500 text-sm">{new Date(p.createdAt).toLocaleDateString()}</td>
                                </tr>
                            ))}
                            {participants.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-slate-400">لا يوجد مشاركين حتى الآن</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>
        )
    };

    return (
        <div className="flex h-screen bg-[#f8fafc] text-slate-900 font-sans overflow-hidden" dir={dir}>
            <aside className={`fixed inset-y-0 z-40 w-72 bg-white border-r border-slate-100 shadow-2xl transform transition-transform duration-300 ease-in-out lg:static lg:transform-none flex flex-col ${isSidebarOpen ? 'translate-x-0' : (dir === 'rtl' ? 'translate-x-full' : '-translate-x-full')}`}>
                {/* Logo */}
                <div className="h-20 flex items-center justify-center border-b border-slate-100 bg-white">
                    <div className="flex items-center gap-3">
                        <div className="bg-indigo-600 p-2 rounded-xl shadow-lg shadow-indigo-200">
                            <SmartFunnelLogo className="w-8 h-8 text-white" />
                        </div>
                        <span className="text-xl font-black bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-600">Smart AI</span>
                    </div>
                    <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden absolute top-6 rtl:left-6 ltr:right-6 text-slate-400 hover:text-slate-600">
                        <CloseIcon className="w-6 h-6" />
                    </button>
                </div>

                {/* Navigation */}
                <nav className="flex-1 overflow-y-auto p-4 space-y-1 custom-scrollbar">
                    {menuItems.map((item, index) => (
                        item.section ? (
                            <div key={index} className="pt-4 pb-2 px-4 text-xs font-bold text-slate-400 uppercase tracking-wider">
                                {item.section}
                            </div>
                        ) : (
                            <button
                                key={item.id}
                                onClick={() => { setCurrentView(item.id as DashboardView); setIsSidebarOpen(false); }}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200 group ${
                                    currentView === item.id 
                                        ? 'bg-indigo-50 text-indigo-700 shadow-sm border border-indigo-100' 
                                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                            >
                                <item.icon className={`w-5 h-5 transition-colors ${currentView === item.id ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'}`} />
                                {item.label}
                            </button>
                        )
                    ))}
                </nav>

                {/* User Profile / Logout */}
                <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                    <div className="flex items-center gap-3 mb-3 px-2">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold shadow-md">
                            {user?.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-sm font-bold text-slate-900 truncate">{user?.username}</p>
                            <p className="text-xs text-slate-500 truncate">{user?.email || 'No Email'}</p>
                        </div>
                    </div>
                    <button onClick={logout} className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-white hover:text-red-600 hover:border-red-100 hover:shadow-sm transition-all text-sm">
                        {t('logout')}
                    </button>
                </div>
            </aside>

            {/* Mobile Overlay */}
            {isSidebarOpen && (
                <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-sm lg:hidden transition-opacity"></div>
            )}

            {/* Main Content */}
            <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#f8fafc]">
                {/* Header */}
                <header className="h-20 bg-white border-b border-slate-100 flex items-center justify-between px-4 lg:px-8 shadow-sm z-20">
                    <div className="flex items-center gap-4">
                        <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden p-2 text-slate-500 hover:bg-slate-100 rounded-lg">
                            <DashboardIcon className="w-6 h-6" />
                        </button>
                        <h2 className="text-xl font-bold text-slate-800 hidden sm:block">
                            {menuItems.find(i => i.id === currentView)?.label || t('dashboard')}
                        </h2>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-6">
                        <div className="relative">
                            <button onClick={handleNotificationsClick} className="relative p-2 text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">
                                <BellIcon className="w-6 h-6" />
                                {unreadNotifications.length > 0 && (
                                    <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white"></span>
                                )}
                            </button>
                            
                            {/* Notification Dropdown */}
                            {isNotificationOpen && (
                                <div className="absolute top-full left-0 rtl:left-0 rtl:right-auto ltr:right-0 ltr:left-auto mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-50 animate-fade-in-up origin-top-right">
                                    <div className="p-4 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
                                        <h3 className="font-bold text-slate-800">التنبيهات</h3>
                                        {unreadNotifications.length > 0 && <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md">{unreadNotifications.length} جديد</span>}
                                    </div>
                                    <div className="max-h-80 overflow-y-auto">
                                        {notifications.length > 0 ? (
                                            notifications.map(n => (
                                                <div key={n.id} className={`p-4 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors ${!n.isRead ? 'bg-indigo-50/30' : ''}`}>
                                                    <div className="flex gap-3">
                                                        <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${!n.isRead ? 'bg-indigo-500' : 'bg-slate-300'}`}></div>
                                                        <div>
                                                            <p className="text-sm text-slate-800 font-medium leading-snug">{n.message}</p>
                                                            <p className="text-xs text-slate-400 mt-1">{new Date(n.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} • {new Date(n.createdAt).toLocaleDateString()}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="p-8 text-center text-slate-400 text-sm">لا توجد تنبيهات</div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                        
                        <div className="h-8 w-[1px] bg-slate-200 mx-2 hidden sm:block"></div>
                        
                        <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-slate-700 hidden sm:block">{user?.username}</span>
                            <div className="w-9 h-9 rounded-full bg-slate-200 border-2 border-white shadow-sm overflow-hidden">
                                {user?.role === 'SUPER_ADMIN' ? (
                                    <img src="https://ui-avatars.com/api/?name=Admin&background=4f46e5&color=fff" alt="Admin" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-indigo-100 text-indigo-600 font-bold text-xs">
                                        {user?.username.substring(0, 2).toUpperCase()}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </header>

                {/* Dashboard View Content */}
                <div className="flex-1 overflow-y-auto p-4 lg:p-8 custom-scrollbar">
                    <div className="max-w-7xl mx-auto">
                        {renderContent()}
                    </div>
                </div>
            </main>
        </div>
    );
};
