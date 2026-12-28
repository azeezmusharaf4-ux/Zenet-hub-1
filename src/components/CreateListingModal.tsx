import React, { useState, useRef } from 'react';
import { User } from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../lib/firebase';
import { processAndCompressImage } from '../lib/imageUtils';
import { CategoryType, AccountListing, UserProfile } from '../types';
import { isAuthorizedOwner } from '../lib/authorizedOwners';
import { PlatformIcon } from './PlatformIcon';
import { X, PlusCircle, ShieldCheck, Sparkles, Image, Check, AlertCircle, Key, Lock, Eye, EyeOff, Info, Edit, Trash2, Upload } from 'lucide-react';

interface CreateListingModalProps {
  user: User | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onSubmit: (
    listingData: Omit<AccountListing, 'id' | 'createdAt' | 'sellerId'>,
    inventoryList?: any[]
  ) => Promise<void>;
}

export const CreateListingModal: React.FC<CreateListingModalProps> = ({
  user,
  userProfile,
  onClose,
  onSubmit
}) => {
  const [category, setCategory] = useState<CategoryType>('Facebook');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState<string>('95000');
  const [followers, setFollowers] = useState('');
  const [accountAge, setAccountAge] = useState('3 Years Old');
  const [pva, setPva] = useState(true);
  const [twoFactor, setTwoFactor] = useState(true);
  const [monetized, setMonetized] = useState(false);
  const [warrantyDays, setWarrantyDays] = useState<number>(7);
  const [country, setCountry] = useState('Nigeria');
  const [niche, setNiche] = useState('General / Marketing');
  const [description, setDescription] = useState('');
  const [sellerWhatsapp, setSellerWhatsapp] = useState(userProfile?.whatsapp || '');
  const [sellerTelegram, setSellerTelegram] = useState(userProfile?.telegram || '');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Private Digital Product Details Credentials
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [recoveryInfo, setRecoveryInfo] = useState('');
  const [twoFactorSecretKey, setTwoFactorSecretKey] = useState('');
  const [twoFactorBackupCodes, setTwoFactorBackupCodes] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [customFields, setCustomFields] = useState<{ id: string; label: string; value: string }[]>([]);

  const handleAddCustomField = (presetLabel?: string) => {
    setCustomFields(prev => [
      ...prev,
      {
        id: 'cf_' + Math.random().toString(36).substr(2, 7),
        label: presetLabel || '',
        value: ''
      }
    ]);
  };

  const handleUpdateCustomField = (id: string, field: 'label' | 'value', text: string) => {
    setCustomFields(prev => prev.map(cf => cf.id === id ? { ...cf, [field]: text } : cf));
  };

  const handleRemoveCustomField = (id: string) => {
    setCustomFields(prev => prev.filter(cf => cf.id !== id));
  };

  // Multi-stock inventory state
  const [inventoryAccounts, setInventoryAccounts] = useState<any[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const resetAllFormState = () => {
    setCategory('Facebook');
    setTitle('');
    setPrice('95000');
    setFollowers('');
    setAccountAge('3 Years Old');
    setPva(true);
    setTwoFactor(true);
    setMonetized(false);
    setWarrantyDays(7);
    setCountry('Nigeria');
    setNiche('General / Marketing');
    setDescription('');
    setImageUrl('');
    setUploadingImage(false);
    setImageUploadError('');
    setAccountEmail('');
    setAccountPassword('');
    setRecoveryInfo('');
    setTwoFactorSecretKey('');
    setTwoFactorBackupCodes('');
    setAdditionalInstructions('');
    setCustomFields([]);
    setInventoryAccounts([]);
    setEditingIndex(null);
    setError('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setImageUploadError('Please select a valid image file (PNG, JPG, or WEBP).');
      e.target.value = '';
      return;
    }

    setUploadingImage(true);
    setImageUploadError('');

    try {
      // 1. Instant compressed data URL so preview appears immediately and persists reliably in Firestore
      const compressedDataUrl = await processAndCompressImage(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.82
      });

      setImageUrl(compressedDataUrl);

      // 2. Try syncing to Firebase Storage quickly (fallback to compressed data URL on timeout/network failure)
      try {
        const response = await fetch(compressedDataUrl);
        const blob = await response.blob();
        const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const folderId = user?.uid || 'seller';
        const fileRef = ref(storage, `product-images/${folderId}/${Date.now()}_${cleanName}`);
        const uploadPromise = uploadBytes(fileRef, blob).then((snap) => getDownloadURL(snap.ref));
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
        const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);

        if (downloadUrl && typeof downloadUrl === 'string') {
          setImageUrl((prev) => (prev === compressedDataUrl ? downloadUrl : prev));
        }
      } catch (storageErr) {
        console.warn('Storage upload fallback to compressed image:', storageErr);
      }
    } catch (err: any) {
      setImageUploadError(err?.message || 'Failed to process selected image.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = () => {
    setImageUrl('');
    setImageUploadError('');
  };

  // Check if form has modified/unsaved data
  const hasUnsavedChanges = Boolean(
    title.trim() || 
    price !== '95000' || 
    description.trim() || 
    accountEmail.trim() || 
    accountPassword.trim() || 
    recoveryInfo.trim() || 
    twoFactorSecretKey.trim() ||
    twoFactorBackupCodes.trim() || 
    additionalInstructions.trim() || 
    imageUrl.trim() ||
    inventoryAccounts.length > 0
  );

  const handleRequestClose = () => {
    if (hasUnsavedChanges) {
      setShowCancelConfirm(true);
    } else {
      resetAllFormState();
      onClose();
    }
  };

  const handleAddAccountToInventory = () => {
    if (!accountEmail.trim()) {
      alert('Please provide an Email or Username or Delivery Code for the stock item.');
      return;
    }

    const emailLower = accountEmail.trim().toLowerCase();
    const isDuplicate = inventoryAccounts.some((item, index) => 
      index !== editingIndex && (item.accountEmail || '').toLowerCase().trim() === emailLower
    );
    if (isDuplicate) {
      alert('This account email/username is already in your inventory list for this listing. Duplicate accounts are not allowed.');
      return;
    }

    const deliveryFields: { label: string; value: string }[] = [];
    if (accountEmail.trim()) deliveryFields.push({ label: 'Gmail/Login', value: accountEmail.trim() });
    if (accountPassword.trim()) deliveryFields.push({ label: 'Password', value: accountPassword.trim() });
    if (recoveryInfo.trim()) deliveryFields.push({ label: 'Recovery Info', value: recoveryInfo.trim() });
    if (twoFactorSecretKey.trim()) deliveryFields.push({ label: 'Two-Factor Authenticator', value: twoFactorSecretKey.trim() });
    if (twoFactorBackupCodes.trim()) deliveryFields.push({ label: '2FA Backup Codes', value: twoFactorBackupCodes.trim() });
    customFields.forEach(cf => {
      if (cf.label.trim() && cf.value.trim()) {
        deliveryFields.push({ label: cf.label.trim(), value: cf.value.trim() });
      }
    });
    if (additionalInstructions.trim()) deliveryFields.push({ label: 'Additional Instructions', value: additionalInstructions.trim() });

    const currentAccount: Record<string, any> = {
      id: editingIndex !== null ? inventoryAccounts[editingIndex].id : 'inv_' + Math.random().toString(36).substr(2, 9),
      accountEmail: accountEmail.trim(),
      accountPassword: accountPassword.trim(),
      recoveryInfo: recoveryInfo.trim(),
      twoFactorSecretKey: twoFactorSecretKey.trim(),
      twoFactorBackupCodes: twoFactorBackupCodes.trim(),
      backupCodes: twoFactorBackupCodes.trim() || twoFactorSecretKey.trim(),
      additionalInstructions: additionalInstructions.trim(),
      delivery_value: accountEmail.trim() + (accountPassword.trim() ? ` | ${accountPassword.trim()}` : ''),
      deliveryFields,
      customFields,
      status: 'Available'
    };

    customFields.forEach(cf => {
      if (cf.label.trim() && cf.value.trim()) {
        currentAccount[cf.label.trim()] = cf.value.trim();
      }
    });

    if (editingIndex !== null) {
      const updated = [...inventoryAccounts];
      updated[editingIndex] = currentAccount;
      setInventoryAccounts(updated);
      setEditingIndex(null);
    } else {
      setInventoryAccounts([...inventoryAccounts, currentAccount]);
    }

    // Reset inputs for next account
    setAccountEmail('');
    setAccountPassword('');
    setRecoveryInfo('');
    setTwoFactorSecretKey('');
    setTwoFactorBackupCodes('');
    setAdditionalInstructions('');
    setCustomFields([]);
  };

  const handleEditAccountLocal = (index: number) => {
    const acc = inventoryAccounts[index];
    setEditingIndex(index);
    setAccountEmail(acc.accountEmail || '');
    setAccountPassword(acc.accountPassword || '');
    setRecoveryInfo(acc.recoveryInfo || '');
    setTwoFactorSecretKey(acc.twoFactorSecretKey || '');
    setTwoFactorBackupCodes(acc.twoFactorBackupCodes || acc.backupCodes || '');
    setAdditionalInstructions(acc.additionalInstructions || '');
    setCustomFields(Array.isArray(acc.customFields) ? acc.customFields : []);
  };

  const handleRemoveAccountLocal = (index: number) => {
    if (confirm(`Remove Account #${index + 1}?`)) {
      setInventoryAccounts(prev => prev.filter((_, idx) => idx !== index));
      if (editingIndex === index) {
        setEditingIndex(null);
        setAccountEmail('');
        setAccountPassword('');
        setRecoveryInfo('');
        setTwoFactorSecretKey('');
        setTwoFactorBackupCodes('');
        setAdditionalInstructions('');
        setCustomFields([]);
      } else if (editingIndex !== null && editingIndex > index) {
        setEditingIndex(editingIndex - 1);
      }
    }
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('You must be logged in to post an account listing.');
      return;
    }

    if (userProfile?.role === 'buyer') {
      setError('Account restriction: Only verified Sellers and Administrators can post listings on Zenet Hub. Please contact support/admin to upgrade your account role.');
      return;
    }

    if (!title.trim() || !price || Number(price) <= 0) {
      setError('Please provide a valid listing title and price.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Auto-add current typed fields if email is populated but not added yet
      let finalInventory = [...inventoryAccounts];
      const deliveryFields: { label: string; value: string }[] = [];
      if (accountEmail.trim()) deliveryFields.push({ label: 'Gmail/Login', value: accountEmail.trim() });
      if (accountPassword.trim()) deliveryFields.push({ label: 'Password', value: accountPassword.trim() });
      if (recoveryInfo.trim()) deliveryFields.push({ label: 'Recovery Info', value: recoveryInfo.trim() });
      if (twoFactorSecretKey.trim()) deliveryFields.push({ label: 'Two-Factor Authenticator', value: twoFactorSecretKey.trim() });
      if (twoFactorBackupCodes.trim()) deliveryFields.push({ label: '2FA Backup Codes', value: twoFactorBackupCodes.trim() });
      customFields.forEach(cf => {
        if (cf.label.trim() && cf.value.trim()) {
          deliveryFields.push({ label: cf.label.trim(), value: cf.value.trim() });
        }
      });
      if (additionalInstructions.trim()) deliveryFields.push({ label: 'Additional Instructions', value: additionalInstructions.trim() });

      const currentFormAccount: Record<string, any> = {
        id: editingIndex !== null ? inventoryAccounts[editingIndex].id : 'inv_' + Math.random().toString(36).substr(2, 9),
        accountEmail: accountEmail.trim(),
        accountPassword: accountPassword.trim(),
        recoveryInfo: recoveryInfo.trim(),
        twoFactorSecretKey: twoFactorSecretKey.trim(),
        twoFactorBackupCodes: twoFactorBackupCodes.trim(),
        backupCodes: twoFactorBackupCodes.trim() || twoFactorSecretKey.trim(),
        additionalInstructions: additionalInstructions.trim(),
        delivery_value: accountEmail.trim() + (accountPassword.trim() ? ` | ${accountPassword.trim()}` : ''),
        deliveryFields,
        customFields,
        status: 'Available' as const
      };

      customFields.forEach(cf => {
        if (cf.label.trim() && cf.value.trim()) {
          currentFormAccount[cf.label.trim()] = cf.value.trim();
        }
      });

      if (accountEmail.trim()) {
        if (editingIndex !== null) {
          finalInventory[editingIndex] = currentFormAccount;
        } else {
          finalInventory.push(currentFormAccount);
        }
      }

      const finalInventoryList = finalInventory.map(acc => ({
        ...acc,
        id: acc.id,
        status: 'Available' as const,
        accountEmail: acc.accountEmail || '',
        accountPassword: acc.accountPassword || '',
        notes: acc.recoveryInfo || acc.notes || '',
        recoveryInfo: acc.recoveryInfo || acc.notes || '',
        twoFactorSecretKey: acc.twoFactorSecretKey || '',
        twoFactorBackupCodes: acc.twoFactorBackupCodes || acc.backupCodes || '',
        backupCodes: acc.twoFactorBackupCodes || acc.backupCodes || '',
        additionalInstructions: acc.additionalInstructions || '',
        deliveryFields: Array.isArray(acc.deliveryFields) && acc.deliveryFields.length > 0 ? acc.deliveryFields : undefined
      }));

      const stockCount = finalInventoryList.filter(acc => acc.status === 'Available').length;

      const inventoryForDoc = finalInventoryList.map(acc => ({
        ...acc,
        id: acc.id,
        status: 'Available' as const,
        soldTo: null,
        orderId: null,
        soldAt: null
      }));

      // Keep single-stock fallback details in digitalProductDetails preserving all fields
      const mainDigitalDetails = finalInventoryList.length > 0 ? {
        ...finalInventoryList[0]
      } : {
        ...currentFormAccount
      };
      const isOwner = Boolean(
        isAuthorizedOwner(user, userProfile) ||
        userProfile?.role === 'owner'
      );
      const initialApprovalStatus: 'approved' | 'pending' = isOwner ? 'approved' : 'pending';
      const initialStatus: 'active' | 'reserved' = isOwner ? 'active' : 'reserved';

      await onSubmit({
        title: title.trim(),
        category,
        price: Number(price) || 0,
        followers: followers.trim() || 'N/A',
        accountAge: accountAge.trim() || 'Aged',
        pva,
        monetized,
        twoFactor,
        warrantyDays,
        country: country.trim() || 'Nigeria',
        niche: niche.trim() || 'General',
        description: description.trim() || 'No additional description provided.',
        creatorId: user.uid,
        createdBy: user.uid,
        creatorEmail: user.email || '',
        creatorRole: isOwner ? 'owner' : (userProfile?.role || 'admin'),
        sellerName: user.displayName || userProfile?.displayName || user.email?.split('@')[0] || 'Market Seller',
        sellerEmail: user.email || '',
        sellerWhatsapp: sellerWhatsapp.trim(),
        sellerTelegram: sellerTelegram.trim(),
        sellerRating: 5.0,
        sellerSalesCount: 1,
        status: initialStatus,
        approvalStatus: initialApprovalStatus,
        featured: false,
        imageUrl: imageUrl.trim(),
        images: imageUrl.trim() ? [imageUrl.trim()] : [],
        badges: [pva ? 'PVA Verified' : '', twoFactor ? '2FA Enabled' : '', monetized ? 'Monetized' : ''].filter(Boolean),
        stock: stockCount > 0 ? stockCount : 1,
        stockCount: stockCount > 0 ? stockCount : 1,
        inventory: inventoryForDoc,
        digitalProductDetails: mainDigitalDetails,
        ...(isOwner ? {
          approvedAt: new Date().toISOString(),
          approvedBy: user.email || 'Owner',
          approvedPrice: Number(price) || 0
        } : {})
      }, finalInventoryList);
      resetAllFormState();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create listing');
    } finally {
      setLoading(false);
    }
  };

  // RBAC Guard: Only Admins & Owner can list products
  const canManageProducts = userProfile?.role === 'admin' || isAuthorizedOwner(user, userProfile);

  if (!canManageProducts) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white border border-rose-200 rounded-2xl w-full max-w-md p-6 text-center shadow-2xl space-y-4">
          <div className="w-12 h-12 bg-rose-50 border border-rose-200 rounded-full flex items-center justify-center mx-auto text-rose-600">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black text-[#0F172A]">Access Restricted</h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Product creation and listing management are strictly reserved for authorized Admin accounts.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold py-2.5 px-4 rounded-xl transition cursor-pointer text-xs shadow-sm"
          >
            Return to Marketplace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto zenet-modal-backdrop">
      <div 
        className="bg-white border-0 sm:border border-[#EBE7F7] rounded-none sm:rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl my-0 sm:my-auto h-auto max-h-[88vh] sm:max-h-[90vh] flex flex-col relative text-[#0F172A] zenet-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="bg-[#F8F7FD] px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#EBE7F7] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <PlusCircle className="w-5 h-5 text-[#7C3AED] shrink-0" />
            <h2 className="font-extrabold text-[#0F172A] text-base sm:text-lg truncate">List Social Media Account</h2>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            className="p-1.5 sm:p-2 text-[#64748B] hover:text-[#0F172A] bg-white border border-[#EBE7F7] rounded-full transition cursor-pointer shadow-2xs shrink-0"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-3.5 sm:p-6 pb-28 sm:pb-6 overflow-y-auto overflow-x-hidden flex-1 space-y-4 sm:space-y-5 text-xs sm:text-sm">
          
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Category Picker */}
          <div>
            <label className="block text-[#64748B] font-semibold mb-2">Account Platform Category *</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {([
                'Facebook', 'Instagram', 'TikTok', 'YouTube', 'Gmail',
                'Twitter/X', 'Telegram', 'WhatsApp', 'Discord', 'Reddit',
                'Snapchat', 'LinkedIn', 'Pinterest', 'Threads', 'Other'
              ] as CategoryType[]).map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`py-2 px-2.5 rounded-full font-bold border transition text-xs cursor-pointer flex items-center justify-center gap-1.5 min-w-0 ${
                    category === cat
                      ? 'bg-[#EDE9FE] text-[#7C3AED] border-[#7C3AED] shadow-xs ring-2 ring-[#7C3AED]/20'
                      : 'bg-[#F8F7FD] text-[#64748B] border-[#EBE7F7] hover:border-[#7C3AED]/40 hover:text-[#0F172A]'
                  }`}
                >
                  <PlatformIcon category={cat} size="xs" />
                  <span className="truncate">{cat}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title & Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[#64748B] font-semibold mb-1">Listing Title *</label>
              <input
                type="text"
                placeholder="e.g., Monetized 120K Followers TikTok Account (USA Audience)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full bg-[#F8F7FD] text-[#0F172A] p-2.5 rounded-2xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[#64748B] font-semibold mb-1">Price (₦ Naira) *</label>
              <input
                type="number"
                min="1"
                placeholder="95000"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className="w-full bg-[#F8F7FD] text-[#0F172A] p-2.5 rounded-2xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-[#64748B] font-semibold mb-1">Account Description & Public Overview *</label>
            <textarea
              rows={3}
              placeholder="Describe account engagement, reach, audience demographics, monetization status, and general highlights for buyers..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#F8F7FD] text-[#0F172A] p-3 rounded-2xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white"
            />
          </div>

          {/* Small Product Image Upload Field directly under Description */}
          <div className="bg-[#F8F7FD] border border-[#EBE7F7] rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <Image className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>Product Image (Optional)</span>
              </label>
              <span className="text-[10px] text-[#64748B] font-medium">Shown on product card</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />

            {imageUrl ? (
              <div className="flex items-center justify-between gap-3 bg-white border border-[#EBE7F7] p-2 rounded-xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#DDD6FE] bg-[#F8F7FD] shrink-0">
                    <img
                      src={imageUrl}
                      alt="Product preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] truncate flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>{uploadingImage ? 'Syncing image...' : 'Image ready'}</span>
                    </p>
                    <p className="text-[10px] text-[#64748B] truncate">Saved with listing automatically</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1.5 bg-[#EDE9FE] hover:bg-[#DDD6FE] text-[#7C3AED] font-bold text-[11px] rounded-lg transition cursor-pointer disabled:opacity-50"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={handleRemoveImage}
                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold text-[11px] rounded-lg transition cursor-pointer disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-between gap-2 bg-white hover:bg-[#FAF8FE] border border-dashed border-[#DDD6FE] hover:border-[#7C3AED] px-3 py-2.5 rounded-xl transition cursor-pointer text-left disabled:opacity-50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-[#0F172A] truncate">
                      {uploadingImage ? 'Processing image...' : 'Upload Product Image'}
                    </span>
                    <span className="block text-[10px] text-[#64748B] truncate">
                      PNG, JPG or WEBP • Small thumbnail preview
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-extrabold text-[#7C3AED] bg-[#EDE9FE] px-2.5 py-1 rounded-lg shrink-0">
                  Choose File
                </span>
              </button>
            )}

            {imageUploadError && (
              <p className="text-[11px] text-rose-600 font-semibold">{imageUploadError}</p>
            )}
          </div>

          {/* Secure Digital Product Details Section (Multi-Stock Inventory Manager) */}
          <div className="bg-[#F8F7FD] border border-[#EBE7F7] p-4 sm:p-5 rounded-3xl space-y-4 shadow-xs relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EBE7F7] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#EDE9FE] border border-[#DDD6FE] flex items-center justify-center text-[#7C3AED]">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-[#0F172A] text-sm flex items-center gap-2">
                    Product Stock / Inventory
                    <span className="bg-white text-[#7C3AED] border border-[#DDD6FE] text-[10px] px-2 py-0.5 rounded-full uppercase font-bold flex items-center gap-1 shadow-2xs">
                      <Lock className="w-3 h-3 text-[#7C3AED]" /> Private Escrow
                    </span>
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Each stock item is unique and sold only once to one customer.
                  </p>
                </div>
              </div>

              {/* Stock Count Pill */}
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <div className="px-3 py-1 bg-white border border-[#DDD6FE] rounded-xl text-[#7C3AED] text-xs font-black flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-[#7C3AED] animate-pulse" />
                  <span>Available Stock: {inventoryAccounts.length}</span>
                </div>
              </div>
            </div>

            {/* Privacy Alert Banner */}
            <div className="bg-white border border-[#EBE7F7] p-3 rounded-2xl flex items-start gap-2.5 text-xs text-[#64748B] shadow-2xs">
              <ShieldCheck className="w-4 h-4 text-[#7C3AED] shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                <strong className="text-[#0F172A] font-bold">Confidential & Encrypted:</strong> Customers never see unused stock. Upon purchase, the server atomically reserves and reveals <span className="text-[#7C3AED] font-bold">exactly ONE unique item</span> to the buyer.
              </p>
            </div>

            {/* List of currently added accounts in the inventory */}
            {inventoryAccounts.length > 0 && (
              <div className="space-y-2 mb-4 bg-white p-3.5 rounded-2xl border border-[#EBE7F7] shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase font-black text-[#0F172A] tracking-wider flex items-center gap-1.5">
                    <span>Available Stock Items ({inventoryAccounts.length})</span>
                  </span>
                  <span className="text-[10px] text-[#64748B] font-semibold">
                    1 item sold per customer purchase
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1">
                  {inventoryAccounts.map((item, idx) => (
                    <div 
                      key={item.id}
                      className="bg-[#F8F7FD] border border-[#EBE7F7] hover:border-[#7C3AED]/40 p-2.5 rounded-xl flex items-center justify-between gap-3 text-xs transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="bg-[#EDE9FE] text-[#7C3AED] text-[10px] font-black px-2 py-0.5 rounded-md border border-[#DDD6FE]">
                            Item #{idx + 1}
                          </span>
                          <span className="text-[#0F172A] font-mono font-medium truncate max-w-[240px]">
                            {item.accountEmail || item.delivery_value || 'Stock Item'}
                          </span>
                          {item.accountPassword && (
                            <span className="text-[#64748B] font-mono text-[11px]">
                              • pass: ••••••
                            </span>
                          )}
                          {editingIndex === idx && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                              Editing
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditAccountLocal(idx)}
                          className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#EDE9FE] rounded-lg transition cursor-pointer"
                          title="Edit Stock Item"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveAccountLocal(idx)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Delete Stock Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stock Credentials Form */}
            <div className="bg-white p-3.5 rounded-2xl border border-[#EBE7F7] space-y-3.5 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-[#7C3AED] tracking-wider block">
                {editingIndex !== null ? `Edit Stock Item #${editingIndex + 1}` : 'Enter Single Stock Item Details'}
              </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#0F172A] text-xs font-bold mb-1">Stock Item Login / Email / Code *</label>
                    <input
                      type="text"
                      placeholder="e.g. CODE-001 or account@gmail.com"
                      value={accountEmail}
                      onChange={(e) => setAccountEmail(e.target.value)}
                      className="w-full bg-[#F8F7FD] text-[#0F172A] text-xs p-2.5 rounded-xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[#0F172A] text-xs font-bold mb-1">Account Password (If applicable)</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="e.g. AccountPass123!"
                        value={accountPassword}
                        onChange={(e) => setAccountPassword(e.target.value)}
                        className="w-full bg-[#F8F7FD] text-[#0F172A] text-xs p-2.5 pr-9 rounded-xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-2.5 text-[#64748B] hover:text-[#0F172A] transition cursor-pointer"
                        title={showPassword ? 'Hide Password' : 'Show Password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Dynamic Custom Delivery Fields */}
                <div className="space-y-2 pt-1 border-t border-[#EBE7F7]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[#0F172A] text-xs font-bold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>Custom Delivery Fields (Optional)</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddCustomField('Recovery Email')}
                        className="text-[10px] font-bold bg-[#EDE9FE] text-[#7C3AED] hover:bg-[#DDD6FE] px-2 py-0.5 rounded-lg transition cursor-pointer"
                      >
                        + Recovery Email
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddCustomField('Gmail Recovery Password')}
                        className="text-[10px] font-bold bg-[#EDE9FE] text-[#7C3AED] hover:bg-[#DDD6FE] px-2 py-0.5 rounded-lg transition cursor-pointer"
                      >
                        + Recovery Password
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddCustomField('Two-Factor Authenticator')}
                        className="text-[10px] font-bold bg-[#EDE9FE] text-[#7C3AED] hover:bg-[#DDD6FE] px-2 py-0.5 rounded-lg transition cursor-pointer"
                      >
                        + 2FA / TOTP
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddCustomField()}
                        className="text-[10px] font-bold bg-[#F1F0FB] text-[#475569] hover:bg-[#EBE7F7] px-2 py-0.5 rounded-lg transition cursor-pointer border border-[#E2E8F0]"
                      >
                        + Custom Field
                      </button>
                    </div>
                  </div>

                  {customFields.map((cf) => (
                    <div key={cf.id} className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[#F8F7FD] p-2 rounded-xl border border-[#EBE7F7]">
                      <input
                        type="text"
                        placeholder="Field Name (e.g. Recovery Email)"
                        value={cf.label}
                        onChange={(e) => handleUpdateCustomField(cf.id, 'label', e.target.value)}
                        className="w-full sm:w-2/5 bg-white text-[#0F172A] text-xs p-2 rounded-lg border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED]"
                      />
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          type="text"
                          placeholder="Delivery Value"
                          value={cf.value}
                          onChange={(e) => handleUpdateCustomField(cf.id, 'value', e.target.value)}
                          className="flex-1 min-w-0 bg-white text-[#0F172A] text-xs p-2 rounded-lg border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomField(cf.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer shrink-0"
                          title="Remove Field"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleAddAccountToInventory}
                    className="w-full bg-[#EDE9FE] hover:bg-[#DDD6FE] border border-[#DDD6FE] text-[#7C3AED] font-extrabold text-xs py-2.5 px-4 rounded-xl transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <PlusCircle className="w-4 h-4 text-[#7C3AED]" />
                    <span>{editingIndex !== null ? '💾 Save Item Changes' : '＋ Add This Item to Stock'}</span>
                  </button>
                </div>
              </div>
          </div>

          {/* Direct Seller Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#64748B] font-semibold mb-1">WhatsApp Number (Optional)</label>
              <input
                type="text"
                placeholder="e.g. +2348012345678"
                value={sellerWhatsapp}
                onChange={(e) => setSellerWhatsapp(e.target.value)}
                className="w-full bg-[#F8F7FD] text-[#0F172A] p-2.5 rounded-2xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[#64748B] font-semibold mb-1">Telegram Username (Optional)</label>
              <input
                type="text"
                placeholder="e.g. @zenet_seller"
                value={sellerTelegram}
                onChange={(e) => setSellerTelegram(e.target.value)}
                className="w-full bg-[#F8F7FD] text-[#0F172A] p-2.5 rounded-2xl border border-[#EBE7F7] focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>
          </div>

          {/* Submit & Cancel Actions */}
          <div className="pt-3 border-t border-[#EBE7F7] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleRequestClose}
              className="px-5 py-3 text-[#64748B] hover:text-[#0F172A] bg-[#F8F7FD] hover:bg-[#F2EFFC] border border-[#EBE7F7] rounded-full font-bold text-xs sm:text-sm transition cursor-pointer zenet-btn-interactive"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || uploadingImage}
              className="flex-1 bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-extrabold py-3 rounded-full shadow-md transition cursor-pointer disabled:opacity-50 text-xs sm:text-sm flex items-center justify-center gap-2 zenet-btn-interactive"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{loading ? 'Publishing Listing...' : uploadingImage ? 'Uploading Image...' : 'Publish Account Listing'}</span>
            </button>
          </div>

        </form>

        {/* Unsaved Changes Confirmation Dialog */}
        {showCancelConfirm && (
          <div className="absolute inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white border border-[#EBE7F7] p-6 rounded-3xl max-w-sm w-full space-y-4 shadow-2xl text-center">
              <div className="w-12 h-12 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-center mx-auto text-amber-500">
                <AlertCircle className="w-6 h-6" />
              </div>
              
              <div className="space-y-1">
                <h3 className="font-extrabold text-[#0F172A] text-base sm:text-lg">Unsaved Changes</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  You have unsaved changes. Are you sure you want to cancel?
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  className="py-2.5 px-3 bg-[#F8F7FD] hover:bg-[#F2EFFC] text-[#0F172A] border border-[#EBE7F7] rounded-xl font-bold text-xs transition cursor-pointer"
                >
                  Continue Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelConfirm(false);
                    onClose();
                  }}
                  className="py-2.5 px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-extrabold text-xs shadow-md transition cursor-pointer"
                >
                  Discard Changes
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
