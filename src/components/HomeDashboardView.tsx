import React, { useMemo, useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { 
  Plus, 
  Users, 
  Phone, 
  TrendingUp, 
  Sparkles, 
  User as UserIcon, 
  ChevronRight, 
  Clock, 
  Inbox,
  ArrowDownLeft,
  CheckCircle2,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { ActiveAppView, PurchaseRecord, UserProfile } from '../types';
import { DashboardTab } from './UserDashboardModal';
import { AnimatedBalance } from './AnimatedBalance';
import { safeLocalStorage } from '../utils/storage';

interface HomeDashboardViewProps {
  user: User | null;
  userProfile: UserProfile | null;
  walletBalance: number;
  isWalletLoading?: boolean;
  purchases: PurchaseRecord[];
  onOpenWallet: () => void;
  onSelectView: (view: ActiveAppView) => void;
  onOpenZenetUpdate: () => void;
  onSelectPurchase: (purchase: PurchaseRecord) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenDashboard: (tab?: DashboardTab) => void;
  onBalanceChange?: (newBalance: number) => void;
  onRefreshBalance?: () => Promise<void>;
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  user,
  userProfile,
  walletBalance,
  isWalletLoading = false,
  purchases,
  onOpenWallet,
  onSelectView,
  onOpenZenetUpdate,
  onSelectPurchase,
  onOpenAuth,
  onOpenDashboard,
  onBalanceChange,
  onRefreshBalance,
}) => {
  // Direct Real-Time Firestore Balance Listener for Instant Dynamic Sync
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const onBalanceChangeRef = React.useRef(onBalanceChange);
  useEffect(() => {
    onBalanceChangeRef.current = onBalanceChange;
  }, [onBalanceChange]);

  useEffect(() => {
    if (!user?.uid || !db) {
      setLiveBalance(null);
      return;
    }

    const userDocRef = doc(db, 'users', user.uid);
    const walletDocRef = doc(db, 'wallets', user.uid);

    const unsubscribeUser = onSnapshot(
      userDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const raw = data?.walletBalance !== undefined ? data?.walletBalance : data?.balance;
          if (raw !== undefined && raw !== null) {
            const parsed = typeof raw === 'number' ? raw : Number(raw);
            const safe = isNaN(parsed) ? 0 : parsed;
            // Never wipe or hide a confirmed balance with 0 if wallet has a positive balance
            if (safe > 0) {
              setLiveBalance(safe);
              if (onBalanceChangeRef.current) {
                onBalanceChangeRef.current(safe);
              }
            }
          }
        }
      },
      (err) => {
        console.warn('[HomeDashboardView] Real-time user balance listener notice:', err);
      }
    );

    const unsubscribeWallet = onSnapshot(
      walletDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const raw = data?.walletBalance !== undefined ? data?.walletBalance : data?.balance;
          if (raw !== undefined && raw !== null) {
            const parsed = typeof raw === 'number' ? raw : Number(raw);
            const safe = isNaN(parsed) ? 0 : parsed;
            setLiveBalance(safe);
            if (onBalanceChangeRef.current) {
              onBalanceChangeRef.current(safe);
            }
          }
        }
      },
      () => {
        // Silent fallback if wallets/{userId} not initialized yet
      }
    );

    return () => {
      unsubscribeUser();
      unsubscribeWallet();
    };
  }, [user?.uid]);

  // Manual Balance Refresh State & Handler
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const refreshNoticeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showRefreshNotice = (type: 'success' | 'error', message: string) => {
    if (refreshNoticeTimerRef.current) {
      clearTimeout(refreshNoticeTimerRef.current);
    }
    setRefreshNotice({ type, message });
    refreshNoticeTimerRef.current = setTimeout(() => {
      setRefreshNotice(null);
    }, 3500);
  };

  useEffect(() => {
    return () => {
      if (refreshNoticeTimerRef.current) {
        clearTimeout(refreshNoticeTimerRef.current);
      }
    };
  }, []);

  const handleRefreshBalance = async () => {
    // Prevent multiple simultaneous refresh requests
    if (isRefreshing) return;

    if (!user?.uid) {
      onOpenAuth('login');
      return;
    }

    setIsRefreshing(true);
    setRefreshNotice(null);
    const minSpinnerDuration = new Promise((resolve) => setTimeout(resolve, 550));

    try {
      if (!db) throw new Error('Database service unavailable.');

      const userRef = doc(db, 'users', user.uid);
      const walletRef = doc(db, 'wallets', user.uid);

      const [userSnap, walletSnap] = await Promise.all([
        getDoc(userRef).catch((e) => {
          console.warn('[HomeDashboardView] User doc fetch notice:', e);
          return null;
        }),
        getDoc(walletRef).catch((e) => {
          console.warn('[HomeDashboardView] Wallet doc fetch notice:', e);
          return null;
        })
      ]);

      let confirmedBal: number | null = null;

      if (walletSnap && walletSnap.exists()) {
        const wData = walletSnap.data();
        const rawWBal = wData?.walletBalance !== undefined ? wData?.walletBalance : wData?.balance;
        const numWBal = typeof rawWBal === 'number' ? rawWBal : (rawWBal !== undefined ? Number(rawWBal) : null);
        if (numWBal !== null && !isNaN(numWBal)) {
          confirmedBal = numWBal;
        }
      }

      if (userSnap && userSnap.exists()) {
        const uData = userSnap.data();
        const rawUBal = uData?.walletBalance !== undefined ? uData?.walletBalance : uData?.balance;
        const numUBal = typeof rawUBal === 'number' ? rawUBal : (rawUBal !== undefined ? Number(rawUBal) : null);
        if (numUBal !== null && !isNaN(numUBal)) {
          confirmedBal = confirmedBal !== null ? Math.max(confirmedBal, numUBal) : numUBal;
        }
      }

      // Concurrently run parent authoritative refresh
      if (onRefreshBalance) {
        await onRefreshBalance().catch((e) => console.warn('[HomeDashboardView] onRefreshBalance notice:', e));
      }

      if (confirmedBal !== null && !isNaN(confirmedBal)) {
        setLiveBalance(confirmedBal);
        if (onBalanceChangeRef.current) {
          onBalanceChangeRef.current(confirmedBal);
        }
        safeLocalStorage.setItem(`zenet_cached_wallet_balance_${user.uid}`, String(confirmedBal));
        safeLocalStorage.setItem('zenet_cached_wallet_balance', String(confirmedBal));
      }

      await minSpinnerDuration;
      showRefreshNotice('success', 'Balance updated');
    } catch (err: any) {
      console.warn('[HomeDashboardView] Refresh balance failed:', err);
      await minSpinnerDuration;
      showRefreshNotice('error', 'Unable to refresh balance. Please check your connection.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Priority: Authoritative props.walletBalance from App state > liveBalance > 0 (never hide or reset)
  const currentDisplayBalance = typeof walletBalance === 'number' && !isNaN(walletBalance)
    ? walletBalance
    : (liveBalance !== null ? liveBalance : 0);

  // 1. Time-aware dynamic greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  // 2. User display name from real data
  const displayName = useMemo(() => {
    if (userProfile?.username) return userProfile.username;
    if (userProfile?.fullName) return userProfile.fullName;
    if (user?.displayName) return user.displayName;
    if (user?.email) {
      const prefix = user.email.split('@')[0];
      return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return 'Basit';
  }, [userProfile, user]);

  // 3. Format date for real activity
  const formatActivityDate = (dateStr?: string) => {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 'Recently';
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Recently';
    }
  };

  // 4. Resolve service icon based on purchase record
  const getServiceIcon = (p: PurchaseRecord) => {
    const title = (p.listingTitle || '').toLowerCase();
    const cat = (p.category || '').toLowerCase();
    const type = (p.type || '').toLowerCase();

    if (type.includes('number') || cat.includes('number') || title.includes('sms') || title.includes('number') || p.phoneNumber) {
      return <Phone className="w-5 h-5 text-[#7C3AED]" />;
    }
    if (type.includes('boost') || cat.includes('boost') || title.includes('boost') || title.includes('followers')) {
      return <TrendingUp className="w-5 h-5 text-[#7C3AED]" />;
    }
    return <Users className="w-5 h-5 text-[#7C3AED]" />;
  };

  // 5. Filter qualifying activities ONLY (Log Accounts, Service Numbers, Social Boost)
  // ZENET Update purchases MUST NOT appear in Recent Activities under any circumstance.
  // 5-item limit maintained; newest replaces oldest without deleting old transactions.
  const qualifyingActivities = useMemo(() => {
    if (!purchases || purchases.length === 0) return [];

    return purchases
      .filter((p) => {
        // Exclude ZENET Updates strictly
        if (p.type === 'zenet_update') return false;
        if (p.category === 'Zenet Update' || p.category === 'zenet_update') return false;
        if ((p as any).transactionCategory === 'zenet_update') return false;
        const titleLower = (p.listingTitle || '').toLowerCase();
        if (titleLower.includes('zenet update') || titleLower.includes('update package')) return false;

        // Qualifying types: Service Numbers, Social Boost, Log Accounts
        const isNumber = p.type === 'virtual_number' || p.category === 'virtual_number' || (p as any).transactionCategory === 'virtual_number' || Boolean(p.phoneNumber);
        const isBoost = p.type === 'social_boost' || p.category === 'social_boost' || (p as any).transactionCategory === 'social_boost';
        const isLog = p.type === 'log' || (p as any).transactionCategory === 'log' || (!isNumber && !isBoost && (Boolean(p.digitalProductDetails) || Boolean(p.listingId) || Boolean(p.sellerId)));

        return isNumber || isBoost || isLog;
      })
      .sort((a, b) => {
        const timeA = new Date(a.purchasedAt || (a as any).createdAt || 0).getTime();
        const timeB = new Date(b.purchasedAt || (b as any).createdAt || 0).getTime();
        return timeB - timeA;
      })
      .slice(0, 5);
  }, [purchases]);

  return (
    <div className="w-full max-w-xl sm:max-w-2xl md:max-w-3xl mx-auto space-y-6 sm:space-y-7 animate-in fade-in duration-200 pb-24 md:pb-8 px-1 sm:px-2">
      
      {/* 1. TOP SECTION: Time-based Greeting & User Profile Avatar */}
      <div className="flex items-center justify-between pt-1">
        <div className="min-w-0 pr-3">
          <p className="text-xs sm:text-sm font-medium text-[#64748B] tracking-normal">
            {greeting}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight mt-0.5 truncate">
            {displayName}
          </h1>
        </div>

        {/* Real Profile Avatar / Account Settings Trigger */}
        <button
          onClick={() => (user ? onSelectView('profile') : onOpenAuth('login'))}
          className="w-12 h-12 sm:w-13 sm:h-13 rounded-full ring-2 ring-[#EDE9FE] bg-[#F5F3FF] flex items-center justify-center overflow-hidden hover:ring-[#7C3AED] transition-all cursor-pointer shadow-xs group shrink-0 active:scale-95"
          title={user ? 'Open Profile' : 'Sign In'}
          aria-label="User Profile"
        >
          {userProfile?.photoURL || userProfile?.avatarUrl || user?.photoURL ? (
            <img
              src={userProfile?.photoURL || userProfile?.avatarUrl || user?.photoURL || ''}
              alt={displayName}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <UserIcon className="w-6 h-6 text-[#7C3AED] group-hover:scale-110 transition duration-200" />
          )}
        </button>
      </div>

      {/* 2. WALLET CARD: Premium Royal Purple Gradient with Real Balance & Paystack Fund Action */}
      <div className="w-full bg-gradient-to-br from-[#7C3AED] via-[#7042F4] to-[#581C87] rounded-[26px] sm:rounded-3xl p-5 sm:p-6 text-white shadow-xl shadow-purple-900/25 relative overflow-hidden zenet-wallet-enter border border-white/10">
        {/* Soft atmospheric glow accents */}
        <div className="absolute -right-6 -top-6 w-36 h-36 rounded-full bg-white/15 blur-xl pointer-events-none zenet-glow-pulse" />
        <div className="absolute -left-8 -bottom-8 w-32 h-32 rounded-full bg-purple-300/20 blur-xl pointer-events-none zenet-glow-pulse" />

        <div className="relative z-10 space-y-4 sm:space-y-5">
          {/* Header Row: Label + Refresh Button */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-white/90 tracking-wide">
                Wallet Balance
              </span>
              {refreshNotice && (
                <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full backdrop-blur-xs transition animate-fade-in ${
                  refreshNotice.type === 'error'
                    ? 'bg-rose-500/90 text-white border border-rose-300/40 shadow-xs'
                    : 'bg-emerald-500/90 text-white border border-emerald-300/40 shadow-xs'
                }`}>
                  {refreshNotice.type === 'error' ? (
                    <AlertCircle className="w-2.5 h-2.5" />
                  ) : (
                    <CheckCircle2 className="w-2.5 h-2.5" />
                  )}
                  <span>{refreshNotice.message}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              id="home-wallet-refresh-btn"
              onClick={handleRefreshBalance}
              disabled={isRefreshing}
              title="Refresh wallet balance"
              aria-label="Refresh wallet balance"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 active:scale-95 transition text-white text-xs font-semibold border border-white/20 shadow-2xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed select-none"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-white ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>

          {/* Balance Display (Real user wallet balance in NGN with smooth count-up animation) */}
          <div>
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-sans">
              <AnimatedBalance 
                value={Number(currentDisplayBalance || 0)} 
                isLoading={isWalletLoading && !currentDisplayBalance} 
                decimals={2} 
              />
            </div>
          </div>

          {/* Full-width Add Money Button (Connects directly to Paystack funding modal) */}
          <button
            id="wallet-add-money-btn"
            onClick={onOpenWallet}
            className="w-full py-3.5 sm:py-4 px-4 rounded-2xl bg-white text-[#7C3AED] hover:bg-[#FAF9FF] font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm transition cursor-pointer group zenet-btn-interactive"
          >
            <Plus className="w-4 h-4 stroke-[3] text-[#7C3AED] group-hover:rotate-90 transition-transform duration-200" />
            <span>Add Money</span>
          </button>
        </div>
      </div>

      {/* 3. QUICK ACTIONS: EXCLUSIVELY THE 4 REAL ZENET HUB SERVICES */}
      <div>
        <div className="flex items-center justify-between mb-3.5 sm:mb-4">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-tight">
            Quick Actions
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {/* Service 1: Social Media Accounts */}
          <button
            id="quick-action-social-accounts"
            onClick={() => onSelectView('log-accounts')}
            className="bg-white hover:bg-[#FAF9FF] border border-[#EDE9FE] hover:border-[#7C3AED]/50 rounded-2xl sm:rounded-[22px] p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:shadow-purple-600/10 transition-all cursor-pointer group min-h-[125px] sm:min-h-[145px] zenet-card-enter zenet-card-interactive zenet-card-stagger-1"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] text-[#7C3AED] border border-[#EDE9FE] flex items-center justify-center mb-2.5 sm:mb-3 group-hover:scale-105 group-hover:bg-[#7C3AED] group-hover:text-white transition-all duration-200 shadow-2xs">
              <Users className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-xs sm:text-sm text-[#0F172A] group-hover:text-[#7C3AED] transition-colors leading-tight">
              Social Media Accounts
            </span>
            <span className="text-[10px] sm:text-xs text-[#64748B] font-medium mt-1 leading-snug">
              Aged & verified logs
            </span>
          </button>

          {/* Service 2: Service Number */}
          <button
            id="quick-action-service-number"
            onClick={() => onSelectView('virtual-numbers')}
            className="bg-white hover:bg-[#FAF9FF] border border-[#EDE9FE] hover:border-[#7C3AED]/50 rounded-2xl sm:rounded-[22px] p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:shadow-purple-600/10 transition-all cursor-pointer group min-h-[125px] sm:min-h-[145px] zenet-card-enter zenet-card-interactive zenet-card-stagger-2"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] text-[#7C3AED] border border-[#EDE9FE] flex items-center justify-center mb-2.5 sm:mb-3 group-hover:scale-105 group-hover:bg-[#7C3AED] group-hover:text-white transition-all duration-200 shadow-2xs">
              <Phone className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-xs sm:text-sm text-[#0F172A] group-hover:text-[#7C3AED] transition-colors leading-tight">
              Service Number
            </span>
            <span className="text-[10px] sm:text-xs text-[#64748B] font-medium mt-1 leading-snug">
              Virtual OTP & SMS
            </span>
          </button>

          {/* Service 3: Social Boost */}
          <button
            type="button"
            id="quick-action-social-boost"
            onClick={() => onSelectView('social-boost')}
            className="bg-white hover:bg-[#FAF9FF] border border-[#EDE9FE] hover:border-[#7C3AED]/50 rounded-2xl sm:rounded-[22px] p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:shadow-purple-600/10 transition-all cursor-pointer group min-h-[125px] sm:min-h-[145px] touch-manipulation select-none relative z-10 zenet-card-enter zenet-card-interactive zenet-card-stagger-3"
            aria-label="Social Boost - Followers, Views & Likes"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] text-[#7C3AED] border border-[#EDE9FE] flex items-center justify-center mb-2.5 sm:mb-3 group-hover:scale-105 group-hover:bg-[#7C3AED] group-hover:text-white transition-all duration-200 shadow-2xs pointer-events-none">
              <TrendingUp className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-xs sm:text-sm text-[#0F172A] group-hover:text-[#7C3AED] transition-colors leading-tight pointer-events-none">
              Social Boost
            </span>
            <span className="text-[10px] sm:text-xs text-[#64748B] font-medium mt-1 leading-snug pointer-events-none">
              Followers, Views & Likes
            </span>
          </button>

          {/* Service 4: Tools & Update */}
          <button
            id="quick-action-zenet-update"
            onClick={onOpenZenetUpdate}
            aria-label="Tools & Update - System files & tools"
            className="bg-white hover:bg-[#FAF9FF] border border-[#EDE9FE] hover:border-[#7C3AED]/50 rounded-2xl sm:rounded-[22px] p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:shadow-purple-600/10 transition-all cursor-pointer group min-h-[125px] sm:min-h-[145px] zenet-card-enter zenet-card-interactive zenet-card-stagger-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] text-[#7C3AED] border border-[#EDE9FE] flex items-center justify-center mb-2.5 sm:mb-3 group-hover:scale-105 group-hover:bg-[#7C3AED] group-hover:text-white transition-all duration-200 shadow-2xs">
              <Sparkles className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-xs sm:text-sm text-[#0F172A] group-hover:text-[#7C3AED] transition-colors leading-tight">
              Tools & Update
            </span>
            <span className="text-[10px] sm:text-xs text-[#64748B] font-medium mt-1 leading-snug">
              System files & tools
            </span>
          </button>
        </div>
      </div>

      {/* 4. RECENT ACTIVITIES: REAL USER PURCHASES & TRANSACTIONS ONLY */}
      <div>
        <div className="flex items-center justify-between mb-3 sm:mb-3.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-tight">
            Recent Activities
          </h2>
          <button
            onClick={() => onSelectView('orders')}
            className="text-xs sm:text-sm font-bold text-[#7C3AED] hover:text-[#6D28D9] flex items-center gap-1 cursor-pointer transition group"
          >
            <span>View All</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {qualifyingActivities && qualifyingActivities.length > 0 ? (
          <div className="space-y-2.5 sm:space-y-3">
            {qualifyingActivities.map((purchase) => {
              const amount = purchase.paidAmount || purchase.price || 0;
              const isCompleted = purchase.status === 'completed';

              const isNumber = purchase.type === 'virtual_number' || purchase.category === 'virtual_number' || Boolean(purchase.phoneNumber);
              const isBoost = purchase.type === 'social_boost' || purchase.category === 'social_boost';

              return (
                <div
                  key={purchase.id}
                  onClick={() => {
                    if (isNumber || isBoost) {
                      onSelectView('history');
                    } else {
                      onSelectPurchase(purchase);
                    }
                  }}
                  className="w-full bg-white border border-[#EDE9FE] rounded-2xl sm:rounded-[20px] p-3.5 sm:p-4 flex items-center justify-between shadow-2xs hover:border-[#7C3AED]/50 hover:shadow-md hover:shadow-purple-600/10 transition-all cursor-pointer group active:scale-[0.99] zenet-card-enter zenet-card-interactive"
                >
                  <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 pr-2">
                    <div className="w-11 h-11 rounded-2xl bg-[#F5F3FF] border border-[#EDE9FE] flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-[#7C3AED] group-hover:text-white transition duration-200">
                      {getServiceIcon(purchase)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-xs sm:text-sm text-[#0F172A] group-hover:text-[#7C3AED] transition-colors truncate">
                        {purchase.listingTitle || 'Service Order'}
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] text-[#64748B] flex items-center gap-1 font-medium">
                          <Clock className="w-3 h-3 text-[#94A3B8]" />
                          {formatActivityDate(purchase.purchasedAt || (purchase as any).createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-xs sm:text-sm text-[#0F172A]">
                      ₦{amount.toLocaleString()}
                    </div>
                    <div className="mt-0.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${
                          isCompleted
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-purple-50 text-[#5B4DF5] border border-[#DDD6FE]'
                        }`}
                      >
                        {isCompleted ? 'Completed' : purchase.status || 'Active'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Clean, elegant empty state when user has no real records yet (as in reference at 0:03) */
          <div className="bg-white border border-[#EAE6F8] rounded-2xl sm:rounded-[22px] p-8 sm:p-10 text-center flex flex-col items-center justify-center shadow-2xs">
            <div className="w-13 h-13 rounded-2xl bg-[#F4F2FC] text-[#5B4DF5] flex items-center justify-center mb-3 shadow-2xs">
              <Inbox className="w-6 h-6 text-[#5B4DF5]" />
            </div>
            <h3 className="font-extrabold text-sm sm:text-base text-[#1E293B]">
              No recent activities
            </h3>
            <p className="text-xs text-[#64748B] mt-1 max-w-xs leading-relaxed">
              Your service orders and account purchases will appear here automatically.
            </p>
          </div>
        )}
      </div>

    </div>
  );
};
