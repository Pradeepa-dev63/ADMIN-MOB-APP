import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { API_URL } from '../config';
import { loadAdminSession } from './adminSession';

async function request(method, path, form) {
  const session = await loadAdminSession();

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        'x-client': 'mobile',
        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
        // no Content-Type for uploads: fetch adds it together with the boundary
      },
      body: form,
    });
  } catch (e) {
    console.log('Request failed:', method, `${API_URL}${path}`, e);
    throw new Error(`Cannot reach the server (${e.message}) at ${API_URL}${path}`);
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    // no JSON body
  }

  if (!response.ok) {
    const error = new Error(data.message || 'Something went wrong. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

// Adds a picture chosen with expo-image-picker to a FormData (phone and web)
async function addPicture(form, field, asset, index) {
  const mime = asset.mimeType || 'image/jpeg';
  const ext = mime.split('/')[1] === 'png' ? 'png' : mime.split('/')[1] === 'webp' ? 'webp' : 'jpg';
  const name = asset.fileName || `picture-${Date.now()}-${index}.${ext}`;

  if (Platform.OS === 'web') {
    const blob = asset.file || (await (await fetch(asset.uri)).blob());
    form.append(field, blob, name);
  } else {
    // Expo's fetch cannot send the old { uri, name, type } object.
    // It needs something with a bytes() method, so we read the file with expo-file-system.
    const file = new File(asset.uri);
    form.append(field, { name, type: mime, bytes: () => file.bytes() });
  }
}

export async function fetchCategories() {
  const data = await request('GET', '/api/catalog/categories');
  return data.categories || [];
}

export async function fetchProducts() {
  const data = await request('GET', '/api/catalog/products');
  return data.products || [];
}

export async function uploadCategory({ name, emoji, asset }) {
  const form = new FormData();
  form.append('name', name);
  if (emoji) form.append('emoji', emoji);
  await addPicture(form, 'image', asset, 0);
  return request('POST', '/api/catalog/categories', form);
}

export async function uploadBanner({ title, kicker, offerText, asset }) {
  const form = new FormData();
  form.append('title', title);
  if (kicker) form.append('kicker', kicker);
  if (offerText) form.append('offerText', offerText);
  await addPicture(form, 'image', asset, 0);
  return request('POST', '/api/catalog/banners', form);
}

export async function uploadProduct({ name, unit, price, off, categoryId, assets }) {
  const form = new FormData();
  form.append('name', name);
  if (unit) form.append('unit', unit);
  form.append('price', String(price));
  form.append('off', String(off || 0));
  form.append('category', categoryId);
  form.append('isPopular', 'true'); // the customer Home screen shows popular products
  for (let i = 0; i < assets.length; i += 1) {
    await addPicture(form, 'images', assets[i], i);
  }
  return request('POST', '/api/catalog/products', form);
}