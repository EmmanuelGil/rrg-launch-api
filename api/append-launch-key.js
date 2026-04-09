// api/append-launch-key.js
// Vercel serverless function — appends a launch_key to a Klaviyo profile's
// launch_keys_subscribed property without overwriting existing values.

const KLAVIYO_API_KEY = process.env.KLAVIYO_PRIVATE_KEY;
const KLAVIYO_API_VER = '2024-10-15';
const BASE = 'https://a.klaviyo.com/api';

async function getProfileByEmail(email) {
  const url = `${BASE}/profiles/?filter=equals(email,"${encodeURIComponent(email)}")`;
  const res = await fetch(url, {
    headers: {
      'Authorization': `Klaviyo-API-Key ${KLAVIYO_API_KEY}`,
      'revision': KLAVIYO_API_VER,
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.data && data.data[0] ? data.data[0] : null;
}

async function updateProfile(profileId, launchKeysSubscribed) {
  const res = await fetch(`${BASE}/profiles/${profileId}/`, {
    method: 'PATCH',
    headers: {
      'Authorization': `Klaviyo-API-Key ${KLAVIYO_API_KEY}`,
      'revision': KLAVIYO_API_VER,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      data: {
        type: 'profile',
        id: profileId,
        attributes: {
          properties: {
            launch_keys_subscribed: launchKeysSubscribed,
          },
        },
      },
    }),
  });
  return res.ok;
}

export default async function handler(req, res) {
  // CORS — allow requests from Red Rooster Golf storefront
  res.setHeader('Access-Control-Allow-Origin', 'https://redroostergolf.com');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email, launch_key } = req.body;

  if (!email || !launch_key) {
    return res.status(400).json({ error: 'email and launch_key are required' });
  }

  // 1 — Find profile
  const profile = await getProfileByEmail(email);
  if (!profile) {
    // Profile doesn't exist yet — it will be created by the subscribe call in the JS
    // Just return success, the subscribe call will create it
    return res.status(200).json({ ok: true, note: 'profile_not_found_yet' });
  }

  // 2 — Get existing launch_keys_subscribed
  const existing = profile.attributes.properties?.launch_keys_subscribed || '';
  const keys = existing ? existing.split(',').map(k => k.trim()) : [];

  // 3 — Append if not already present
  if (!keys.includes(launch_key)) {
    keys.push(launch_key);
  }

  // 4 — Update profile
  const updated = await updateProfile(profile.id, keys.join(','));
  if (!updated) {
    return res.status(500).json({ error: 'Failed to update profile' });
  }

  return res.status(200).json({ ok: true, launch_keys_subscribed: keys.join(',') });
}
