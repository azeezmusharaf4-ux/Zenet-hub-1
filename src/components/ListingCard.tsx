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

  // Make all social media product cards (Instagram, TikTok, Facebook, etc.) uniform and compact
  const isFacebookOrTikTok = true;

  return (
    <div className={`w-full min-w-0 max-w-full h-full group bg-white hover:bg-[#FAF9FF] border border-[#EDE9FE] hover:border-[#7C3AED] flex flex-col justify-between transition-all duration-200 shadow-xs hover:shadow-[0_8px_20px_-4px_rgba(124,58,237,0.12)] relative overflow-hidden zenet-card-enter zenet-card-interactive ${
      isFacebookOrTikTok
        ? 'rounded-xl sm:rounded-2xl p-3 sm:p-3.5 gap-2.5'
        : 'rounded-2xl p-4 sm:p-5 gap-3.5'
    }`}>
      
      {/* Top Header Section: Platform Icon Avatar, Title & Seller */}
      <div className={`z-10 min-w-0 ${isFacebookOrTikTok ? 'space-y-2' : 'space-y-2.5'}`}>
        
        {/* Top Row: Avatar Icon + Title & Seller */}
        <div className={`flex items-start ${isFacebookOrTikTok ? 'gap-2.5' : 'gap-3'} min-w-0`}>
          
          {/* Platform Avatar / Custom Product Image + Platform Logo Badge */}
          {hasCustomScreenshot ? (
            <div className={`${isFacebookOrTikTok ? 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl' : 'w-12 h-12 sm:w-13 sm:h-13 rounded-2xl'} shrink-0 shadow-sm relative group-hover:scale-105 transition-transform border border-[#EDE9FE] bg-[#FAF9FF]`}>
              <img 
                src={listing.imageUrl} 
                alt={listing.title} 
                className={`w-full h-full ${isFacebookOrTikTok ? 'rounded-[11px]' : 'rounded-[15px]'} object-cover`}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <div
                className={`absolute -bottom-1 -right-1 ${isFacebookOrTikTok ? 'w-4 h-4 rounded-md' : 'w-5.5 h-5.5 rounded-lg'} shadow-md ring-2 ring-white flex items-center justify-center overflow-hidden`}
                title={`${platformConfig.label} Platform`}
              >
                {platformConfig.iconSvg}
              </div>
            </div>
          ) : (
            <div
              className={`${isFacebookOrTikTok ? 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl' : 'w-12 h-12 sm:w-13 sm:h-13 rounded-2xl'} shrink-0 shadow-sm flex items-center justify-center relative group-hover:scale-105 transition-transform overflow-hidden`}
              title={`${platformConfig.label} Platform`}
            >
              {platformConfig.iconSvg}
            </div>
          )}

          {/* Title and Seller Handle */}
          <div className="flex-1 min-w-0">
            <h3 
              onClick={() => onSelect(listing)}
              className={`text-[#0F172A] font-black ${isFacebookOrTikTok ? 'text-xs sm:text-[13px] leading-tight' : 'text-sm sm:text-base leading-snug'} hover:text-[#7C3AED] transition cursor-pointer line-clamp-1 tracking-tight`}
              title={listing.title}
            >
              {listing.title}
            </h3>

            {/* Seller Info Row */}
            <div className={`flex items-center ${isFacebookOrTikTok ? 'gap-1 mt-0.5' : 'gap-1.5 mt-0.5'} flex-wrap`}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (onViewSellerProfile) {
                    onViewSellerProfile(listing.sellerId, listing.sellerName);
                  }
                }}
                className={`inline-flex items-center gap-1 ${isFacebookOrTikTok ? 'text-[11px]' : 'text-xs'} font-bold text-[#475569] hover:text-[#7C3AED] transition cursor-pointer`}
              >
                <span className={`truncate ${isFacebookOrTikTok ? 'max-w-[95px] sm:max-w-[110px]' : 'max-w-[110px]'}`}>{sellerHandle}</span>
                <span title="Verified Seller" className="bg-amber-100 text-amber-800 p-0.5 rounded-full border border-amber-300 shrink-0">
                  <Check className={`${isFacebookOrTikTok ? 'w-2 h-2' : 'w-2.5 h-2.5'} stroke-[3]`} />
                </span>
              </button>

              <div className={`flex items-center gap-0.5 text-amber-500 font-black ${isFacebookOrTikTok ? 'text-[10px]' : 'text-[11px]'} shrink-0`}>
                <Star className={`${isFacebookOrTikTok ? 'w-2.5 h-2.5' : 'w-3 h-3'} fill-amber-400 text-amber-400`} />
                <span>{listing.sellerRating || 4.9}</span>
              </div>
            </div>
          </div>

          {/* Save / Bookmark Button & Owner Delete Button */}
          <div className={`flex items-center ${isFacebookOrTikTok ? 'gap-1' : 'gap-1.5'} shrink-0`}>
            {canDelete && onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(listing.id);
                }}
                className={`${isFacebookOrTikTok ? 'w-6 h-6' : 'w-7 h-7'} rounded-full bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/30 transition cursor-pointer flex items-center justify-center shadow-xs`}
                title="Delete this log (Owner only)"
                aria-label="Delete this log"
              >
                <Trash2 className={`${isFacebookOrTikTok ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-red-500 hover:text-white`} />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(listing.id);
              }}
              className={`${isFacebookOrTikTok ? 'p-1 sm:p-1.5 rounded-lg' : 'p-1.5 rounded-xl'} border transition cursor-pointer ${
                isSaved
                  ? 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]'
                  : 'bg-[#FAF9FF] text-[#64748B] hover:text-[#7C3AED] border-[#EDE9FE]'
              }`}
              title={isSaved ? 'Remove Bookmark' : 'Bookmark Item'}
            >
              <Bookmark className={`${isFacebookOrTikTok ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${isSaved ? 'fill-[#7C3AED] text-[#7C3AED]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Short Product Description (Max 2 lines) */}
        <p 
          onClick={() => onSelect(listing)}
          className={`${isFacebookOrTikTok ? 'text-[11px] sm:text-xs leading-snug min-h-[26px] sm:min-h-[28px]' : 'text-xs leading-relaxed min-h-[36px]'} text-[#475569] font-medium cursor-pointer hover:text-[#0F172A] transition line-clamp-2`}
        >
          {listing.description || 'Verified PVA account with instant 2FA transfer and original email access included.'}
        </p>

      </div>

      {/* Middle/Bottom Row: Stock Status & Price */}
      <div className={`z-10 ${isFacebookOrTikTok ? 'pt-1.5 space-y-1.5 sm:space-y-2' : 'pt-2 space-y-2.5'} border-t border-[#EDE9FE]`}>
        
        {/* Stock & Price Line */}
        <div className="flex items-center justify-between gap-2">
          
          {/* Stock Counter */}
          <div className="flex items-center gap-1.5">
            {isSoldOut ? (
              <span className={`flex items-center gap-1.5 ${isFacebookOrTikTok ? 'text-[11px]' : 'text-xs'} font-black text-rose-600`}>
                <span className={`${isFacebookOrTikTok ? 'w-1.5 h-1.5' : 'w-2 h-2'} rounded-full bg-rose-500`} />
                <span>0 stock</span>
              </span>
            ) : (
              <span className={`flex items-center gap-1.5 ${isFacebookOrTikTok ? 'text-[11px]' : 'text-xs'} font-black text-emerald-700`}>
                <span className={`${isFacebookOrTikTok ? 'w-1.5 h-1.5' : 'w-2 h-2'} rounded-full bg-emerald-500 shrink-0`} />
                <span>{stockCount} in stock</span>
              </span>
            )}
          </div>

          {/* Price */}
          <div className="text-right">
            <span className={`${isFacebookOrTikTok ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'} font-black text-[#0F172A] font-mono tracking-tight`}>
              ₦{Number(listing.price).toLocaleString()}
            </span>
          </div>
        </div>

        {/* Action Buttons: Preview & Buy Now */}
        <div className={`grid grid-cols-2 ${isFacebookOrTikTok ? 'gap-1.5 pt-0.5' : 'gap-2 pt-1'} w-full`}>
          {/* Preview Button */}
          <button
            type="button"
            onClick={() => onSelect(listing)}
            className={`w-full ${isFacebookOrTikTok ? 'min-h-[32px] sm:min-h-[34px] py-1.5 px-2 text-[11px] sm:text-xs rounded-lg gap-1' : 'min-h-[40px] py-2.5 px-2.5 text-xs rounded-xl gap-1.5'} flex items-center justify-center bg-white hover:bg-[#FAF9FF] text-[#0F172A] font-black border border-[#EDE9FE] hover:border-[#7C3AED] transition cursor-pointer shadow-xs whitespace-nowrap zenet-btn-interactive`}
          >
            <Eye className={`${isFacebookOrTikTok ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-[#7C3AED] shrink-0`} />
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
            className={`w-full ${isFacebookOrTikTok ? 'min-h-[32px] sm:min-h-[34px] py-1.5 px-2 text-[11px] sm:text-xs rounded-lg gap-1' : 'min-h-[40px] py-2.5 px-2.5 text-xs rounded-xl gap-1.5'} flex items-center justify-center font-black transition cursor-pointer whitespace-nowrap zenet-btn-interactive ${
              isSoldOut
                ? 'bg-[#FAF9FF] hover:bg-[#F3EEFF] text-[#64748B] border border-[#EDE9FE]'
                : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-xs'
            }`}
          >
            <Lock className={`${isFacebookOrTikTok ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-white/90 shrink-0`} />
            <span>{isSoldOut ? 'Sold Out' : 'Buy Now'}</span>
          </button>
        </div>

      </div>

    </div>
  );
});
