import React from 'react';
import { AccountListing } from '../types';
import { calculateSellerTrustScore } from '../utils/trustScore';
import { getPlatformConfig } from './PlatformIcon';
import { 
  Bookmark, 
  Lock, 
  Eye, 
  Check, 
  Trash2, 
  Star
} from 'lucide-react';

interface ListingCardProps {
  listing: AccountListing;
  onSelect: (listing: AccountListing) => void;
  onContact: (listing: AccountListing) => void;
  onBuyNow?: (listing: AccountListing) => void;
  isSaved: boolean;
  onToggleSave: (listingId: string) => void;
  onViewSellerProfile?: (sellerId: string, sellerName: string) => void;
  onDelete?: (listingId: string) => void;
  canDelete?: boolean;
}

export const ListingCard: React.FC<ListingCardProps> = React.memo(({
  listing,
  onSelect,
  onContact,
  onBuyNow,
  isSaved,
  onToggleSave,
  onViewSellerProfile,
  onDelete,
  canDelete
}) => {
  const platformConfig = getPlatformConfig(listing.category, listing.title);
  const sellerHandle = `@${(listing.sellerName || 'seller').toLowerCase().replace(/\s+/g, '')}`;

  // Calculate Seller Trust Score
  const trustInfo = calculateSellerTrustScore(
    listing.sellerSalesCount || 12,
    listing.sellerRating || 4.9
  );

  // Compute available stock count strictly excluding 'Sold' accounts
  const inventoryAvailable = Array.isArray(listing.inventory) && listing.inventory.length > 0
    ? listing.inventory.filter((acc: any) => (acc.status || '').toLowerCase() !== 'sold').length
    : undefined;

  const docStock = listing.stockCount !== undefined 
    ? listing.stockCount 
    : (listing.stock !== undefined ? listing.stock : (listing.status === 'sold' ? 0 : 1));

  // Use maximum of valid available inventory array and explicit stock fields so additions are immediately visible
  const rawStock = inventoryAvailable !== undefined 
    ? Math.max(inventoryAvailable, docStock) 
    : docStock;

  const isSoldOut = listing.status === 'sold' || rawStock <= 0;
  const stockCount = isSoldOut ? 0 : rawStock;

  // Check if image is a real non-generic custom screenshot
  const hasCustomScreenshot = Boolean(
    listing.imageUrl && 
    !listing.imageUrl.includes('unsplash.com') && 
    !listing.imageUrl.includes('images.unsplash')
  );

  return (
    <div className="w-full min-w-0 max-w-full h-full group bg-white hover:bg-[#F8F7FD] border border-[#EBE7F7] hover:border-[#5B4DF5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-200 shadow-xs hover:shadow-md relative overflow-hidden gap-3.5 zenet-card-enter zenet-card-interactive">
      
      {/* Top Header Section: Platform Icon Avatar, Title & Seller */}
      <div className="z-10 space-y-2.5 min-w-0">
        
        {/* Top Row: Avatar Icon + Title & Seller */}
        <div className="flex items-start gap-3 min-w-0">
          
          {/* Platform Avatar / Custom Product Image + Platform Logo Badge */}
          {hasCustomScreenshot ? (
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl shrink-0 shadow-sm relative group-hover:scale-105 transition-transform border border-[#EBE7F7] bg-[#F8F7FD]">
              <img 
                src={listing.imageUrl} 
                alt={listing.title} 
                className="w-full h-full rounded-[15px] object-cover"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <div
                className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-md ${platformConfig.avatarBg} p-0.5 shadow-md ring-2 ring-white flex items-center justify-center`}
                title={`${platformConfig.label} Platform`}
              >
                {platformConfig.iconSvg}
              </div>
            </div>
          ) : (
            <div
              className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl ${platformConfig.avatarBg} p-2 shrink-0 shadow-sm flex items-center justify-center relative group-hover:scale-105 transition-transform border border-black/10`}
              title={`${platformConfig.label} Platform`}
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center">
                {platformConfig.iconSvg}
              </div>
            </div>
          )}

          {/* Title and Seller Handle */}
          <div className="flex-1 min-w-0">
            <h3 
              onClick={() => onSelect(listing)}
              className="text-[#0F172A] font-black text-sm sm:text-base leading-snug hover:text-[#5B4DF5] transition cursor-pointer line-clamp-1 tracking-tight"
              title={listing.title}
            >
              {listing.title}
            </h3>

            {/* Seller Info Row */}
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (onViewSellerProfile) {
                    onViewSellerProfile(listing.sellerId, listing.sellerName);
                  }
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#475569] hover:text-[#5B4DF5] transition cursor-pointer"
              >
                <span className="truncate max-w-[110px]">{sellerHandle}</span>
                <span title="Verified Seller" className="bg-amber-100 text-amber-800 p-0.5 rounded-full border border-amber-300 shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              </button>

              <div className="flex items-center gap-0.5 text-amber-500 font-black text-[11px] shrink-0">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>{listing.sellerRating || 4.9}</span>
              </div>
            </div>
          </div>

          {/* Save / Bookmark Button & Owner Delete Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            {canDelete && onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(listing.id);
                }}
                className="w-7 h-7 rounded-full bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/30 transition cursor-pointer flex items-center justify-center shadow-xs"
                title="Delete this log (Owner only)"
                aria-label="Delete this log"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-500 hover:text-white" />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(listing.id);
              }}
              className={`p-1.5 rounded-xl border transition cursor-pointer ${
                isSaved
                  ? 'bg-[#EDE9FE] text-[#5B4DF5] border-[#C4B5FD]'
                  : 'bg-[#F8F7FD] text-[#64748B] hover:text-[#5B4DF5] border-[#EBE7F7]'
              }`}
              title={isSaved ? 'Remove Bookmark' : 'Bookmark Item'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#5B4DF5] text-[#5B4DF5]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Short Product Description (Max 2 lines) */}
        <p 
          onClick={() => onSelect(listing)}
          className="text-xs text-[#475569] font-medium leading-relaxed cursor-pointer hover:text-[#0F172A] transition line-clamp-2 min-h-[36px]"
        >
          {listing.description || 'Verified PVA account with instant 2FA transfer and original email access included.'}
        </p>

      </div>

      {/* Middle/Bottom Row: Stock Status & Price */}
      <div className="z-10 pt-2 border-t border-[#EBE7F7] space-y-2.5">
        
        {/* Stock & Price Line */}
        <div className="flex items-center justify-between gap-2">
          
          {/* Stock Counter */}
          <div className="flex items-center gap-1.5">
            {isSoldOut ? (
              <span className="flex items-center gap-1.5 text-xs font-black text-rose-600">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span>0 stock</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-black text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>{stockCount} in stock</span>
              </span>
            )}
          </div>

          {/* Price */}
          <div className="text-right">
            <span className="text-lg sm:text-xl font-black text-[#0F172A] font-mono tracking-tight">
              ₦{Number(listing.price).toLocaleString()}
            </span>
          </div>
        </div>

        {/* Action Buttons: Preview & Buy Now */}
        <div className="grid grid-cols-2 gap-2 w-full pt-1">
          {/* Preview Button */}
          <button
            type="button"
            onClick={() => onSelect(listing)}
            className="w-full min-h-[40px] flex items-center justify-center gap-1.5 bg-white hover:bg-[#F8F7FD] text-[#0F172A] font-black text-xs py-2.5 px-2.5 rounded-xl border border-[#EBE7F7] hover:border-[#5B4DF5] transition cursor-pointer shadow-xs whitespace-nowrap zenet-btn-interactive"
          >
            <Eye className="w-3.5 h-3.5 text-[#5B4DF5] shrink-0" />
            <span>Preview</span>
          </button>

          {/* Buy Button */}
          <button
            type="button"
            onClick={() => {
              if (onBuyNow) {
                onBuyNow(listing);
              } else {
                onContact(listing);
              }
            }}
            className={`w-full min-h-[40px] flex items-center justify-center gap-1.5 font-black text-xs py-2.5 px-2.5 rounded-xl transition cursor-pointer whitespace-nowrap zenet-btn-interactive ${
              isSoldOut
                ? 'bg-[#F8F7FD] hover:bg-[#F1F0FB] text-[#64748B] border border-[#EBE7F7]'
                : 'bg-[#5B4DF5] hover:bg-[#4839EB] text-white shadow-sm shadow-[#5B4DF5]/20'
            }`}
          >
            <Lock className="w-3.5 h-3.5 text-white/90 shrink-0" />
            <span>{isSoldOut ? 'Sold Out' : 'Buy Now'}</span>
          </button>
        </div>

      </div>

    </div>
  );
});
