import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AccountListing } from '../types';
import { isListingPendingApproval } from '../utils/listingVisibility';
import { PlatformIcon } from './PlatformIcon';
import { X, Lock, Trash2, Clock } from 'lucide-react';

interface ListingDetailModalProps {
  listing: AccountListing | null;
  onClose: () => void;
  onContactSeller: (listing: AccountListing) => void;
  onBuyNow?: (listing: AccountListing) => void;
  isSaved: boolean;
  onToggleSave: (listingId: string) => void;
  onViewSellerProfile?: (sellerId: string, sellerName: string) => void;
  onDelete?: (listingId: string) => void;
  canDelete?: boolean;
}

export const ListingDetailModal: React.FC<ListingDetailModalProps> = ({
  listing,
  onClose,
  onBuyNow,
  onDelete,
  canDelete
}) => {
  const [liveListing, setLiveListing] = useState<AccountListing | null>(listing);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Fetch fresh real-time details from Firestore when opened to make sure stock is accurate
  useEffect(() => {
    if (!listing?.id) return;
    setLiveListing(listing);

    async function fetchFreshFirestoreListing() {
      try {
        const docRef = doc(db, 'listings', listing.id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setLiveListing({ id: docSnap.id, ...docSnap.data() } as AccountListing);
        }
      } catch (error) {
        console.warn('Could not refresh listing directly from Firestore:', error);
      }
    }

    fetchFreshFirestoreListing();
  }, [listing?.id]);

  if (!listing) return null;
  const current = liveListing || listing;

  const inventoryAvailable = Array.isArray(current.inventory)
    ? current.inventory.filter((acc: any) => (acc.status || '').toLowerCase() !== 'sold').length
    : undefined;

  const docStock = current.stockCount !== undefined 
    ? current.stockCount 
    : (current.stock !== undefined ? current.stock : (current.status === 'sold' ? 0 : 1));

  const rawStock = inventoryAvailable !== undefined 
    ? Math.max(inventoryAvailable, docStock) 
    : docStock;

  const isPending = isListingPendingApproval(current);
  const isSoldOut = current.status === 'sold' || rawStock <= 0;
  const stockCount = isSoldOut ? 0 : rawStock;

  // Truncate or clean up long description into a neat paragraph
  const shortDescription = current.description 
    ? (current.description.length > 220 ? current.description.substring(0, 220) + '...' : current.description)
    : 'Verified account with instant digital delivery and secure takeover guaranteed.';

  const hasCustomImage = Boolean(
    current.imageUrl &&
    !current.imageUrl.includes('unsplash.com') &&
    !current.imageUrl.includes('images.unsplash')
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto zenet-modal-backdrop">
      <div 
        className="bg-white border border-purple-100 rounded-2xl sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl relative flex flex-col text-slate-900 p-4 sm:p-6 gap-4 sm:gap-5 my-auto max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden zenet-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header: Platform Icon, Title and Close Cross */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <PlatformIcon category={current.category} title={current.title} size="md" className="shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <span className="text-purple-600 font-bold text-xs uppercase tracking-wider block truncate">{current.category || 'Product'} • Preview</span>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-snug break-words">{current.title}</h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {canDelete && onDelete && (
              <button 
                type="button"
                onClick={() => {
                  onDelete(current.id);
                  onClose();
                }}
                className="w-8 h-8 rounded-full bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/30 transition cursor-pointer flex items-center justify-center shadow-xs"
                title="Delete this log (Owner only)"
                aria-label="Delete this log"
              >
                <Trash2 className="w-4 h-4 text-red-500 hover:text-white" />
              </button>
            )}
            <button 
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-purple-50 text-slate-400 hover:text-slate-900 transition cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Optional Uploaded Product Image */}
        {hasCustomImage && (
          <div className="relative w-full h-36 sm:h-40 rounded-2xl overflow-hidden border border-purple-100 bg-purple-50/40 shrink-0">
            <img
              src={current.imageUrl}
              alt={current.title}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        {/* Short Description */}
        <div className="bg-purple-50/40 border border-purple-100 rounded-2xl p-4">
          <p className="text-xs sm:text-sm text-slate-900 leading-relaxed font-normal whitespace-pre-line">
            {shortDescription}
          </p>
        </div>

        {/* Stock & Price info */}
        <div className="grid grid-cols-2 gap-3">
          {/* Price Block */}
          <div className="bg-purple-50/40 border border-purple-100 rounded-2xl p-3.5 flex flex-col justify-center">
            <span className="text-[10px] text-purple-600 font-bold uppercase tracking-wider">Price</span>
            <span className="text-lg font-black text-slate-900 font-mono mt-0.5">
              ₦{Number(current.price).toLocaleString()}
            </span>
          </div>

          {/* Stock Block */}
          <div className="bg-purple-50/40 border border-purple-100 rounded-2xl p-3.5 flex flex-col justify-center">
            <span className="text-[10px] text-purple-600 font-bold uppercase tracking-wider">Availability</span>
            <span className={`text-xs font-extrabold mt-1 flex items-center gap-1.5 ${isPending ? 'text-amber-700' : (isSoldOut ? 'text-slate-500' : 'text-purple-900')}`}>
              <span className={`w-2 h-2 rounded-full ${isPending ? 'bg-amber-500' : (isSoldOut ? 'bg-slate-400' : 'bg-purple-600 animate-pulse')}`} />
              <span>{isPending ? 'Pending Owner Approval' : (isSoldOut ? 'Sold Out' : `${stockCount} in stock`)}</span>
            </span>
          </div>
        </div>

         {/* Buttons Grid */}
        <div className="grid grid-cols-2 gap-3 mt-2">
          {/* Close Button */}
          <button
            onClick={onClose}
            className="w-full flex items-center justify-center bg-purple-50 hover:bg-purple-100 text-purple-900 hover:text-purple-950 font-bold text-xs py-3 px-4 rounded-2xl border border-purple-200 transition cursor-pointer shadow-xs zenet-btn-interactive"
          >
            <span>Close</span>
          </button>

          {/* Buy Button */}
          <button
            disabled={isPending || isSoldOut}
            onClick={() => {
              if (onBuyNow && !isPending && !isSoldOut) {
                onClose();
                onBuyNow(current);
              }
            }}
            className={`w-full flex items-center justify-center gap-1.5 font-extrabold text-xs py-3 px-4 rounded-2xl transition cursor-pointer zenet-btn-interactive ${
              isPending
                ? 'bg-amber-100 text-amber-800 border border-amber-300 cursor-not-allowed opacity-80'
                : (isSoldOut
                  ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
                  : 'bg-purple-600 hover:bg-purple-700 text-white shadow-md shadow-purple-600/20')
            }`}
          >
            {isPending ? (
              <>
                <Clock className="w-3.5 h-3.5 text-amber-700" />
                <span>Pending Approval</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-purple-100" />
                <span>{isSoldOut ? 'Sold Out' : 'Buy Now'}</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
