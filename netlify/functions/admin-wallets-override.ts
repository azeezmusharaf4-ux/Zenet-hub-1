import { getDb, ensureServerAuthenticated, doc, getDoc, setDoc, collection, query, where, getDocs, runTransaction, parseAndVerifyToken, isAuthorizedOwnerEmail, isAuthorizedOwnerUid } from './_firebase';
import { sendWalletDepositSuccessEmail, sendWalletTransactionSuccessEmail } from '../../src/server/emailService';

export const handler = async (event: any) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-caller-email, x-admin-email',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const authHeader = event.headers?.authorization || event.headers?.Authorization;
    const verifiedUser = await parseAndVerifyToken(authHeader);

    let body: any = {};
    if (typeof event.body === 'string') {
      try {
        body = JSON.parse(event.body);
      } catch {
        body = {};
      }
    } else if (event.body) {
      body = event.body;
    }

    const targetUid = body.targetUid || event.queryStringParameters?.targetUid || '';
    const targetEmail = body.targetEmail || event.queryStringParameters?.targetEmail || '';
    const action = body.action || event.queryStringParameters?.action || 'set';
    const amount = body.amount !== undefined ? body.amount : event.queryStringParameters?.amount;
    const reason = (body.reason || event.queryStringParameters?.reason || 'Manual Admin Wallet Balance Override').trim();

    const isAuthorizedOwner = Boolean(
      verifiedUser && (isAuthorizedOwnerEmail(verifiedUser.email) || isAuthorizedOwnerUid(verifiedUser.uid))
    );

    if (!isAuthorizedOwner) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'Forbidden: Access Denied. Only an authenticated Owner is authorized to access the Admin Wallet Override tool.'
        })
      };
    }

    if (!targetUid && !targetEmail) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'Target user ID or email is required for wallet balance override.'
        })
      };
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount < 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'A valid non-negative amount must be specified.'
        })
      };
    }

    if (!['set', 'add', 'deduct'].includes(action)) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'Invalid action specified. Must be "set", "add", or "deduct".'
        })
      };
    }

    await ensureServerAuthenticated();
    const db = getDb();
    if (!db) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'Database service is not initialized.'
        })
      };
    }

    let resolvedUid = targetUid;
    let targetUserData: any = null;

    if (resolvedUid) {
      const userRef = doc(db, 'users', resolvedUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        targetUserData = userSnap.data();
      }
    }

    if (!targetUserData && targetEmail) {
      const normalizedTargetEmail = targetEmail.trim().toLowerCase();
      const usersQ = query(collection(db, 'users'), where('email', '==', normalizedTargetEmail));
      const usersSnap = await getDocs(usersQ);
      if (!usersSnap.empty) {
        resolvedUid = usersSnap.docs[0].id;
        targetUserData = usersSnap.docs[0].data();
      }
    }

    if (!resolvedUid) {
      return {
        statusCode: 404,
        headers,
        body: JSON.stringify({
          success: false,
          error: 'Target user could not be found in Firestore database.'
        })
      };
    }

    const userDocRef = doc(db, 'users', resolvedUid);
    const walletDocRef = doc(db, 'wallets', resolvedUid);
    const resolvedEmail = targetUserData?.email || targetEmail || '';
    const adminActorEmail = verifiedUser!.email || 'owner';
    const txId = `OVERRIDE_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const txDocRef = doc(db, 'wallet_transactions', txId);

    let previousBalance = 0;
    let newBalance = 0;

    await runTransaction(db, async (tx) => {
      const uSnap = await tx.get(userDocRef);
      const wSnap = await tx.get(walletDocRef);
      const uD = uSnap.exists() ? uSnap.data() : {};
      const wD = wSnap.exists() ? wSnap.data() : {};
      const uBal = Number(uD.walletBalance ?? uD.balance ?? 0);
      const wBal = Number(wD.walletBalance ?? wD.balance ?? 0);
      previousBalance = Math.max(uBal, wBal);

      if (action === 'set') {
        newBalance = numericAmount;
      } else if (action === 'add') {
        newBalance = previousBalance + numericAmount;
      } else if (action === 'deduct') {
        newBalance = Math.max(0, previousBalance - numericAmount);
      }

      const nowIso = new Date().toISOString();
      if (uSnap.exists()) {
        tx.update(userDocRef, {
          walletBalance: newBalance,
          balance: newBalance,
          lastWalletOverrideAt: nowIso,
          lastWalletOverrideBy: adminActorEmail,
          updatedAt: nowIso
        });
      } else {
        tx.set(userDocRef, {
          uid: resolvedUid,
          walletBalance: newBalance,
          balance: newBalance,
          email: resolvedEmail,
          createdAt: nowIso,
          lastWalletOverrideAt: nowIso,
          lastWalletOverrideBy: adminActorEmail,
          updatedAt: nowIso
        }, { merge: true });
      }

      tx.set(walletDocRef, {
        userId: resolvedUid,
        userEmail: resolvedEmail,
        walletBalance: newBalance,
        balance: newBalance,
        updatedAt: nowIso
      }, { merge: true });

      tx.set(txDocRef, {
        id: txId,
        userId: resolvedUid,
        userEmail: resolvedEmail,
        amount: Math.abs(newBalance - previousBalance),
        previousBalance,
        newBalance,
        action,
        type: action === 'deduct' ? 'deduction' : 'deposit',
        method: 'admin_wallet_override',
        status: 'successful',
        adminEmail: adminActorEmail,
        reason: reason || 'Manual Admin Wallet Balance Override',
        date: nowIso,
        createdAt: nowIso
      });
    });

    // Asynchronously dispatch email notification to user if email is known
    if (resolvedEmail && resolvedEmail.includes('@')) {
      const isCreditAction = action === 'credit' || (action === 'set' && newBalance >= previousBalance);
      const diffAmount = Math.abs(newBalance - previousBalance);
      if (diffAmount > 0) {
        if (isCreditAction) {
          await sendWalletDepositSuccessEmail({
            to: resolvedEmail,
            amount: diffAmount,
            previousBalance,
            newBalance,
            reference: txId,
            paymentMethod: 'Account Credit (Admin Override)',
            db
          }).catch(() => {});
        } else {
          await sendWalletTransactionSuccessEmail({
            to: resolvedEmail,
            type: 'debit',
            amount: diffAmount,
            previousBalance,
            newBalance,
            description: reason || 'Account Balance Adjustment',
            reference: txId,
            db
          }).catch(() => {});
        }
      }
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        message: `Successfully overridden wallet balance for ${resolvedEmail || resolvedUid}. Updated from ₦${previousBalance.toLocaleString()} to ₦${newBalance.toLocaleString()}.`,
        targetUid: resolvedUid,
        targetEmail: resolvedEmail,
        previousBalance,
        newBalance,
        action,
        amount: numericAmount,
        txId
      })
    };
  } catch (err: any) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        success: false,
        error: err.message || 'Internal error processing admin wallet override'
      })
    };
  }
};
