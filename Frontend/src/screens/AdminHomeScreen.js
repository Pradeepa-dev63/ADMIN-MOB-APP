import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import {
  fetchCategories,
  fetchProducts,
  uploadBanner,
  uploadCategory,
  uploadProduct,
} from '../services/adminApi';

const GREEN = '#1F8F3A';
const MAX_BYTES = 5 * 1024 * 1024;

const TABS = [
  { key: 'category', label: 'Category' },
  { key: 'banner', label: 'Banner' },
  { key: 'product', label: 'Product' },
];

function Field({ label, ...props }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} placeholderTextColor="#89958C" {...props} />
    </View>
  );
}

export default function AdminHomeScreen({ user, onLogout }) {
  const displayName = user?.name || user?.email || 'Admin';

  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState('category');
  const [counts, setCounts] = useState({ categories: 0, products: 0 });
  const [categories, setCategories] = useState([]);

  // form fields
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [title, setTitle] = useState('');
  const [kicker, setKicker] = useState('');
  const [offerText, setOfferText] = useState('');
  const [unit, setUnit] = useState('');
  const [price, setPrice] = useState('');
  const [off, setOff] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [assets, setAssets] = useState([]);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }

  const loadCatalog = useCallback(async () => {
    try {
      const [cats, prods] = await Promise.all([fetchCategories(), fetchProducts()]);
      setCategories(cats);
      setCounts({ categories: cats.length, products: prods.length });
    } catch {
      // the counts are optional; uploading still works
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  function changeTab(next) {
    setTab(next);
    setAssets([]);
    setMessage(null);
  }

  async function pickPictures() {
    setMessage(null);

    if (Platform.OS !== 'web') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setMessage({ type: 'error', text: 'Allow photo access to choose a picture.' });
        return;
      }
    }

    const multiple = tab === 'product';
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: multiple,
      selectionLimit: multiple ? 5 : 1,
      quality: 0.8,
    });
    if (result.canceled) return;

    const picked = result.assets.slice(0, multiple ? 5 : 1);
    if (picked.some(asset => asset.fileSize && asset.fileSize > MAX_BYTES)) {
      setMessage({ type: 'error', text: 'Each picture must be 5 MB or smaller.' });
      return;
    }
    setAssets(picked);
  }

  function resetForm() {
    setName('');
    setEmoji('');
    setTitle('');
    setKicker('');
    setOfferText('');
    setUnit('');
    setPrice('');
    setOff('');
    setAssets([]);
  }

  async function handleUpload() {
    if (busy) return;
    setMessage(null);

    // check the form
    if (tab === 'category' && name.trim().length < 2) return setMessage({ type: 'error', text: 'Enter the category name.' });
    if (tab === 'banner' && !title.trim()) return setMessage({ type: 'error', text: 'Enter the banner title.' });
    if (tab === 'product') {
      if (!name.trim()) return setMessage({ type: 'error', text: 'Enter the product name.' });
      if (!price || Number.isNaN(Number(price))) return setMessage({ type: 'error', text: 'Enter a valid price.' });
      if (off && (Number(off) < 0 || Number(off) > 90)) return setMessage({ type: 'error', text: 'Discount must be 0 to 90.' });
      if (!categoryId) return setMessage({ type: 'error', text: 'Choose a category first.' });
    }
    if (assets.length === 0) return setMessage({ type: 'error', text: 'Choose a picture to upload.' });

    setBusy(true);
    try {
      if (tab === 'category') {
        await uploadCategory({ name: name.trim(), emoji: emoji.trim(), asset: assets[0] });
      } else if (tab === 'banner') {
        await uploadBanner({ title: title.trim(), kicker: kicker.trim(), offerText: offerText.trim(), asset: assets[0] });
      } else {
        await uploadProduct({
          name: name.trim(),
          unit: unit.trim(),
          price: Number(price),
          off: Number(off || 0),
          categoryId,
          assets,
        });
      }

      resetForm();
      setMessage({ type: 'ok', text: 'Uploaded! Reopen the Home tab in the customer app to see it.' });
      loadCatalog();
    } catch (error) {
      if (error.status === 401) {
        onLogout?.('Your session expired. Please sign in again.');
        return;
      }
      setMessage({ type: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>NEARSHOP ADMIN</Text>
            <Text style={styles.title} numberOfLines={1}>Hello, {displayName}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => onLogout?.()} style={styles.logout}>
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>

        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{counts.categories}</Text>
            <Text style={styles.statLabel}>Categories</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{counts.products}</Text>
            <Text style={styles.statLabel}>Products</Text>
          </View>
        </View>

        <Pressable style={styles.uploadButton} onPress={() => setShowForm(v => !v)}>
          <Text style={styles.uploadButtonText}>{showForm ? 'Close' : '＋  Upload image'}</Text>
        </Pressable>

        {showForm && (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>What are you uploading?</Text>

            <View style={styles.tabs}>
              {TABS.map(item => (
                <Pressable
                  key={item.key}
                  style={[styles.tab, tab === item.key && styles.tabActive]}
                  onPress={() => changeTab(item.key)}
                >
                  <Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>

            {tab === 'category' && (
              <>
                <Field label="Category name" value={name} onChangeText={setName} placeholder="Vegetables" />
                <Field label="Emoji (optional)" value={emoji} onChangeText={setEmoji} placeholder="🥦" />
              </>
            )}

            {tab === 'banner' && (
              <>
                <Field label="Title" value={title} onChangeText={setTitle} placeholder="GROCERIES & DRINKS" />
                <Field label="Small heading (optional)" value={kicker} onChangeText={setKicker} placeholder="FRESH & SAVE" />
                <Field label="Offer text (optional)" value={offerText} onChangeText={setOfferText} placeholder="50% off" />
              </>
            )}

            {tab === 'product' && (
              <>
                <Field label="Product name" value={name} onChangeText={setName} placeholder="Fresh Apple" />
                <Field label="Unit" value={unit} onChangeText={setUnit} placeholder="1 kg" />
                <Field label="Price (₹)" value={price} onChangeText={setPrice} placeholder="120" keyboardType="numeric" />
                <Field label="Discount % (optional)" value={off} onChangeText={setOff} placeholder="20" keyboardType="numeric" />

                <Text style={styles.label}>Category</Text>
                {categories.length === 0 ? (
                  <Text style={styles.hint}>No categories yet. Upload a category first.</Text>
                ) : (
                  <View style={styles.chips}>
                    {categories.map(cat => (
                      <Pressable
                        key={cat.id}
                        style={[styles.chip, categoryId === cat.id && styles.chipActive]}
                        onPress={() => setCategoryId(cat.id)}
                      >
                        <Text style={[styles.chipText, categoryId === cat.id && styles.chipTextActive]}>
                          {cat.emoji} {cat.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            )}

            <Pressable style={styles.pickButton} onPress={pickPictures}>
              <Text style={styles.pickText}>
                {assets.length ? 'Choose different picture(s)' : tab === 'product' ? 'Choose pictures (up to 5)' : 'Choose picture'}
              </Text>
            </Pressable>

            {assets.length > 0 && (
              <View style={styles.previewRow}>
                {assets.map(asset => (
                  <Image key={asset.uri} source={{ uri: asset.uri }} style={styles.preview} />
                ))}
              </View>
            )}

            {message && (
              <Text style={[styles.message, message.type === 'ok' ? styles.messageOk : styles.messageError]}>
                {message.text}
              </Text>
            )}

            <Pressable style={[styles.submit, busy && { opacity: 0.7 }]} onPress={handleUpload} disabled={busy}>
              {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Upload</Text>}
            </Pressable>
          </View>
        )}

        {!showForm && message?.type === 'ok' && <Text style={[styles.message, styles.messageOk]}>{message.text}</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F8F2' },
  content: { padding: 22, paddingTop: 62, paddingBottom: 60 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  eyebrow: { color: GREEN, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { marginTop: 5, color: '#1F3D2B', fontSize: 24, fontWeight: '800' },
  logout: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 11, backgroundColor: '#FFFFFF' },
  logoutText: { color: '#34443A', fontSize: 13, fontWeight: '700' },

  statRow: { flexDirection: 'row', gap: 12, marginTop: 24 },
  stat: { flex: 1, padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center' },
  statValue: { fontSize: 26, fontWeight: '800', color: '#1F3D2B' },
  statLabel: { marginTop: 2, fontSize: 12, color: '#6D7B71' },

  uploadButton: { marginTop: 20, height: 52, borderRadius: 26, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  uploadButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },

  panel: { marginTop: 18, padding: 18, borderRadius: 18, backgroundColor: '#FFFFFF' },
  panelTitle: { color: '#1F3D2B', fontSize: 17, fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 6 },
  tab: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4EC' },
  tabActive: { backgroundColor: GREEN },
  tabText: { fontSize: 13, fontWeight: '700', color: '#34443A' },
  tabTextActive: { color: '#FFFFFF' },

  fieldWrap: { marginTop: 8 },
  label: { marginTop: 8, marginBottom: 6, fontSize: 13, fontWeight: '700', color: '#34443A' },
  input: { height: 46, paddingHorizontal: 14, borderWidth: 1, borderColor: '#DCE6DF', borderRadius: 12, color: '#1A1A1A' },
  hint: { fontSize: 13, color: '#6D7B71' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: '#EEF4EC' },
  chipActive: { backgroundColor: GREEN },
  chipText: { fontSize: 13, fontWeight: '600', color: '#34443A' },
  chipTextActive: { color: '#FFFFFF' },

  pickButton: { marginTop: 18, height: 46, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  pickText: { color: GREEN, fontWeight: '700', fontSize: 14 },
  previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  preview: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#EEF4EC' },

  message: { marginTop: 14, padding: 10, borderRadius: 10, fontSize: 13, overflow: 'hidden' },
  messageOk: { backgroundColor: '#E8F6E3', color: '#14602B' },
  messageError: { backgroundColor: '#FDECEA', color: '#B42318' },

  submit: { marginTop: 16, height: 50, borderRadius: 25, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});




// import { useCallback, useEffect, useState } from 'react';
// import {
//   ActivityIndicator,
//   Image,
//   Platform,
//   Pressable,
//   ScrollView,
//   StyleSheet,
//   Text,
//   TextInput,
//   View,
// } from 'react-native';
// import * as ImagePicker from 'expo-image-picker';
// import { StatusBar } from 'expo-status-bar';
// import {
//   fetchBanners,
//   fetchCategories,
//   fetchProducts,
//   uploadBanner,
//   uploadCategory,
//   uploadProduct,
// } from '../services/adminApi';

// const GREEN = '#1F8F3A';
// const MAX_BYTES = 5 * 1024 * 1024;

// const TABS = [
//   { key: 'category', label: 'Category' },
//   { key: 'banner', label: 'Banner' },
//   { key: 'product', label: 'Product' },
// ];

// function Field({ label, ...props }) {
//   return (
//     <View style={styles.fieldWrap}>
//       <Text style={styles.label}>{label}</Text>
//       <TextInput style={styles.input} placeholderTextColor="#89958C" {...props} />
//     </View>
//   );
// }

// export default function AdminHomeScreen({ user, onLogout }) {
//   const displayName = user?.name || user?.email || 'Admin';

//   const [showForm, setShowForm] = useState(false);
//   const [tab, setTab] = useState('category');
//   const [counts, setCounts] = useState({ categories: 0, banners: 0, products: 0 });
//   const [categories, setCategories] = useState([]);

//   // form fields
//   const [name, setName] = useState('');
//   const [emoji, setEmoji] = useState('');
//   const [title, setTitle] = useState('');
//   const [kicker, setKicker] = useState('');
//   const [offerText, setOfferText] = useState('');
//   const [unit, setUnit] = useState('');
//   const [price, setPrice] = useState('');
//   const [off, setOff] = useState('');
//   const [categoryId, setCategoryId] = useState('');
//   const [assets, setAssets] = useState([]);

//   const [busy, setBusy] = useState(false);
//   const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }

//   const loadCatalog = useCallback(async () => {
//     try {
//       const [cats, prods, banners] = await Promise.all([
//         fetchCategories(),
//         fetchProducts(),
//         fetchBanners(),
//       ]);
//       setCategories(cats);
//       setCounts({ categories: cats.length, banners: banners.length, products: prods.length });
//     } catch {
//       // the counts are optional; uploading still works
//     }
//   }, []);

//   useEffect(() => {
//     loadCatalog();
//   }, [loadCatalog]);

//   function changeTab(next) {
//     setTab(next);
//     setAssets([]);
//     setMessage(null);
//   }

//   async function pickPictures() {
//     setMessage(null);

//     if (Platform.OS !== 'web') {
//       const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
//       if (!permission.granted) {
//         setMessage({ type: 'error', text: 'Allow photo access to choose a picture.' });
//         return;
//       }
//     }

//     const multiple = tab === 'product';
//     const result = await ImagePicker.launchImageLibraryAsync({
//       mediaTypes: ['images'],
//       allowsMultipleSelection: multiple,
//       selectionLimit: multiple ? 5 : 1,
//       quality: 0.8,
//     });
//     if (result.canceled) return;

//     const picked = result.assets.slice(0, multiple ? 5 : 1);
//     if (picked.some(asset => asset.fileSize && asset.fileSize > MAX_BYTES)) {
//       setMessage({ type: 'error', text: 'Each picture must be 5 MB or smaller.' });
//       return;
//     }
//     setAssets(picked);
//   }

//   function resetForm() {
//     setName('');
//     setEmoji('');
//     setTitle('');
//     setKicker('');
//     setOfferText('');
//     setUnit('');
//     setPrice('');
//     setOff('');
//     setAssets([]);
//   }

//   async function handleUpload() {
//     if (busy) return;
//     setMessage(null);

//     // check the form
//     if (tab === 'category' && name.trim().length < 2) return setMessage({ type: 'error', text: 'Enter the category name.' });
//     if (tab === 'banner' && !title.trim()) return setMessage({ type: 'error', text: 'Enter the banner title.' });
//     if (tab === 'product') {
//       if (!name.trim()) return setMessage({ type: 'error', text: 'Enter the product name.' });
//       if (!price || Number.isNaN(Number(price))) return setMessage({ type: 'error', text: 'Enter a valid price.' });
//       if (off && (Number(off) < 0 || Number(off) > 90)) return setMessage({ type: 'error', text: 'Discount must be 0 to 90.' });
//       if (!categoryId) return setMessage({ type: 'error', text: 'Choose a category first.' });
//     }
//     if (assets.length === 0) return setMessage({ type: 'error', text: 'Choose a picture to upload.' });

//     setBusy(true);
//     try {
//       if (tab === 'category') {
//         await uploadCategory({ name: name.trim(), emoji: emoji.trim(), asset: assets[0] });
//       } else if (tab === 'banner') {
//         await uploadBanner({ title: title.trim(), kicker: kicker.trim(), offerText: offerText.trim(), asset: assets[0] });
//       } else {
//         await uploadProduct({
//           name: name.trim(),
//           unit: unit.trim(),
//           price: Number(price),
//           off: Number(off || 0),
//           categoryId,
//           assets,
//         });
//       }

//       resetForm();
//       setMessage({ type: 'ok', text: 'Uploaded! Reopen the Home tab in the customer app to see it.' });
//       loadCatalog();
//     } catch (error) {
//       if (error.status === 401) {
//         onLogout?.('Your session expired. Please sign in again.');
//         return;
//       }
//       setMessage({ type: 'error', text: error.message });
//     } finally {
//       setBusy(false);
//     }
//   }

//   return (
//     <View style={styles.screen}>
//       <StatusBar style="dark" />

//       <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
//         <View style={styles.header}>
//           <View style={{ flex: 1 }}>
//             <Text style={styles.eyebrow}>NEARSHOP ADMIN</Text>
//             <Text style={styles.title} numberOfLines={1}>Hello, {displayName}</Text>
//           </View>
//           <Pressable accessibilityRole="button" onPress={() => onLogout?.()} style={styles.logout}>
//             <Text style={styles.logoutText}>Log out</Text>
//           </Pressable>
//         </View>

//         <View style={styles.statRow}>
//           <View style={styles.stat}>
//             <Text style={styles.statValue}>{counts.categories}</Text>
//             <Text style={styles.statLabel}>Categories</Text>
//           </View>
//           <View style={styles.stat}>
//             <Text style={styles.statValue}>{counts.banners}</Text>
//             <Text style={styles.statLabel}>Banners</Text>
//           </View>
//           <View style={styles.stat}>
//             <Text style={styles.statValue}>{counts.products}</Text>
//             <Text style={styles.statLabel}>Products</Text>
//           </View>
//         </View>

//         <Pressable style={styles.uploadButton} onPress={() => setShowForm(v => !v)}>
//           <Text style={styles.uploadButtonText}>{showForm ? 'Close' : '＋  Upload image'}</Text>
//         </Pressable>

//         {showForm && (
//           <View style={styles.panel}>
//             <Text style={styles.panelTitle}>What are you uploading?</Text>

//             <View style={styles.tabs}>
//               {TABS.map(item => (
//                 <Pressable
//                   key={item.key}
//                   style={[styles.tab, tab === item.key && styles.tabActive]}
//                   onPress={() => changeTab(item.key)}
//                 >
//                   <Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label}</Text>
//                 </Pressable>
//               ))}
//             </View>

//             {tab === 'category' && (
//               <>
//                 <Field label="Category name" value={name} onChangeText={setName} placeholder="Vegetables" />
//                 <Field label="Emoji (optional)" value={emoji} onChangeText={setEmoji} placeholder="🥦" />
//               </>
//             )}

//             {tab === 'banner' && (
//               <>
//                 <Field label="Title" value={title} onChangeText={setTitle} placeholder="GROCERIES & DRINKS" />
//                 <Field label="Small heading (optional)" value={kicker} onChangeText={setKicker} placeholder="FRESH & SAVE" />
//                 <Field label="Offer text (optional)" value={offerText} onChangeText={setOfferText} placeholder="50% off" />
//               </>
//             )}

//             {tab === 'product' && (
//               <>
//                 <Field label="Product name" value={name} onChangeText={setName} placeholder="Fresh Apple" />
//                 <Field label="Unit" value={unit} onChangeText={setUnit} placeholder="1 kg" />
//                 <Field label="Price (₹)" value={price} onChangeText={setPrice} placeholder="120" keyboardType="numeric" />
//                 <Field label="Discount % (optional)" value={off} onChangeText={setOff} placeholder="20" keyboardType="numeric" />

//                 <Text style={styles.label}>Category</Text>
//                 {categories.length === 0 ? (
//                   <Text style={styles.hint}>No categories yet. Upload a category first.</Text>
//                 ) : (
//                   <View style={styles.chips}>
//                     {categories.map(cat => (
//                       <Pressable
//                         key={cat.id}
//                         style={[styles.chip, categoryId === cat.id && styles.chipActive]}
//                         onPress={() => setCategoryId(cat.id)}
//                       >
//                         <Text style={[styles.chipText, categoryId === cat.id && styles.chipTextActive]}>
//                           {cat.emoji} {cat.name}
//                         </Text>
//                       </Pressable>
//                     ))}
//                   </View>
//                 )}
//               </>
//             )}

//             <Pressable style={styles.pickButton} onPress={pickPictures}>
//               <Text style={styles.pickText}>
//                 {assets.length ? 'Choose different picture(s)' : tab === 'product' ? 'Choose pictures (up to 5)' : 'Choose picture'}
//               </Text>
//             </Pressable>

//             {assets.length > 0 && (
//               <View style={styles.previewRow}>
//                 {assets.map(asset => (
//                   <Image key={asset.uri} source={{ uri: asset.uri }} style={styles.preview} />
//                 ))}
//               </View>
//             )}

//             {message && (
//               <Text style={[styles.message, message.type === 'ok' ? styles.messageOk : styles.messageError]}>
//                 {message.text}
//               </Text>
//             )}

//             <Pressable style={[styles.submit, busy && { opacity: 0.7 }]} onPress={handleUpload} disabled={busy}>
//               {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Upload</Text>}
//             </Pressable>
//           </View>
//         )}

//         {!showForm && message?.type === 'ok' && <Text style={[styles.message, styles.messageOk]}>{message.text}</Text>}
//       </ScrollView>
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   screen: { flex: 1, backgroundColor: '#F4F8F2' },
//   content: { padding: 22, paddingTop: 62, paddingBottom: 60 },
//   header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
//   eyebrow: { color: GREEN, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
//   title: { marginTop: 5, color: '#1F3D2B', fontSize: 24, fontWeight: '800' },
//   logout: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 11, backgroundColor: '#FFFFFF' },
//   logoutText: { color: '#34443A', fontSize: 13, fontWeight: '700' },

//   statRow: { flexDirection: 'row', gap: 10, marginTop: 24 },
//   stat: { flex: 1, paddingVertical: 16, paddingHorizontal: 8, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center' },
//   statValue: { fontSize: 26, fontWeight: '800', color: '#1F3D2B' },
//   statLabel: { marginTop: 2, fontSize: 12, color: '#6D7B71' },

//   uploadButton: { marginTop: 20, height: 52, borderRadius: 26, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
//   uploadButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },

//   panel: { marginTop: 18, padding: 18, borderRadius: 18, backgroundColor: '#FFFFFF' },
//   panelTitle: { color: '#1F3D2B', fontSize: 17, fontWeight: '800' },
//   tabs: { flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 6 },
//   tab: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4EC' },
//   tabActive: { backgroundColor: GREEN },
//   tabText: { fontSize: 13, fontWeight: '700', color: '#34443A' },
//   tabTextActive: { color: '#FFFFFF' },

//   fieldWrap: { marginTop: 8 },
//   label: { marginTop: 8, marginBottom: 6, fontSize: 13, fontWeight: '700', color: '#34443A' },
//   input: { height: 46, paddingHorizontal: 14, borderWidth: 1, borderColor: '#DCE6DF', borderRadius: 12, color: '#1A1A1A' },
//   hint: { fontSize: 13, color: '#6D7B71' },

//   chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
//   chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: '#EEF4EC' },
//   chipActive: { backgroundColor: GREEN },
//   chipText: { fontSize: 13, fontWeight: '600', color: '#34443A' },
//   chipTextActive: { color: '#FFFFFF' },

//   pickButton: { marginTop: 18, height: 46, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: GREEN, alignItems: 'center', justifyContent: 'center' },
//   pickText: { color: GREEN, fontWeight: '700', fontSize: 14 },
//   previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
//   preview: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#EEF4EC' },

//   message: { marginTop: 14, padding: 10, borderRadius: 10, fontSize: 13, overflow: 'hidden' },
//   messageOk: { backgroundColor: '#E8F6E3', color: '#14602B' },
//   messageError: { backgroundColor: '#FDECEA', color: '#B42318' },

//   submit: { marginTop: 16, height: 50, borderRadius: 25, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
//   submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
// });

