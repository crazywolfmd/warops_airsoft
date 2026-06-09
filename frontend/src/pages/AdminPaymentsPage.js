import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  CaretLeft,
  CreditCard,
  Funnel,
  MagnifyingGlass,
  ArrowsDownUp,
  Export,
  CheckCircle,
  Clock,
  XCircle
} from '@phosphor-icons/react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export default function AdminPaymentsPage() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    status: '',
    type: '',
    search: '',
    dateFrom: '',
    dateTo: ''
  });
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');

  useEffect(() => {
    fetchTransactions();
  }, []);

  const fetchTransactions = async () => {
    try {
      const token = localStorage.getItem('warops_token');
      const res = await fetch(`${BACKEND_URL}/api/admin/payments/transactions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setTransactions(data.transactions || []);
      setSummary(data.summary || {});
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredTransactions = transactions
    .filter(tx => {
      if (filters.status && tx.status !== filters.status) return false;
      if (filters.type && tx.type !== filters.type) return false;
      if (filters.search) {
        const search = filters.search.toLowerCase();
        const matchesUser = tx.user_email?.toLowerCase().includes(search) || 
                          tx.user_callsign?.toLowerCase().includes(search) ||
                          tx.user_id?.toLowerCase().includes(search);
        const matchesItem = tx.perk_type?.toLowerCase().includes(search) ||
                          tx.pack_type?.toLowerCase().includes(search);
        if (!matchesUser && !matchesItem) return false;
      }
      if (filters.dateFrom) {
        const txDate = new Date(tx.created_at);
        const fromDate = new Date(filters.dateFrom);
        if (txDate < fromDate) return false;
      }
      if (filters.dateTo) {
        const txDate = new Date(tx.created_at);
        const toDate = new Date(filters.dateTo);
        toDate.setHours(23, 59, 59);
        if (txDate > toDate) return false;
      }
      return true;
    })
    .sort((a, b) => {
      let aVal = a[sortBy];
      let bVal = b[sortBy];
      if (sortBy === 'created_at' || sortBy === 'paid_at') {
        aVal = new Date(aVal || 0).getTime();
        bVal = new Date(bVal || 0).getTime();
      }
      if (sortBy === 'amount') {
        aVal = parseFloat(aVal) || 0;
        bVal = parseFloat(bVal) || 0;
      }
      if (sortOrder === 'asc') return aVal > bVal ? 1 : -1;
      return aVal < bVal ? 1 : -1;
    });

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const exportCSV = () => {
    const headers = ['Date', 'User', 'Email', 'Type', 'Item', 'Qty', 'Amount', 'Status', 'Session ID'];
    const rows = filteredTransactions.map(tx => [
      new Date(tx.created_at).toISOString(),
      tx.user_callsign || 'N/A',
      tx.user_email || 'N/A',
      tx.type,
      tx.perk_type || tx.pack_type || 'N/A',
      tx.quantity || 1,
      tx.amount?.toFixed(2),
      tx.status,
      tx.session_id || 'N/A'
    ]);
    
    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warops-transactions-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'paid': return <CheckCircle size={16} className="text-primary" />;
      case 'pending': return <Clock size={16} className="text-neutral" />;
      default: return <XCircle size={16} className="text-enemy" />;
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case 'paid': return 'text-primary bg-primary/10';
      case 'pending': return 'text-neutral bg-neutral/10';
      default: return 'text-enemy bg-enemy/10';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/admin" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Admin</span>
          </Link>
          
          <div className="flex items-center gap-2">
            <CreditCard size={24} className="text-primary" />
            <span className="font-heading text-lg">PAYMENT ANALYTICS</span>
          </div>
          
          <button
            onClick={exportCSV}
            className="glow-btn px-3 py-2 text-xs flex items-center gap-2"
            data-testid="export-csv-btn"
          >
            <Export size={16} />
            EXPORT CSV
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          <div className="tactical-panel p-4">
            <p className="text-xs text-text-secondary uppercase mb-1">Total Transactions</p>
            <p className="text-2xl font-heading">{summary?.total_count || 0}</p>
          </div>
          <div className="tactical-panel p-4">
            <p className="text-xs text-text-secondary uppercase mb-1">Total Revenue</p>
            <p className="text-2xl font-heading text-primary">${summary?.total_revenue?.toFixed(2) || '0.00'}</p>
          </div>
          <div className="tactical-panel p-4">
            <p className="text-xs text-text-secondary uppercase mb-1">Paid</p>
            <p className="text-2xl font-heading text-primary">{summary?.paid_count || 0}</p>
          </div>
          <div className="tactical-panel p-4">
            <p className="text-xs text-text-secondary uppercase mb-1">Pending</p>
            <p className="text-2xl font-heading text-neutral">{summary?.pending_count || 0}</p>
          </div>
          <div className="tactical-panel p-4">
            <p className="text-xs text-text-secondary uppercase mb-1">Avg Order</p>
            <p className="text-2xl font-heading">${summary?.avg_order?.toFixed(2) || '0.00'}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="tactical-panel p-4 mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Funnel size={18} className="text-text-secondary" />
            <span className="text-sm font-heading text-text-secondary">FILTERS</span>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="relative">
              <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" />
              <input
                type="text"
                placeholder="Search user/item..."
                value={filters.search}
                onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                className="tactical-input w-full pl-9 text-sm"
                data-testid="search-filter"
              />
            </div>
            
            <select
              value={filters.status}
              onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
              className="tactical-input text-sm"
              data-testid="status-filter"
            >
              <option value="">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
            
            <select
              value={filters.type}
              onChange={(e) => setFilters(prev => ({ ...prev, type: e.target.value }))}
              className="tactical-input text-sm"
              data-testid="type-filter"
            >
              <option value="">All Types</option>
              <option value="perk">Perks</option>
              <option value="pack">Packs</option>
            </select>
            
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters(prev => ({ ...prev, dateFrom: e.target.value }))}
              className="tactical-input text-sm"
              placeholder="From"
              data-testid="date-from-filter"
            />
            
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters(prev => ({ ...prev, dateTo: e.target.value }))}
              className="tactical-input text-sm"
              placeholder="To"
              data-testid="date-to-filter"
            />
          </div>
          
          {(filters.search || filters.status || filters.type || filters.dateFrom || filters.dateTo) && (
            <button
              onClick={() => setFilters({ status: '', type: '', search: '', dateFrom: '', dateTo: '' })}
              className="text-xs text-text-secondary hover:text-primary mt-3"
            >
              Clear all filters
            </button>
          )}
        </div>

        {/* Transactions Table */}
        <div className="tactical-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-background">
                <tr>
                  <th 
                    className="text-left p-3 text-text-secondary font-heading text-xs cursor-pointer hover:text-primary"
                    onClick={() => handleSort('created_at')}
                  >
                    <div className="flex items-center gap-1">
                      DATE
                      {sortBy === 'created_at' && <ArrowsDownUp size={12} />}
                    </div>
                  </th>
                  <th className="text-left p-3 text-text-secondary font-heading text-xs">USER</th>
                  <th className="text-left p-3 text-text-secondary font-heading text-xs">USER ID</th>
                  <th className="text-left p-3 text-text-secondary font-heading text-xs">TYPE</th>
                  <th className="text-left p-3 text-text-secondary font-heading text-xs">ITEM</th>
                  <th className="text-center p-3 text-text-secondary font-heading text-xs">QTY</th>
                  <th 
                    className="text-right p-3 text-text-secondary font-heading text-xs cursor-pointer hover:text-primary"
                    onClick={() => handleSort('amount')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      AMOUNT
                      {sortBy === 'amount' && <ArrowsDownUp size={12} />}
                    </div>
                  </th>
                  <th className="text-center p-3 text-text-secondary font-heading text-xs">STATUS</th>
                  <th className="text-left p-3 text-text-secondary font-heading text-xs">PAYMENT METHOD</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-text-secondary">
                      No transactions found
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="border-t border-white/10 hover:bg-white/5">
                      <td className="p-3 font-mono text-xs">
                        {new Date(tx.created_at).toLocaleDateString()}<br/>
                        <span className="text-text-disabled">{new Date(tx.created_at).toLocaleTimeString()}</span>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{tx.user_callsign || 'Unknown'}</div>
                        <div className="text-xs text-text-secondary">{tx.user_email || 'N/A'}</div>
                      </td>
                      <td className="p-3 font-mono text-xs text-text-secondary">
                        {tx.user_id?.slice(0, 8)}...
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-1 text-xs uppercase ${
                          tx.type === 'pack' ? 'bg-ally/20 text-ally' : 'bg-neutral/20 text-neutral'
                        }`}>
                          {tx.type}
                        </span>
                      </td>
                      <td className="p-3 capitalize">
                        {(tx.perk_type || tx.pack_type || 'N/A').replace('_', ' ')}
                      </td>
                      <td className="p-3 text-center">{tx.quantity || 1}</td>
                      <td className="p-3 text-right font-mono font-semibold">
                        ${tx.amount?.toFixed(2)}
                      </td>
                      <td className="p-3 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 text-xs uppercase ${getStatusClass(tx.status)}`}>
                          {getStatusIcon(tx.status)}
                          {tx.status}
                        </span>
                      </td>
                      <td className="p-3 text-xs text-text-secondary capitalize">
                        {tx.payment_method || 'stripe'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          
          {/* Table Footer */}
          <div className="p-3 bg-background border-t border-white/10 flex justify-between items-center text-xs text-text-secondary">
            <span>Showing {filteredTransactions.length} of {transactions.length} transactions</span>
            <span>
              Filtered Total: ${filteredTransactions.reduce((sum, tx) => sum + (tx.amount || 0), 0).toFixed(2)}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
