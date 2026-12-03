import { parseAndVerifyToken, getDb, ensureServerAuthenticated, doc, getDoc } from './_firebase';

export const handler = async (event: any) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-paystack-signature',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  try {
    const authHeader = event.headers?.authorization || event.headers?.Authorization;
    const verifiedUser = await parseAndVerifyToken(authHeader);
    if (!verifiedUser) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({ success: false, error: 'Authentication required to initialize payment.' })
      };
    }

    const rawSecretKey = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET || process.env.PAYSTACK_KEY || '';
    const paystackSecretKey = rawSecretKey ? rawSecretKey.trim().replace(/^['"`]|['"`]$/g, '').trim() : '';

    const rawPub = process.env.VITE_PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC_KEY || '';
    let paystackPublicKey = rawPub ? rawPub.trim().replace(/^['"`]|['"`]$/g, '').trim() : '';

    if (!paystackPublicKey && paystackSecretKey) {
      if (paystackSecretKey.startsWith('sk_live_')) {
        paystackPublicKey = paystackSecretKey.replace('sk_live_', 'pk_live_');
      } else if (paystackSecretKey.startsWith('sk_test_')) {
        paystackPublicKey = paystackSecretKey.replace('sk_test_', 'pk_test_');
      } else if (paystackSecretKey.startsWith('sk_')) {
        paystackPublicKey = paystackSecretKey.replace(/^sk_/, 'pk_');
      }
    }

    if (!paystackSecretKey || !paystackSecretKey.startsWith('sk_')) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'PAYSTACK_SECRET_KEY is missing or not configured in Netlify environment variables.'
        })
      };
    }

    let payload: any = {};
    try {
      payload = typeof event.body === 'string' ? JSON.parse(event.body || '{}') : (event.body || {});
    } catch {
      payload = {};
    }

    const { listingId, listingTitle, priceNaira, buyerEmail, currency, callbackUrl, isWalletFunding } = payload;

    const reqCurrency = String(currency || 'NGN').toUpperCase();
    if (reqCurrency !== 'NGN') {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ success: false, error: 'Only NGN currency is supported.' })
      };
    }

    let authoritativePriceNaira = Number(priceNaira);
    const isLogProduct = !isWalletFunding && listingId && listingId !== 'WALLET_FUNDING';

    if (isLogProduct) {
      await ensureServerAuthenticated();
      const db = getDb();
      if (!db) {
        return {
          statusCode: 500,
          headers,
          body: JSON.stringify({ success: false, error: 'Database unavailable.' })
        };
      }
      const listingSnap = await getDoc(doc(db, 'listings', String(listingId)));
      if (!listingSnap.exists()) {
        return {
          statusCode: 404,
          headers,
          body: JSON.stringify({ success: false, error: 'Listing not found.' })
        };
      }
      authoritativePriceNaira = Number(listingSnap.data().price || 0);
    }

    if (!authoritativePriceNaira || isNaN(authoritativePriceNaira) || authoritativePriceNaira < 100) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ success: false, error: 'Valid amount (minimum ₦100) is required' })
      };
    }

    const effectiveEmail = (verifiedUser.email || buyerEmail || '').trim().toLowerCase();
    if (!effectiveEmail) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ success: false, error: 'Verified user email is required' })
      };
    }

    const reference = `PST_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const amountInKobo = Math.round(authoritativePriceNaira * 100);

    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paystackSecretKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: effectiveEmail,
        amount: amountInKobo,
        currency: 'NGN',
        reference: reference,
        callback_url: callbackUrl,
        metadata: {
          userId: verifiedUser.uid,
          isWalletFunding: Boolean(isWalletFunding),
          expectedAmountNaira: authoritativePriceNaira,
          expectedAmountKobo: amountInKobo,
          listingId: listingId || 'WALLET_FUNDING',
          listingTitle: listingTitle || 'Wallet Funding Deposit',
          buyerEmail: effectiveEmail
        }
      })
    });

    const paystackData: any = await paystackRes.json();

    if (paystackData.status && paystackData.data) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          authorization_url: paystackData.data.authorization_url,
          access_code: paystackData.data.access_code,
          reference: paystackData.data.reference,
          publicKey: paystackPublicKey || '',
          mode: 'live_paystack'
        })
      };
    } else {
      console.error('[Netlify Paystack Initialize Error]', paystackData);
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          success: false,
          error: paystackData.message || 'Paystack checkout session initialization failed.'
        })
      };
    }
  } catch (err: any) {
    console.error('Error in Netlify paystack-initialize:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        success: false,
        error: err.message || 'Paystack initialization failed'
      })
    };
  }
};
