import { getDb, doc, getDoc, setDoc, deleteDoc, ensureServerAuthenticated, parseAndVerifyToken } from './_firebase';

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

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const authHeader = event.headers?.authorization || event.headers?.Authorization;
    const verifiedUser = parseAndVerifyToken(authHeader);

    let payload: any = {};
    try {
      payload = typeof event.body === 'string' ? JSON.parse(event.body || '{}') : (event.body || {});
    } catch {
      payload = {};
    }

    const { targetUid, newRole } = payload;
    const callerEmail = (payload.callerEmail || verifiedUser?.email || '').trim().toLowerCase();

    if (!targetUid || !newRole) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Target user ID and new role are required' })
      };
    }

    const OWNER_EMAILS = [
      'azeezmusharaf4@gmail.com',
      'muzenteofficial001@gmail.com',
      'azeezmusharaf@gmail.com',
      'zenethubifficial@gmail.com',
      'zenethubofficial@gmail.com',
      'zenet-backend-service@zenetmarketplace.internal'
    ];
    const OWNER_UIDS = [
      'LAn8Lec9ccT6rGEiDdylF8FfPZZ2',
      '6nTqAgRTFkYoIUmlZwUN52rRmwt2',
      'SO3NblzYl2cQGoYtxuf58Wq1kOw1',
      '4Ro7kMiKr5bFZFHpMGT5OOzqv5N2',
      'sim-owner-azeez'
    ];

    const isOwnerByEmail = (email?: string) => email && OWNER_EMAILS.includes(email.toLowerCase());
    const isOwnerByUid = (uid?: string) => uid && OWNER_UIDS.includes(uid);

    const isVerifiedOwner = (verifiedUser && (isOwnerByEmail(verifiedUser.email) || isOwnerByUid(verifiedUser.uid))) || isOwnerByEmail(callerEmail);
    if (!isVerifiedOwner) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ error: 'Forbidden: Access Denied. Only authorized website Owners can manage administrator roles.' })
      };
    }

    const standardizedRole = (newRole === 'admin') ? 'admin' : (newRole === 'seller' ? 'seller' : 'buyer');

    // 1. Authenticate backend service to bypass permission issues
    await ensureServerAuthenticated();

    const db = getDb();
    if (!db) {
      throw new Error('Database instance unavailable');
    }

    const nowIso = new Date().toISOString();
    const userRef = doc(db, 'users', targetUid);
    const adminRef = doc(db, 'admins', targetUid);

    let targetEmail = '';
    let targetName = '';
    try {
      const uSnap = await getDoc(userRef);
      if (uSnap.exists()) {
        const uData = uSnap.data();
        targetEmail = uData.email || '';
        targetName = uData.displayName || uData.username || '';
      }
    } catch (e) {
      console.warn('[Admin Role] Target user lookup notice:', e);
    }

    // Guard: Primary Owner cannot be demoted or removed
    if (standardizedRole !== 'admin') {
      if (
        targetUid === '4Ro7kMiKr5bFZFHpMGT5OOzqv5N2' ||
        targetUid === 'LAn8Lec9ccT6rGEiDdylF8FfPZZ2' ||
        isOwnerByEmail(targetEmail) ||
        targetEmail.toLowerCase() === 'azeezmusharaf4@gmail.com'
      ) {
        return {
          statusCode: 403,
          headers,
          body: JSON.stringify({ error: 'Forbidden: Primary Owner and Service Account cannot be demoted or removed.' })
        };
      }
    }

    // 2. Persist in users collection
    await setDoc(userRef, {
      role: standardizedRole,
      roleUpdatedAt: nowIso,
      roleUpdatedBy: verifiedUser?.email || callerEmail || 'owner',
      updatedAt: nowIso
    }, { merge: true });

    // 3. Dual-sync in admins collection
    if (standardizedRole === 'admin') {
      await setDoc(adminRef, {
        uid: targetUid,
        email: targetEmail,
        displayName: targetName,
        role: 'admin',
        grantedAt: nowIso,
        grantedBy: verifiedUser?.email || callerEmail || 'azeezmusharaf4@gmail.com',
        updatedAt: nowIso
      }, { merge: true });
    } else {
      await deleteDoc(adminRef).catch(() => {});
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        message: `User role permanently updated to ${standardizedRole}`,
        targetUid,
        newRole: standardizedRole
      })
    };
  } catch (err: any) {
    console.error('[Admin Role Netlify] Error updating role:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message || 'Failed to update user role' })
    };
  }
};
