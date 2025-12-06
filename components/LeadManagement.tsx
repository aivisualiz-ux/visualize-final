
import React, { useState, useMemo, useEffect } from 'react';
import { useOrders, useUpdateOrder, useDeleteDoc } from '../hooks/useSupabase';
import { Order } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { useConfirmationModal } from '../contexts/ConfirmationModalContext';
import { useNotification } from '../contexts/NotificationContext';
import { SearchIcon, ExcelIcon, TrashIcon, ShoppingCartIcon, CheckCircleIcon, ClockIcon, CloseIcon } from './Icons';

export const LeadJourneyModal: React.FC<{ lead: any; funnel: any; onClose: () => void }> = ({ onClose }) => {
    // Deprecated for orders view, but kept empty/minimal if referenced elsewhere or legacy support
    return null; 
};

const OrderManagement: React.FC = () => {
    const { t } = useLanguage();
    const { data: orders = [], isLoading } = useOrders();
    const deleteMutation = useDeleteDoc();
    const updateOrderMutation = useUpdateOrder();
    const { showConfirmation } = useConfirmationModal();
    const { showNotification } = useNotification();

    const [filterName, setFilterName] = useState('');
    const [filterStatus, setFilterStatus] = useState<string>('all');

    const filteredOrders = useMemo(() => {
        let result = orders;
        if (filterName) {
            const lowerQuery = filterName.toLowerCase();
            result = result.filter(o => 
                o.customerName.toLowerCase().includes(lowerQuery) || 
                o.customerPhone.includes(lowerQuery)
            );
        }
        if (filterStatus !== 'all') {
            result = result.filter(o => o.status === filterStatus);
        }
        return result;
    }, [orders, filterName, filterStatus]);

    const handleDelete = (id: string) => {
        showConfirmation(t('confirmOrderDelete'), async () => {
            try {
                await deleteMutation.mutateAsync({ collection: 'orders', id });
                showNotification(t('removeSuccess'), 'success');
            } catch (error) {
                showNotification(t('removeFailed'), 'error');
            }
        });
    };

    const handleStatusChange = async (id: string, newStatus: any) => {
        try {
            await updateOrderMutation.mutateAsync({ id, updates: { status: newStatus } });
            showNotification(t('saveSuccess'), 'success');
        } catch (error) {
            showNotification(t('saveFailed'), 'error');
        }
    };

    const exportToExcel = () => {
        if (!window.XLSX) return;
        const data = filteredOrders.map(o => ({
            'العميل': o.customerName,
            'الهاتف': o.customerPhone,
            'العنوان': o.customerAddress,
            'المنتج': (o as any).salesFunnels?.product_name || '-',
            'السعر': o.totalPrice,
            'الكمية': o.quantity,
            'الحالة': t(o.status),
            'التاريخ': new Date(o.createdAt).toLocaleDateString()
        }));
        const ws = window.XLSX.utils.json_to_sheet(data);
        const wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, ws, "Orders");
        window.XLSX.writeFile(wb, "orders.xlsx");
    };

    const statusColors: Record<string, string> = {
        'PENDING': 'bg-amber-100 text-amber-700 border-amber-200',
        'CONFIRMED': 'bg-blue-100 text-blue-700 border-blue-200',
        'SHIPPED': 'bg-purple-100 text-purple-700 border-purple-200',
        'CANCELLED': 'bg-red-100 text-red-700 border-red-200',
        'DELIVERED': 'bg-green-100 text-green-700 border-green-200',
    };

    const statusIcons: Record<string, any> = {
        'PENDING': ClockIcon,
        'CONFIRMED': CheckCircleIcon,
        'SHIPPED': ShoppingCartIcon,
        'CANCELLED': CloseIcon,
        'DELIVERED': CheckCircleIcon
    };

    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <h2 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
                    <ShoppingCartIcon className="w-8 h-8 text-indigo-600"/>
                    إدارة الطلبات
                </h2>
                <span className="bg-indigo-50 text-indigo-700 px-4 py-1.5 rounded-full font-bold shadow-sm border border-indigo-100">
                    الإجمالي: {filteredOrders.length}
                </span>
            </div>

            {/* Filters */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4">
                <div className="flex-1 relative group">
                    <input 
                        type="text" 
                        placeholder="بحث باسم العميل أو الهاتف..." 
                        value={filterName}
                        onChange={e => setFilterName(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition shadow-sm group-hover:border-indigo-300"
                    />
                    <SearchIcon className="absolute left-3 top-3.5 w-5 h-5 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                </div>
                <div className="w-full md:w-64">
                    <select 
                        value={filterStatus}
                        onChange={e => setFilterStatus(e.target.value)}
                        className="w-full py-3 px-4 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none shadow-sm cursor-pointer"
                    >
                        <option value="all">كل الحالات</option>
                        <option value="PENDING">{t('PENDING')}</option>
                        <option value="CONFIRMED">{t('CONFIRMED')}</option>
                        <option value="SHIPPED">{t('SHIPPED')}</option>
                        <option value="CANCELLED">{t('CANCELLED')}</option>
                    </select>
                </div>
                <button onClick={exportToExcel} className="flex items-center justify-center gap-2 bg-emerald-600 text-white px-6 py-3 rounded-xl hover:bg-emerald-700 shadow-md font-bold transition transform hover:-translate-y-0.5">
                    <ExcelIcon className="w-5 h-5" /> تصدير
                </button>
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                {isLoading ? (
                    <div className="p-12 text-center text-slate-500 flex flex-col items-center">
                        <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full mb-4"></div>
                        جاري تحميل الطلبات...
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="p-16 text-center text-slate-400 flex flex-col items-center">
                        <ShoppingCartIcon className="w-16 h-16 mb-4 text-slate-200"/>
                        <p className="text-lg font-medium">لا توجد طلبات مطابقة</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-right">
                            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-sm">
                                <tr>
                                    <th className="p-4">العميل</th>
                                    <th className="p-4">العنوان</th>
                                    <th className="p-4">المنتج</th>
                                    <th className="p-4">السعر</th>
                                    <th className="p-4">الحالة</th>
                                    <th className="p-4">التاريخ</th>
                                    <th className="p-4 text-center">إجراءات</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredOrders.map(order => {
                                    const StatusIcon = statusIcons[order.status] || ClockIcon;
                                    return (
                                        <tr key={order.id} className="hover:bg-slate-50 transition-colors group">
                                            <td className="p-4">
                                                <div className="font-bold text-slate-900">{order.customerName}</div>
                                                <div className="text-xs text-slate-500 font-mono mt-1" dir="ltr">{order.customerPhone}</div>
                                            </td>
                                            <td className="p-4 text-sm text-slate-600 max-w-xs truncate" title={order.customerAddress}>{order.customerAddress}</td>
                                            <td className="p-4 text-sm text-slate-700 font-medium">{(order as any).salesFunnels?.product_name || 'منتج محذوف'}</td>
                                            <td className="p-4">
                                                <div className="font-bold text-indigo-600">{order.totalPrice.toLocaleString()}</div>
                                                <div className="text-xs text-slate-400">الكمية: {order.quantity}</div>
                                            </td>
                                            <td className="p-4">
                                                <div className="relative">
                                                    <select 
                                                        value={order.status}
                                                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                                                        className={`appearance-none w-full pl-8 pr-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-1 ${statusColors[order.status] || 'bg-slate-100 text-slate-600 border-slate-200'}`}
                                                    >
                                                        <option value="PENDING">{t('PENDING')}</option>
                                                        <option value="CONFIRMED">{t('CONFIRMED')}</option>
                                                        <option value="SHIPPED">{t('SHIPPED')}</option>
                                                        <option value="CANCELLED">{t('CANCELLED')}</option>
                                                    </select>
                                                    <StatusIcon className="w-3 h-3 absolute left-2.5 top-2 pointer-events-none opacity-70"/>
                                                </div>
                                            </td>
                                            <td className="p-4 text-xs text-slate-500">
                                                {new Date(order.createdAt).toLocaleDateString()}
                                                <div className="text-slate-400 mt-0.5">{new Date(order.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
                                            </td>
                                            <td className="p-4 text-center">
                                                <button 
                                                    onClick={() => handleDelete(order.id)}
                                                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                                                    title={t('delete')}
                                                >
                                                    <TrashIcon className="w-5 h-5"/>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default OrderManagement;
